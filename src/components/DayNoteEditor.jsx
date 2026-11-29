import { useEffect, useId, useState } from 'react';
import { useStore } from '../state/store.jsx';
import { DAY_NOTE_MAX, DAY_NOTE_PRESETS } from '../lib/dayNotes.js';

/** Él le deja una nota para un día de su calendario (le llega cifrada y con notificación). */
export default function DayNoteEditor({ date, name }) {
  const { state, setDayNote } = useStore();
  const saved = state.partner.dayNotes?.[date];
  const [text, setText] = useState(saved?.text ?? '');
  const id = useId();
  useEffect(() => { setText(state.partner.dayNotes?.[date]?.text ?? ''); }, [date]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (e) => {
    e.preventDefault();
    setDayNote(date, text.trim());
  };
  const status = saved && (saved.sent ? 'Enviada ✓' : 'Enviando…');

  return (
    <form className="day-note" onSubmit={send}>
      <label htmlFor={`${id}-note`}><strong>Tu nota para este día 💌</strong></label>
      <fieldset className="chips day-note__presets">
        <legend className="visually-hidden">Frases rápidas</legend>
        {DAY_NOTE_PRESETS.map((p) => (
          <button key={p} type="button" className={`chip ${text === p ? 'is-on' : ''}`} aria-pressed={text === p} onClick={() => setText(p)}>{p}</button>
        ))}
      </fieldset>
      <textarea id={`${id}-note`} className="input" rows="2" maxLength={DAY_NOTE_MAX} value={text} aria-describedby={`${id}-help`}
        placeholder={`Algo lindo para ${name || 'ella'} ese día…`} onChange={(e) => setText(e.target.value)} />
      <small id={`${id}-help`} className="muted">Le llega una notificación y la ve en su calendario. Viaja cifrada.</small>
      <div className="row row--between">
        <output className="muted small">{status}</output>
        {saved?.text && (
          <button type="button" className="btn btn--soft btn--small" onClick={() => { setText(''); setDayNote(date, ''); }}>Borrar</button>
        )}
        <button type="submit" className="btn btn--primary btn--small" disabled={!text.trim() || text.trim() === saved?.text}>
          {saved?.text ? 'Actualizar' : 'Enviar'}
        </button>
      </div>
    </form>
  );
}
