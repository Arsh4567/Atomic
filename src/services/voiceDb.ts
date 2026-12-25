const DB_NAME = 'elohabit.voice.v1';
const STORE_NAME = 'recordings';
const DB_VERSION = 1;

function openVoiceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to open local voice store.'));
    req.onblocked = () => reject(new Error('Local voice store is blocked by another open tab.'));
  });
}

export async function saveVoiceBlob(id: string, blob: Blob): Promise<void> {
  const db = await openVoiceDb();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to save recording locally.'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error('Saving recording was aborted.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

export async function getVoiceBlob(id: string): Promise<Blob | null> {
  const db = await openVoiceDb();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      let result: Blob | null = null;
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        result = req.result instanceof Blob ? req.result : null;
      };
      req.onerror = () => {
        reject(req.error ?? new Error('Failed to load recording.'));
      };
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to load recording.'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error('Loading recording was aborted.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

export async function deleteVoiceBlob(id: string): Promise<void> {
  const db = await openVoiceDb();
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to delete recording.'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error('Deleting recording was aborted.'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  });
}

export async function clearAllVoiceBlobs(): Promise<void> {
  try {
    const db = await openVoiceDb();
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('Failed to clear recordings.'));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error('Clearing recordings was aborted.'));
        };
      } catch (err) {
        db.close();
        reject(err);
      }
    });
  } catch {
    // Ignore if IndexedDB is unavailable in private/headless contexts
  }
}
