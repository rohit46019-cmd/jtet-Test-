import express from 'express';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import { MongoClient, ObjectId } from 'mongodb';
import dotenv from 'dotenv';
import {
  generateServerDeepExplanation,
  auditAndFixServerQuizQuestions,
  generateServerBatchQuestions,
  generateServerSingleQuestion,
  generateServerQuizFromText,
  generateServerQuizFromPrompt,
  translateServerQuizQuestions,
  translateServerQuestion
} from './server/aiService.ts';

dotenv.config();

const app = express();
const PORT = 3000;
const MONGODB_URI = process.env.MONGODB_URI;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// --- LOCAL DATA PERSISTENCE FALLBACK ---
const DATA_DIR = process.env.VERCEL === '1' ? '/tmp/data' : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'local_db.json');

interface LocalData {
  quizzes: any[];
  categories: any[];
  users: any[];
  reports?: any[];
  settings: { [key: string]: any };
}

// User-defined categories only - no default categories
function loadLocalData(): LocalData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!parsed.reports) parsed.reports = [];
      if (!parsed.categories) parsed.categories = [];
      parsed.categories = parsed.categories.filter((c: any) => 
        !c.id?.startsWith('cat_gk') && !c.id?.startsWith('sub_gk_') && 
        !c.id?.startsWith('cat_sci') && !c.id?.startsWith('sub_sci_') && 
        !c.id?.startsWith('cat_apt') && !c.id?.startsWith('sub_apt_') && 
        !c.id?.startsWith('cat_exam') && !c.id?.startsWith('sub_exam_') &&
        !c.id?.startsWith('cat_178922515')
      );
      return parsed;
    }
  } catch (e) {
    console.warn('Failed to read local DB file, using in-memory defaults:', e);
  }
  return {
    quizzes: [],
    categories: [],
    users: [],
    reports: [],
    settings: {
      quiz_config: {
        positiveMarks: 1,
        negativeMarks: 0.25,
        timePerQuestion: 0
      }
    }
  };
}

let localStore: LocalData = loadLocalData();

function saveLocalData() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(localStore, null, 2), 'utf-8');
  } catch (e) {
    console.warn('Failed to write local DB file:', e);
  }
}

// --- MONGODB CONNECTION WITH AUTO-FALLBACK ---
const MONGO_CONFIG_FILE = path.join(DATA_DIR, 'mongodb_config.json');

function sanitizeMongoUri(rawUri?: string | null): string {
  if (!rawUri) return '';
  let uri = rawUri.trim();
  uri = uri.replace(/^["']|["']$/g, '');
  // Automatically strip angle brackets around password (e.g. :<password>@ -> :password@)
  uri = uri.replace(/:<([^>@]+)>@/, ':$1@');
  return uri;
}

function getActiveMongoUri(): string {
  const envUris = [
    process.env.MONGODB_URI,
    process.env.MONGO_URI,
    process.env.MONGODB_URL,
    process.env.DATABASE_URL,
    'mongodb+srv://delimi4871_db_user:e6ePNScfys1E09sB@cluster0.0zaowgt.mongodb.net/?appName=Cluster0'
  ];
  for (const raw of envUris) {
    const uri = sanitizeMongoUri(raw);
    if (uri && (uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://'))) {
      return uri;
    }
  }
  return '';
}

let activeMongoUri = getActiveMongoUri();
let client: MongoClient | null = null;
let db: any = null;
let lastMongoError: string | null = null;
const failedAuthUris = new Set<string>();
let mongoClientPromise: Promise<any> | null = null;

function cleanForMongo(obj: any) {
  if (!obj || typeof obj !== 'object') return obj;
  const { _id, ...rest } = obj;
  return rest;
}

async function connectToMongoDB(customUri?: string, forceRetry = false) {
  const sanitizedCustom = customUri ? sanitizeMongoUri(customUri) : '';
  const uriToUse = sanitizedCustom || activeMongoUri || getActiveMongoUri();
  if (!uriToUse || (!uriToUse.startsWith('mongodb://') && !uriToUse.startsWith('mongodb+srv://'))) {
    return null;
  }

  // If already connected with the same URI, return existing database
  if (db && !customUri && !forceRetry) return db;

  // If this URI already failed auth and forceRetry is false, skip repeated failed connections
  if (!forceRetry && !customUri && failedAuthUris.has(uriToUse)) {
    return null;
  }

  // Use connection promise caching to prevent race conditions during concurrent requests
  if (mongoClientPromise && !customUri && !forceRetry) {
    try {
      await mongoClientPromise;
      return db;
    } catch (err) {
      return null;
    }
  }

  const performConnect = async () => {
    if (client) {
      try { await client.close(); } catch (_) {}
      client = null;
      db = null;
    }

    const newClient = new MongoClient(uriToUse, {
      serverSelectionTimeoutMS: 3000,
      connectTimeoutMS: 3000,
    });
    await newClient.connect();
    client = newClient;
    db = client.db('quizflash');
    activeMongoUri = uriToUse;
    lastMongoError = null;
    failedAuthUris.delete(uriToUse);

    console.log('[Storage] Connected successfully to MongoDB database (quizflash).');
    return db;
  };

  if (!customUri && !forceRetry) {
    mongoClientPromise = performConnect();
    try {
      await mongoClientPromise;
      return db;
    } catch (err: any) {
      mongoClientPromise = null; // Reset promise so we can retry on next request
      const errMsg = err.message || String(err);
      if (errMsg.includes('auth') || errMsg.includes('Authentication') || errMsg.includes('bad auth')) {
        lastMongoError = 'MongoDB Atlas Authentication Failed. Please check Database Access in your MongoDB Atlas dashboard.';
        failedAuthUris.add(uriToUse);
      } else {
        lastMongoError = errMsg;
      }

      if (client) {
        try { await client.close(); } catch (_) {}
        client = null;
      }
      db = null;

      if (!failedAuthUris.has(uriToUse)) {
        console.log('[Storage] MongoDB connection notice: Continuing on local storage cache:', errMsg);
      }
      return null;
    }
  } else {
    // For custom or forced reconnections, bypass caching
    try {
      const database = await performConnect();
      return database;
    } catch (err: any) {
      const errMsg = err.message || String(err);
      lastMongoError = errMsg;
      db = null;
      return null;
    }
  }
}

// Health check endpoint
app.get('/api/health', async (req, res) => {
  res.json({
    status: 'ok',
    storageMode: db ? 'mongodb' : 'local_file_cache',
    dbConnected: !!db,
    mongoError: lastMongoError
  });
});

// MongoDB Status endpoint
app.get('/api/mongodb/status', async (req, res) => {
  const force = req.query.retry === 'true';
  if (force) {
    failedAuthUris.clear();
  }
  try {
    const database = await connectToMongoDB(undefined, force);
    if (database) {
      const [quizCount, catCount, userCount, fileCount] = await Promise.all([
        database.collection('quizzes').countDocuments().catch(() => 0),
        database.collection('categories').countDocuments().catch(() => 0),
        database.collection('users').countDocuments().catch(() => 0),
        database.collection('quiz_files').countDocuments().catch(() => 0),
      ]);

      return res.json({
        connected: true,
        databaseName: 'quizflash',
        uriMasked: '',
        storageType: 'MongoDB Cloud Atlas Database',
        error: null,
        counts: {
          quizzes: quizCount,
          categories: catCount,
          users: userCount,
          uploadedFiles: fileCount
        }
      });
    }
  } catch (err) {}

  res.json({
    connected: false,
    databaseName: 'Local Storage & Memory Cache',
    uriMasked: '',
    storageType: 'Local File Persistence',
    error: lastMongoError,
    counts: {
      quizzes: localStore.quizzes.length,
      categories: localStore.categories.length,
      users: localStore.users.length,
      uploadedFiles: 0
    }
  });
});

// MongoDB Retry / Reconnect endpoint
app.post('/api/mongodb/retry', async (req, res) => {
  failedAuthUris.clear();
  activeMongoUri = getActiveMongoUri();
  const database = await connectToMongoDB(undefined, true);
  if (database) {
    return res.json({
      success: true,
      message: 'Successfully reconnected to MongoDB Atlas!',
      databaseName: 'quizflash'
    });
  }
  return res.status(400).json({
    error: lastMongoError || 'Authentication failed. Please check MongoDB Atlas Database Access credentials.'
  });
});

// MongoDB Connect / Save URI endpoint (Disabled UI connection inputs)
app.post('/api/mongodb/connect', async (req, res) => {
  res.status(403).json({ error: 'Manual MongoDB connection configuration is disabled. Please configure MONGODB_URI directly in environment secrets.' });
});

// MongoDB Disconnect endpoint (Disabled UI disconnect inputs)
app.post('/api/mongodb/disconnect', async (req, res) => {
  res.status(403).json({ error: 'Disconnect operation is disabled. MongoDB is connected automatically via secure environment secrets.' });
});

// MongoDB Sync All endpoint
app.post('/api/mongodb/sync', async (req, res) => {
  const { quizzes, categories, users } = req.body;
  const targetQuizzes = Array.isArray(quizzes) && quizzes.length > 0 ? quizzes : localStore.quizzes;
  const targetCategories = Array.isArray(categories) && categories.length > 0 ? categories : localStore.categories;
  const targetUsers = Array.isArray(users) && users.length > 0 ? users : localStore.users;

  let syncedQuizCount = 0;
  try {
    const database = await connectToMongoDB();
    if (database) {
      for (const q of targetQuizzes) {
        if (q && q.id) {
          await database.collection('quizzes').updateOne({ id: q.id }, { $set: { ...cleanForMongo(q), updatedAt: Date.now() } }, { upsert: true });
          syncedQuizCount++;
        }
      }

      for (const c of targetCategories) {
        if (c && c.id) {
          await database.collection('categories').updateOne({ id: c.id }, { $set: cleanForMongo(c) }, { upsert: true });
        }
      }

      for (const u of targetUsers) {
        if (u && u.id) {
          await database.collection('users').updateOne({ id: u.id }, { $set: cleanForMongo(u) }, { upsert: true });
        }
      }
    }
  } catch (err: any) {
    console.warn('MongoDB sync error:', err);
  }

  // Always update local store
  if (Array.isArray(quizzes) && quizzes.length > 0) localStore.quizzes = quizzes;
  if (Array.isArray(categories) && categories.length > 0) localStore.categories = categories;
  if (Array.isArray(users) && users.length > 0) localStore.users = users;
  saveLocalData();

  res.json({
    success: true,
    storageMode: db ? 'mongodb' : 'local_file_cache',
    syncedQuizzes: syncedQuizCount,
    totalQuizzes: localStore.quizzes.length
  });
});

// File Upload & MongoDB Storage Endpoint
app.post('/api/upload', async (req, res) => {
  try {
    const { fileName, fileType, rawContent, quizData, categoryId, subCategoryId } = req.body;
    const fileId = new ObjectId().toString();
    const timestamp = Date.now();

    const fileDoc = {
      id: fileId,
      fileName: fileName || 'Uploaded File',
      fileType: fileType || 'application/json',
      uploadedAt: timestamp,
      rawContentSnippet: typeof rawContent === 'string' ? rawContent.slice(0, 5000) : '',
      categoryId: categoryId || null,
      subCategoryId: subCategoryId || null
    };

    let savedQuizDoc: any = null;
    if (quizData && Array.isArray(quizData.questions)) {
      const titleNorm = (quizData.title || '').toString().trim().toLowerCase();
      const existingMatch = localStore.quizzes.find(q => {
        if (quizData.id && q.id === quizData.id) return true;
        if (titleNorm && (q.title || '').toString().trim().toLowerCase() === titleNorm) return true;
        return false;
      });

      const quizId = quizData.id || (existingMatch ? existingMatch.id : new ObjectId().toString());
      savedQuizDoc = {
        ...(existingMatch || {}),
        ...quizData,
        id: quizId,
        sourceFileId: fileId,
        sourceFileName: fileName,
        createdAt: existingMatch?.createdAt || quizData.createdAt || timestamp,
        updatedAt: timestamp
      };

      // Update local store
      const existingIdx = localStore.quizzes.findIndex(q => q.id === quizId);
      if (existingIdx >= 0) {
        localStore.quizzes[existingIdx] = savedQuizDoc;
      } else {
        localStore.quizzes.unshift(savedQuizDoc);
      }
      const { unique } = deduplicateQuizzes(localStore.quizzes);
      localStore.quizzes = unique;
      saveLocalData();
    }

    // Persist to MongoDB
    try {
      const database = await connectToMongoDB();
      if (database) {
        await database.collection('quiz_files').insertOne(fileDoc);
        if (savedQuizDoc) {
          await database.collection('quizzes').updateOne(
            { id: savedQuizDoc.id },
            { $set: cleanForMongo(savedQuizDoc) },
            { upsert: true }
          );
        }
      }
    } catch (dbErr) {
      console.warn('MongoDB file storage delayed:', dbErr);
    }

    res.json({
      success: true,
      file: fileDoc,
      quiz: savedQuizDoc,
      storage: db ? 'mongodb' : 'local_cache'
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'File upload processing failed' });
  }
});

// --- QUIZZES API ---
function deduplicateQuizzes(quizzes: any[]): { unique: any[]; duplicateIds: string[] } {
  const seenIds = new Set<string>();
  const seenFingerprints = new Set<string>();
  const unique: any[] = [];
  const duplicateIds: string[] = [];

  for (const q of quizzes) {
    if (!q) continue;
    const id = (q.id || (q._id ? q._id.toString() : '')).toString().trim();
    if (!id) continue;

    // Check by ID
    if (seenIds.has(id)) {
      duplicateIds.push(id);
      continue;
    }

    // Content fingerprint based on title and questions length + first question
    const titleNorm = (q.title || '').toString().trim().toLowerCase();
    const qCount = Array.isArray(q.questions) ? q.questions.length : 0;
    const firstQText = (Array.isArray(q.questions) && q.questions[0]?.question)
      ? q.questions[0].question.toString().trim().toLowerCase().slice(0, 50)
      : '';
    const fingerprint = `${titleNorm}___${qCount}___${firstQText}`;

    if (fingerprint && fingerprint !== '___0___' && seenFingerprints.has(fingerprint)) {
      duplicateIds.push(id);
      continue; // Skip duplicate quiz with same content
    }

    seenIds.add(id);
    if (fingerprint && fingerprint !== '___0___') {
      seenFingerprints.add(fingerprint);
    }

    unique.push({
      ...q,
      id
    });
  }

  return { unique, duplicateIds };
}

app.get('/api/quizzes', async (req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      const quizzes = await database.collection('quizzes').find({}).sort({ order: 1, createdAt: -1 }).toArray();
      const formatted = quizzes.map((q: any) => ({
        ...q,
        id: q.id || q._id.toString(),
        _id: q._id.toString()
      }));

      const { unique, duplicateIds } = deduplicateQuizzes(formatted);

      // Clean up duplicates from MongoDB in background
      if (duplicateIds.length > 0) {
        database.collection('quizzes').deleteMany({
          id: { $in: duplicateIds }
        }).catch(e => console.warn('Could not remove duplicate quizzes from Mongo:', e));
      }

      // Keep local store in sync
      localStore.quizzes = unique;
      saveLocalData();
      return res.json(unique);
    }
  } catch (err) {
    console.warn('Mongo fetch quizzes error, falling back to local:', err);
  }

  // Fallback to local store with deduplication
  const { unique } = deduplicateQuizzes(localStore.quizzes);
  localStore.quizzes = unique;
  saveLocalData();
  res.json(localStore.quizzes);
});

app.post('/api/quizzes', async (req, res) => {
  const quiz = req.body;
  const titleNorm = (quiz.title || '').toString().trim().toLowerCase();
  const qCount = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
  const firstQText = (Array.isArray(quiz.questions) && quiz.questions[0]?.question)
    ? quiz.questions[0].question.toString().trim().toLowerCase().slice(0, 50)
    : '';

  // Check if an existing quiz has identical id OR identical content (to avoid double adding)
  let existing = localStore.quizzes.find(q => {
    if (quiz.id && q.id === quiz.id) return true;
    if (titleNorm && qCount > 0) {
      const otherTitleNorm = (q.title || '').toString().trim().toLowerCase();
      const otherQCount = Array.isArray(q.questions) ? q.questions.length : 0;
      const otherFirstQ = (Array.isArray(q.questions) && q.questions[0]?.question)
        ? q.questions[0].question.toString().trim().toLowerCase().slice(0, 50)
        : '';
      return otherTitleNorm === titleNorm && otherQCount === qCount && otherFirstQ === firstQText;
    }
    return false;
  });

  const quizId = quiz.id || (existing ? existing.id : new ObjectId().toString());
  const docToSave = {
    ...(existing || {}),
    ...quiz,
    id: quizId,
    createdAt: existing?.createdAt || quiz.createdAt || Date.now(),
    updatedAt: Date.now()
  };

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database.collection('quizzes').updateOne(
        { id: quizId },
        { $set: cleanForMongo(docToSave) },
        { upsert: true }
      );
    }
  } catch (err) {
    console.warn('Mongo save quiz error:', err);
  }

  // Always update local store without duplicates
  const existingIdx = localStore.quizzes.findIndex(q => q.id === quizId);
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

// Bulk move quizzes to folder / subfolder
app.post('/api/quizzes/bulk-move', async (req, res) => {
  const { quizIds, categoryId, subCategoryId } = req.body;
  if (!Array.isArray(quizIds) || quizIds.length === 0) {
    return res.status(400).json({ error: 'No quizIds provided' });
  }

  // Update local store
  for (const id of quizIds) {
    const idx = localStore.quizzes.findIndex(q => q.id === id);
    if (idx >= 0) {
      localStore.quizzes[idx].categoryId = categoryId || null;
      localStore.quizzes[idx].subCategoryId = subCategoryId || null;
      localStore.quizzes[idx].updatedAt = Date.now();
    }
  }
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database.collection('quizzes').updateMany(
        { id: { $in: quizIds } },
        { $set: { categoryId: categoryId || null, subCategoryId: subCategoryId || null, updatedAt: Date.now() } }
      );
    }
  } catch (err) {
    console.warn('Mongo bulk move delayed:', err);
  }

  res.json({ success: true, count: quizIds.length });
});

// Reorder quizzes positions
app.post('/api/quizzes/reorder', async (req, res) => {
  const { orderedQuizIds } = req.body;
  if (!Array.isArray(orderedQuizIds) || orderedQuizIds.length === 0) {
    return res.status(400).json({ error: 'No orderedQuizIds provided' });
  }

  const quizMap = new Map(localStore.quizzes.map(q => [q.id, q]));
  const reordered: any[] = [];
  const assigned = new Set<string>();

  orderedQuizIds.forEach((id, index) => {
    const q = quizMap.get(id);
    if (q) {
      q.order = index;
      reordered.push(q);
      assigned.add(id);
    }
  });

  // Append any quizzes not in the list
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
      const ops = orderedQuizIds.map((id, index) => ({
        updateOne: {
          filter: { id },
          update: { $set: { order: index, updatedAt: Date.now() } }
        }
      }));
      if (ops.length > 0) {
        await database.collection('quizzes').bulkWrite(ops);
      }
    }
  } catch (err) {
    console.warn('Mongo reorder delayed:', err);
  }

  res.json({ success: true, count: orderedQuizIds.length });
});

app.put('/api/quizzes/:id', async (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  delete updates._id;

  const existingIdx = localStore.quizzes.findIndex(q => q.id === id);
  if (existingIdx >= 0) {
    localStore.quizzes[existingIdx] = {
      ...localStore.quizzes[existingIdx],
      ...updates,
      updatedAt: Date.now()
    };
    saveLocalData();
  }

  try {
    const database = await connectToMongoDB();
    if (database) {
      let filter: any = { id };
      if (ObjectId.isValid(id)) {
        filter = { $or: [{ id }, { _id: new ObjectId(id) }] };
      }
      await database.collection('quizzes').updateOne(filter, { $set: { ...updates, updatedAt: Date.now() } });
    }
  } catch (err) {
    console.warn('Mongo quiz update delayed:', err);
  }

  res.json({ success: true });
});

app.delete('/api/quizzes/:id', async (req, res) => {
  const { id } = req.params;

  localStore.quizzes = localStore.quizzes.filter(q => q.id !== id);
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      let filter: any = { id };
      if (/^[0-9a-fA-F]{24}$/.test(id)) {
        filter = { $or: [{ id }, { _id: new ObjectId(id) }] };
      }
      await database.collection('quizzes').deleteOne(filter);
    }
  } catch (err) {
    console.warn('Mongo quiz delete delayed:', err);
  }

  res.json({ success: true });
});

// Bulk delete quizzes
app.post('/api/quizzes/bulk-delete', async (req, res) => {
  const { quizIds } = req.body;
  if (!Array.isArray(quizIds) || quizIds.length === 0) {
    return res.status(400).json({ error: 'No quizIds provided' });
  }

  localStore.quizzes = localStore.quizzes.filter(q => !quizIds.includes(q.id));
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      const objectIds = quizIds.filter(id => /^[0-9a-fA-F]{24}$/.test(id)).map(id => new ObjectId(id));
      const deleteFilter: any = {
        $or: [
          { id: { $in: quizIds } }
        ]
      };
      if (objectIds.length > 0) {
        deleteFilter.$or.push({ _id: { $in: objectIds } });
      }
      await database.collection('quizzes').deleteMany(deleteFilter);
    }
  } catch (err) {
    console.warn('Mongo bulk delete error:', err);
  }

  res.json({ success: true, count: quizIds.length });
});

// --- REPORTS API ---
app.get('/api/reports', async (req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      const reports = await database.collection('reports').find({}).sort({ timestamp: -1 }).toArray();
      const formatted = reports.map((r: any) => ({
        ...r,
        id: r.id || r._id.toString(),
        _id: r._id.toString()
      }));
      localStore.reports = formatted;
      saveLocalData();
      return res.json(formatted);
    }
  } catch (err) {
    console.warn('Mongo fetch reports error, falling back to local:', err);
  }
  res.json(localStore.reports || []);
});

app.post('/api/reports', async (req, res) => {
  const report = req.body;
  const reportId = report.id || new ObjectId().toString();
  const docToSave = {
    ...report,
    id: reportId,
    timestamp: report.timestamp || Date.now(),
    status: report.status || 'pending'
  };

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database.collection('reports').updateOne(
        { id: reportId },
        { $set: cleanForMongo(docToSave) },
        { upsert: true }
      );
    }
  } catch (err) {
    console.warn('Mongo save report error:', err);
  }

  if (!localStore.reports) localStore.reports = [];
  const existingIdx = localStore.reports.findIndex(r => r.id === reportId);
  if (existingIdx >= 0) {
    localStore.reports[existingIdx] = docToSave;
  } else {
    localStore.reports.unshift(docToSave);
  }
  saveLocalData();

  res.json(docToSave);
});

app.delete('/api/reports/:id', async (req, res) => {
  const { id } = req.params;
  if (localStore.reports) {
    localStore.reports = localStore.reports.filter(r => r.id !== id);
    saveLocalData();
  }

  try {
    const database = await connectToMongoDB();
    if (database) {
      let filter: any = { id };
      if (ObjectId.isValid(id)) {
        filter = { $or: [{ id }, { _id: new ObjectId(id) }] };
      }
      await database.collection('reports').deleteOne(filter);
    }
  } catch (err) {
    console.warn('Mongo report delete delayed:', err);
  }

  res.json({ success: true });
});

// --- CATEGORIES API ---
app.get('/api/categories', async (req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      // Remove any legacy dummy seeded categories from MongoDB
      await database.collection('categories').deleteMany({
        $or: [
          { id: { $in: ['cat_gk', 'cat_science', 'cat_aptitude', 'cat_exams'] } },
          { id: { $regex: '^(sub_gk_|sub_sci_|sub_apt_|sub_exam_|cat_178922515)' } }
        ]
      }).catch(() => {});

      const categories = await database.collection('categories').find({}).toArray();
      const formatted = categories.map((c: any) => ({
        ...c,
        id: c.id || c._id.toString(),
        _id: c._id.toString()
      })).filter((c: any) => 
        !c.id?.startsWith('cat_gk') && !c.id?.startsWith('sub_gk_') && 
        !c.id?.startsWith('cat_sci') && !c.id?.startsWith('sub_sci_') && 
        !c.id?.startsWith('cat_apt') && !c.id?.startsWith('sub_apt_') && 
        !c.id?.startsWith('cat_exam') && !c.id?.startsWith('sub_exam_') &&
        !c.id?.startsWith('cat_178922515')
      );
      localStore.categories = formatted;
      saveLocalData();
      return res.json(formatted);
    }
  } catch (err) {
    console.warn('Mongo fetch categories fallback to local:', err);
  }

  const userCats = (localStore.categories || []).filter((c: any) => 
    !c.id?.startsWith('cat_gk') && !c.id?.startsWith('sub_gk_') && 
    !c.id?.startsWith('cat_sci') && !c.id?.startsWith('sub_sci_') && 
    !c.id?.startsWith('cat_apt') && !c.id?.startsWith('sub_apt_') && 
    !c.id?.startsWith('cat_exam') && !c.id?.startsWith('sub_exam_') &&
    !c.id?.startsWith('cat_178922515')
  );
  localStore.categories = userCats;
  saveLocalData();
  res.json(userCats);
});

app.post('/api/categories', async (req, res) => {
  const category = req.body;
  const catId = category.id || new ObjectId().toString();
  const docToSave = {
    ...category,
    id: catId,
    createdAt: category.createdAt || Date.now()
  };

  const existingIdx = localStore.categories.findIndex(c => c.id === catId);
  if (existingIdx >= 0) {
    localStore.categories[existingIdx] = docToSave;
  } else {
    localStore.categories.push(docToSave);
  }
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database.collection('categories').updateOne(
        { id: catId },
        { $set: cleanForMongo(docToSave) },
        { upsert: true }
      );
    }
  } catch (err) {
    console.warn('Mongo category save delayed:', err);
  }

  res.json(docToSave);
});

app.put('/api/categories/:id', async (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  delete updates._id;

  const existingIdx = localStore.categories.findIndex(c => c.id === id);
  if (existingIdx >= 0) {
    localStore.categories[existingIdx] = {
      ...localStore.categories[existingIdx],
      ...updates
    };
    saveLocalData();
  }

  try {
    const database = await connectToMongoDB();
    if (database) {
      let filter: any = { id };
      if (/^[0-9a-fA-F]{24}$/.test(id)) {
        filter = { $or: [{ id }, { _id: new ObjectId(id) }] };
      }
      await database.collection('categories').updateOne(filter, { $set: updates });
    }
  } catch (err) {
    console.warn('Mongo category update delayed:', err);
  }

  res.json({ success: true });
});

app.delete('/api/categories/:id', async (req, res) => {
  const { id } = req.params;

  // Recursively find all descendant sub-categories belonging to this parent folder
  const getAllDescendants = (parentId: string): string[] => {
    const children = localStore.categories.filter(c => c.parentId === parentId).map(c => c.id);
    let descendants = [...children];
    for (const childId of children) {
      descendants = descendants.concat(getAllDescendants(childId));
    }
    return descendants;
  };

  const allFolderIds = Array.from(new Set([id, ...getAllDescendants(id)]));

  localStore.categories = localStore.categories.filter(c => !allFolderIds.includes(c.id));
  localStore.quizzes = localStore.quizzes.filter(q => 
    (!q.categoryId || !allFolderIds.includes(q.categoryId)) &&
    (!q.subCategoryId || !allFolderIds.includes(q.subCategoryId))
  );
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      const orConditions: any[] = [
        { id: { $in: allFolderIds } }, 
        { parentId: { $in: allFolderIds } }
      ];
      if (/^[0-9a-fA-F]{24}$/.test(id)) {
        orConditions.push({ _id: new ObjectId(id) });
      }
      // Delete categories and all subcategories permanently
      await database.collection('categories').deleteMany({ $or: orConditions });

      // Delete all quizzes inside deleted folder or any descendant subfolders
      await database.collection('quizzes').deleteMany({
        $or: [
          { categoryId: { $in: allFolderIds } },
          { subCategoryId: { $in: allFolderIds } }
        ]
      });
    }
  } catch (err) {
    console.warn('Mongo category delete error:', err);
  }

  res.json({ success: true, deletedFolderIds: allFolderIds });
});

// --- USERS & LEADERBOARD API ---
app.get('/api/users', async (req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      const users = await database.collection('users').find({}).sort({ totalPoints: -1 }).limit(100).toArray();
      const formatted = users.map((u: any) => ({
        ...u,
        id: u.id || u._id.toString(),
        _id: u._id.toString()
      }));
      localStore.users = formatted;
      saveLocalData();
      return res.json(formatted);
    }
  } catch (err) {
    console.warn('Mongo fetch users fallback:', err);
  }

  // Sort descending by totalPoints
  const sorted = [...localStore.users].sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
  res.json(sorted);
});

app.post('/api/users/sync', async (req, res) => {
  const { id, email, name, pointsEarned, questionsAttempted, correctAnswers, totalTimeSpent, role } = req.body;
  if (!id) return res.status(400).json({ error: 'User ID required' });

  const existingIdx = localStore.users.findIndex(u => u.id === id);
  let updatedUser: any;

  if (existingIdx >= 0) {
    const existing = localStore.users[existingIdx];
    updatedUser = {
      ...existing,
      name: name || existing.name,
      email: email || existing.email,
      role: role || existing.role || 'user',
      lastActive: Date.now(),
      totalPoints: (existing.totalPoints || 0) + (pointsEarned || 0),
      questionsAttempted: (existing.questionsAttempted || 0) + (questionsAttempted || 0),
      correctAnswers: (existing.correctAnswers || 0) + (correctAnswers || 0),
      totalTimeSpent: (existing.totalTimeSpent || 0) + (totalTimeSpent || 0)
    };
    localStore.users[existingIdx] = updatedUser;
  } else {
    updatedUser = {
      id,
      name: name || email?.split('@')[0] || 'User',
      email: email || '',
      totalPoints: pointsEarned || 0,
      questionsAttempted: questionsAttempted || 0,
      correctAnswers: correctAnswers || 0,
      totalTimeSpent: totalTimeSpent || 0,
      role: role || 'user',
      createdAt: Date.now(),
      lastActive: Date.now()
    };
    localStore.users.push(updatedUser);
  }
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database.collection('users').updateOne(
        { id },
        {
          $set: {
            name: updatedUser.name,
            email: updatedUser.email,
            role: updatedUser.role,
            lastActive: Date.now()
          },
          $inc: {
            totalPoints: pointsEarned || 0,
            questionsAttempted: questionsAttempted || 0,
            correctAnswers: correctAnswers || 0,
            totalTimeSpent: totalTimeSpent || 0
          }
        },
        { upsert: true }
      );
    }
  } catch (err) {
    console.warn('Mongo user sync delayed:', err);
  }

  res.json(updatedUser);
});

app.put('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  delete updates._id;

  const existingIdx = localStore.users.findIndex(u => u.id === id);
  if (existingIdx >= 0) {
    localStore.users[existingIdx] = {
      ...localStore.users[existingIdx],
      ...updates
    };
    saveLocalData();
  }

  try {
    const database = await connectToMongoDB();
    if (database) {
      let filter: any = { id };
      if (ObjectId.isValid(id)) {
        filter = { $or: [{ id }, { _id: new ObjectId(id) }] };
      }
      await database.collection('users').updateOne(filter, { $set: updates });
    }
  } catch (err) {
    console.warn('Mongo user update delayed:', err);
  }

  res.json({ success: true });
});

app.delete('/api/users/:id', async (req, res) => {
  const { id } = req.params;

  localStore.users = localStore.users.filter(u => u.id !== id);
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      let filter: any = { id };
      if (ObjectId.isValid(id)) {
        filter = { $or: [{ id }, { _id: new ObjectId(id) }] };
      }
      await database.collection('users').deleteOne(filter);
    }
  } catch (err) {
    console.warn('Mongo user delete delayed:', err);
  }

  res.json({ success: true });
});

// --- SETTINGS / QUIZ CONFIG API ---
app.get('/api/settings/quiz_config', async (req, res) => {
  try {
    const database = await connectToMongoDB();
    if (database) {
      const config = await database.collection('settings').findOne({ key: 'quiz_config' });
      if (config) {
        localStore.settings.quiz_config = config;
        saveLocalData();
        return res.json(config);
      }
    }
  } catch (err) {
    console.warn('Mongo settings fetch fallback:', err);
  }

  res.json(localStore.settings.quiz_config || {
    positiveMarks: 1,
    negativeMarks: 0.25,
    timePerQuestion: 0
  });
});

app.post('/api/settings/quiz_config', async (req, res) => {
  const configData = req.body;
  const toSave = {
    key: 'quiz_config',
    positiveMarks: Number(configData.positiveMarks ?? 1),
    negativeMarks: Number(configData.negativeMarks ?? 0.25),
    timePerQuestion: Number(configData.timePerQuestion ?? 0),
    updatedAt: Date.now()
  };

  localStore.settings.quiz_config = toSave;
  saveLocalData();

  try {
    const database = await connectToMongoDB();
    if (database) {
      await database.collection('settings').updateOne(
        { key: 'quiz_config' },
        { $set: cleanForMongo(toSave) },
        { upsert: true }
      );
    }
  } catch (err) {
    console.warn('Mongo settings save delayed:', err);
  }

  res.json({ success: true });
});

// Helper to extract custom keys from request
function extractCustomKeys(req: express.Request): string[] | undefined {
  const headerKey = req.headers['x-gemini-api-key'];
  const bodyKeys = req.body?.customKeys;
  const list: string[] = [];
  if (typeof headerKey === 'string') {
    list.push(...headerKey.split(',').map(s => s.trim()).filter(Boolean));
  } else if (Array.isArray(headerKey)) {
    list.push(...headerKey.map(s => s.trim()).filter(Boolean));
  }
  if (Array.isArray(bodyKeys)) {
    list.push(...bodyKeys.map(s => String(s).trim()).filter(Boolean));
  }
  return list.length > 0 ? list : undefined;
}

// --- AI SERVICES API ROUTES ---
app.post('/api/ai/explain', async (req, res) => {
  try {
    const { question, userSelectedOption, language } = req.body;
    if (!question) {
      return res.status(400).json({ error: 'Question data is required' });
    }
    const customKeys = extractCustomKeys(req);
    const explanation = await generateServerDeepExplanation(
      question,
      userSelectedOption,
      language || 'Hindi & English',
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
    const { questions, language } = req.body;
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
    const { prompt, history = [], count = 6, language = 'English', difficulty = 'medium' } = req.body;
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
    res.status(500).json({ error: err.message || 'Failed to generate batch questions' });
  }
});

app.post('/api/ai/generate-single', async (req, res) => {
  try {
    const { prompt, history = [], language = 'English', difficulty = 'medium' } = req.body;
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
    const { text, totalCount = 10, language = 'English', difficulty = 'medium' } = req.body;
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
    res.status(500).json({ error: err.message || 'Failed to generate quiz from text' });
  }
});

app.post('/api/ai/generate-from-prompt', async (req, res) => {
  try {
    const { prompt, count = 6, language = 'English', difficulty = 'medium' } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }
    const customKeys = extractCustomKeys(req);
    const quiz = await generateServerQuizFromPrompt(
      prompt,
      Number(count) || 6,
      language,
      difficulty,
      customKeys
    );
    res.json({ quiz });
  } catch (err: any) {
    console.error('[AI Route /api/ai/generate-from-prompt error]:', err);
    res.status(500).json({ error: err.message || 'Failed to generate quiz' });
  }
});

app.post('/api/ai/translate-question', async (req, res) => {
  try {
    const { question, targetLang = 'Hindi' } = req.body;
    if (!question) {
      return res.status(400).json({ error: 'Question data is required' });
    }
    const customKeys = extractCustomKeys(req);
    const translatedQuestion = await translateServerQuestion(question, targetLang, customKeys);
    res.json({ question: translatedQuestion });
  } catch (err: any) {
    console.error('[AI Route /api/ai/translate-question error]:', err);
    res.status(500).json({ error: err.message || 'Failed to translate question' });
  }
});

app.post('/api/ai/translate-quiz', async (req, res) => {
  try {
    const { questions, targetLang = 'Hindi' } = req.body;
    if (!questions || !Array.isArray(questions)) {
      return res.status(400).json({ error: 'Questions array is required' });
    }
    const customKeys = extractCustomKeys(req);
    const translatedQuestions = await translateServerQuizQuestions(questions, targetLang, customKeys);
    res.json({ questions: translatedQuestions });
  } catch (err: any) {
    console.error('[AI Route /api/ai/translate-quiz error]:', err);
    res.status(500).json({ error: err.message || 'Failed to translate quiz' });
  }
});

// --- STATIC & VITE MIDDLEWARE SETUP ---
const distPath = path.join(process.cwd(), 'dist');

if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
  app.use(express.static(distPath));
  app.get('/*splat', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

async function startServer() {
  connectToMongoDB().catch(() => {});

  if (process.env.NODE_ENV !== 'production' && process.env.VERCEL !== '1') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    
    app.get('/*splat', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        const rawHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');
        const html = await vite.transformIndexHtml(url, rawHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Quiz Flash server running on port ${PORT}`);
  });
}

if (process.env.VERCEL !== '1') {
  startServer();
}

export default app;
