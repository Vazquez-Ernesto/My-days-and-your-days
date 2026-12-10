// Bandeja de salida: lo que se comparte sin internet queda guardado (ya cifrado) hasta que vuelva la conexión.
import { describe, it, expect, beforeEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { enqueue, pendingCount, clearOutbox, openOutbox, OUTBOX_STORE } from './outbox.js';

const all = async (idb) => {
  const db = await openOutbox(idb);
  const values = await new Promise((resolve) => {
    const req = db.transaction(OUTBOX_STORE).objectStore(OUTBOX_STORE).getAll();
    req.onsuccess = () => resolve(req.result);
  });
  db.close();
  return values;
};

describe('bandeja de salida', () => {
  let idb;
  beforeEach(() => { idb = new IDBFactory(); });

  it('guarda los pedidos en orden', async () => {
    await enqueue({ method: 'POST', url: 'https://srv/api/pairs/p/messages', body: '{"a":1}' }, idb);
    await enqueue({ method: 'POST', url: 'https://srv/api/pairs/p/messages', body: '{"a":2}' }, idb);
    expect(await pendingCount(idb)).toBe(2);
    expect((await all(idb)).map((r) => r.body)).toEqual(['{"a":1}', '{"a":2}']);
  });

  it('un PUT nuevo a la misma dirección reemplaza al viejo (nunca se pisa lo nuevo con lo viejo)', async () => {
    const snap = 'https://srv/api/pairs/p/snapshot';
    await enqueue({ method: 'PUT', url: snap, body: 'viejo' }, idb);
    await enqueue({ method: 'POST', url: 'https://srv/api/pairs/p/messages', body: 'mensaje' }, idb);
    await enqueue({ method: 'PUT', url: snap, body: 'nuevo' }, idb);
    expect((await all(idb)).map((r) => r.body)).toEqual(['mensaje', 'nuevo']);
  });

  it('se puede vaciar (borrar todo)', async () => {
    await enqueue({ method: 'POST', url: 'u', body: 'x' }, idb);
    await clearOutbox(idb);
    expect(await pendingCount(idb)).toBe(0);
  });
});
