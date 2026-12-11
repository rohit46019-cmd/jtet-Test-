// Ultra-resilient IndexedDB storage engine for Quiz Flash
// Completely eliminates the 5MB localStorage QuotaExceededError
// Provides unlimited offline storage for quizzes, full questions, and translations

const DB_NAME = 'QuizFlashDB';
const DB_VERSION = 1;
const STORE_NAME = 'keyval';

let dbPromise: Promise<IDBDatabase> | null = null;

function getDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported in this environment'));
    }

    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        console.warn('[IndexedDB] Open request failed:', request.error);
        dbPromise = null;
        reject(request.error);
      };

      request.onblocked = () => {
        console.warn('[IndexedDB] Database open blocked by another tab');
      };
    } catch (err) {
      dbPromise = null;
      reject(err);
    }
  });

  return dbPromise;
}

export const idbService = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const db = await getDB();
      return new Promise<T | null>((resolve) => {
        try {
          const transaction = db.transaction(STORE_NAME, 'readonly');
          const store = transaction.objectStore(STORE_NAME);
          const req = store.get(key);

          req.onsuccess = () => {
            resolve(req.result !== undefined ? (req.result as T) : null);
          };

          req.onerror = () => {
            console.warn(`[IndexedDB] Error reading key "${key}":`, req.error);
            resolve(null);
          };
        } catch (e) {
          resolve(null);
        }
      });
    } catch {
      return null;
    }
  },

  async set(key: string, value: any): Promise<boolean> {
    try {
      const db = await getDB();
      return new Promise<boolean>((resolve) => {
        try {
          const transaction = db.transaction(STORE_NAME, 'readwrite');
          const store = transaction.objectStore(STORE_NAME);
          const req = store.put(value, key);

          req.onsuccess = () => {
            resolve(true);
          };

          req.onerror = () => {
            console.warn(`[IndexedDB] Error writing key "${key}":`, req.error);
            resolve(false);
          };
        } catch (e) {
          console.warn(`[IndexedDB] Transaction error for "${key}":`, e);
          resolve(false);
        }
      });
    } catch (err) {
      console.warn(`[IndexedDB] Database connection error:`, err);
      return false;
    }
  },

  async del(key: string): Promise<boolean> {
    try {
      const db = await getDB();
      return new Promise<boolean>((resolve) => {
        try {
          const transaction = db.transaction(STORE_NAME, 'readwrite');
          const store = transaction.objectStore(STORE_NAME);
          const req = store.delete(key);

          req.onsuccess = () => resolve(true);
          req.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    } catch {
      return false;
    }
  },

  async clear(): Promise<boolean> {
    try {
      const db = await getDB();
      return new Promise<boolean>((resolve) => {
        try {
          const transaction = db.transaction(STORE_NAME, 'readwrite');
          const store = transaction.objectStore(STORE_NAME);
          const req = store.clear();

          req.onsuccess = () => resolve(true);
          req.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    } catch {
      return false;
    }
  }
};
