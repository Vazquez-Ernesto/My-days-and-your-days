// Periodic Background Sync: le pide al navegador que despierte al service worker una vez por día
// (public/sw.js → evento `periodicsync`): baja la versión nueva y reintenta lo pendiente para la pareja.
// Solo Chrome/Edge con la app INSTALADA dan el permiso; en el resto no hace nada.

export const DAILY_TAG = 'mydays-daily';
export const DAY_MS = 24 * 60 * 60 * 1000;

/** Registra el chequeo diario si se puede. Devuelve qué pasó (para los tests). */
export async function registerDailySync(nav = globalThis.navigator) {
  if (!nav?.serviceWorker?.controller) return 'no-sw';
  const reg = await nav.serviceWorker.ready;
  if (!reg.periodicSync) return 'unsupported';
  try {
    const { state } = await nav.permissions.query({ name: 'periodic-background-sync' });
    if (state !== 'granted') return 'not-allowed'; // p. ej. la app no está instalada
    const tags = await reg.periodicSync.getTags();
    if (tags.includes(DAILY_TAG)) return 'already';
    await reg.periodicSync.register(DAILY_TAG, { minInterval: DAY_MS });
    return 'registered';
  } catch {
    return 'unsupported';
  }
}

/** "Borrar todo": que el navegador deje de despertar al service worker. */
export async function unregisterDailySync(nav = globalThis.navigator) {
  try {
    const reg = await nav.serviceWorker?.getRegistration();
    await reg?.periodicSync?.unregister(DAILY_TAG);
  } catch { /* sin service worker o sin Periodic Sync */ }
}
