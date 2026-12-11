import path from 'path';
import fs from 'fs';
import { MongoClient, Db, ObjectId } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config();

// --- LOCAL DATA PERSISTENCE FALLBACK ---
export const DATA_DIR =
  process.env.VERCEL === '1'
    ? '/tmp/data'
    : path.join(process.cwd(), 'data');
export const DB_FILE = path.join(DATA_DIR, 'local_db.json');

export interface LocalData {
  quizzes: any[];
  categories: any[];
  users: any[];
  reports?: any[];
  notifications?: any[];
  deletedQuizIds?: string[];
  deletedFolderIds?: string[];
  settings: { [key: string]: any };
}

export function isLegacySeededCategory(id?: string): boolean {
  if (!id || typeof id !== 'string') return false;
  return (
    id.startsWith('cat_gk') ||
    id.startsWith('sub_gk_') ||
    id.startsWith('cat_sci') ||
    id.startsWith('sub_sci_') ||
    id.startsWith('cat_apt') ||
    id.startsWith('sub_apt_') ||
    id.startsWith('cat_exam') ||
    id.startsWith('sub_exam_') ||
    id.startsWith('cat_178922515')
  );
}

export function loadLocalData(): LocalData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!parsed.reports) parsed.reports = [];
      if (!parsed.notifications) parsed.notifications = [];
      if (!parsed.categories) parsed.categories = [];
      if (!parsed.deletedQuizIds) parsed.deletedQuizIds = [];
      if (!parsed.deletedFolderIds) parsed.deletedFolderIds = [];
      parsed.categories = parsed.categories.filter(
        (c: any) =>
          !parsed.deletedFolderIds.includes(c.id) &&
          !isLegacySeededCategory(c.id)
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
    notifications: [],
    deletedQuizIds: [],
    deletedFolderIds: [],
    settings: {
      quiz_config: {
        positiveMarks: 1,
        negativeMarks: 0.25,
        timePerQuestion: 0,
      },
    },
  };
}

export const localStore: LocalData = loadLocalData();

export function saveLocalData() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(localStore, null, 2), 'utf-8');
  } catch (e) {
    console.warn('Failed to write local DB file:', e);
  }
}

// --- SECURITY & SANITIZATION HELPERS ---
export function asString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val : null;
}

export function isValidObjectId(id: unknown): id is string {
  return typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id);
}

export function toObjectId(id: string): ObjectId {
  return new ObjectId(id);
}

export function cleanForMongo(obj: any): Record<string, any> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === '_id' || k.startsWith('$')) continue;
    clean[k] = v;
  }
  return clean;
}

export function sanitizeMongoUpdates(obj: any): Record<string, any> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === '_id' || k.startsWith('$') || k.includes('.')) continue;
    clean[k] = v;
  }
  return clean;
}

// --- MONGODB CONNECTION WITH SERVERLESS GLOBAL CACHING ---
interface MongoGlobalCache {
  client: MongoClient | null;
  db: Db | null;
  promise: Promise<Db | null> | null;
  activeUri: string;
  lastError: string | null;
  lastFailureAt: number;
}

const globalForMongo = globalThis as typeof globalThis & {
  __quizFlashMongo?: MongoGlobalCache;
};

const mongoCache: MongoGlobalCache =
  globalForMongo.__quizFlashMongo ||
  (globalForMongo.__quizFlashMongo = {
    client: null,
    db: null,
    promise: null,
    activeUri: '',
    lastError: null,
    lastFailureAt: 0,
  });

export function sanitizeMongoUri(rawUri?: string | null): string {
  if (!rawUri) return '';
  let uri = rawUri.trim();
  uri = uri.replace(/^["']|["']$/g, '');
  // Automatically strip angle brackets around password (e.g. :<password>@ -> :password@)
  uri = uri.replace(/:<([^>@]+)>@/, ':$1@');
  return uri;
}

export function getActiveMongoUri(): string {
  const envUris = [
    process.env.MONGODB_URI,
    process.env.MONGO_URI,
    process.env.MONGODB_URL,
    process.env.DATABASE_URL,
    process.env.MONGODB_ATLAS_URI,
  ];
  for (const raw of envUris) {
    const uri = sanitizeMongoUri(raw);
    if (
      uri &&
      (uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://'))
    ) {
      return uri;
    }
  }
  return '';
}

export function getMongoDbName(uri?: string): string {
  if (process.env.MONGODB_DB_NAME && process.env.MONGODB_DB_NAME.trim()) {
    return process.env.MONGODB_DB_NAME.trim();
  }
  if (uri) {
    try {
      const withoutQuery = uri.split('?')[0];
      const match = withoutQuery.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^/]+)$/);
      if (match && match[1] && match[1].trim()) {
        return match[1].trim();
      }
    } catch (_) {}
  }
  return 'quizflash';
}

export function getLastMongoError(): string | null {
  return mongoCache.lastError;
}

export function isMongoCurrentlyConnected(): boolean {
  return Boolean(mongoCache.db && mongoCache.client);
}

export async function resetMongoConnection() {
  mongoCache.promise = null;
  mongoCache.db = null;
  if (mongoCache.client) {
    try {
      await mongoCache.client.close();
    } catch (_) {}
    mongoCache.client = null;
  }
}

export async function connectToMongoDB(
  customUri?: string,
  forceRetry = false
): Promise<Db | null> {
  const sanitizedCustom = customUri ? sanitizeMongoUri(customUri) : '';
  const uriToUse = sanitizedCustom || getActiveMongoUri();

  if (
    !uriToUse ||
    (!uriToUse.startsWith('mongodb://') && !uriToUse.startsWith('mongodb+srv://'))
  ) {
    mongoCache.lastError =
      'MONGODB_URI environment variable is not set. Add MONGODB_URI in .env or Vercel Project Settings -> Environment Variables.';
    return null;
  }

  // If URI changed in env, reset old connection
  if (mongoCache.activeUri && mongoCache.activeUri !== uriToUse) {
    await resetMongoConnection();
  }

  // Return cached database if healthy and not forcing retry
  if (mongoCache.db && mongoCache.client && !customUri && !forceRetry) {
    return mongoCache.db;
  }

  // Short cooldown (15s) after failures unless forced retry, to avoid hammering unreachable DB
  const now = Date.now();
  if (
    !forceRetry &&
    !customUri &&
    mongoCache.lastFailureAt > 0 &&
    now - mongoCache.lastFailureAt < 15000
  ) {
    return null;
  }

  // Reuse in-flight connection promise across concurrent serverless requests
  if (mongoCache.promise && !customUri && !forceRetry) {
    return mongoCache.promise;
  }

  const dbName = getMongoDbName(uriToUse);

  const performConnect = async (): Promise<Db | null> => {
    try {
      await resetMongoConnection();

      const newClient = new MongoClient(uriToUse, {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        maxPoolSize: 10,
        minPoolSize: 0,
        retryWrites: true,
        retryReads: true,
      });

      await newClient.connect();
      const database = newClient.db(dbName);
      // Verify connection works right away
      await database.command({ ping: 1 });

      mongoCache.client = newClient;
      mongoCache.db = database;
      mongoCache.activeUri = uriToUse;
      mongoCache.lastError = null;
      mongoCache.lastFailureAt = 0;

      console.log(`[Storage] Connected to MongoDB database (${dbName}).`);
      return database;
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      if (
        errMsg.includes('auth') ||
        errMsg.includes('Authentication') ||
        errMsg.includes('bad auth')
      ) {
        mongoCache.lastError =
          'MongoDB Atlas Authentication Failed. Check username, password, and IP Access List (0.0.0.0/0 for Vercel) in MongoDB Atlas.';
      } else if (
        errMsg.includes('Server selection timed out') ||
        errMsg.includes('ETIMEDOUT') ||
        errMsg.includes('ENOTFOUND')
      ) {
        mongoCache.lastError =
          'MongoDB connection timed out. Ensure MongoDB Atlas Network Access allows 0.0.0.0/0 (required for Vercel serverless) and your MONGODB_URI is valid.';
      } else {
        mongoCache.lastError = errMsg;
      }

      mongoCache.lastFailureAt = Date.now();
      await resetMongoConnection();
      console.warn('[Storage] MongoDB unavailable, using fallback:', mongoCache.lastError);
      return null;
    } finally {
      mongoCache.promise = null;
    }
  };

  if (!customUri && !forceRetry) {
    mongoCache.promise = performConnect();
    return mongoCache.promise;
  }

  return performConnect();
}

export async function verifyMongoAlive(): Promise<Db | null> {
  const database = await connectToMongoDB();
  if (!database) return null;
  try {
    await database.command({ ping: 1 });
    return database;
  } catch (err) {
    console.warn('[Storage] Cached MongoDB connection stale, reconnecting...');
    await resetMongoConnection();
    return connectToMongoDB(undefined, true);
  }
}

export async function handleMongoOperationError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('Topology') ||
    msg.includes('pool') ||
    msg.includes('closed') ||
    msg.includes('ECONNRESET') ||
    msg.includes('socket')
  ) {
    await resetMongoConnection();
  }
}
