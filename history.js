/*
 * Recent uploads: the last 10 Excel files opened in this browser, stored with
 * IndexedDB (on this computer only, nothing is sent anywhere).
 *   RCA.history.save(file, info)  -> keeps the file, drops the oldest beyond 10
 *   RCA.history.list()            -> newest first (includes the file bytes)
 *   RCA.history.get(id) / remove(id)
 */
window.RCA = window.RCA || {};
(function (RCA) {
  "use strict";
  const DB_NAME = "rca-report-builder", STORE = "uploads", MAX = 10;
  let dbPromise = null;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) { reject(new Error("This browser cannot store files")); return; }
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  // run one request in its own transaction and resolve with its result
  async function run(mode, makeRequest) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = makeRequest(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  async function list() {
    const all = (await run("readonly", (s) => s.getAll())) || [];
    return all.sort((a, b) => b.savedAt - a.savedAt);
  }

  async function save(file, info = {}) {
    const data = await file.arrayBuffer();
    // the same file opened again moves to the top instead of being stored twice
    for (const old of await list()) {
      if (old.name === file.name && old.size === file.size) await run("readwrite", (s) => s.delete(old.id));
    }
    await run("readwrite", (s) => s.add({ name: file.name, type: file.type, size: file.size, savedAt: Date.now(), data, ...info }));
    const items = await list();
    for (const extra of items.slice(MAX)) await run("readwrite", (s) => s.delete(extra.id));
  }

  const get = (id) => run("readonly", (s) => s.get(id));
  const remove = (id) => run("readwrite", (s) => s.delete(id));

  RCA.history = { list, save, get, remove, MAX };
})(window.RCA);
