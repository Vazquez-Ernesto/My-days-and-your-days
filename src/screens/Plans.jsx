import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store.jsx';
import { PLANS, COMPARE } from '../state/plans.js';
import { api, errorText, ApiError } from '../lib/api.js';
import { API_URL } from '../lib/config.js';
import { formatLong, todayISO } from '../lib/dates.js';
import { formatArs, formatUsd, yearlySaving, billingSummary, safeCheckoutUrl, billingOf, rateText, providerName } from '../lib/billing.js';
import { SubscriptionTerms } from './Privacy.jsx';
import { isPlayBuild } from '../lib/distribution.js';
import { track } from '../lib/usage.js';
import Mascot from '../components/Mascot.jsx';
import PlayOffer from '../components/PlayOffer.jsx';
import { RecoveryCode, RecoverForm } from '../components/Recovery.jsx';

const LOCAL_PRICES = {
  enabled: false,
  trialDays: PLANS.premium.trialDays,
  monthly: { usd: PLANS.premium.monthly.price, ars: null },
  yearly: { usd: PLANS.premium.yearly.price, ars: null },
};

const dateOf = (instant) => formatLong(todayISO(new Date(instant)));

function Cell({ value }) {
  if (value === true) return <><span aria-hidden="true">✓</span><span className="visually-hidden">Incluido</span></>;
  if (value === false) return <><span aria-hidden="true" className="muted">—</span><span className="visually-hidden">No incluido</span></>;
  return value;
}

/** Tabla Gratis vs Premium (guía `responsive-table`: tabla real con encabezados y caption). */
function CompareTable() {
  return (
    <section className="compare-wrap" aria-labelledby="compare-caption">
      <table className="compare-table">
        <caption id="compare-caption">Qué incluye cada plan</caption>
        <thead>
          <tr><th scope="col"><span className="visually-hidden">Función</span></th><th scope="col">Gratis</th><th scope="col">Premium</th></tr>
        </thead>
        <tbody>
          {COMPARE.map(([name, free, premium]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td><Cell value={free} /></td>
              <td className="is-premium"><Cell value={premium} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Formulario para suscribirse: elegir período (radios) y email de Mercado Pago (guía `forms`). */
function Offer({ prices, onDemo }) {
  const { state, updateCloud } = useStore();
  const [period, setPeriod] = useState('YEARLY');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const errorRef = useRef(null);
  const saving = yearlySaving(prices);
  const trial = prices.trialDays;
  const submitLabel = trial ? `Probar ${trial} días gratis` : 'Suscribirme';

  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  const submit = async (e) => {
    e.preventDefault();
    if (!prices.enabled) return onDemo();
    setBusy(true);
    setError(null);
    try {
      let { token, deviceId } = state.cloud;
      if (!token) {
        ({ token, deviceId } = await api.registerDevice());
        updateCloud({ token, deviceId });
      }
      const { checkoutUrl } = await api.checkout(token, period, email);
      const target = safeCheckoutUrl(checkoutUrl);
      if (!target) throw new ApiError(0, 'PAYMENT_PROVIDER_ERROR');
      window.location.assign(target); // Mercado Pago: ahí se carga la tarjeta o se paga con saldo
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  const option = (id, title, price) => (
    <label className="period" key={id}>
      <input type="radio" name="period" value={id} checked={period === id} onChange={() => setPeriod(id)} />
      <span className="period__body">
        <strong>{title}{id === 'YEARLY' && saving > 0 && <em className="period__badge">Ahorrás {saving}%</em>}</strong>
        <span className="period__price">{formatUsd(price.usd)} <small>/ {id === 'YEARLY' ? 'año' : 'mes'}</small></span>
        {price.ars != null && <small className="muted">Se cobra {formatArs(price.ars)} por {id === 'YEARLY' ? 'año' : 'mes'}</small>}
        {id === 'YEARLY' && <small className="muted">Equivale a {formatUsd(price.usd / 12)} por mes</small>}
      </span>
    </label>
  );

  return (
    <form className="offer" onSubmit={(e) => { void submit(e); }} aria-labelledby="plans-title">
      <fieldset className="periods">
        <legend>Elegí cómo pagar</legend>
        {option('YEARLY', 'Anual', prices.yearly)}
        {option('MONTHLY', 'Mensual', prices.monthly)}
      </fieldset>

      {prices.enabled && (
        <div className="field">
          <label htmlFor="mp-email">Tu email de Mercado Pago</label>
          <input id="mp-email" name="email" type="email" className="input" required autoComplete="email" inputMode="email"
            autoCapitalize="none" autoCorrect="off" spellCheck="false" enterKeyHint="go" maxLength={254}
            aria-describedby="mp-email-help" value={email} onChange={(e) => { setEmail(e.target.value); setError(null); }} />
          <small id="mp-email-help" className="muted">Lo usa Mercado Pago para mandarte los comprobantes. No lo guardamos.</small>
        </div>
      )}

      {error && <p className="notice notice--error" role="alert" tabIndex={-1} ref={errorRef}>{errorText(error)}</p>}

      <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
        {busy ? 'Abriendo Mercado Pago…' : submitLabel}
      </button>
      <p className="disclaimer center">
        {prices.enabled
          ? <>{rateText(prices.rate) && <>{rateText(prices.rate)} </>}Pagás con Mercado Pago (tarjeta, débito o saldo). {trial ? `No se cobra nada durante los ${trial} días de prueba. ` : ''}Cancelá cuando quieras desde Ajustes.</>
          : <>Demo: los pagos todavía no están habilitados y no se realiza ningún cobro.</>}
      </p>
      <details className="plan-terms">
        <summary>Condiciones de la suscripción</summary>
        <SubscriptionTerms />
      </details>
    </form>
  );
}

/** Ya es Premium: estado de la suscripción y cancelar. */
function Manage({ onClose, onWithdraw }) {
  const { state, update } = useStore();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const summary = billingSummary(state.billing, dateOf);
  const fromServer = Boolean(state.billing);
  const onPlay = state.billing?.provider === 'play';
  const keepRef = useRef(null);
  // al pedir confirmación, el foco va a la opción segura (guía `dialog`)
  useEffect(() => { if (confirming) keepRef.current?.focus(); }, [confirming]);

  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      const me = await api.cancelBilling(state.cloud.token);
      update({ plan: me.plan, billing: billingOf(me) });
      setConfirming(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="manage">
      <output className="manage__status">{summary ?? 'Tenés todas las funciones Premium.'}</output>
      {fromServer && state.billing.amountArs != null && state.billing.status === 'authorized' && (
        <p className="muted small">{formatArs(state.billing.amountArs)} por {state.billing.period === 'YEARLY' ? 'año' : 'mes'}, con Mercado Pago</p>
      )}
      {onPlay && (
        <p className="muted small">
          Con Google Play. También la podés ver en{' '}
          <a href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noopener noreferrer">Google Play → Pagos y suscripciones</a>.
        </p>
      )}
      {error && <p className="notice notice--error" role="alert">{errorText(error)}</p>}
      {fromServer && state.billing.status === 'authorized' && (confirming ? (
        <div className="manage__confirm">
          <p id="cancel-help">No se te va a cobrar más. Seguís con Premium hasta {state.billing.nextPaymentAt ? `el ${dateOf(state.billing.nextPaymentAt)}` : 'el final del período'}.</p>
          <div className="row">
            <button type="button" className="btn btn--soft" onClick={() => setConfirming(false)} ref={keepRef}>Mantener Premium</button>
            <button type="button" className="btn btn--danger" onClick={() => { void cancel(); }} disabled={busy} aria-describedby="cancel-help">
              {busy ? 'Cancelando…' : 'Sí, cancelar'}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn--outline btn--block" onClick={() => setConfirming(true)}>Cancelar suscripción</button>
      ))}
      {fromServer && state.cloud.token && <RecoveryCode />}
      {fromServer && <button type="button" className="btn btn--link withdraw-link" onClick={onWithdraw}>Botón de arrepentimiento</button>}
      {!fromServer && (
        <button type="button" className="btn btn--outline btn--block" onClick={() => { update({ plan: 'free' }); onClose(); }}>
          Volver a Gratis (demo)
        </button>
      )}
    </div>
  );
}

export default function Plans({ onClose, returning = false, onRefresh, onWithdraw }) {
  const { state, update } = useStore();
  const dialog = useRef(null);
  const [prices, setPrices] = useState(LOCAL_PRICES);
  const [checking, setChecking] = useState(false);
  const isPremium = state.plan === 'premium';
  const playBuild = isPlayBuild();
  const canWithdrawHere = playBuild ? prices.play?.enabled : prices.enabled;

  // guía `dialog`: <dialog> nativo abierto con showModal() (foco, Esc y gesto atrás los maneja el navegador)
  useEffect(() => {
    const d = dialog.current;
    if (!d.open) d.showModal();
    const closed = () => onClose();
    d.addEventListener('close', closed);
    return () => d.removeEventListener('close', closed);
  }, [onClose]);

  // métricas anónimas: "alguien vio Premium hoy" (no al volver de pagar)
  const usageOn = state.settings.usageStats !== false;
  useEffect(() => { if (!returning) track('plans_view', usageOn); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!API_URL) return;
    api.getPrices().then((p) => p && setPrices(p)).catch(() => {});
  }, []);

  const recheck = async () => {
    setChecking(true);
    await onRefresh?.();
    setChecking(false);
  };

  let mood = 'sparkle';
  let title = 'My Days Premium';
  let lead = 'Conocé tu ciclo a fondo: estadísticas, patrones e informe para tu médica/o.';
  if (returning) { mood = 'wait'; title = 'Confirmando tu pago…'; lead = 'Estamos esperando la confirmación de Mercado Pago. Tarda unos segundos.'; }
  else if (isPremium) { mood = 'party'; title = 'Ya sos Premium 🎉'; lead = 'Gracias por apoyar My Days.'; }
  else if (state.billing?.status === 'pending') { mood = 'wait'; lead = `Todavía no nos llegó la confirmación de ${providerName(state.billing)}. Si ya pagaste, se activa sola en unos minutos.`; }

  return (
    <dialog ref={dialog} className="plans" aria-labelledby="plans-title">
      <form method="dialog" className="plans__close">
        <button type="submit" className="icon-btn" aria-label="Cerrar">✕</button>
      </form>
      <Mascot mood={mood} size={96} className="plans__luni" />
      <h1 id="plans-title">{title}</h1>
      {returning ? <output className="muted plans__lead">{lead}</output> : <p className="muted">{lead}</p>}

      {!returning && (isPremium
        ? <Manage onClose={() => dialog.current?.close()} onWithdraw={onWithdraw} />
        : <>
            {state.billing?.status === 'pending' && (
              <button type="button" className="btn btn--soft btn--block" onClick={() => { void recheck(); }} disabled={checking}>
                {checking ? 'Revisando…' : 'Ya pagué, revisar de nuevo'}
              </button>
            )}
            {playBuild
              // Google Play exige cobrar las suscripciones con su sistema: ahí no se ofrece Mercado Pago
              ? <PlayOffer play={prices.play} />
              : <Offer prices={prices} onDemo={() => { update({ plan: 'premium' }); dialog.current?.close(); }} />}
            {prices.enabled && <RecoverForm />}
            {canWithdrawHere && <button type="button" className="btn btn--link withdraw-link" onClick={onWithdraw}>Botón de arrepentimiento</button>}
          </>)}

      {!returning && <CompareTable />}
    </dialog>
  );
}
