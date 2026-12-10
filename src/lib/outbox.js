// Bandeja de salida (Background Sync): lo que se comparte con la pareja SIN internet no se pierde.
// La app guarda el pedido YA CIFRADO en IndexedDB y le pide al service worker que lo mande cuando vuelva
// la conexión, aunque la app esté cerrada (Chrome/Android: evento `sync`). Donde no hay Background Sync
// (iPhone, Firefox) el service worker lo manda la próxima vez que la app sincroniza.
// Solo el service worker vacía la bandeja (public/sw.js → flushOutbox): así nunca se manda dos veces.

export const OUTBOX_DB = 'mydays-outbox';
export const OUTBOX_STORE = 'requests';
export const SYNC_TAG = 'mydays-outbox';

/** Abre la base de la bandeja (la misma que usa el service worker). */
export function openOutbox(idb = globalThis.indexedDB) {
  return new Promise((resolve, reject) => {
    const req = idb.open(OUTBOX_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(OUTBOX_STORE, { autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Corre `work(store)` en una transacción y espera a que termine. */
async function withStore(mode, work, idb) {
  const db = await openOutbox(idb);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, mode);
      let result;
      Promise.resolve(work(tx.objectStore(OUTBOX_STORE))).then((r) => { result = r; }, reject);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const requestResult = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

/**
 * Guarda un pedido. Un PUT a la misma dirección (el snapshot, la foto) reemplaza al anterior:
 * solo importa la última versión, y así nunca se pisa algo nuevo con algo viejo.
 */
export function enqueue(request, idb) {
  return withStore('readwrite', async (store) => {
    if (request.method === 'PUT') {
      const [keys, values] = await Promise.all([requestResult(store.getAllKeys()), requestResult(store.getAll())]);
      values.forEach((v, i) => { if (v.method === 'PUT' && v.url === request.url) store.delete(keys[i]); });
    }
    store.add({ ...request, queuedAt: new Date().toISOString() });
  }, idb);
}

export const pendingCount = (idb) => withStore('readonly', (store) => requestResult(store.count()), idb);

export const clearOutbox = (idb) => withStore('readwrite', (store) => { store.clear(); }, idb);

/** Hay bandeja solo si un service worker controla la página (en desarrollo no hay). */
export function outboxAvailable(nav = globalThis.navigator) {
  return Boolean(globalThis.indexedDB && nav?.serviceWorker?.controller);
}

/** Le pide al service worker que vacíe la bandeja: con Background Sync si existe, si no con un mensaje. */
export async function requestFlush(nav = globalThis.navigator) {
  const reg = await nav.serviceWorker.ready;
  if (reg.sync) {
    try {
      await reg.sync.register(SYNC_TAG); // con internet se dispara enseguida; sin internet, cuando vuelva
      return;
    } catch { /* sin permiso de sincronización en segundo plano: probamos con el mensaje */ }
  }
  (nav.serviceWorker.controller ?? reg.active)?.postMessage({ type: 'flush-outbox' });
}

/** La bandeja que usa la API por defecto (src/lib/api.js). */
export const outbox = {
  available: () => outboxAvailable(),
  count: () => pendingCount(),
  enqueue: (request) => enqueue(request),
  flush: () => requestFlush().catch(() => {}),
};
