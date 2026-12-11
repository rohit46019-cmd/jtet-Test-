import express from 'express';
import cors from 'cors';
import { ObjectId } from 'mongodb';
import dotenv from 'dotenv';
import {
  localStore,
  saveLocalData,
  cleanForMongo,
  sanitizeMongoUpdates,
  asString,
  isValidObjectId,
  toObjectId,
  isLegacySeededCategory,
  connectToMongoDB,
  verifyMongoAlive,
  getActiveMongoUri,
  getMongoDbName,
  getLastMongoError,
  isMongoCurrentlyConnected,
  handleMongoOperationError,
} from './db';
import {
  generateServerDeepExplanation,
  auditAndFixServerQuizQuestions,
  generateServerBatchQuestions,
  generateServerSingleQuestion,
  generateServerQuizFromText,
  generateServerQuizFromPrompt,
  generateServerQuizFromImage,
  translateServerQuizQuestions,
  translateServerQuestion,
  askAiTutor,
  generateServerPresentationDeck,
} from './aiService';

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Helper to deduplicate quizzes safely
export function deduplicateQuizzes(quizzes: any[]): {
  unique: any[];
  duplicateIds: string[];
} {
  const seenIds = new Set<string>();
  const seenFingerprints = new Set<string>();
  const unique: any[] = [];
  const duplicateIds: string[] = [];

  for (const q of quizzes) {
    if (!q) continue;
    const id = (q.id || (q._id ? q._id.toString() : '')).toString().trim();
    if (!id) continue;

    if (seenIds.has(id)) {
      duplicateIds.push(id);
      continue;
    }

    const titleNorm = (q.title || '').toString().trim().toLowerCase();
    const qCount = Array.isArray(q.questions) ? q.questions.length : 0;
    const firstQText =
      Array.isArray(q.questions) && q.questions[0]?.question
        ? q.questions[0].question.toString().trim().toLowerCase().slice(0, 50)
        : '';
    const fingerprint = `${titleNorm}___${qCount}___${firstQText}`;

    if (fingerprint && fingerprint !== '___0___' && seenFingerprints.has(fingerprint)) {
      duplicateIds.push(id);
      continue;
    }

    seenIds.add(id);
    if (fingerprint && fingerprint !== '___0___') {
      seenFingerprints.add(fingerprint);
    }

    unique.push({
      ...q,
      id,
    });
  }

  return { unique, duplicateIds };
}

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  const database = await verifyMongoAlive();
  res.json({
    status: 'ok',
    environment: process.env.VERCEL === '1' ? 'vercel_serverless' : 'node_server',
    storageMode: database ? 'mongodb' : 'local_file_cache',
    dbConnected: Boolean(database),
    mongoError: database ? null : getLastMongoError(),
  });
});

// MongoDB Status endpoint
app.get('/api/mongodb/status', async (req, res) => {
  const force = req.query.retry === 'true';
  try {
    const database = force
      ? await connectToMongoDB(undefined, true)
      : await verifyMongoAlive();

    if (database) {
      const [quizCount, catCount, userCount, fileCount] = await Promise.all([
        database.collection('quizzes').countDocuments().catch(() => 0),
        database.collection('categories').countDocuments().catch(() => 0),
        database.collection('users').countDocuments().catch(() => 0),
        database.collection('quiz_files').countDocuments().catch(() => 0),
      ]);

      return res.json({
        connected: true,
        databaseName: getMongoDbName(getActiveMongoUri()),
        uriMasked: '',
        storageType: 'MongoDB Cloud Atlas Database',
        error: null,
        counts: {
          quizzes: quizCount,
          categories: catCount,
          users: userCount,
          uploadedFiles: fileCount,
        },
      });
    }
  } catch (err) {
    await handleMongoOperationError(err);
  }

  res.json({
    connected: false,
    databaseName: 'Local Storage & Memory Cache',
    uriMasked: '',
    storageType:
      process.env.VERCEL === '1'
        ? 'Vercel Ephemeral Fallback (Configure MONGODB_URI)'
        : 'Local File Persistence',
    error: getLastMongoError(),
    counts: {
      quizzes: localStore.quizzes.length,
      categories: localStore.categories.length,
      users: localStore.users.length,
      uploadedFiles: 0,
    },
  });
});

// MongoDB Retry / Reconnect endpoint
app.post('/api/mongodb/retry', async (_req, res) => {
  const database = await connectToMongoDB(undefined, true);
  if (database) {
    return res.json({
      success: true,
      message: 'Successfully reconnected to MongoDB Atlas!',
      databaseName: getMongoDbName(getActiveMongoUri()),
    });
  }
  return res.status(400).json({
    error:
      getLastMongoError() ||
      'Connection failed. Please verify MONGODB_URI and Atlas Network Access (0.0.0.0/0).',
  });
});

// MongoDB Connect / Disconnect endpoints (Disabled manual URI inputs for secret safety)
app.post('/api/mongodb/connect', (_req, res) => {
  res.status(403).json({
    error:
      'Manual MongoDB connection configuration is disabled. Configure MONGODB_URI directly in environment secrets.',
  });
});

app.post('/api/mongodb/disconnect', (_req, res) => {
  res.status(403).json({
    error:
      'Disconnect operation is disabled. MongoDB is connected automatically via environment secrets.',
  });
});

// MongoDB Sync All endpoint (optimized with bulkWrite for Vercel serverless speed)
app.post('/api/mongodb/sync', async (req, res) => {
  const { quizzes, categories, users } = req.body || {};
  const targetQuizzes =
    Array.isArray(quizzes) && quizzes.length > 0 ? quizzes : localStore.quizzes;
  const targetCategories =
    Array.isArray(categories) && categories.length > 0
      ? categories
      : localStore.categories;
  const targetUsers =
    Array.isArray(users) && users.length > 0 ? users : localStore.users;

  let syncedQuizCount = 0;
  let connectedDb = false;

  try {
    const database = await connectToMongoDB();
    if (database) {
      connectedDb = true;
      const now = Date.now();

      const quizOps = targetQuizzes
        .filter((q: any) => q && typeof q.id === 'string' && q.id.trim())
        .map((q: any) => ({
          updateOne: {
            filter: { id: q.id },
            update: { $set: { ...cleanForMongo(q), updatedAt: now } },
            upsert: true,
          },
        }));

      if (quizOps.length > 0) {
        await database.collection('quizzes').bulkWrite(quizOps, { ordered: false });
        syncedQuizCount = quizOps.length;
      }

      const catOps = targetCategories
        .filter((c: any) => c && typeof c.id === 'string' && c.id.trim())
        .map((c: any) => ({
          updateOne: {
            filter: { id: c.id },
            update: { $set: cleanForMongo(c) },
            upsert: true,
          },
        }));

      if (catOps.length > 0) {
        await database.collection('categories').bulkWrite(catOps, { ordered: false });
      }

      const userOps = targetUsers
        .filter((u: any) => u && typeof u.id === 'string' && u.id.trim())
        .map((u: any) => ({
          updateOne: {
            filter: { id: u.id },
            update: { $set: cleanForMongo(u) },
            upsert: true,
          },
        }));

      if (userOps.length > 0) {
        await database.collection('users').bulkWrite(userOps, { ordered: false });
      }
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('MongoDB sync error:', err);
  }

  if (Array.isArray(quizzes) && quizzes.length > 0) localStore.quizzes = quizzes;
  if (Array.isArray(categories) && categories.length > 0)
    localStore.categories = categories;
  if (Array.isArray(users) && users.length > 0) localStore.users = users;
  saveLocalData();

  res.json({
    success: true,
    connected: connectedDb,
    storageMode: connectedDb ? 'mongodb' : 'local_file_cache',
    syncedQuizzes: syncedQuizCount,
    totalQuizzes: localStore.quizzes.length,
  });
});

// File Upload & MongoDB Storage Endpoint
app.post('/api/upload', async (req, res) => {
  try {
    const {
      fileName,
      fileType,
      rawContent,
      quizData,
      categoryId,
      subCategoryId,
    } = req.body || {};
    const fileId = new ObjectId().toString();
    const timestamp = Date.now();

    const fileDoc = {
      id: fileId,
      fileName: typeof fileName === 'string' ? fileName : 'Uploaded File',
      fileType: typeof fileType === 'string' ? fileType : 'application/json',
      uploadedAt: timestamp,
      rawContentSnippet:
        typeof rawContent === 'string' ? rawContent.slice(0, 5000) : '',
      categoryId: asString(categoryId),
      subCategoryId: asString(subCategoryId),
    };

    let savedQuizDoc: any = null;
    if (quizData && Array.isArray(quizData.questions)) {
      const titleNorm = (quizData.title || '').toString().trim().toLowerCase();
      const existingMatch = localStore.quizzes.find((q) => {
        if (quizData.id && q.id === quizData.id) return true;
        if (titleNorm && (q.title || '').toString().trim().toLowerCase() === titleNorm)
          return true;
        return false;
      });

      const quizId =
        asString(quizData.id) ||
        (existingMatch ? existingMatch.id : new ObjectId().toString());
      savedQuizDoc = {
        ...(existingMatch || {}),
        ...cleanForMongo(quizData),
        id: quizId,
        sourceFileId: fileId,
        sourceFileName: fileDoc.fileName,
        createdAt: existingMatch?.createdAt || quizData.createdAt || timestamp,
        updatedAt: timestamp,
      };

      const existingIdx = localStore.quizzes.findIndex((q) => q.id === quizId);
      if (existingIdx >= 0) {
        localStore.quizzes[existingIdx] = savedQuizDoc;
      } else {
        localStore.quizzes.unshift(savedQuizDoc);
      }
      const { unique } = deduplicateQuizzes(localStore.quizzes);
      localStore.quizzes = unique;
      saveLocalData();
    }

    let persistedToMongo = false;
    try {
      const database = await connectToMongoDB();
      if (database) {
        await database.collection('quiz_files').insertOne(cleanForMongo(fileDoc));
        if (savedQuizDoc) {
          await database.collection('quizzes').updateOne(
            { id: savedQuizDoc.id },
            { $set: cleanForMongo(savedQuizDoc) },
            { upsert: true }
          );
        }
        persistedToMongo = true;
      }
    } catch (dbErr) {
      await handleMongoOperationError(dbErr);
      console.warn('MongoDB file storage delayed:', dbErr);
    }

    res.json({
      success: true,
      file: fileDoc,
      quiz: savedQuizDoc,
      storage: persistedToMongo ? 'mongodb' : 'local_cache',
    });
  } catch (err: any) {
    res
      .status(500)
      .json({ error: err.message || 'File upload processing failed' });
  }
});

// --- QUIZZES API ---
app.get('/api/quizzes', async (_req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      const quizzes = await database
        .collection('quizzes')
        .find({})
        .sort({ order: 1, createdAt: -1 })
        .toArray();
      const formatted = quizzes.map((q: any) => ({
        ...q,
        id: q.id || q._id.toString(),
        _id: q._id.toString(),
      }));

      const { unique, duplicateIds } = deduplicateQuizzes(formatted);

      if (duplicateIds.length > 0) {
        database
          .collection('quizzes')
          .deleteMany({ id: { $in: duplicateIds } })
          .catch((e) =>
            console.warn('Could not remove duplicate quizzes from Mongo:', e)
          );
      }

      localStore.quizzes = unique;
      saveLocalData();
      res.setHeader('X-Storage-Mode', 'mongodb');
      return res.json(unique);
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo fetch quizzes error, falling back to local:', err);
  }

  const { unique } = deduplicateQuizzes(localStore.quizzes);
  localStore.quizzes = unique;
  saveLocalData();
  res.setHeader('X-Storage-Mode', 'local_file_cache');
  res.json(localStore.quizzes);
});

app.post('/api/quizzes', async (req, res) => {
  const quiz = req.body || {};
  const quizIdInput = asString(quiz.id);
  const titleStr = asString(quiz.title);
  const titleNorm = (titleStr || '').toLowerCase();
  const qCount = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
  const firstQText =
    Array.isArray(quiz.questions) && quiz.questions[0]?.question
      ? quiz.questions[0].question.toString().trim().toLowerCase().slice(0, 50)
      : '';

  let existing = localStore.quizzes.find((q) => {
    if (quizIdInput && q.id === quizIdInput) return true;
    if (titleNorm && qCount > 0) {
      const otherTitleNorm = (q.title || '').toString().trim().toLowerCase();
      const otherQCount = Array.isArray(q.questions) ? q.questions.length : 0;
      const otherFirstQ =
        Array.isArray(q.questions) && q.questions[0]?.question
          ? q.questions[0].question.toString().trim().toLowerCase().slice(0, 50)
          : '';
      return (
        otherTitleNorm === titleNorm &&
        otherQCount === qCount &&
        otherFirstQ === firstQText
      );
    }
    return false;
  });

  // On serverless cold starts localStore can be empty; also check MongoDB for existing match
  let database: Awaited<ReturnType<typeof connectToMongoDB>> = null;
  try {
    database = await connectToMongoDB();
    if (database && !existing) {
      if (quizIdInput) {
        existing = await database
          .collection('quizzes')
          .findOne({ id: quizIdInput });
      }
      if (!existing && titleStr && qCount > 0) {
        const candidates = await database
          .collection('quizzes')
          .find({ title: titleStr })
          .limit(5)
          .toArray();
        existing = candidates.find((c: any) => {
          const otherQCount = Array.isArray(c.questions) ? c.questions.length : 0;
          const otherFirstQ =
            Array.isArray(c.questions) && c.questions[0]?.question
              ? c.questions[0].question
                  .toString()
                  .trim()
                  .toLowerCase()
                  .slice(0, 50)
              : '';
          return otherQCount === qCount && otherFirstQ === firstQText;
        });
      }
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo pre-check quiz error:', err);
  }

  const quizId = quizIdInput || (existing ? existing.id : new ObjectId().toString());
  const docToSave = {
    ...(existing ? cleanForMongo(existing) : {}),
    ...cleanForMongo(quiz),
    id: quizId,
    createdAt: existing?.createdAt || quiz.createdAt || Date.now(),
    updatedAt: Date.now(),
  };

  try {
    if (database) {
      await database
        .collection('quizzes')
        .updateOne({ id: quizId }, { $set: docToSave }, { upsert: true });
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo save quiz error:', err);
  }

  const existingIdx = localStore.quizzes.findIndex((q) => q.id === quizId);
  if (existingIdx >= 0) {
    localStore.quizzes[existingIdx] = docToSave;
  } else {
    localStore.quizzes.unshift(docToSave);
  }
  const { unique } = deduplicateQuizzes(localStore.quizzes);
  localStore.quizzes = unique;
  saveLocalData();

  res.json(docToSave);
});

app.post('/api/quizzes/bulk-move', async (req, res) => {
  const { quizIds, categoryId, subCategoryId } = req.body || {};
  const validIds = Array.isArray(quizIds)
    ? quizIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];
  if (validIds.length === 0) {
    return res.status(400).json({ error: 'No quizIds provided' });
  }

  const cleanCatId = asString(categoryId);
  const cleanSubCatId = asString(subCategoryId);
  const now = Date.now();

  for (const id of validIds) {
    const idx = localStore.quizzes.findIndex((q) => q.id === id);
    if (idx >= 0) {
      localStore.quizzes[idx].categoryId = cleanCatId;
      localStore.quizzes[idx].subCategoryId = cleanSubCatId;
      localStore.quizzes[idx].updatedAt = now;
    }
  }
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database.collection('quizzes').updateMany(
        { id: { $in: validIds } },
        {
          $set: {
            categoryId: cleanCatId,
            subCategoryId: cleanSubCatId,
            updatedAt: now,
          },
        }
      );
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo bulk move delayed:', err);
  }

  res.json({ success: true, count: validIds.length });
});

app.post('/api/quizzes/reorder', async (req, res) => {
  const { orderedQuizIds } = req.body || {};
  const validIds = Array.isArray(orderedQuizIds)
    ? orderedQuizIds.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      )
    : [];
  if (validIds.length === 0) {
    return res.status(400).json({ error: 'No orderedQuizIds provided' });
  }

  const quizMap = new Map(localStore.quizzes.map((q) => [q.id, q]));
  const reordered: any[] = [];
  const assigned = new Set<string>();

  validIds.forEach((id, index) => {
    const q = quizMap.get(id);
    if (q) {
      q.order = index;
      reordered.push(q);
      assigned.add(id);
    }
  });

  for (const q of localStore.quizzes) {
    if (!assigned.has(q.id)) {
      reordered.push(q);
    }
  }

  localStore.quizzes = reordered;
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      const now = Date.now();
      const ops = validIds.map((id, index) => ({
        updateOne: {
          filter: { id },
          update: { $set: { order: index, updatedAt: now } },
        },
      }));
      if (ops.length > 0) {
        await database.collection('quizzes').bulkWrite(ops, { ordered: false });
      }
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo reorder delayed:', err);
  }

  res.json({ success: true, count: validIds.length });
});

app.post('/api/quizzes/save-explanation', async (req, res) => {
  const {
    quizId,
    questionId,
    questionText,
    explanation,
    explanationHindi,
    language,
  } = req.body || {};

  const cleanExplanation = asString(explanation);
  const cleanQuizId = asString(quizId);
  const cleanQuestionId = asString(questionId);
  const cleanQuestionText = asString(questionText);
  const cleanExplanationHindi = asString(explanationHindi);

  if (!cleanExplanation || (!cleanQuestionId && !cleanQuestionText)) {
    return res
      .status(400)
      .json({ error: 'Missing explanation or question identification' });
  }

  let localUpdated = 0;
  let mongoUpdated = 0;
  const now = Date.now();
  const qTextClean = (cleanQuestionText || '').toLowerCase();
  const isHindi =
    typeof language === 'string' && language.toLowerCase().includes('hindi');

  // 1. Update in localStore
  for (const q of localStore.quizzes) {
    if (!q.questions || !Array.isArray(q.questions)) continue;
    let quizModified = false;
    const isTargetQuiz = cleanQuizId
      ? String(q.id) === cleanQuizId || String(q._id) === cleanQuizId
      : true;

    for (const item of q.questions) {
      const idMatch =
        cleanQuestionId && item.id && String(item.id) === cleanQuestionId;
      const textMatch =
        qTextClean &&
        ((item.question &&
          item.question.toString().trim().toLowerCase() === qTextClean) ||
          (item.questionEnglish &&
            item.questionEnglish.toString().trim().toLowerCase() ===
              qTextClean) ||
          (item.questionHindi &&
            item.questionHindi.toString().trim().toLowerCase() === qTextClean));

      if (idMatch || (isTargetQuiz && textMatch) || (!cleanQuizId && textMatch)) {
        item.explanation = cleanExplanation;
        item.explanationEnglish = cleanExplanation;
        if (isHindi || cleanExplanationHindi) {
          item.explanationHindi = cleanExplanationHindi || cleanExplanation;
        }
        quizModified = true;
        localUpdated++;
      }
    }

    if (quizModified) {
      q.updatedAt = now;
    }
  }
  saveLocalData();

  // 2. Persist to MongoDB if connected
  try {
    const database = await connectToMongoDB();
    if (database) {
      const orConditions: any[] = [];
      if (cleanQuizId) {
        orConditions.push({ id: cleanQuizId });
        if (isValidObjectId(cleanQuizId)) {
          orConditions.push({ _id: toObjectId(cleanQuizId) });
        }
      }
      if (cleanQuestionId) orConditions.push({ 'questions.id': cleanQuestionId });
      if (cleanQuestionText) {
        orConditions.push({ 'questions.question': cleanQuestionText });
        orConditions.push({ 'questions.questionEnglish': cleanQuestionText });
      }

      if (orConditions.length > 0) {
        const mongoQuizzes = await database
          .collection('quizzes')
          .find({ $or: orConditions })
          .toArray();

        for (const mQuiz of mongoQuizzes) {
          if (!mQuiz.questions || !Array.isArray(mQuiz.questions)) continue;
          let mModified = false;
          for (const item of mQuiz.questions) {
            const idMatch =
              cleanQuestionId && item.id && String(item.id) === cleanQuestionId;
            const textMatch =
              qTextClean &&
              ((item.question &&
                item.question.toString().trim().toLowerCase() === qTextClean) ||
                (item.questionEnglish &&
                  item.questionEnglish.toString().trim().toLowerCase() ===
                    qTextClean) ||
                (item.questionHindi &&
                  item.questionHindi.toString().trim().toLowerCase() ===
                    qTextClean));
            if (idMatch || textMatch) {
              item.explanation = cleanExplanation;
              item.explanationEnglish = cleanExplanation;
              if (isHindi || cleanExplanationHindi) {
                item.explanationHindi = cleanExplanationHindi || cleanExplanation;
              }
              mModified = true;
              mongoUpdated++;
            }
          }
          if (mModified) {
            await database
              .collection('quizzes')
              .updateOne(
                { _id: mQuiz._id },
                { $set: { questions: mQuiz.questions, updatedAt: now } }
              );
          }
        }
      }
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('MongoDB explanation update warning:', err);
  }

  const totalUpdated = Math.max(localUpdated, mongoUpdated);
  res.json({ success: true, updatedCount: totalUpdated, timestamp: now });
});

app.put('/api/quizzes/:id', async (req, res) => {
  const id = req.params.id;
  const updates = sanitizeMongoUpdates(req.body);
  const titleStr = asString(updates.title);
  const now = Date.now();

  let existingIdx = localStore.quizzes.findIndex(
    (q) =>
      q.id === id ||
      String(q.id) === String(id) ||
      q._id === id ||
      String(q._id) === String(id)
  );

  if (existingIdx === -1 && titleStr) {
    existingIdx = localStore.quizzes.findIndex(
      (q) => q.title && q.title.trim().toLowerCase() === titleStr.toLowerCase()
    );
  }

  if (
    existingIdx === -1 &&
    Array.isArray(updates.questions) &&
    updates.questions.length > 0
  ) {
    const firstQText = updates.questions[0]?.question
      ?.toString()
      .trim()
      .toLowerCase();
    if (firstQText) {
      existingIdx = localStore.quizzes.findIndex(
        (q) =>
          q.questions &&
          q.questions[0]?.question?.toString().trim().toLowerCase() === firstQText
      );
    }
  }

  if (existingIdx >= 0) {
    localStore.quizzes[existingIdx] = {
      ...localStore.quizzes[existingIdx],
      ...updates,
      updatedAt: now,
    };
  } else {
    localStore.quizzes.push({
      ...updates,
      id,
      updatedAt: now,
    });
  }
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      const orFilters: any[] = [{ id }];
      if (isValidObjectId(id)) {
        orFilters.push({ _id: toObjectId(id) });
      }
      if (titleStr) {
        orFilters.push({ title: titleStr });
      }
      const result = await database
        .collection('quizzes')
        .updateOne({ $or: orFilters }, { $set: { ...updates, updatedAt: now } });

      if (result.matchedCount === 0 && Array.isArray(updates.questions)) {
        await database.collection('quizzes').updateOne(
          { id },
          { $set: { ...updates, id, updatedAt: now } },
          { upsert: true }
        );
      }
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo quiz update delayed:', err);
  }

  res.json({ success: true });
});

app.delete('/api/quizzes/:id', async (req, res) => {
  const id = req.params.id;

  localStore.quizzes = localStore.quizzes.filter((q) => q.id !== id);
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      const orFilters: any[] = [{ id }];
      if (isValidObjectId(id)) {
        orFilters.push({ _id: toObjectId(id) });
      }
      if (!isNaN(Number(id))) {
        orFilters.push({ id: Number(id) });
      }
      await database.collection('quizzes').deleteOne({ $or: orFilters });
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo quiz delete error:', err);
  }

  res.json({ success: true });
});

app.post('/api/quizzes/bulk-delete', async (req, res) => {
  const { quizIds } = req.body || {};
  const validIds = Array.isArray(quizIds)
    ? quizIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];
  if (validIds.length === 0) {
    return res.status(400).json({ error: 'No quizIds provided' });
  }

  localStore.quizzes = localStore.quizzes.filter((q) => !validIds.includes(q.id));
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      const objectIds = validIds.filter(isValidObjectId).map(toObjectId);
      const deleteFilter: any = {
        $or: [{ id: { $in: validIds } }],
      };
      if (objectIds.length > 0) {
        deleteFilter.$or.push({ _id: { $in: objectIds } });
      }
      await database.collection('quizzes').deleteMany(deleteFilter);
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo bulk delete error:', err);
  }

  res.json({ success: true, count: validIds.length });
});

// --- REPORTS API ---
app.get('/api/reports', async (_req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      const reports = await database
        .collection('reports')
        .find({})
        .sort({ timestamp: -1 })
        .toArray();
      const formatted = reports.map((r: any) => ({
        ...r,
        id: r.id || r._id.toString(),
        _id: r._id.toString(),
      }));
      localStore.reports = formatted;
      saveLocalData();
      return res.json(formatted);
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo fetch reports error, falling back to local:', err);
  }
  res.json(localStore.reports || []);
});

app.post('/api/reports', async (req, res) => {
  const report = cleanForMongo(req.body);
  const reportId = asString(report.id) || new ObjectId().toString();
  const docToSave = {
    ...report,
    id: reportId,
    timestamp: report.timestamp || Date.now(),
    status: asString(report.status) || 'pending',
  };

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database
        .collection('reports')
        .updateOne({ id: reportId }, { $set: docToSave }, { upsert: true });
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo save report error:', err);
  }

  if (!localStore.reports) localStore.reports = [];
  const existingIdx = localStore.reports.findIndex((r) => r.id === reportId);
  if (existingIdx >= 0) {
    localStore.reports[existingIdx] = docToSave;
  } else {
    localStore.reports.unshift(docToSave);
  }
  saveLocalData();

  res.json(docToSave);
});

app.delete('/api/reports/:id', async (req, res) => {
  const id = req.params.id;
  if (localStore.reports) {
    localStore.reports = localStore.reports.filter((r) => r.id !== id);
    saveLocalData();
  }

  try {
    const database = await connectToMongoDB();
    if (database) {
      const filter: any = isValidObjectId(id)
        ? { $or: [{ id }, { _id: toObjectId(id) }] }
        : { id };
      await database.collection('reports').deleteOne(filter);
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo report delete delayed:', err);
  }

  res.json({ success: true });
});

// --- CATEGORIES API ---
app.get('/api/categories', async (_req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      await database
        .collection('categories')
        .deleteMany({
          $or: [
            { id: { $in: ['cat_gk', 'cat_science', 'cat_aptitude', 'cat_exams'] } },
            {
              id: {
                $regex: '^(sub_gk_|sub_sci_|sub_apt_|sub_exam_|cat_178922515)',
              },
            },
          ],
        })
        .catch(() => {});

      const categories = await database.collection('categories').find({}).toArray();
      const formatted = categories
        .map((c: any) => ({
          ...c,
          id: c.id || c._id.toString(),
          _id: c._id.toString(),
        }))
        .filter((c: any) => !isLegacySeededCategory(c.id));
      localStore.categories = formatted;
      saveLocalData();
      res.setHeader('X-Storage-Mode', 'mongodb');
      return res.json(formatted);
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo fetch categories fallback to local:', err);
  }

  const userCats = (localStore.categories || []).filter(
    (c: any) => !isLegacySeededCategory(c.id)
  );
  localStore.categories = userCats;
  saveLocalData();
  res.setHeader('X-Storage-Mode', 'local_file_cache');
  res.json(userCats);
});

app.post('/api/categories', async (req, res) => {
  const category = cleanForMongo(req.body);
  const catId = asString(category.id) || new ObjectId().toString();
  const docToSave = {
    ...category,
    id: catId,
    createdAt: category.createdAt || Date.now(),
  };

  const existingIdx = localStore.categories.findIndex((c) => c.id === catId);
  if (existingIdx >= 0) {
    localStore.categories[existingIdx] = docToSave;
  } else {
    localStore.categories.push(docToSave);
  }
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database
        .collection('categories')
        .updateOne({ id: catId }, { $set: docToSave }, { upsert: true });
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo category save delayed:', err);
  }

  res.json(docToSave);
});

app.put('/api/categories/:id', async (req, res) => {
  const id = req.params.id;
  const updates = sanitizeMongoUpdates(req.body);

  const existingIdx = localStore.categories.findIndex((c) => c.id === id);
  if (existingIdx >= 0) {
    localStore.categories[existingIdx] = {
      ...localStore.categories[existingIdx],
      ...updates,
    };
    saveLocalData();
  }

  try {
    const database = await connectToMongoDB();
    if (database) {
      const filter: any = isValidObjectId(id)
        ? { $or: [{ id }, { _id: toObjectId(id) }] }
        : { id };
      await database.collection('categories').updateOne(filter, { $set: updates });
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo category update delayed:', err);
  }

  res.json({ success: true });
});

app.delete('/api/categories/:id', async (req, res) => {
  const id = req.params.id;

  let sourceCategories = localStore.categories;
  let database: Awaited<ReturnType<typeof connectToMongoDB>> = null;

  try {
    database = await connectToMongoDB();
    if (database) {
      const dbCats = await database.collection('categories').find({}).toArray();
      if (dbCats.length > 0) {
        sourceCategories = dbCats.map((c: any) => ({
          ...c,
          id: c.id || c._id.toString(),
        }));
      }
    }
  } catch (err) {
    await handleMongoOperationError(err);
  }

  const getAllDescendants = (parentId: string): string[] => {
    const children = sourceCategories
      .filter((c) => c.parentId === parentId)
      .map((c) => c.id);
    let descendants = [...children];
    for (const childId of children) {
      descendants = descendants.concat(getAllDescendants(childId));
    }
    return descendants;
  };

  const allFolderIds = Array.from(new Set([id, ...getAllDescendants(id)]));

  localStore.categories = localStore.categories.filter(
    (c) => !allFolderIds.includes(c.id)
  );
  localStore.quizzes = localStore.quizzes.filter(
    (q) =>
      (!q.categoryId || !allFolderIds.includes(q.categoryId)) &&
      (!q.subCategoryId || !allFolderIds.includes(q.subCategoryId))
  );
  saveLocalData();

  try {
    if (database) {
      const orConditions: any[] = [
        { id: { $in: allFolderIds } },
        { parentId: { $in: allFolderIds } },
      ];
      if (isValidObjectId(id)) {
        orConditions.push({ _id: toObjectId(id) });
      }
      await database.collection('categories').deleteMany({ $or: orConditions });
      await database.collection('quizzes').deleteMany({
        $or: [
          { categoryId: { $in: allFolderIds } },
          { subCategoryId: { $in: allFolderIds } },
        ],
      });
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo category delete error:', err);
  }

  res.json({ success: true, deletedFolderIds: allFolderIds });
});

// --- USERS & LEADERBOARD API ---
app.get('/api/users', async (_req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      const users = await database
        .collection('users')
        .find({})
        .sort({ totalPoints: -1 })
        .limit(100)
        .toArray();
      const formatted = users.map((u: any) => ({
        ...u,
        id: u.id || u._id.toString(),
        _id: u._id.toString(),
      }));
      localStore.users = formatted;
      saveLocalData();
      return res.json(formatted);
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo fetch users fallback:', err);
  }

  const sorted = [...localStore.users].sort(
    (a, b) => (b.totalPoints || 0) - (a.totalPoints || 0)
  );
  res.json(sorted);
});

app.post('/api/users/sync', async (req, res) => {
  const {
    id,
    email,
    name,
    pointsEarned,
    questionsAttempted,
    correctAnswers,
    totalTimeSpent,
    role,
  } = req.body || {};
  const cleanId = asString(id);
  if (!cleanId) return res.status(400).json({ error: 'User ID required' });

  const cleanEmail = typeof email === 'string' ? email : '';
  const cleanName = typeof name === 'string' ? name : '';
  const cleanRole = typeof role === 'string' ? role : 'user';
  const pts = Number(pointsEarned) || 0;
  const attempted = Number(questionsAttempted) || 0;
  const correct = Number(correctAnswers) || 0;
  const timeSpent = Number(totalTimeSpent) || 0;
  const now = Date.now();

  const existingIdx = localStore.users.findIndex((u) => u.id === cleanId);
  let updatedUser: any;

  if (existingIdx >= 0) {
    const existing = localStore.users[existingIdx];
    updatedUser = {
      ...existing,
      name: cleanName || existing.name,
      email: cleanEmail || existing.email,
      role: cleanRole || existing.role || 'user',
      lastActive: now,
      totalPoints: (existing.totalPoints || 0) + pts,
      questionsAttempted: (existing.questionsAttempted || 0) + attempted,
      correctAnswers: (existing.correctAnswers || 0) + correct,
      totalTimeSpent: (existing.totalTimeSpent || 0) + timeSpent,
    };
    localStore.users[existingIdx] = updatedUser;
  } else {
    updatedUser = {
      id: cleanId,
      name: cleanName || cleanEmail?.split('@')[0] || 'User',
      email: cleanEmail,
      totalPoints: pts,
      questionsAttempted: attempted,
      correctAnswers: correct,
      totalTimeSpent: timeSpent,
      role: cleanRole,
      createdAt: now,
      lastActive: now,
    };
    localStore.users.push(updatedUser);
  }
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database.collection('users').updateOne(
        { id: cleanId },
        {
          $set: {
            name: updatedUser.name,
            email: updatedUser.email,
            role: updatedUser.role,
            lastActive: now,
          },
          $inc: {
            totalPoints: pts,
            questionsAttempted: attempted,
            correctAnswers: correct,
            totalTimeSpent: timeSpent,
          },
          $setOnInsert: {
            id: cleanId,
            createdAt: now,
          },
        },
        { upsert: true }
      );
      const dbUser = await database.collection('users').findOne({ id: cleanId });
      if (dbUser) {
        updatedUser = {
          ...dbUser,
          id: dbUser.id || dbUser._id.toString(),
          _id: dbUser._id.toString(),
        };
      }
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo user sync delayed:', err);
  }

  res.json(updatedUser);
});

app.put('/api/users/:id', async (req, res) => {
  const id = req.params.id;
  const updates = sanitizeMongoUpdates(req.body);

  const existingIdx = localStore.users.findIndex((u) => u.id === id);
  if (existingIdx >= 0) {
    localStore.users[existingIdx] = {
      ...localStore.users[existingIdx],
      ...updates,
    };
    saveLocalData();
  }

  try {
    const database = await connectToMongoDB();
    if (database) {
      const filter: any = isValidObjectId(id)
        ? { $or: [{ id }, { _id: toObjectId(id) }] }
        : { id };
      await database.collection('users').updateOne(filter, { $set: updates });
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo user update delayed:', err);
  }

  res.json({ success: true });
});

app.delete('/api/users/:id', async (req, res) => {
  const id = req.params.id;

  localStore.users = localStore.users.filter((u) => u.id !== id);
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      const filter: any = isValidObjectId(id)
        ? { $or: [{ id }, { _id: toObjectId(id) }] }
        : { id };
      await database.collection('users').deleteOne(filter);
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo user delete delayed:', err);
  }

  res.json({ success: true });
});

// --- SETTINGS / QUIZ CONFIG API ---
app.get('/api/settings/quiz_config', async (_req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      const config = await database
        .collection('settings')
        .findOne({ key: 'quiz_config' });
      if (config) {
        localStore.settings.quiz_config = config;
        saveLocalData();
        return res.json(config);
      }
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo settings fetch fallback:', err);
  }

  res.json(
    localStore.settings.quiz_config || {
      positiveMarks: 1,
      negativeMarks: 0.25,
      timePerQuestion: 0,
    }
  );
});

app.post('/api/settings/quiz_config', async (req, res) => {
  const configData = req.body || {};
  const toSave = {
    key: 'quiz_config',
    positiveMarks: Number(configData.positiveMarks ?? 1),
    negativeMarks: Number(configData.negativeMarks ?? 0.25),
    timePerQuestion: Number(configData.timePerQuestion ?? 0),
    updatedAt: Date.now(),
  };

  localStore.settings.quiz_config = toSave;
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database
        .collection('settings')
        .updateOne(
          { key: 'quiz_config' },
          { $set: cleanForMongo(toSave) },
          { upsert: true }
        );
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo settings save delayed:', err);
  }

  res.json({ success: true });
});

// Helper to extract custom keys safely from headers/body
function extractCustomKeys(req: express.Request): string[] | undefined {
  const headerKey = req.headers['x-gemini-api-key'];
  const customKeysHeader = req.headers['x-custom-api-keys'];
  const bodyKeys = req.body?.customKeys;
  const list: string[] = [];

  if (typeof headerKey === 'string') {
    list.push(...headerKey.split(',').map((s) => s.trim()).filter(Boolean));
  } else if (Array.isArray(headerKey)) {
    list.push(...headerKey.map((s) => s.trim()).filter(Boolean));
  }

  if (typeof customKeysHeader === 'string') {
    try {
      const parsed = JSON.parse(customKeysHeader);
      if (Array.isArray(parsed)) {
        list.push(...parsed.map((s) => String(s).trim()).filter(Boolean));
      }
    } catch (_) {}
  }

  if (Array.isArray(bodyKeys)) {
    list.push(...bodyKeys.map((s) => String(s).trim()).filter(Boolean));
  }

  return list.length > 0 ? list : undefined;
}

// --- AI SERVICES API ROUTES ---
app.post('/api/ai/explain', async (req, res) => {
  try {
    const { question, userSelectedOption, language } = req.body || {};
    if (!question) {
      return res.status(400).json({ error: 'Question data is required' });
    }
    const customKeys = extractCustomKeys(req);
    const explanation = await generateServerDeepExplanation(
      question,
      userSelectedOption,
      language || 'English',
      customKeys
    );
    res.json({ explanation });
  } catch (err: any) {
    console.error('[AI Route /api/ai/explain error]:', err);
    res.status(500).json({ error: err.message || 'Failed to generate explanation' });
  }
});

app.post('/api/ai/audit', async (req, res) => {
  try {
    const { questions, language } = req.body || {};
    if (!questions || !Array.isArray(questions)) {
      return res.status(400).json({ error: 'Questions array is required' });
    }
    const customKeys = extractCustomKeys(req);
    const result = await auditAndFixServerQuizQuestions(
      questions,
      language || 'Hindi/English',
      customKeys
    );
    res.json(result);
  } catch (err: any) {
    console.error('[AI Route /api/ai/audit error]:', err);
    res.status(500).json({ error: err.message || 'Failed to audit questions' });
  }
});

app.post('/api/ai/generate-batch', async (req, res) => {
  try {
    const {
      prompt,
      history = [],
      count = 6,
      language = 'English',
      difficulty = 'medium',
    } = req.body || {};
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }
    const customKeys = extractCustomKeys(req);
    const questions = await generateServerBatchQuestions(
      prompt,
      history,
      Number(count) || 6,
      language,
      difficulty,
      customKeys
    );
    res.json({ questions });
  } catch (err: any) {
    console.error('[AI Route /api/ai/generate-batch error]:', err);
    res
      .status(500)
      .json({ error: err.message || 'Failed to generate batch questions' });
  }
});

app.post('/api/ai/generate-single', async (req, res) => {
  try {
    const {
      prompt,
      history = [],
      language = 'English',
      difficulty = 'medium',
    } = req.body || {};
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }
    const customKeys = extractCustomKeys(req);
    const question = await generateServerSingleQuestion(
      prompt,
      history,
      language,
      difficulty,
      customKeys
    );
    res.json({ question });
  } catch (err: any) {
    console.error('[AI Route /api/ai/generate-single error]:', err);
    res.status(500).json({ error: err.message || 'Failed to generate question' });
  }
});

app.post('/api/ai/generate-from-text', async (req, res) => {
  try {
    const {
      text,
      totalCount = 10,
      language = 'English',
      difficulty = 'medium',
    } = req.body || {};
    if (!text) {
      return res.status(400).json({ error: 'Text content is required' });
    }
    const customKeys = extractCustomKeys(req);
    const quiz = await generateServerQuizFromText(
      text,
      Number(totalCount) || 10,
      language,
      difficulty,
      customKeys
    );
    res.json({ quiz });
  } catch (err: any) {
    console.error('[AI Route /api/ai/generate-from-text error]:', err);
    res
      .status(500)
      .json({ error: err.message || 'Failed to generate quiz from text' });
  }
});

app.post('/api/ai/generate-from-prompt', async (req, res) => {
  try {
    const {
      prompt,
      count = 3,
      history = [],
      language = 'English',
      difficulty = 'medium',
    } = req.body || {};
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }
    const customKeys = extractCustomKeys(req);
    const quiz = await generateServerQuizFromPrompt(
      prompt,
      Number(count) || 3,
      language,
      difficulty,
      customKeys,
      Array.isArray(history) ? history : []
    );
    res.json({ quiz });
  } catch (err: any) {
    console.error('[AI Route /api/ai/generate-from-prompt error]:', err);
    res.status(500).json({ error: err.message || 'Failed to generate quiz' });
  }
});

app.post('/api/ai/translate-question', async (req, res) => {
  try {
    const { question, targetLang = 'Hindi' } = req.body || {};
    if (!question) {
      return res.status(400).json({ error: 'Question data is required' });
    }
    const customKeys = extractCustomKeys(req);
    const translatedQuestion = await translateServerQuestion(
      question,
      targetLang,
      customKeys
    );
    res.json({ question: translatedQuestion });
  } catch (err: any) {
    console.error('[AI Route /api/ai/translate-question error]:', err);
    res.status(500).json({ error: err.message || 'Failed to translate question' });
  }
});

app.post('/api/ai/translate-quiz', async (req, res) => {
  try {
    const { questions, targetLang = 'Hindi' } = req.body || {};
    if (!questions || !Array.isArray(questions)) {
      return res.status(400).json({ error: 'Questions array is required' });
    }
    const customKeys = extractCustomKeys(req);
    const translatedQuestions = await translateServerQuizQuestions(
      questions,
      targetLang,
      customKeys
    );
    res.json({ questions: translatedQuestions });
  } catch (err: any) {
    console.error('[AI Route /api/ai/translate-quiz error]:', err);
    res.status(500).json({ error: err.message || 'Failed to translate quiz' });
  }
});

app.post('/api/ai/generate-from-image', async (req, res) => {
  try {
    const {
      base64Image,
      mimeType,
      prompt = 'Analyze this image',
      count = 3,
      language = 'English',
      difficulty = 'medium',
    } = req.body || {};
    if (!base64Image || !mimeType) {
      return res
        .status(400)
        .json({ error: 'base64Image and mimeType are required' });
    }
    const customKeys = extractCustomKeys(req);
    const quiz = await generateServerQuizFromImage(
      base64Image,
      mimeType,
      prompt,
      count,
      language,
      difficulty,
      customKeys
    );
    res.json(quiz);
  } catch (err: any) {
    console.error('[AI Route /api/ai/generate-from-image error]:', err);
    res
      .status(500)
      .json({ error: err.message || 'Failed to generate quiz from image' });
  }
});

app.post('/api/ai/ask-tutor', async (req, res) => {
  try {
    const { questionData, userDoubt } = req.body || {};
    if (!questionData || !userDoubt) {
      return res
        .status(400)
        .json({ error: 'questionData and userDoubt are required' });
    }
    const customKeys = extractCustomKeys(req);
    const answer = await askAiTutor(questionData, userDoubt, customKeys);
    res.json({ answer });
  } catch (err: any) {
    console.error('[AI Route /api/ai/ask-tutor error]:', err);
    res.status(500).json({ error: err.message || 'Failed to ask AI tutor' });
  }
});

app.post('/api/ai/generate-presentation', async (req, res) => {
  try {
    const body = req.body || {};
    const topicOrPrompt = asString(body.topicOrPrompt);
    const sourceText = typeof body.sourceText === 'string' ? body.sourceText : '';
    if (!topicOrPrompt && !sourceText.trim()) {
      return res.status(400).json({ error: 'Topic prompt or source notes text is required' });
    }

    const generationMode =
      body.generationMode === 'theory_only' || body.generationMode === 'mcq_only'
        ? body.generationMode
        : 'theory_and_mcq';
    const focusSubject =
      body.focusSubject === 'gs' || body.focusSubject === 'english'
        ? body.focusSubject
        : 'general';

    const parsedMcqCount =
      generationMode === 'theory_only'
        ? 0
        : body.mcqSlideCount !== undefined && Number.isFinite(Number(body.mcqSlideCount))
          ? Math.min(Math.max(Number(body.mcqSlideCount), 0), 16)
          : 6;

    const parsedConceptCount =
      generationMode === 'mcq_only'
        ? (Number(body.batchIndex) || 0) === 0
          ? 1
          : 0
        : body.conceptSlideCount !== undefined && Number.isFinite(Number(body.conceptSlideCount))
          ? Math.min(Math.max(Number(body.conceptSlideCount), 0), 14)
          : 5;

    const coveredTitles = Array.isArray(body.coveredTitles)
      ? body.coveredTitles
          .filter((t: any): t is string => typeof t === 'string' && t.trim().length > 0)
          .slice(-60)
      : undefined;

    const customKeys = extractCustomKeys(req);
    const deck = await generateServerPresentationDeck(
      {
        topicOrPrompt: topicOrPrompt || 'Uploaded Notes Lecture',
        sourceText: sourceText.slice(0, 60000),
        seriesBadge: asString(body.seriesBadge),
        subject: asString(body.subject),
        lectureLabel: asString(body.lectureLabel),
        examTag: asString(body.examTag),
        watermarkText: asString(body.watermarkText),
        language: asString(body.language) || 'Bilingual (English + Hindi)',
        difficulty:
          body.difficulty === 'easy' || body.difficulty === 'hard'
            ? body.difficulty
            : 'medium',
        generationMode,
        focusSubject,
        conceptSlideCount: parsedConceptCount,
        mcqSlideCount: parsedMcqCount,
        includeFlowcharts: body.includeFlowcharts !== false,
        includeTimeline: body.includeTimeline !== false,
        includeComparison: body.includeComparison !== false,
        includeAnswerKey: body.includeAnswerKey !== false,
        batchIndex: Number.isFinite(Number(body.batchIndex)) ? Math.max(0, Number(body.batchIndex)) : 0,
        totalBatches: Number.isFinite(Number(body.totalBatches)) ? Math.max(1, Number(body.totalBatches)) : 1,
        coveredTitles,
        questionOffset: Number.isFinite(Number(body.questionOffset)) ? Math.max(0, Number(body.questionOffset)) : 0,
        includeCover: body.includeCover !== false,
        includeOutro: body.includeOutro !== false,
        designVariantMode: asString(body.designVariantMode) as any,
        elaborationLevel: body.elaborationLevel === 'standard' ? 'standard' : 'deep',
      },
      customKeys
    );
    res.json({ deck });
  } catch (err: any) {
    console.error('[AI Route /api/ai/generate-presentation error]:', err);
    res.status(500).json({ error: err.message || 'Failed to generate presentation deck' });
  }
});

// --- NOTIFICATIONS API (Persisted in MongoDB + local fallback) ---
app.get('/api/notifications', async (req, res) => {
  const userId = asString(req.query.userId) || '';
  try {
    const database = await connectToMongoDB();
    if (database) {
      const filter = userId
        ? { targetUserId: { $in: ['all', userId] } }
        : { targetUserId: 'all' };
      const list = await database
        .collection('notifications')
        .find(filter)
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray();
      const formatted = list.map((n: any) => ({
        ...n,
        id: n.id || n._id.toString(),
        _id: n._id.toString(),
      }));
      localStore.notifications = formatted;
      saveLocalData();
      return res.json(formatted);
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo notifications fetch fallback:', err);
  }

  const list = localStore.notifications || [];
  const filtered = list.filter(
    (n) => n.targetUserId === 'all' || (userId && n.targetUserId === userId)
  );
  res.json(filtered.sort((a, b) => b.createdAt - a.createdAt));
});

app.post('/api/notifications', async (req, res) => {
  const { title, message, type, targetUserId } = req.body || {};
  const cleanTitle = asString(title);
  const cleanMessage = asString(message);
  if (!cleanTitle || !cleanMessage) {
    return res.status(400).json({ error: 'Title and message required' });
  }

  const newNotif = {
    id: 'notif_' + Math.random().toString(36).slice(2, 11),
    title: cleanTitle,
    message: cleanMessage,
    type: asString(type) || 'info',
    targetUserId: asString(targetUserId) || 'all',
    createdAt: Date.now(),
    readBy: [] as string[],
  };

  if (!localStore.notifications) localStore.notifications = [];
  localStore.notifications.push(newNotif);
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database
        .collection('notifications')
        .updateOne({ id: newNotif.id }, { $set: newNotif }, { upsert: true });
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo save notification delayed:', err);
  }

  res.json(newNotif);
});

app.post('/api/notifications/read', async (req, res) => {
  const notifId = asString(req.body?.notifId);
  const userId = asString(req.body?.userId);
  if (!notifId || !userId) {
    return res.status(400).json({ error: 'notifId and userId required' });
  }

  const notif = (localStore.notifications || []).find((n) => n.id === notifId);
  if (notif && Array.isArray(notif.readBy) && !notif.readBy.includes(userId)) {
    notif.readBy.push(userId);
    saveLocalData();
  }

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database
        .collection('notifications')
        .updateOne({ id: notifId }, { $addToSet: { readBy: userId } });
    }
  } catch (err) {
    await handleMongoOperationError(err);
    console.warn('Mongo notification read delayed:', err);
  }

  res.json({ success: true });
});

// Explicit JSON 404 for unknown API routes
app.all('/api/*splat', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

export { isMongoCurrentlyConnected };
export default app;
