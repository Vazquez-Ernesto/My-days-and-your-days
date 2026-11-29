import { useStore } from '../state/store.jsx';
import Icon from './Icons.jsx';

const ICON = { pill: 'pill', appointment: 'stethoscope', fertile: 'egg', ovulation: 'egg', reply: 'heart', daynote: 'heart', 'no-log': 'plus' };

export default function ReminderBanners({ onLog }) {
  const { reminders, today, patchLog, markRepliesSeen, markDayNoteSeen } = useStore();
  if (!reminders.length) return null;
  return (
    <div className="stack">
      {reminders.map((r) => (
        <div key={r.id} className={`card reminder reminder--${r.type}`} role="status">
          <span className="reminder__icon"><Icon name={ICON[r.type] ?? 'bell'} /></span>
          <div className="grow"><strong>{r.title}</strong><p className="muted small">{r.body}</p></div>
          {r.type === 'reply' && (
            <button className="btn btn--primary btn--small" onClick={markRepliesSeen}>💗 Visto</button>
          )}
          {r.type === 'daynote' && (
            <button className="btn btn--primary btn--small" onClick={() => markDayNoteSeen(today)}>💗 Visto</button>
          )}
          {r.type === 'no-log' && onLog && (
            <button className="btn btn--primary btn--small" onClick={() => onLog(today)}>Registrar</button>
          )}
          {r.type === 'pill' && (
            <button className="btn btn--primary btn--small" onClick={() => patchLog(today, { pill: true })}>Tomada</button>
          )}
        </div>
      ))}
    </div>
  );
}
