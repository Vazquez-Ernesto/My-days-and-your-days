// Links directos a una acción de la app (atajos del ícono, notificaciones): ./?accion=registrar
export const ACTIONS = ['registrar', 'calendario', 'arrepentimiento'];

/** Lee la acción pedida en la URL (o null). */
export function readAction(search = window.location.search) {
  const a = new URLSearchParams(search).get('accion');
  return ACTIONS.includes(a) ? a : null;
}

/** Saca ?accion=… de la URL (para que recargar no la repita), conservando el resto. */
export function clearAction(loc = window.location) {
  const params = new URLSearchParams(loc.search);
  params.delete('accion');
  const qs = params.toString();
  const query = qs ? '?' + qs : '';
  history.replaceState(null, '', loc.pathname + query + loc.hash);
}

/** Qué acción abre cada notificación al tocarla (según su tag). */
export function actionForTag(tag = '') {
  if (/^(no-log|late|period-end|pill)/.test(tag)) return 'registrar';
  if (/^(daynote|period-soon|period-today|fertile|ovulation)/.test(tag)) return 'calendario';
  return null;
}

/** Badging API: el globito en el ícono de la app (iPhone 16.4+ con notificaciones, Android, compu). */
export function clearBadge(nav = navigator) {
  nav.clearAppBadge?.().catch(() => {});
}
