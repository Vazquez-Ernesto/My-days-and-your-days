import { describe, it, expect, vi } from 'vitest';
import { track } from './usage.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};
const NOW = new Date(2026, 11, 8, 10).getTime();

describe('métricas anónimas', () => {
  it('manda solo el evento y el canal: sin token ni nada del teléfono', () => {
    const fetchImpl = vi.fn(() => Promise.resolve());
    expect(track('onboarded', true, { base: 'https://api', now: NOW, storage: memory(), fetchImpl, channel: 'web' })).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api/api/usage');
    expect(JSON.parse(init.body)).toEqual({ event: 'onboarded', channel: 'web' });
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' }); // sin Authorization
    expect(init.credentials).toBe('omit');
  });

  it('"active" y "plans_view" cuentan una vez por día', () => {
    const fetchImpl = vi.fn(() => Promise.resolve());
    const storage = memory();
    const opts = { base: 'https://api', storage, fetchImpl, channel: 'play' };
    expect(track('active', true, { ...opts, now: NOW })).toBe(true);
    expect(track('active', true, { ...opts, now: NOW + 3_600_000 })).toBe(false);
    expect(track('plans_view', true, { ...opts, now: NOW })).toBe(true);
    expect(track('active', true, { ...opts, now: NOW + 86_400_000 })).toBe(true); // otro día
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('apagado en Ajustes, sin servidor o sin conexión: no hace nada y no rompe', () => {
    const fetchImpl = vi.fn(() => Promise.reject(new Error('offline')));
    expect(track('active', false, { base: 'https://api', storage: memory(), fetchImpl })).toBe(false);
    expect(track('active', true, { base: null, storage: memory(), fetchImpl })).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    const broken = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => {} };
    expect(track('active', true, { base: 'https://api', storage: broken, fetchImpl, channel: 'web' })).toBe(true);
  });
});
