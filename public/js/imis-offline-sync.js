/**
 * IMIS offline sync — IndexedDB pending-write queue (Phase 6 foundation).
 * Queues POST/PUT/PATCH when offline; flushes on reconnect. No silent overwrites.
 */
(function (global) {
  "use strict";

  const DB_NAME = "imis_offline_sync_v1";
  const STORE = "pending_writes";
  const MAX_QUEUE = 500;

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) return reject(new Error("IndexedDB unavailable"));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  async function enqueueWrite(entry) {
    const db = await openDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const countReq = store.count();
      countReq.onsuccess = function () {
        if (countReq.result >= MAX_QUEUE) {
          reject(new Error("Offline queue full"));
          return;
        }
        store.add({
          url: entry.url,
          method: entry.method || "POST",
          headers: entry.headers || {},
          body: entry.body,
          institution_id: entry.institution_id || null,
          pending_sync: true,
          created_at: new Date().toISOString(),
          client_id: entry.client_id || null
        });
      };
      tx.oncomplete = function () { resolve(true); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  async function listPending() {
    const db = await openDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = function () { resolve(req.result || []); };
      req.onerror = function () { reject(req.error); };
    });
  }

  async function removePending(id) {
    const db = await openDb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = function () { resolve(true); };
      tx.onerror = function () { reject(tx.error); };
    });
  }

  async function flushQueue(fetchFn) {
    const fetchImpl = fetchFn || global.fetch.bind(global);
    const items = await listPending();
    const results = { synced: 0, failed: 0, conflicts: [] };
    for (const item of items) {
      try {
        const res = await fetchImpl(item.url, {
          method: item.method,
          headers: Object.assign({ "Content-Type": "application/json", "X-IMIS-Offline-Sync": "1" }, item.headers),
          body: typeof item.body === "string" ? item.body : JSON.stringify(item.body),
          credentials: "include"
        });
        if (res.status === 409) {
          results.conflicts.push({ id: item.id, url: item.url });
          results.failed += 1;
          continue;
        }
        if (!res.ok) throw new Error("HTTP " + res.status);
        await removePending(item.id);
        results.synced += 1;
      } catch (_) {
        results.failed += 1;
      }
    }
    return results;
  }

  function wrapFetchForOffline() {
    if (!global.fetch || global.__imisOfflineFetchWrapped) return;
    const nativeFetch = global.fetch.bind(global);
    global.fetch = async function imisOfflineFetch(input, init) {
      const method = String((init && init.method) || "GET").toUpperCase();
      if (method === "GET" || method === "HEAD" || global.navigator.onLine !== false) {
        return nativeFetch(input, init);
      }
      const url = typeof input === "string" ? input : input.url;
      if (!String(url).includes("/api/")) {
        return nativeFetch(input, init);
      }
      await enqueueWrite({
        url: url,
        method: method,
        headers: init && init.headers ? Object.fromEntries(new Headers(init.headers)) : {},
        body: init && init.body
      });
      return new Response(JSON.stringify({ ok: true, queued: true, pending_sync: true }), {
        status: 202,
        headers: { "Content-Type": "application/json" }
      });
    };
    global.__imisOfflineFetchWrapped = true;
  }

  global.addEventListener("online", function () {
    flushQueue().then(function (r) {
      if (r.synced || r.conflicts.length) {
        global.dispatchEvent(new CustomEvent("imis-offline-sync-complete", { detail: r }));
      }
    }).catch(function () {});
  });

  wrapFetchForOffline();

  global.ImisOfflineSync = {
    enqueueWrite: enqueueWrite,
    listPending: listPending,
    flushQueue: flushQueue
  };
})(typeof window !== "undefined" ? window : globalThis);
