// Antes de probar producción, despertamos el servidor: el plan gratis de Render lo duerme tras 15 min
// sin tráfico (y de 01:00 a 07:00 de Argentina no hay ping). Arrancar puede tardar más de 1 minuto y,
// sin esto, la prueba falla "en falso" esperando la invitación.
const API_URL = process.env.PROD_API_URL ?? 'https://mydays-server.onrender.com';

export default async function wakeServer() {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${API_URL}/actuator/health/liveness`, { signal: AbortSignal.timeout(60_000) });
      if (res.ok) return;
      if (res.headers.get('x-render-routing')?.includes('suspend')) {
        throw new Error('Render suspendió el servidor: revisá Render → Billing (¿se acabaron las horas gratis?).');
      }
    } catch (e) {
      if (e.message.startsWith('Render suspendió')) throw e;
    }
    await new Promise((r) => setTimeout(r, 5_000));
  }
  throw new Error(`El servidor ${API_URL} no despertó en 3 minutos.`);
}
