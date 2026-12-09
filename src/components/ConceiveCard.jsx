import { useStore } from '../state/store.jsx';
import { formatShort } from '../lib/dates.js';
import { cyclesTrying, CONSULT_AFTER_CYCLES } from '../lib/pregnancy.js';

/** Hoy, en modo "buscando embarazo" (Premium): los mejores días y cuántos ciclos lleva buscando. */
export default function ConceiveCard({ fertile }) {
  const { state, periods, updateSettings } = useStore();
  const cycles = cyclesTrying(periods, state.settings.conceiveSince);
  const last = periods.at(-1);

  let best = 'Registrá tu período para calcular tus mejores días.';
  if (fertile?.active) best = `Hoy es uno de tus mejores días: hasta el ${formatShort(fertile.end)}.`;
  else if (fertile) best = `Tus mejores días: del ${formatShort(fertile.start)} al ${formatShort(fertile.end)}.`;

  const positive = () => updateSettings({ goal: 'pregnant', pregnancyLmp: last?.start ?? null });

  return (
    <div className="card stack conceive-card">
      <div className="row row--between">
        <h2 className="card__title">Buscando embarazo</h2>
        {cycles > 0 && <span className="chance-pill chance-pill--media">Ciclo {cycles}</span>}
      </div>
      <p><strong>{best}</strong></p>
      <p className="muted small">Tener relaciones cada uno o dos días durante la ventana fértil aumenta las chances. El día de la ovulación es una estimación.</p>
      {cycles >= CONSULT_AFTER_CYCLES && (
        <p className="notice">Llevás un año buscando: es un buen momento para consultar (si tenés más de 35, conviene hacerlo a los 6 meses).</p>
      )}
      <button type="button" className="btn btn--soft" onClick={positive}>¡Dio positivo! Pasar a modo embarazo</button>
    </div>
  );
}
