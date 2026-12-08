import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store.jsx';
import { api, errorText } from '../lib/api.js';
import { billingOf, canWithdraw, formatArs } from '../lib/billing.js';
import { formatLong, todayISO } from '../lib/dates.js';
import { withdrawalMailto } from '../lib/legal.js';
import { CopyButton } from './Recovery.jsx';

/**
 * Botón de arrepentimiento (Ley 24.240 art. 34 y Res. 424/2020): 10 días corridos desde la contratación
 * para revocarla, sin registrarse ni dar explicaciones. El servidor cancela en Mercado Pago, devuelve lo
 * cobrado y da un código de trámite. Sin el teléfono de la compra, se pide por mail.
 *
 * Guía `dialog`: <dialog> nativo con showModal() (foco, Esc y gesto atrás los maneja el navegador) y,
 * al confirmar, el foco va a la opción segura.
 */

const dateOf = (instant) => formatLong(todayISO(new Date(instant)));

const REFUND_TEXT = {
  NOTHING_CHARGED: () => 'Estabas en la prueba gratis: no se te cobró nada y no se te va a cobrar.',
  REFUNDED: (ars) => (Number(ars) > 0
    ? `Te devolvimos ${formatArs(ars)} al mismo medio de pago. Según tu banco o tarjeta, puede tardar unos días en verse.`
    : 'Google Play te devuelve todo lo cobrado al mismo medio de pago. Según tu banco o tarjeta, puede tardar unos días en verse.'),
  PENDING: () => 'Ya no se te va a cobrar. La devolución la terminamos a mano dentro de las 24 horas; si tenés dudas, escribinos con tu código.',
};

function Result({ result }) {
  return (
    <div className="withdrawal__done">
      <output className="manage__status">Listo: te arrepentiste de la compra y terminó Premium.</output>
      <div className="field">
        <label htmlFor="withdrawal-code">Tu código de trámite</label>
        <input id="withdrawal-code" className="input recovery__code" readOnly value={result.code}
          onFocus={(e) => e.target.select()} />
      </div>
      <CopyButton text={result.code} label="Copiar código" />
      <p>{REFUND_TEXT[result.refund]?.(result.refundedArs)}</p>
    </div>
  );
}

export default function Withdrawal({ onClose }) {
  const { state, update } = useStore();
  const dialog = useRef(null);
  const keepRef = useRef(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const { billing, cloud } = state;
  const eligible = Boolean(cloud.token) && canWithdraw(billing);
  const alreadyDone = Boolean(cloud.token) && billing?.withdrawn;

  useEffect(() => {
    const d = dialog.current;
    if (!d.open) d.showModal();
    const closed = () => onClose();
    d.addEventListener('close', closed);
    return () => d.removeEventListener('close', closed);
  }, [onClose]);

  useEffect(() => { if (confirming) keepRef.current?.focus(); }, [confirming]);

  const withdraw = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.withdrawBilling(cloud.token);
      update({ plan: res.subscription.plan === 'premium' ? 'premium' : 'free', billing: billingOf(res.subscription) });
      setResult(res);
      setConfirming(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  let body;
  if (result) {
    body = <Result result={result} />;
  } else if (alreadyDone) {
    body = (
      <>
        <p>Ya te arrepentiste de la compra en este teléfono: no se te cobra más.</p>
        <button type="button" className="btn btn--outline btn--block" onClick={() => { void withdraw(); }} disabled={busy}>
          {busy ? 'Buscando…' : 'Ver mi código de trámite'}
        </button>
      </>
    );
  } else if (eligible && confirming) {
    body = (
      <div className="manage__confirm">
        <p id="withdraw-help">Se cancela la suscripción y Premium termina ahora. Te devolvemos todo lo cobrado.</p>
        <div className="row">
          <button type="button" className="btn btn--soft" onClick={() => setConfirming(false)} ref={keepRef}>No, volver</button>
          <button type="button" className="btn btn--danger" onClick={() => { void withdraw(); }} disabled={busy} aria-describedby="withdraw-help">
            {busy ? 'Procesando…' : 'Sí, arrepentirme'}
          </button>
        </div>
      </div>
    );
  } else if (eligible) {
    body = (
      <>
        <p className="manage__status">Podés arrepentirte hasta el {dateOf(billing.withdrawUntil)}.</p>
        <button type="button" className="btn btn--danger btn--block" onClick={() => setConfirming(true)}>Arrepentirme de la compra</button>
      </>
    );
  } else if (billing?.status && billing.status !== 'pending') {
    body = <p className="manage__status">Ya pasaron los 10 días desde que contrataste Premium en este teléfono. Igual podés cancelar la suscripción desde Premium y no se te cobra más.</p>;
  } else {
    body = <p className="manage__status">En este teléfono no hay una compra de Premium.</p>;
  }

  return (
    <dialog ref={dialog} className="plans withdrawal" aria-labelledby="withdrawal-title">
      <form method="dialog" className="plans__close">
        <button type="submit" className="icon-btn" aria-label="Cerrar">✕</button>
      </form>
      <h1 id="withdrawal-title">Botón de arrepentimiento</h1>
      <p className="muted">
        Tenés 10 días corridos desde que contrataste Premium para arrepentirte, sin dar explicaciones y sin costo:
        se cancela la suscripción, termina Premium y te devolvemos todo lo cobrado.
      </p>
      {body}
      {error && <p className="notice notice--error" role="alert">{errorText(error)}</p>}
      <details className="recovery">
        <summary>¿Compraste desde otro teléfono o ya no lo tenés?</summary>
        <div className="recovery__body">
          <p className="small">Escribinos con el mail de tu cuenta de Mercado Pago o de Google Play. Te respondemos con el código de trámite dentro de las 24 horas. No hace falta crear una cuenta.</p>
          <a className="btn btn--outline btn--block" href={withdrawalMailto()}>Pedirlo por mail</a>
        </div>
      </details>
      <p className="disclaimer">Ley 24.240 de Defensa del Consumidor, art. 34, y Resolución 424/2020.</p>
    </dialog>
  );
}
