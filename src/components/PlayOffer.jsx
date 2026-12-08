import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store.jsx';
import { api, errorText } from '../lib/api.js';
import { billingOf } from '../lib/billing.js';
import { playService, playPrices, buyOnPlay, playPurchaseTokens } from '../lib/playBilling.js';
import { SubscriptionTerms } from '../screens/Privacy.jsx';

/** En la app de Google Play, los errores del "proveedor de pagos" son de Google, no de Mercado Pago. */
const playError = (err) => {
  if (err?.code === 'PAYMENT_PROVIDER_ERROR') return 'Google Play no respondió bien. Probá de nuevo en un rato.';
  if (err?.code === 'PURCHASE_NOT_FOUND') return 'Google Play no confirmó la compra. Si se te cobró, tocá “Ya compré, restaurar”.';
  return errorText(err);
};

/** El usuario cerró la hoja de pago de Google: no es un error. */
const isAbort = (err) => err?.name === 'AbortError';

/**
 * Comprar Premium dentro de la app de Google Play (guía `forms`): radios para el período, un solo botón
 * para pagar y el resultado anunciado con role="status" / role="alert". El precio lo pone Google en la moneda
 * de cada país; el servidor verifica cada compra con Google antes de dar Premium.
 */
export default function PlayOffer({ play }) {
  const { state, update, updateCloud } = useStore();
  const [service, setService] = useState(undefined); // undefined: buscando; null: no hay cobro de Google Play
  const [labels, setLabels] = useState({});
  const [period, setPeriod] = useState('YEARLY');
  const [busy, setBusy] = useState(null); // 'buy' | 'restore'
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const errorRef = useRef(null);

  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  useEffect(() => {
    if (!play?.enabled) return undefined;
    let alive = true;
    void playService().then(async (s) => {
      if (!alive) return;
      setService(s);
      if (s) setLabels(await playPrices(s, [play.monthly, play.yearly]).catch(() => ({})));
    });
    return () => { alive = false; };
  }, [play?.enabled, play?.monthly, play?.yearly]);

  if (!play?.enabled || service === null) {
    return (
      <p className="notice">
        {play?.enabled
          ? 'Para contratar Premium, abrí My Days desde Google Play y actualizala a la última versión.'
          : 'En la versión de Google Play todavía no se puede contratar Premium. Muy pronto vas a poder hacerlo desde acá.'}
      </p>
    );
  }

  const device = async () => {
    let { token, deviceId } = state.cloud;
    if (!token) {
      ({ token, deviceId } = await api.registerDevice());
      updateCloud({ token, deviceId });
    }
    return token;
  };

  // con Premium, la pantalla pasa sola a "Ya sos Premium"
  const activate = (me) => update({ plan: me.plan, billing: billingOf(me) });

  const buy = async (e) => {
    e.preventDefault();
    setBusy('buy');
    setError(null);
    setNotice(null);
    try {
      const token = await device();
      const { purchaseToken, done } = await buyOnPlay(period === 'YEARLY' ? play.yearly : play.monthly);
      try {
        const me = await api.verifyPlay(token, purchaseToken);
        await done(true);
        if (me.status === 'pending') setNotice('Google Play todavía está procesando el pago. Cuando se confirme, se activa Premium.');
        activate(me);
      } catch (err) {
        await done(false);
        throw err;
      }
    } catch (err) {
      if (!isAbort(err)) setError(err);
    } finally {
      setBusy(null);
    }
  };

  // Restaurar: lo que esta cuenta de Google ya compró (otro teléfono, app reinstalada, "Borrar todo").
  const restore = async () => {
    setBusy('restore');
    setError(null);
    setNotice(null);
    try {
      const purchases = await playPurchaseTokens(service);
      if (!purchases.length) {
        setNotice('No encontramos una suscripción a Premium en esta cuenta de Google.');
        return;
      }
      const token = await device();
      let last = null;
      for (const purchaseToken of purchases) {
        last = await api.verifyPlay(token, purchaseToken);
        if (last.plan === 'premium') break;
      }
      if (last.plan !== 'premium') setNotice('La suscripción de esta cuenta de Google ya terminó.');
      activate(last);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const price = (productId, per) => (
    <span className="period__price">{labels[productId] ?? '…'} <small>/ {per}</small></span>
  );

  return (
    <form className="offer" onSubmit={(e) => { void buy(e); }} aria-labelledby="plans-title" aria-busy={service === undefined}>
      <fieldset className="periods">
        <legend>Elegí cómo pagar</legend>
        <label className="period">
          <input type="radio" name="play-period" value="YEARLY" checked={period === 'YEARLY'} onChange={() => setPeriod('YEARLY')} />
          <span className="period__body"><strong>Anual</strong>{price(play.yearly, 'año')}</span>
        </label>
        <label className="period">
          <input type="radio" name="play-period" value="MONTHLY" checked={period === 'MONTHLY'} onChange={() => setPeriod('MONTHLY')} />
          <span className="period__body"><strong>Mensual</strong>{price(play.monthly, 'mes')}</span>
        </label>
      </fieldset>

      {error && <p className="notice notice--error" role="alert" tabIndex={-1} ref={errorRef}>{playError(error)}</p>}
      {notice && <output className="notice">{notice}</output>}

      <button type="submit" className="btn btn--primary btn--block" disabled={busy !== null || !service}>
        {busy === 'buy' ? 'Abriendo Google Play…' : 'Suscribirme'}
      </button>
      <button type="button" className="btn btn--soft btn--block" onClick={() => { void restore(); }} disabled={busy !== null || !service}>
        {busy === 'restore' ? 'Buscando tu compra…' : 'Ya compré, restaurar'}
      </button>
      <p className="disclaimer center">
        Pagás con Google Play, con el medio de pago de tu cuenta de Google. Se renueva sola; cancelá cuando quieras desde Ajustes o desde Google Play.
      </p>
      <details className="plan-terms">
        <summary>Condiciones de la suscripción</summary>
        <SubscriptionTerms play />
      </details>
    </form>
  );
}
