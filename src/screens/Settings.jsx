import { lazy, Suspense, useState } from 'react';
import { useStore } from '../state/store.jsx';
import { Stepper } from '../components/Stepper.jsx';
import { billingSummary } from '../lib/billing.js';
import { API_URL } from '../lib/config.js';
import { formatLong, todayISO } from '../lib/dates.js';
import { PremiumGate, PremiumBadge } from '../components/Premium.jsx';
import Header from '../components/Header.jsx';
const Report = lazy(() => import('./Report.jsx'));
const Backup = lazy(() => import('./Backup.jsx'));
const Privacy = lazy(() => import('./Privacy.jsx'));
import PartnerShareCard from '../components/PartnerShareCard.jsx';
import ProfileCard from '../components/ProfileCard.jsx';
import { PLANS } from '../state/plans.js';
import { useInstallPrompt, isStandalone, isIOS } from '../lib/install.js';
import DeleteAll from '../components/DeleteAll.jsx';
import UsageToggle from '../components/UsageToggle.jsx';
import GoalCard from '../components/GoalCard.jsx';

function InstallCard() {
  const { available, install } = useInstallPrompt();
  if (isStandalone()) return null;
  if (available) {
    return (
      <div className="card row row--between">
        <div><h3>Instalar My Days</h3><p className="muted small">Abrila desde tu inicio, incluso sin internet.</p></div>
        <button className="btn btn--primary btn--small" onClick={install}>Instalar</button>
      </div>
    );
  }
  if (isIOS()) {
    return (
      <div className="card">
        <h3>Instalar en iPhone</h3>
        <p className="muted small">Tocá <strong>Compartir</strong> y después <strong>Agregar a inicio</strong>.</p>
      </div>
    );
  }
  return null;
}


export default function Settings({ onUpgrade, onBack, onInvite, onPreview, onWithdraw }) {
  const { state, updateSettings } = useStore();
  const { settings } = state;
  const [pinDraft, setPinDraft] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);

  if (showReport) return <Suspense fallback={null}><Report onBack={() => setShowReport(false)} /></Suspense>;
  if (showPrivacy) return <Suspense fallback={null}><Privacy onBack={() => setShowPrivacy(false)} /></Suspense>;
  if (showBackup) return <Suspense fallback={null}><Backup onBack={() => setShowBackup(false)} /></Suspense>;

  return (
    <section className="screen">
      <Header title="Ajustes" onBack={onBack} />

      <div className="card plan-card">
        <div>
          <p className="muted small">Tu plan</p>
          <strong>{PLANS[state.plan].name}</strong> {state.plan === 'premium' && <PremiumBadge />}
          {state.billing && <p className="muted small">{billingSummary(state.billing, (i) => formatLong(todayISO(new Date(i))))}</p>}
        </div>
        {state.plan === 'free'
          ? <button className="btn btn--primary btn--small" onClick={onUpgrade}>Mejorar</button>
          : <button className="btn btn--outline btn--small" onClick={onUpgrade}>Administrar</button>}
      </div>

      <ProfileCard />

      <GoalCard onUpgrade={onUpgrade} />

      <PartnerShareCard onInvite={onInvite} onPreview={onPreview} />

      <InstallCard />

      <div className="card">
        <h3>Apariencia</h3>
        <div className="segmented">
          {[['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Noche']].map(([id, label]) => (
            <button key={id} className={settings.theme === id ? 'is-on' : ''} onClick={() => updateSettings({ theme: id })}>{label}</button>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Tu ciclo</h3>
        <p className="muted small">Se usa hasta que haya historial suficiente para calcular promedios reales.</p>
        <div className="setting-row"><span>Duración del ciclo</span>
          <Stepper value={settings.cycleLength} min={20} max={45} unit="d" onChange={(v) => updateSettings({ cycleLength: v })} /></div>
        <div className="setting-row"><span>Duración del período</span>
          <Stepper value={settings.periodLength} min={2} max={10} unit="d" onChange={(v) => updateSettings({ periodLength: v })} /></div>
      </div>

      <PremiumGate feature="pinLock" title="Bloqueo con PIN" onUpgrade={onUpgrade}>
        <div className="card">
          <h3>Bloqueo con PIN</h3>
          {settings.pin ? (
            <div className="row row--between"><span>PIN activo</span>
              <button className="btn btn--outline btn--small" onClick={() => updateSettings({ pin: null })}>Quitar</button></div>
          ) : (
            <div className="row">
              <input className="input" inputMode="numeric" maxLength={4} placeholder="4 dígitos" value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))} />
              <button className="btn btn--primary btn--small" disabled={pinDraft.length !== 4}
                onClick={() => { updateSettings({ pin: pinDraft }); setPinDraft(''); }}>Activar</button>
            </div>
          )}
        </div>
      </PremiumGate>

      <PremiumGate feature="export" title="Informe para tu médica/o" onUpgrade={onUpgrade}>
        <button type="button" className="card stats-entry" onClick={() => setShowReport(true)}>
          <span className="stats-entry__icon" aria-hidden="true">🩺</span>
          <span className="grow">
            <strong>Informe para tu médica/o</strong>
            <small className="muted">Resumen de tus ciclos para llevar a la consulta, en PDF o planilla</small>
          </span>
          <span aria-hidden="true">›</span>
        </button>
      </PremiumGate>


      <div className="card">
        <h3>Datos</h3>
        <p className="muted small">Tus registros se guardan en este teléfono. Con tu pareja se comparte solo lo que elegís, cifrado.</p>
        <div className="row row--wrap">
          <button type="button" className="btn btn--soft btn--small" onClick={() => setShowBackup(true)}>Copia de seguridad</button>
          <button type="button" className="btn btn--soft btn--small" onClick={() => setShowPrivacy(true)}>Privacidad y términos</button>
          {API_URL && <button type="button" className="btn btn--soft btn--small" onClick={onWithdraw}>Botón de arrepentimiento</button>}
        </div>
        <UsageToggle />
        <DeleteAll serverNote="También se borra del servidor lo que compartiste con tu pareja (se desvinculan), tus avisos y, si tenías Premium, se cancela la suscripción." />
      </div>
    </section>
  );
}
