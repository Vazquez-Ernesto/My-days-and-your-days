// "Borrar todo": primero el servidor (vínculo, lo compartido, avisos y suscripción), después el teléfono.
import { api } from './api.js';
import { unregisterDailySync } from './periodicSync.js';

/** Errores con los que conviene ofrecer "borrar solo en este teléfono" (no hay cómo llegar al servidor). */
export const UNREACHABLE = ['NETWORK', 'SERVER_DOWN'];

/**
 * Borra del servidor todo lo de este teléfono. Si el token ya no sirve (401), no queda nada que borrar.
 * Cualquier otro error se propaga: así NO se borra el teléfono y la persona puede reintentar.
 */
export async function deleteServerData(cloud, client = api) {
  if (!cloud?.token) return;
  try {
    await client.deleteEverything(cloud.token);
  } catch (e) {
    if (e?.status !== 401) throw e;
  }
}

/**
 * Él deja de estar vinculado (se desvinculó o ella lo desvinculó). Su teléfono solo estaba en el servidor
 * por el vínculo (él no tiene suscripción) y la app olvida su token: si no lo borramos ahora, quedaría
 * guardado para siempre, sin que nadie lo pueda usar ni borrar. Sin conexión no frena nada.
 */
export async function forgetPartnerDevice(cloud, client = api) {
  if (!cloud?.token) return;
  await client.deleteEverything(cloud.token).catch(() => {});
}

/** Lo que queda en el navegador fuera del estado: la suscripción push, las claves y la bandeja de salida en IndexedDB. */
export async function forgetBrowserData() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await (await reg?.pushManager?.getSubscription())?.unsubscribe();
  } catch { /* sin service worker o sin permiso: no hay nada que borrar */ }
  await unregisterDailySync(); // que el navegador deje de despertar al service worker
  try {
    indexedDB.deleteDatabase('mydays');
    indexedDB.deleteDatabase('mydays-outbox'); // lo que esperaba para enviarse a la pareja
  } catch { /* navegador sin IndexedDB */ }
}
