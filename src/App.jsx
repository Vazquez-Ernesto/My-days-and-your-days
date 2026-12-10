import { lazy, Suspense, useEffect, useState } from 'react';
import { useStore } from './state/store.jsx';
import Home from './screens/Home.jsx';
import CalendarScreen from './screens/CalendarScreen.jsx';
import PinLock from './screens/PinLock.jsx';
import DayLogSheet from './components/DayLogSheet.jsx';

// Lo que no hace falta al abrir se descarga recién cuando se usa (guía `performance`: code-splitting).
// El service worker igual guarda todo al instalarse, así que también anda sin internet.
const Onboarding = lazy(() => import('./screens/Onboarding.jsx'));
const Me = lazy(() => import('./screens/Me.jsx'));
const Reminders = lazy(() => import('./screens/Reminders.jsx'));
const Settings = lazy(() => import('./screens/Settings.jsx'));
const Plans = lazy(() => import('./screens/Plans.jsx'));
const Withdrawal = lazy(() => import('./components/Withdrawal.jsx'));
const InviteSheet = lazy(() => import('./components/InviteSheet.jsx'));
const Quiz = lazy(() => import('./screens/Quiz.jsx'));
const PartnerHome = lazy(() => import('./screens/partner/PartnerHome.jsx'));
const PartnerCalendar = lazy(() => import('./screens/partner/PartnerCalendar.jsx'));
const PartnerReminders = lazy(() => import('./screens/partner/PartnerReminders.jsx'));
const PartnerSettings = lazy(() => import('./screens/partner/PartnerSettings.jsx'));

/** Mientras baja una pantalla (en general, instantáneo: ya está en el teléfono). */
const Loading = () => <div className="screen" aria-busy="true" />;
import { buildSnapshot } from './lib/partner.js';
import { useCloudSync } from './lib/useCloudSync.js';
import { useBilling } from './lib/useBilling.js';
import { isReturnFromCheckout } from './lib/billing.js';
import { readAction, clearAction, clearBadge } from './lib/deepLinks.js';
import { track } from './lib/usage.js';
import { registerDailySync } from './lib/periodicSync.js';
import Icon from './components/Icons.jsx';
import { permission, showNotification } from './lib/notifications.js';
import { isTimeReached } from './lib/reminders.js';

// Envía como notificación del sistema los recordatorios de hoy cuya hora ya llegó.
function useReminderNotifications() {
  const { state, reminders, markNotified, notificationsEnabled: enabled } = useStore();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60_000); // revisamos cada minuto
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!enabled || permission() !== 'granted' || state.cloud.pushEnabled) return; // con push, avisa el servidor
    const now = new Date();
    const pending = reminders.filter((r) => !state.notified.includes(r.id) && isTimeReached(r.time, now));
    if (!pending.length) return;
    pending.forEach((r) => showNotification(r.title, { body: r.body, tag: r.type }).catch(() => {}));
    markNotified(pending.map((r) => r.id));
  }, [enabled, reminders, state.notified, markNotified, tick]);
}

/** Periodic Sync: el chequeo diario del service worker (también cuando el service worker recién toma el control). */
function useDailySync() {
  useEffect(() => {
    const sw = navigator.serviceWorker;
    const run = () => { registerDailySync().catch(() => {}); };
    run();
    sw?.addEventListener('controllerchange', run);
    return () => sw?.removeEventListener('controllerchange', run);
  }, []);
}

function useTheme(theme) {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = resolved;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', resolved === 'dark' ? '#0b1430' : '#fff5f8');
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}

const PARTNER_TABS = [
  { id: 'home', label: 'Hoy', icon: 'heart' },
  { id: 'calendar', label: 'Calendario', icon: 'calendar' },
  { id: 'reminders', label: 'Avisos', icon: 'bell' },
];

const TABS = [
  { id: 'home', label: 'Hoy', icon: 'heart' },
  { id: 'calendar', label: 'Calendario', icon: 'calendar' },
  { id: 'log', label: 'Registrar', icon: 'plus', action: true },
  { id: 'reminders', label: 'Recordatorios', short: 'Avisos', icon: 'bell' },
  { id: 'me', label: 'Yo', icon: 'user' },
];

export default function App() {
  const { state, can, today } = useStore();
  const [tab, setTab] = useState('home');
  const [logDate, setLogDate] = useState(null);
  // si volvemos de pagar en Mercado Pago, abrimos directo la pantalla del plan
  const [showPlans, setShowPlans] = useState(() => isReturnFromCheckout());
  const [showSettings, setShowSettings] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);
  // botón de arrepentimiento: también se abre con ./?accion=arrepentimiento (link de la presentación),
  // aunque el teléfono no haya pasado la bienvenida (Res. 424/2020: sin registrarse)
  const [showWithdrawal, setShowWithdrawal] = useState(() => readAction() === 'arrepentimiento');
  useTheme(state.settings.theme);
  useReminderNotifications();
  useDailySync();
  const { syncNow, error: syncError } = useCloudSync();
  const billing = useBilling(state.onboarded && state.role !== 'partner');

  // Links directos (atajos del ícono, notificaciones): ./?accion=registrar | calendario
  useEffect(() => {
    if (!state.onboarded) return;
    const action = readAction();
    if (!action || action === 'arrepentimiento') return;
    clearAction();
    if (action === 'calendario') setTab('calendar');
    if (action === 'registrar' && state.role !== 'partner') setLogDate(today);
  }, [state.onboarded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Métricas anónimas: "un teléfono usó la app hoy" (una vez por día, sin decir cuál)
  const usageOn = state.settings.usageStats !== false;
  useEffect(() => {
    if (!state.onboarded) return undefined;
    const event = state.role === 'partner' ? 'active_partner' : 'active';
    track(event, usageOn);
    const onVisible = () => { if (document.visibilityState === 'visible') track(event, usageOn); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [state.onboarded, state.role, usageOn]);

  // Al abrir la app (o volver a ella) se limpia el globito del ícono
  useEffect(() => {
    clearBadge();
    const onVisible = () => { if (document.visibilityState === 'visible') clearBadge(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const closeWithdrawal = () => {
    setShowWithdrawal(false);
    if (readAction() === 'arrepentimiento') clearAction();
  };
  const withdrawal = showWithdrawal && <Suspense fallback={null}><Withdrawal onClose={closeWithdrawal} /></Suspense>;

  if (!state.onboarded) return <div className="app"><Suspense fallback={<Loading />}><Onboarding /></Suspense>{withdrawal}</div>;
  if (state.settings.pin && can('pinLock') && !unlocked) {
    return <div className="app"><PinLock pin={state.settings.pin} onUnlock={() => setUnlocked(true)} /></div>;
  }

  const isPartner = state.role === 'partner' && state.partner.snapshot;
  const nav = {
    onLog: setLogDate, onUpgrade: () => setShowPlans(true), onSettings: () => setShowSettings(true),
    onInvite: () => setShowInvite(true), onPreview: () => setShowPreview(true), onSync: syncNow, syncError,
    onQuiz: () => setShowQuiz(true), onWithdraw: () => setShowWithdrawal(true),
  };
  const screens = isPartner ? {
    home: <PartnerHome snapshot={state.partner.snapshot} {...nav} />,
    calendar: <PartnerCalendar {...nav} />,
    reminders: <PartnerReminders {...nav} />,
  } : {
    home: <Home {...nav} />,
    calendar: <CalendarScreen {...nav} />,
    reminders: <Reminders {...nav} />,
    me: <Me {...nav} />,
  };
  const tabs = isPartner ? PARTNER_TABS : TABS;
  const SettingsScreen = isPartner ? PartnerSettings : Settings;
  let content = screens[tab] ?? screens.home;
  if (showSettings) content = <SettingsScreen {...nav} onBack={() => setShowSettings(false)} />;
  if (showPreview) content = <PartnerHome snapshot={buildSnapshot(state)} preview onClose={() => setShowPreview(false)} />;
  if (showQuiz) content = <Quiz onBack={() => setShowQuiz(false)} />;

  return (
    <div className="app">
      <main className="app__main" key={`${tab}-${showSettings}-${showPreview}-${showQuiz}`}><Suspense fallback={<Loading />}>{content}</Suspense></main>
      <nav className="tabbar" aria-label="Navegación principal">
        {tabs.map((t) => (
          <button key={t.id}
            className={`tabbar__btn ${t.action ? 'tabbar__btn--action' : ''} ${tab === t.id && !showSettings && !showPreview && !showQuiz ? 'is-on' : ''}`}
            onClick={() => {
              if (t.action) return setLogDate(today);
              setShowSettings(false);
              setShowPreview(false);
              setShowQuiz(false);
              setTab(t.id);
            }}>
            <span className="tabbar__icon"><Icon name={t.icon} size={t.action ? 20 : 22} strokeWidth={t.action ? 3 : 2} /></span>
            {/* el nombre accesible es el texto visible (WCAG 2.5.3) */}
            <span className="tabbar__label">{t.short ?? t.label}</span>
          </button>
        ))}
      </nav>
      {withdrawal}
      {logDate && <DayLogSheet key={logDate} date={logDate} onClose={() => setLogDate(null)} />}
      <Suspense fallback={null}>
        {showPlans && <Plans onClose={() => setShowPlans(false)} returning={billing.returning} onRefresh={billing.refresh}
          onWithdraw={() => setShowWithdrawal(true)} />}
        {showInvite && <InviteSheet onClose={() => setShowInvite(false)} />}
      </Suspense>
    </div>
  );
}
