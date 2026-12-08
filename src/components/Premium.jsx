import { useStore } from '../state/store.jsx';

/** Muestra el contenido si el plan lo permite; si no, una tarjeta con candado. */
export function PremiumGate({ feature, title, onUpgrade, children }) {
  const { can } = useStore();
  if (can(feature)) return children;
  return (
    <div className="card locked">
      <span className="locked__icon">🔒</span>
      <div>
        <strong>{title}</strong>
        <p className="muted">Disponible en Premium</p>
      </div>
      <button className="btn btn--small" onClick={onUpgrade}>Ver</button>
    </div>
  );
}

/**
 * Invitación a Premium en el plan gratis. NO es publicidad de terceros: la app no tiene anuncios
 * (así lo declaramos en Google Play), por eso no se rotula "Anuncio" ni Premium promete "sin anuncios".
 */
export function PremiumPromo({ onUpgrade }) {
  const { can } = useStore();
  if (can('hidePromo')) return null;
  return (
    <button className="promo" onClick={onUpgrade} aria-label="Probar Premium">
      <span className="promo__badge">Premium</span>
      <span className="promo__icon" aria-hidden="true">✨</span>
      <span className="promo__text">
        <strong>Probá Premium 7 días gratis</strong>
        <small>Estadísticas, patrones de síntomas y vista anual</small>
      </span>
      <span className="promo__go" aria-hidden="true">→</span>
    </button>
  );
}

export function PremiumBadge() {
  return <span className="badge">PREMIUM</span>;
}
