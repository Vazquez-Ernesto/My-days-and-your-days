// Carga el service worker REAL (public/sw.js) en un entorno simulado y le manda notificaciones push.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { generateKey, encryptJSON } from './crypto.js';
import { IDBFactory } from 'fake-indexeddb';
import { enqueue, pendingCount } from './outbox.js';

const source = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');

function loadServiceWorker(keys, navigator) {
  const handlers = {};
  const shown = [];
  const fakeIndexedDB = {
    open() {
      const req = {};
      queueMicrotask(() => {
        req.result = {
          transaction: () => ({ objectStore: () => ({ get(name) { const g = {}; queueMicrotask(() => { g.result = keys[name]; g.onsuccess(); }); return g; } }) }),
          close() {},
        };
        req.onsuccess();
      });
      return req;
    },
  };
  const self = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    registration: { scope: 'https://app/', showNotification: async (title, opts) => shown.push({ title, ...opts }) },
    clients: {},
    location: { origin: 'https://app' },
    skipWaiting: () => {},
    navigator,
  };
  new Function('self', 'indexedDB', 'caches', 'fetch', source)(self, fakeIndexedDB, {}, () => {});
  const push = async (payload) => {
    let done;
    handlers.push({ data: payload === undefined ? null : { json: () => payload }, waitUntil: (p) => { done = p; } });
    await done;
    return shown.at(-1);
  };
  const click = async (tag, wins = []) => {
    const opened = [];
    let done;
    self.clients.matchAll = async () => wins;
    self.clients.openWindow = async (url) => { opened.push(url); };
    handlers.notificationclick({ notification: { tag, close() {} }, waitUntil: (p) => { done = p; } });
    await done;
    return opened;
  };
  return { push, shown, click };
}

describe('service worker: notificaciones push', () => {
  let pairKey, selfKey, sw;
  beforeEach(() => {
    pairKey = generateKey();
    selfKey = generateKey();
    sw = loadServiceWorker({ pair: pairKey, self: selfKey });
  });

  it('descifra la respuesta de él', async () => {
    const enc = await encryptJSON(pairKey, { type: 'reply', text: 'Te llevo chocolate 🍫', name: 'Ernesto' });
    expect(await sw.push({ type: 'message', key: 'pair', ...enc })).toMatchObject({
      title: 'Ernesto te respondió 💌', body: 'Te llevo chocolate 🍫', tag: 'reply',
    });
  });

  it('descifra el momento de ella', async () => {
    const enc = await encryptJSON(pairKey, { type: 'moment', id: 'missYou', name: 'Ana' });
    expect(await sw.push({ type: 'message', key: 'pair', ...enc })).toMatchObject({
      title: 'Ana compartió cómo se siente', body: '📞 Extraño tu voz',
    });
  });

  it('descifra un recordatorio programado con la clave propia del teléfono', async () => {
    const enc = await encryptJSON(selfKey, { title: 'Hora de tu píldora 💊', body: 'Marcala como tomada.', tag: 'pill:2026-11-20' });
    expect(await sw.push({ type: 'reminder', key: 'self', ...enc })).toMatchObject({
      title: 'Hora de tu píldora 💊', tag: 'pill:2026-11-20',
    });
  });

  it('nota para la pareja y cuestionario', async () => {
    const note = await encryptJSON(pairKey, { type: 'note', text: 'Traé helado 🍦', name: 'Ana' });
    expect(await sw.push({ type: 'message', key: 'pair', ...note })).toMatchObject({ title: 'Ana te dejó una nota 💌', body: 'Traé helado 🍦' });
    const first = await encryptJSON(pairKey, { type: 'quiz', date: '2026-11-20', answers: [0, 1, 2, 3, 0], name: 'Ana', complete: false });
    expect(await sw.push({ type: 'message', key: 'pair', ...first })).toMatchObject({ title: 'Ana ya respondió el cuestionario 👀' });
    const both = await encryptJSON(pairKey, { type: 'quiz', date: '2026-11-20', answers: [0, 1, 2, 3, 0], name: 'Ernesto', complete: true });
    const n = await sw.push({ type: 'message', key: 'pair', ...both });
    expect(n).toMatchObject({ title: '¡Ya están los resultados! 💞' });
    expect(JSON.stringify(n)).not.toContain('answers'); // la notificación nunca muestra respuestas
  });

  it('avisos sin contenido privado: prueba y vinculación', async () => {
    expect((await sw.push({ type: 'test' })).title).toBe('¡Las notificaciones funcionan! 🎉');
    expect((await sw.push({ type: 'joined' })).title).toBe('Tu pareja aceptó la invitación 💞');
  });

  it('si no puede descifrar (otra clave, datos alterados o vacío) igual muestra algo genérico', async () => {
    const enc = await encryptJSON(generateKey(), { type: 'reply', text: 'secreto' });
    expect(await sw.push({ type: 'message', key: 'pair', ...enc })).toMatchObject({ title: 'My Days', body: 'Tenés novedades 💞' });
    expect(await sw.push(undefined)).toMatchObject({ title: 'My Days' });
    expect(await sw.push({ type: 'message' })).toMatchObject({ title: 'My Days' });
    expect(sw.shown.every((n) => !n.body.includes('secreto'))).toBe(true);
  });

  it('pone el globito en el ícono si el sistema lo soporta', async () => {
    const badges = [];
    const withBadge = loadServiceWorker({ pair: pairKey, self: selfKey }, { setAppBadge: async (n) => badges.push(n) });
    await withBadge.push({ type: 'test' });
    expect(badges).toEqual([1]);
  });

  it('al tocar una notificación abre lo que corresponde (registrar, calendario o el inicio)', async () => {
    expect(await sw.click('no-log:2026-11-29')).toEqual(['https://app/?accion=registrar']);
    expect(await sw.click('daynote:2026-12-03')).toEqual(['https://app/?accion=calendario']);
    expect(await sw.click('quiz:r2')).toEqual(['https://app/']);
  });
});

describe('service worker: bandeja de salida (Background Sync)', () => {
  /** Carga el sw.js real con un IndexedDB en memoria y un fetch simulado. */
  function loadWithOutbox(fetchImpl) {
    const handlers = {};
    const updates = [];
    const self = {
      addEventListener: (type, fn) => { handlers[type] = fn; },
      registration: { scope: 'https://app/', update: async () => { updates.push(Date.now()); } },
      clients: {}, location: { origin: 'https://app' }, skipWaiting: () => {},
    };
    const idb = new IDBFactory();
    new Function('self', 'indexedDB', 'caches', 'fetch', source)(self, idb, {}, fetchImpl);
    const fire = async (type, event) => {
      let done;
      handlers[type]({ ...event, waitUntil: (p) => { done = p; } });
      return done;
    };
    return { idb, fire, updates };
  }
  const queue = async (idb, ...requests) => { for (const r of requests) await enqueue(r, idb); };
  const msg = (body) => ({ url: 'https://srv/api/pairs/p/messages', method: 'POST', headers: { Authorization: 'Bearer t' }, body });

  it('con el evento sync manda todo en orden, con prioridad baja, y vacía la bandeja', async () => {
    const sent = [];
    const { idb, fire } = loadWithOutbox(async (url, init) => { sent.push({ url, ...init }); return { status: 201 }; });
    await queue(idb, msg('uno'), msg('dos'));
    await fire('sync', { tag: 'mydays-outbox' });
    expect(sent.map((r) => r.body)).toEqual(['uno', 'dos']);
    expect(sent[0]).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer t' }, priority: 'low' });
    expect(await pendingCount(idb)).toBe(0);
  });

  it('sin internet falla (el navegador reintenta más tarde) y no pierde nada', async () => {
    const { idb, fire } = loadWithOutbox(async () => { throw new TypeError('Failed to fetch'); });
    await queue(idb, msg('uno'));
    await expect(fire('sync', { tag: 'mydays-outbox' })).rejects.toThrow();
    expect(await pendingCount(idb)).toBe(1);
  });

  it('servidor caído (5xx) o "probá más tarde" (429): se reintenta; rechazado para siempre (4xx): se descarta', async () => {
    const answers = [503, 404, 201];
    const { idb, fire } = loadWithOutbox(async () => ({ status: answers.shift() }));
    await queue(idb, msg('uno'), msg('dos'));
    await expect(fire('sync', { tag: 'mydays-outbox' })).rejects.toThrow('503');
    expect(await pendingCount(idb)).toBe(2);
    await fire('sync', { tag: 'mydays-outbox' }); // 404 (el vínculo ya no existe): se descarta; el segundo sale
    expect(await pendingCount(idb)).toBe(0);
  });

  it('el mensaje de la app (iPhone/Firefox) y el sync juntos no mandan nada dos veces', async () => {
    const sent = [];
    const { idb, fire } = loadWithOutbox(async (url, init) => { sent.push(init.body); return { status: 201 }; });
    await queue(idb, msg('uno'), msg('dos'));
    await Promise.all([fire('message', { origin: 'https://app', data: { type: 'flush-outbox' } }), fire('sync', { tag: 'mydays-outbox' })]);
    expect(sent).toEqual(['uno', 'dos']);
  });

  it('solo acepta el pedido de envío desde páginas de My Days (mismo origen)', async () => {
    const { idb, fire } = loadWithOutbox(async () => ({ status: 201 }));
    await queue(idb, msg('uno'));
    expect(await fire('message', { origin: 'https://otro-sitio.example', data: { type: 'flush-outbox' } })).toBeUndefined();
    expect(await pendingCount(idb)).toBe(1);
    await fire('message', { origin: 'https://app', data: { type: 'flush-outbox' } });
    expect(await pendingCount(idb)).toBe(0);
  });

  it('ignora otros tags y otros mensajes', async () => {
    const { idb, fire } = loadWithOutbox(async () => ({ status: 201 }));
    await queue(idb, msg('uno'));
    expect(await fire('sync', { tag: 'otra-cosa' })).toBeUndefined();
    expect(await fire('message', { origin: 'https://app', data: { type: 'hola' } })).toBeUndefined();
    expect(await pendingCount(idb)).toBe(1);
  });

  it('Periodic Sync: una vez por día baja la versión nueva y reintenta lo pendiente', async () => {
    const sent = [];
    const { idb, fire, updates } = loadWithOutbox(async (url, init) => { sent.push(init.body); return { status: 201 }; });
    await queue(idb, msg('quedó pendiente'));
    await fire('periodicsync', { tag: 'mydays-daily' });
    expect(updates).toHaveLength(1);
    expect(sent).toEqual(['quedó pendiente']);
    expect(await pendingCount(idb)).toBe(0);
  });

  it('Periodic Sync: sin internet no falla (mañana vuelve a intentar) y no pierde nada', async () => {
    const { idb, fire, updates } = loadWithOutbox(async () => { throw new TypeError('Failed to fetch'); });
    await queue(idb, msg('uno'));
    await expect(fire('periodicsync', { tag: 'mydays-daily' })).resolves.toBeDefined();
    expect(updates).toHaveLength(1);
    expect(await pendingCount(idb)).toBe(1);
    expect(await fire('periodicsync', { tag: 'otra-cosa' })).toBeUndefined();
  });
});
