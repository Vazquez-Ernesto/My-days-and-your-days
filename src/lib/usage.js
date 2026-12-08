// Métricas anónimas de uso: la app le avisa al servidor "pasó esto" SIN decir quién (sin token, sin id
// del teléfono, sin datos del ciclo). El servidor solo suma totales por día. Se apagan en Ajustes.
import { API_URL } from './config.js';
import { isPlayBuild } from './distribution.js';

/** Estos se cuentan una sola vez por día en cada teléfono (así el total es "cuántos teléfonos"). */
const ONCE_A_DAY = new Set(['active', 'active_partner', 'plans_view']);
const KEY = 'mydays:usage:';

const localDay = (now) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function alreadySentToday(event, now, storage) {
  if (!ONCE_A_DAY.has(event)) return false;
  try {
    if (storage.getItem(KEY + event) === localDay(now)) return true;
    storage.setItem(KEY + event, localDay(now));
  } catch {
    // sin almacenamiento (modo privado): se manda igual
  }
  return false;
}

/**
 * Avisa un evento. No espera respuesta ni muestra errores: si falla, no pasa nada.
 * @param {boolean} enabled - lo que eligió la persona en Ajustes (encendido salvo que lo apague)
 */
export function track(event, enabled, {
  base = API_URL, now = Date.now(), storage = globalThis.localStorage, fetchImpl = globalThis.fetch, channel,
} = {}) {
  if (!enabled || !base || !fetchImpl) return false;
  if (alreadySentToday(event, now, storage)) return false;
  const body = JSON.stringify({ event, channel: channel ?? (isPlayBuild() ? 'play' : 'web') });
  // keepalive: llega aunque la persona cierre la app justo después; sin credenciales ni token
  fetchImpl(`${base}/api/usage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'omit' })
    .catch(() => {});
  return true;
}
