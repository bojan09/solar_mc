// IndexedDB adapter (browser only). One object store per collection, keyPath 'id'.
export function openIdb(name, stores, version = 1) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of stores) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
    };
    // Another open copy of the app (older version) holds the database: it is asked to close (see onversionchange).
    req.onblocked = () => console.warn('database upgrade waiting for another open copy of the app to close');
    req.onsuccess = () => {
      const db = req.result;
      // A newer version of the app wants to upgrade the database: close this copy and reload it with the new files.
      db.onversionchange = () => { db.close(); if (typeof location !== 'undefined') location.reload(); };
      resolve(adapter(db, stores));
    };
    req.onerror = () => reject(req.error);
  });
}

function adapter(db, stores) {
  const done = (tx) => new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
  return {
    getAll(store) {
      return new Promise((res, rej) => {
        const r = db.transaction(store, 'readonly').objectStore(store).getAll();
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    },
    put(store, rec) {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(rec);
      return done(tx);
    },
    delete(store, id) {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(id);
      return done(tx);
    },
    bulkPut(store, recs) {
      const tx = db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      for (const r of recs) os.put(r);
      return done(tx);
    },
    clearAll() {
      const tx = db.transaction(stores, 'readwrite');
      for (const s of stores) tx.objectStore(s).clear();
      return done(tx);
    },
  };
}
