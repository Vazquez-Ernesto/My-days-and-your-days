import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store.jsx';
import { api, errorText } from '../lib/api.js';

/**
 * Recuperar Premium en otro teléfono SIN cuenta: el teléfono que pagó crea un código (el servidor guarda
 * solo su hash) y el teléfono nuevo lo escribe. Así, si cambia de celular o borra la app, no pierde lo que pagó.
 */

const billingOf = (me) => ({ status: me.status, period: me.period, nextPaymentAt: me.nextPaymentAt, amountArs: me.amountArs });

/**
 * Botón de copiar (guía `copy-button`): texto visible como nombre, sin deshabilitarlo mientras muestra
 * el resultado, y un role="status" FUERA del botón que avisa "Copiado" o el error a todos por igual.
 */
function CopyButton({ text, label }) {
  const [message, setMessage] = useState('');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    clearTimeout(timer.current);
    setMessage('');
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch { ok = false; }
    requestAnimationFrame(() => setMessage(ok ? 'Copiado ✓' : 'No se pudo copiar: anotalo a mano'));
    timer.current = setTimeout(() => setMessage(''), 2500);
  };
  return (
    <span className="copy">
      <button type="button" className="btn btn--soft btn--small" onClick={() => { void copy(); }}>{label}</button>
      <span className="copy__tip" role="status">{message}</span>
    </span>
  );
}

/** En el teléfono que ya es Premium: crear (o renovar) el código. */
export function RecoveryCode() {
  const { state } = useStore();
  const [code, setCode] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      setCode((await api.recoveryCode(state.cloud.token)).code);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="recovery">
      <summary>Si cambiás de teléfono</summary>
      <div className="recovery__body">
        <p className="small">Creá un código y guardalo (en tus notas o en una foto). En el teléfono nuevo, abrí Premium y escribilo: tu suscripción pasa a ese teléfono, sin crear una cuenta.</p>
        {code ? (
          <>
            <div className="field">
              <label htmlFor="recovery-code-value">Tu código</label>
              <input id="recovery-code-value" className="input recovery__code" readOnly value={code}
                onFocus={(e) => e.target.select()} aria-describedby="recovery-code-help" />
              <small id="recovery-code-help" className="muted">Sirve una sola vez. Si creás otro, este deja de servir.</small>
            </div>
            <CopyButton text={code} label="Copiar código" />
          </>
        ) : (
          <button type="button" className="btn btn--outline btn--block" onClick={() => { void create(); }} disabled={busy}>
            {busy ? 'Creando…' : 'Crear código de recuperación'}
          </button>
        )}
        {error && <p className="notice notice--error" role="alert">{errorText(error)}</p>}
      </div>
    </details>
  );
}

/** En el teléfono nuevo (plan gratis): escribir el código para traer la suscripción. */
export function RecoverForm({ onRecovered }) {
  const { state, update, updateCloud } = useStore();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const errorRef = useRef(null);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let { token } = state.cloud;
      if (!token) {
        const device = await api.registerDevice();
        token = device.token;
        updateCloud({ token, deviceId: device.deviceId });
      }
      const me = await api.recoverBilling(token, code);
      update({ plan: me.plan === 'premium' ? 'premium' : 'free', billing: billingOf(me) });
      onRecovered?.();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="recovery">
      <summary>¿Ya tenés Premium en otro teléfono?</summary>
      <form className="recovery__body" onSubmit={(e) => { void submit(e); }}>
        <div className="field">
          <label htmlFor="recover-code">Código de recuperación</label>
          <input id="recover-code" name="recovery-code" className="input recovery__code" required
            autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck="false" enterKeyHint="go"
            maxLength={64} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" aria-describedby="recover-code-help"
            value={code} onChange={(e) => { setCode(e.target.value); setError(null); }} />
          <small id="recover-code-help" className="muted">Lo creás en el otro teléfono: Premium → Si cambiás de teléfono.</small>
        </div>
        {error && <p className="notice notice--error" role="alert" tabIndex={-1} ref={errorRef}>{errorText(error)}</p>}
        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? 'Recuperando…' : 'Recuperar Premium'}</button>
      </form>
    </details>
  );
}
