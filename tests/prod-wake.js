// Antes de probar producción, despertamos el servidor: el plan gratis de Render lo duerme tras 15 min
// sin tráfico (y de 01:00 a 07:00 de Argentina no hay ping). Arrancar puede tardar más de 1 minuto y,
// sin esto, la prueba falla "en falso" esperando la invitación.
const API_URL = process.env.PROD_API_URL ?? 'https://mydays-server.onrender.com';
const SUSPENDED = 'Render suspendió el servidor: revisá Render → Billing (¿se acabaron las horas gratis?).';

/** true = despierto; false = todavía no (reintentar). Si Render lo suspendió, falla enseguida. */
async function isAwake() {
  try {
    const res = await fetch(`${API_URL}/actuator/health/liveness`, { signal: AbortSignal.timeout(60_000) });
    if (res.headers.get('x-render-routing')?.includes('suspend')) throw new Error(SUSPENDED);
    return res.ok;
  } catch (e) {
    if (e.message === SUSPENDED) throw e;
    return false; // arrancando, timeout o error de red: reintentar
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Reintenta cada 5 s hasta 3 minutos (recursivo: un intento por vez). */
async function waitUntilAwake(deadline) {
  if (await isAwake()) return;
  if (Date.now() > deadline) throw new Error(`El servidor ${API_URL} no despertó en 3 minutos.`);
  await sleep(5_000);
  return waitUntilAwake(deadline);
}

export default function wakeServer() {
  return waitUntilAwake(Date.now() + 180_000);
}
