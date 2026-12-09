import { useStore } from '../state/store.jsx';
import SyncNotice from './SyncNotice.jsx';
import ReminderBanners from './ReminderBanner.jsx';
import Header from './Header.jsx';
import Mascot from './Mascot.jsx';
import { Greeting } from '../screens/Home.jsx';
import { API_URL } from '../lib/config.js';
import { pregnancyInfo, TRIMESTER_TIPS, PREGNANCY_WARNING } from '../lib/pregnancy.js';
import { PregnancyRing, PregnancyWidgets, BabyCard, TRIMESTER } from './PregnancyParts.jsx';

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
        <PregnancyRing info={info} />
        <div className="hero__actions">
          <button type="button" className="btn btn--primary grow" onClick={() => onLog?.(today)}>Registrar cómo me siento</button>
        </div>
      </div>

      <PregnancyWidgets info={info} />

      <BabyCard info={info} />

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
