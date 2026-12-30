/* Éclat · stockage local sur l'iPad (IndexedDB). Rien ne part sur Internet.
   Règle d'or : on ajoute des tables, on n'en supprime jamais. */
(function (root) {
  'use strict';
  var DB_SCHEMA = 2;
  var db = null, dbName = 'eclat-ipl';

  function req(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function done(t) { return new Promise(function (res, rej) { t.oncomplete = function () { res(); }; t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error || new Error('Transaction annulée')); }; }); }

  function open(name) {
    if (name) dbName = name;
    return new Promise(function (res, rej) {
      var r = indexedDB.open(dbName, DB_SCHEMA);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('zones')) d.createObjectStore('zones', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id' }).createIndex('zoneId', 'zoneId');
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('events')) d.createObjectStore('events', { keyPath: 'id' });
      };
      r.onsuccess = function () { db = r.result; db.onversionchange = function () { db.close(); }; res(db); };
      r.onerror = function () { rej(r.error); };
      r.onblocked = function () { rej(new Error("La base de données est bloquée : ferme les autres onglets de l'appli.")); };
    });
  }
  function close() { if (db) { db.close(); db = null; } }
  function deleteDatabase(name) { close(); return req(indexedDB.deleteDatabase(name)); }

  function getAll(store) { return req(db.transaction(store, 'readonly').objectStore(store).getAll()); }
  function put(store, obj) { var t = db.transaction(store, 'readwrite'); t.objectStore(store).put(obj); return done(t); }
  function del(store, key) { var t = db.transaction(store, 'readwrite'); t.objectStore(store).delete(key); return done(t); }
  function setMeta(key, value) { return put('meta', { key: key, value: value }); }

  async function loadRaw() {
    var zones = await getAll('zones'), sessions = await getAll('sessions'), events = await getAll('events'), metaRows = await getAll('meta'), meta = {};
    metaRows.forEach(function (m) { meta[m.key] = m.value; });
    return { zones: zones, sessions: sessions, events: events, meta: meta };
  }
  // Remplace zones, séances et réglages en une seule opération (tout ou rien).
  function replaceAll(state, extraMeta) {
    var t = db.transaction(['zones', 'sessions', 'events', 'meta'], 'readwrite');
    var zs = t.objectStore('zones'), ss = t.objectStore('sessions'), ms = t.objectStore('meta');
    zs.clear(); ss.clear(); t.objectStore('events').clear();
    (state.events || []).forEach(function(e){t.objectStore('events').put(e);});
    state.zones.forEach(function (z) { zs.put(z); });
    state.sessions.forEach(function (s) { ss.put(s); });
    ms.put({ key: 'settings', value: state.settings });
    ms.put({ key: 'dataVersion', value: state.dataVersion });
    Object.keys(extraMeta || {}).forEach(function (k) { ms.put({ key: k, value: extraMeta[k] }); });
    return done(t);
  }
  // Enregistre plusieurs objets en une seule opération.
  function putMany(items) {
    var stores = Array.from(new Set(items.map(function (i) { return i.store; })));
    var t = db.transaction(stores, 'readwrite');
    items.forEach(function (i) { t.objectStore(i.store).put(i.value); });
    return done(t);
  }

  root.AppDB = { open: open, close: close, deleteDatabase: deleteDatabase, getAll: getAll, put: put, del: del,
    setMeta: setMeta, loadRaw: loadRaw, replaceAll: replaceAll, putMany: putMany, SCHEMA: DB_SCHEMA,
    get name() { return dbName; } };
})(typeof window !== 'undefined' ? window : globalThis);
