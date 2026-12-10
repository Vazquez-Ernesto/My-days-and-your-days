import { useStore } from '../state/store.jsx';
import { timeAgo } from '../lib/partner.js';
import Mascot from './Mascot.jsx';

/**
 * Aviso tranquilo cuando no se puede sincronizar con la pareja.
 * Los datos nunca corren peligro (se guardan en el teléfono), así que no es una alerta:
 * es un <output>, que el lector de pantalla anuncia sin interrumpir (guía `accessibility`, live regions "polite").
 */
const pendingText = (n) => (n === 1 ? '1 respuesta del cuestionario espera' : `${n} respuestas del cuestionario esperan`);
const queuedText = (n) => (n === 1
  ? '1 envío a tu pareja espera conexión: sale solo cuando vuelva internet.'
  : `${n} envíos a tu pareja esperan conexión: salen solos cuando vuelva internet.`);

export default function SyncNotice({ error }) {
  const { state } = useStore();
  // ella solo sincroniza con el vínculo activo; él (pareja) lo decide quien lo muestra
  if (!error || (state.role !== 'partner' && state.cloud.status !== 'active')) return null;
  const pending = Object.values(state.quiz.days).filter((d) => d.mine && !d.sent).length;
  const last = state.cloud.lastSyncAt;

  let mood = 'worried';
  let title = 'No pudimos sincronizar';
  let text = 'Volvemos a intentar solos en un rato.';
  if (error.code === 'NETWORK') {
    title = 'Sin conexión';
    text = 'Lo que registres queda guardado y se envía cuando vuelvas a tener internet.';
  } else if (error.code === 'SERVER_DOWN') {
    mood = 'sleepy';
    title = 'El servidor de My Days está descansando';
    text = 'Tus datos están a salvo en este teléfono. Lo pendiente se envía solo cuando vuelva.';
  }

  return (
    <output className="card sync-notice">
      <Mascot mood={mood} size={48} />
      <span className="sync-notice__text">
        <strong>{title}</strong>
        <span className="muted small">{text}</span>
        {(last || pending > 0) && (
          <span className="muted small">
            {last && `Última sincronización: ${timeAgo(last)}.`}
            {pending > 0 && ` ${pendingText(pending)} para enviarse.`}
          </span>
        )}
        {error.queued > 0 && (
          <span className="muted small">{queuedText(error.queued)}</span>
        )}
      </span>
    </output>
  );
}
