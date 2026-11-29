import { useId, useRef, useState } from 'react';
import { useStore } from '../state/store.jsx';
import Header from '../components/Header.jsx';
import { buildBackup, encryptBackup, readBackup, summarize, backupFileName, BACKUP_ERRORS } from '../lib/backup.js';
import { formatLong } from '../lib/dates.js';
import { useModalDialog } from '../lib/useModalDialog.js';

const MIN_PASSWORD = 8;

/** Guarda el archivo: en iPhone, con el menú Compartir ("Guardar en Archivos", WhatsApp, mail…); si no, descarga. */
async function saveFile(text, name) {
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Copia de My Days' });
      return;
    } catch (e) {
      if (e?.name === 'AbortError') return; // la cerró sin elegir: no es un error
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const fmt = (iso) => (iso ? `${formatLong(iso)} de ${iso.slice(0, 4)}` : '—');

/** Confirmación antes de reemplazar los datos (guía `dialog`: foco en la opción segura). */
function ConfirmRestore({ summary, onCancel, onConfirm }) {
  const ref = useModalDialog(onCancel);
  return (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby="restore-title" aria-describedby="restore-desc">
      <h2 id="restore-title">¿Reemplazar tus datos?</h2>
      <p id="restore-desc">
        Lo que tenés ahora en este teléfono se reemplaza por la copia: {summary.periods} períodos y {summary.loggedDays} días registrados,
        del {fmt(summary.from)} al {fmt(summary.to)}. No se puede deshacer.
      </p>
      <div className="row">
        {/* showModal() enfoca el primer botón: la opción segura */}
        <button type="button" className="btn btn--soft" onClick={() => ref.current?.close()}>Cancelar</button>
        <button type="button" className="btn btn--danger" onClick={onConfirm}>Sí, reemplazar</button>
      </div>
    </dialog>
  );
}

export default function Backup({ onBack }) {
  const { state, today, restoreBackup } = useStore();
  const id = useId();
  // --- guardar ---
  const [protect, setProtect] = useState(true);
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // --- restaurar ---
  const fileInput = useRef(null);
  const [fileText, setFileText] = useState(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [parsed, setParsed] = useState(null);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [restored, setRestored] = useState(false);
  const [opening, setOpening] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      const backup = buildBackup(state);
      const content = protect ? await encryptBackup(backup, password) : backup;
      await saveFile(JSON.stringify(content), backupFileName(today));
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  const tryRead = async (text, pass) => {
    setError(null);
    setParsed(null);
    setOpening(true); // con contraseña tarda un momento (600.000 iteraciones a propósito)
    try {
      setParsed(await readBackup(text, pass));
    } catch (err) {
      setError(err.code ?? 'NOT_A_BACKUP');
    } finally {
      setOpening(false);
    }
  };

  const pickFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setRestored(false);
    setRestorePassword('');
    const text = await f.text();
    setFileText(text);
    await tryRead(text, '');
  };

  const confirm = () => {
    restoreBackup(parsed.data);
    setConfirming(false);
    setParsed(null);
    setFileText(null);
    setRestored(true);
    if (fileInput.current) fileInput.current.value = '';
  };

  const summary = parsed && summarize(parsed.data);
  const needsPassword = error === 'NEEDS_PASSWORD' || error === 'WRONG_PASSWORD';

  return (
    <section className="screen">
      <Header title="Copia de seguridad" onBack={onBack} />

      <form className="card stack" onSubmit={save} aria-labelledby={`${id}-save`}>
        <h2 id={`${id}-save`} className="card__title">Guardar una copia</h2>
        <p className="muted small">
          Un archivo con tus períodos, registros y ajustes, para pasarlos a otro teléfono. Se arma en tu teléfono y no pasa por ningún servidor.
          No incluye el vínculo con tu pareja: en el teléfono nuevo se vuelven a vincular.
        </p>
        <label className="check">
          <input type="checkbox" checked={protect} onChange={(e) => setProtect(e.target.checked)} />
          <span>Proteger con contraseña (recomendado)</span>
        </label>
        {protect && (
          <div className="field">
            <label htmlFor={`${id}-pass`}>Contraseña para la copia</label>
            <div className="password">
              <input id={`${id}-pass`} className="input" type={show ? 'text' : 'password'} autoComplete="new-password" required
                minLength={MIN_PASSWORD} value={password} aria-describedby={`${id}-pass-help`} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="btn btn--soft btn--small" aria-pressed={show} onClick={() => setShow(!show)}>
                {show ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            <small id={`${id}-pass-help`} className="muted">
              Mínimo {MIN_PASSWORD} caracteres. Anotala en un lugar seguro: sin ella, la copia no se puede abrir (ni nosotros podemos).
            </small>
          </div>
        )}
        <button type="submit" className="btn btn--primary btn--block" disabled={saving}>{saving ? 'Preparando…' : 'Guardar copia'}</button>
        {saved && <output className="notice notice--ok">✓ Copia lista. Guardala en Archivos, iCloud o mandatela por mail.</output>}
      </form>

      <div className="card stack">
        <h2 className="card__title">Restaurar una copia</h2>
        <div className="field">
          <label htmlFor={`${id}-file`}>Elegí el archivo de la copia</label>
          <input id={`${id}-file`} ref={fileInput} type="file" accept=".json,application/json" className="input" onChange={pickFile} />
        </div>

        {needsPassword && (
          <form className="field" onSubmit={(e) => { e.preventDefault(); void tryRead(fileText, restorePassword); }}>
            <label htmlFor={`${id}-rpass`}>Contraseña de la copia</label>
            <div className="password">
              <input id={`${id}-rpass`} className="input" type="password" autoComplete="current-password" required
                value={restorePassword} onChange={(e) => setRestorePassword(e.target.value)} />
              <button type="submit" className="btn btn--primary btn--small" disabled={opening}>{opening ? 'Abriendo…' : 'Abrir'}</button>
            </div>
          </form>
        )}
        {error && <p className="notice notice--error" role="alert">{BACKUP_ERRORS[error]}</p>}

        {summary && (
          <>
            <p className="notice">
              Copia del {fmt(parsed.exportedAt?.slice(0, 10))}: <strong>{summary.periods} períodos</strong> y <strong>{summary.loggedDays} días registrados</strong>
              {summary.from && <> ({fmt(summary.from)} – {fmt(summary.to)})</>}.
            </p>
            <button type="button" className="btn btn--danger btn--block" onClick={() => setConfirming(true)}>Reemplazar mis datos con esta copia</button>
          </>
        )}
        {restored && <output className="notice notice--ok">✓ Listo, tus datos están restaurados.</output>}
      </div>

      {confirming && <ConfirmRestore summary={summary} onCancel={() => setConfirming(false)} onConfirm={confirm} />}
    </section>
  );
}
