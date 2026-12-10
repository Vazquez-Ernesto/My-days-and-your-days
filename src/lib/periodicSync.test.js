// Periodic Sync: el chequeo diario se registra solo donde el navegador lo permite (app instalada en Chrome/Edge).
import { describe, it, expect, vi } from 'vitest';
import { registerDailySync, unregisterDailySync, DAILY_TAG, DAY_MS } from './periodicSync.js';

function fakeNav({ controller = true, periodicSync = true, permission = 'granted', tags = [] } = {}) {
  const ps = { getTags: vi.fn(async () => tags), register: vi.fn(async () => {}), unregister: vi.fn(async () => {}) };
  const reg = periodicSync ? { periodicSync: ps } : {};
  return {
    ps,
    serviceWorker: { controller: controller ? {} : null, ready: Promise.resolve(reg), getRegistration: async () => reg },
    permissions: { query: vi.fn(async () => ({ state: permission })) },
  };
}

describe('chequeo diario (Periodic Background Sync)', () => {
  it('con la app instalada (permiso dado) lo registra una vez por día', async () => {
    const nav = fakeNav();
    expect(await registerDailySync(nav)).toBe('registered');
    expect(nav.ps.register).toHaveBeenCalledWith(DAILY_TAG, { minInterval: DAY_MS });
    expect(nav.permissions.query).toHaveBeenCalledWith({ name: 'periodic-background-sync' });
  });

  it('si ya está registrado no lo vuelve a registrar', async () => {
    const nav = fakeNav({ tags: [DAILY_TAG] });
    expect(await registerDailySync(nav)).toBe('already');
    expect(nav.ps.register).not.toHaveBeenCalled();
  });

  it('sin permiso (app no instalada), sin Periodic Sync (iPhone, Firefox) o sin service worker no hace nada', async () => {
    for (const [opts, result] of [[{ permission: 'denied' }, 'not-allowed'], [{ periodicSync: false }, 'unsupported'], [{ controller: false }, 'no-sw']]) {
      const nav = fakeNav(opts);
      expect(await registerDailySync(nav)).toBe(result);
      expect(nav.ps.register).not.toHaveBeenCalled();
    }
  });

  it('si el navegador no conoce el permiso, no rompe nada', async () => {
    const nav = fakeNav();
    nav.permissions.query = async () => { throw new TypeError('periodic-background-sync is not a valid permission name'); };
    expect(await registerDailySync(nav)).toBe('unsupported');
  });

  it('"Borrar todo" lo da de baja', async () => {
    const nav = fakeNav();
    await unregisterDailySync(nav);
    expect(nav.ps.unregister).toHaveBeenCalledWith(DAILY_TAG);
    await expect(unregisterDailySync({})).resolves.toBeUndefined(); // sin service worker
  });
});
