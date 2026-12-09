import { useStore } from '../state/store.jsx';
import SyncNotice from './SyncNotice.jsx';
import ReminderBanners from './ReminderBanner.jsx';
import Header from './Header.jsx';
import Icon from './Icons.jsx';
import Mascot from './Mascot.jsx';
import { Greeting } from '../screens/Home.jsx';
import { API_URL } from '../lib/config.js';
import { formatLong } from '../lib/dates.js';
import { pregnancyInfo, weeksText, babySize, TRIMESTER_TIPS, PREGNANCY_WARNING } from '../lib/pregnancy.js';

const TRIMESTER = { 1: 'Primer trimestre', 2: 'Segundo trimestre', 3: 'Tercer trimestre' };

function daysLeftText(n) {
  if (n > 0) return `Faltan ${n} ${n === 1 ? 'día' : 'días'}`;
  if (n === 0) return 'Es hoy';
  return 'Ya pasó la fecha probable';
}

/**
 * Hoy, en modo embarazo (Premium): semana de embarazo, fecha probable de parto y tamaño aproximado del bebé.
 * El anillo es un <progress> real (guía `progress-ring`): el lector de pantalla lee el avance y el texto del centro
 * queda oculto para no repetirlo.
 */
export default function PregnancyHome({ onSettings, onLog, onWithdraw, syncError }) {
  const { state, today } = useStore();
  const name = state.sharing.name?.trim();
  const info = pregnancyInfo(state.settings.pregnancyLmp, today);

  if (!info) {
    return (
      <section className="screen">
        <Header title={<Greeting name={name} today={today} />} onSettings={onSettings} />
        <div className="card center stack">
          <p>Para contar las semanas, cargá el primer día de tu última menstruación o la fecha probable de parto.</p>
          <button type="button" className="btn btn--primary" onClick={onSettings}>Ir a Ajustes</button>
        </div>
      </section>
    );
  }

  const baby = babySize(info.week);
  const percent = Math.round(info.progress * 100);
  const label = `${weeksText(info)} de embarazo`;
  let extraDays = 'recién cumplida';
  if (info.weekDay === 1) extraDays = 'y 1 día';
  else if (info.weekDay > 1) extraDays = `y ${info.weekDay} días`;

  return (
    <section className="screen">
      <Header title={<Greeting name={name} today={today} />} onSettings={onSettings} />
      <SyncNotice error={syncError} />
      <ReminderBanners onLog={onLog} />

      <div className="luni-say">
        <Mascot mood="love" size={64} interactive />
        <p className="bubble">{info.daysLeft >= 0 ? `¡Semana ${info.week}! Vas muy bien 💗` : 'Ya casi: cualquier día de estos 💗'}</p>
      </div>

      <div className="hero">
        <div className="preg-ring">
          <progress className="preg-ring__bar" value={percent} max="100" aria-label="Avance del embarazo"
            aria-valuetext={label} style={{ '--value': percent }} />
          <div className="preg-ring__center" aria-hidden="true">
            <span className="phase-chip phase-chip--pregnant">{TRIMESTER[info.trimester]}</span>
            <span className="ring__big">Semana {info.week}</span>
            <span className="ring__small">{extraDays}</span>
          </div>
        </div>
        <div className="hero__actions">
          <button type="button" className="btn btn--primary grow" onClick={() => onLog?.(today)}>Registrar cómo me siento</button>
        </div>
      </div>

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
          <strong>{percent}%</strong>
          <span className="widget__sub">{weeksText(info)}</span>
        </div>
      </div>

      {baby && (
        <div className="card baby-card">
          <span className="baby-card__emoji" aria-hidden="true">{baby.emoji}</span>
          <p>Tu bebé tiene más o menos el tamaño de <strong>{baby.size}</strong>.</p>
        </div>
      )}

      <div className="card stack">
        <h2 className="card__title">{TRIMESTER[info.trimester]}</h2>
        <p>{TRIMESTER_TIPS[info.trimester]}</p>
        <p className="notice">{PREGNANCY_WARNING}</p>
        <p className="disclaimer">Las semanas y la fecha probable son estimaciones a partir de tu última menstruación. Manda lo que te diga tu obstetra.</p>
      </div>

      {/* Res. 424/2020: el botón de arrepentimiento tiene que estar en la pantalla principal */}
      {API_URL && <button type="button" className="btn btn--soft btn--small withdraw-link" onClick={onWithdraw}>Botón de arrepentimiento</button>}
    </section>
  );
}
