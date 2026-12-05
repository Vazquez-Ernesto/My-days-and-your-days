import { useState } from 'react';
import { useStore } from '../state/store.jsx';
import { deleteServerData, forgetBrowserData, UNREACHABLE } from '../lib/account.js';
import { errorText } from '../lib/api.js';

/**
 * Borrar todo: primero el servidor (si falla, el teléfono queda igual y se puede reintentar).
 * Sin conexión se ofrece borrar solo el teléfono, avisando qué queda en el servidor.
 */
export default function DeleteAll({ serverNote }) {
  const { state, reset } = useStore();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const usesServer = Boolean(state.cloud?.token);

  const wipeLocal = async () => {
    await forgetBrowserData();
    reset();
  };

  const wipe = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteServerData(state.cloud);
      await wipeLocal();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  if (!confirm) return <button type="button" className="btn btn--danger btn--small" onClick={() => setConfirm(true)}>Borrar todo</button>;
  return (
    <div className="confirm">
      <p>
        <strong>¿Borrar todos tus datos?</strong> No se puede deshacer.
        {usesServer && ` ${serverNote}`}
      </p>
      {error && (
        <div className="notice notice--error" role="alert">
          <p>{errorText(error)} No borramos nada todavía.</p>
          {UNREACHABLE.includes(error.code) && (
            <>
              <p className="small">Si preferís, podés borrar solo este teléfono: lo del servidor queda cifrado (nadie lo puede leer) y
                {state.cloud?.pairId ? ' tu pareja va a tener que desvincularse desde su teléfono.' : ' deja de usarse.'}</p>
              <button type="button" className="btn btn--soft btn--small" onClick={wipeLocal}>Borrar solo este teléfono</button>
            </>
          )}
        </div>
      )}
      <div className="row">
        <button type="button" className="btn btn--soft btn--small" onClick={() => { setConfirm(false); setError(null); }}>Cancelar</button>
        <button type="button" className="btn btn--danger btn--small" onClick={wipe} disabled={busy}>{busy ? 'Borrando…' : 'Sí, borrar todo'}</button>
      </div>
    </div>
  );
}
