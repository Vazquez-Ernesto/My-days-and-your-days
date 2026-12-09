import Icon from './Icons.jsx';
import { formatLong } from '../lib/dates.js';
import { weeksText, babySize } from '../lib/pregnancy.js';

export const TRIMESTER = { 1: 'Primer trimestre', 2: 'Segundo trimestre', 3: 'Tercer trimestre' };

function daysLeftText(n) {
  if (n > 0) return `Faltan ${n} ${n === 1 ? 'día' : 'días'}`;
  if (n === 0) return 'Es hoy';
  return 'Ya pasó la fecha probable';
}

/**
 * Anillo de semanas (guía `progress-ring`): un <progress> real; el lector de pantalla lee el avance
 * (aria-valuetext) y el texto del centro queda oculto para no repetirlo.
 */
export function PregnancyRing({ info, label = 'Avance del embarazo' }) {
  const percent = Math.round(info.progress * 100);
  let extraDays = 'recién cumplida';
  if (info.weekDay === 1) extraDays = 'y 1 día';
  else if (info.weekDay > 1) extraDays = `y ${info.weekDay} días`;
  return (
    <div className="preg-ring">
      <progress className="preg-ring__bar" value={percent} max="100" aria-label={label}
        aria-valuetext={`${weeksText(info)} de embarazo`} style={{ '--value': percent }} />
      <div className="preg-ring__center" aria-hidden="true">
        <span className="phase-chip phase-chip--pregnant">{TRIMESTER[info.trimester]}</span>
        <span className="ring__big">Semana {info.week}</span>
        <span className="ring__small">{extraDays}</span>
      </div>
    </div>
  );
}

/** Fecha probable de parto y avance. */
export function PregnancyWidgets({ info }) {
  return (
    <div className="widgets">
      <div className="widget widget--period">
        <span className="widget__icon"><Icon name="calendar" size={18} /></span>
        <small>Fecha probable de parto</small>
        <strong>{formatLong(info.dueDate)} de {info.dueDate.slice(0, 4)}</strong>
        <span className="widget__sub">{daysLeftText(info.daysLeft)}</span>
      </div>
      <div className="widget widget--fertile">
        <span className="widget__icon"><Icon name="heart" size={18} /></span>
        <small>Embarazo</small>
        <strong>{Math.round(info.progress * 100)}%</strong>
        <span className="widget__sub">{weeksText(info)}</span>
      </div>
    </div>
  );
}

/** "El bebé tiene más o menos el tamaño de una palta". */
export function BabyCard({ info, lead = 'Tu bebé' }) {
  const baby = babySize(info.week);
  if (!baby) return null;
  return (
    <div className="card baby-card">
      <span className="baby-card__emoji" aria-hidden="true">{baby.emoji}</span>
      <p>{lead} tiene más o menos el tamaño de <strong>{baby.size}</strong>.</p>
    </div>
  );
}
