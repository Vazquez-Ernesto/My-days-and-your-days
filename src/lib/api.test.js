import { describe, it, expect, vi } from 'vitest';
import { createApi, ApiError, errorText } from './api.js';

const json = (status, body) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

describe('cliente de la API', () => {
  it('manda el token y el JSON correctos', async () => {
    const fetchMock = vi.fn(() => json(200, { pairId: 'p1', status: 'ACTIVE' }));
    const api = createApi('https://srv', fetchMock);
    await api.join('tok', 'AB2C-D3EF');
    expect(fetchMock).toHaveBeenCalledWith('https://srv/api/pairs/join', {
      method: 'POST',
      headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' },
      body: '{"code":"AB2C-D3EF"}',
    });
  });

  it('convierte los errores del servidor en ApiError con su código', async () => {
    const api = createApi('https://srv', () => json(410, { code: 'INVITE_EXPIRED', detail: 'La invitación venció' }));
    const err = await api.join('tok', 'X').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 410, code: 'INVITE_EXPIRED' });
    expect(errorText(err)).toMatch(/dura 24 horas/);
  });

  it('sin conexión devuelve un error NETWORK entendible', async () => {
    const api = createApi('https://srv', () => Promise.reject(new TypeError('Failed to fetch')));
    const err = await api.myPair('tok').catch((e) => e);
    expect(err.code).toBe('NETWORK');
    expect(errorText(err)).toMatch(/No pudimos conectar/);
  });

  it('servidor suspendido o caído (5xx con HTML, ej. Render): error SERVER_DOWN entendible', async () => {
    const html = () => Promise.resolve({ ok: false, status: 503, json: () => Promise.reject(new SyntaxError('no es JSON')) });
    const err = await createApi('https://srv', html).myPair('tok').catch((e) => e);
    expect(err).toMatchObject({ status: 503, code: 'SERVER_DOWN' });
    expect(errorText(err)).toMatch(/no está disponible/);
  });

  it('un 5xx con código nuestro mantiene su código (ej. Mercado Pago caído)', async () => {
    const api = createApi('https://srv', () => json(502, { code: 'PAYMENT_PROVIDER_ERROR', detail: 'caído' }));
    expect((await api.getPrices().catch((e) => e)).code).toBe('PAYMENT_PROVIDER_ERROR');
  });

  it('sin servidor configurado no intenta llamar', async () => {
    const fetchMock = vi.fn();
    const err = await createApi(null, fetchMock).registerDevice().catch((e) => e);
    expect(err.code).toBe('NO_SERVER');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('204 (sin contenido) devuelve null', async () => {
    const api = createApi('https://srv', () => Promise.resolve({ ok: true, status: 204 }));
    expect(await api.unlink('tok', 'p1')).toBeNull();
  });

  it('pide solo los mensajes nuevos con ?since', async () => {
    const fetchMock = vi.fn(() => json(200, []));
    await createApi('https://srv', fetchMock).getMessages('tok', 'p1', '2026-11-16T12:00:00Z');
    expect(fetchMock.mock.calls[0][0]).toBe('https://srv/api/pairs/p1/messages?since=2026-11-16T12%3A00%3A00Z');
  });

  describe('bandeja de salida (lo compartido con la pareja sin internet)', () => {
    const offline = () => Promise.reject(new TypeError('Failed to fetch'));
    function fakeOutbox({ available = true, count = 0 } = {}) {
      const box = { queued: [], flushes: 0 };
      return Object.assign(box, {
        available: () => available,
        count: async () => count + box.queued.length,
        enqueue: async (r) => { box.queued.push(r); },
        flush: async () => { box.flushes += 1; },
      });
    }

    it('sin internet, el mensaje cifrado queda en la bandeja y pide el envío', async () => {
      const box = fakeOutbox();
      const api = createApi('https://srv', offline, box);
      await expect(api.postMessage('tok', 'p1', { ciphertext: 'c', iv: 'i' })).resolves.toBeNull();
      expect(box.queued).toEqual([{
        url: 'https://srv/api/pairs/p1/messages', method: 'POST',
        headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, body: '{"ciphertext":"c","iv":"i"}',
      }]);
      expect(box.flushes).toBe(1);
      expect(await api.queuedCount()).toBe(1);
    });

    it('si ya hay cosas esperando, lo nuevo va detrás (no sale antes que lo viejo)', async () => {
      const fetchMock = vi.fn(() => json(200, {}));
      const box = fakeOutbox({ count: 1 });
      await createApi('https://srv', fetchMock, box).putSnapshot('tok', 'p1', { ciphertext: 'c', iv: 'i' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(box.queued).toHaveLength(1);
    });

    it('solo lo de la pareja va a la bandeja: lo demás sigue avisando que no hay conexión', async () => {
      const box = fakeOutbox();
      const api = createApi('https://srv', offline, box);
      expect((await api.myPair('tok').catch((e) => e)).code).toBe('NETWORK');
      expect((await api.checkout('tok', 'monthly', 'a@b.c').catch((e) => e)).code).toBe('NETWORK');
      expect(box.queued).toHaveLength(0);
    });

    it('sin service worker (o sin IndexedDB) se comporta como antes', async () => {
      const api = createApi('https://srv', offline, fakeOutbox({ available: false }));
      expect((await api.postMessage('tok', 'p1', {}).catch((e) => e)).code).toBe('NETWORK');
      const broken = { available: () => true, count: async () => 0, enqueue: async () => { throw new Error('QuotaExceeded'); }, flush: async () => {} };
      expect((await createApi('https://srv', offline, broken).postMessage('tok', 'p1', {}).catch((e) => e)).code).toBe('NETWORK');
    });

    it('con conexión no toca la bandeja', async () => {
      const box = fakeOutbox();
      const fetchMock = vi.fn(() => json(201, { id: 'm1' }));
      expect(await createApi('https://srv', fetchMock, box).postMessage('tok', 'p1', {})).toEqual({ id: 'm1' });
      expect(box.queued).toHaveLength(0);
    });
  });
});
