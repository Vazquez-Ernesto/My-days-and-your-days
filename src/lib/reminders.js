// Decide qué recordatorios corresponden HOY. Función pura: fácil de testear.
import { addDays, diffDays } from './dates.js';

export const DEFAULT_REMINDERS = {
  enabled: false, // notificaciones del sistema (los avisos dentro de la app se ven siempre)
  periodStart: { on: true, time: '09:00', daysBefore: 2 },
  periodEnd: { on: true, time: '20:00' },
  ovulation: { on: true, time: '09:00' },
  fertile: { on: false, time: '09:00' },
  logPeriod: { on: true, time: '12:00' },
  pill: { on: false, time: '21:00' },
  appointment: { on: false, date: '', time: '10:00', note: '' },
  noLog: { on: true, time: '20:00', days: 3 }, // "hace N días que no registrás nada"
};

/** Cada cuántos días se repite el aviso de "sin registrar" si sigue sin registrar (para no ser pesados). */
export const NO_LOG_REPEAT_DAYS = 7;

/** Último día (hasta hoy) en que registró algo: un día de período o cualquier dato del registro diario. */
export function lastActivity(periodDays, logs, today) {
  let last = null;
  for (const d of [...(periodDays ?? []), ...Object.keys(logs ?? {})]) {
    if (d <= today && (!last || d > last)) last = d;
  }
  return last;
}

/** Completa valores faltantes y migra el formato de v0.2 ({ enabled, daysBefore, fertile }). */
export function normalizeReminders(saved = {}) {
  const r = structuredClone(DEFAULT_REMINDERS);
  if (typeof saved.enabled === 'boolean') r.enabled = saved.enabled;
  if (typeof saved.daysBefore === 'number') r.periodStart.daysBefore = saved.daysBefore;
  if (typeof saved.fertile === 'boolean') { r.fertile.on = saved.fertile; r.ovulation.on = saved.fertile; }
  for (const key of Object.keys(DEFAULT_REMINDERS)) {
    if (saved[key] && typeof saved[key] === 'object') r[key] = { ...r[key], ...saved[key] };
  }
  return r;
}

const plural = (n, one, many) => (n === 1 ? one : many);

/** Antes y durante el período: llega pronto, llega hoy, se atrasó o terminó. */
function periodReminders(summary, prefs, add) {
  const d = summary.daysUntilNext;
  const ps = prefs.periodStart;
  const waiting = ps.on && !summary.onPeriod;
  if (summary.phase === 'late') {
    if (prefs.logPeriod.on) add('late', prefs.logPeriod, 'Período atrasado', `Lleva ${-d} ${plural(-d, 'día', 'días')} de atraso. ¿Te vino? Registralo.`);
  } else if (waiting && d === 0) {
    add('period-today', ps, 'Tu período podría llegar hoy', 'Tené a mano lo que necesites 💗');
  } else if (waiting && d > 0 && d <= ps.daysBefore) {
    add('period-soon', ps, `Tu período llega en ${d} ${plural(d, 'día', 'días')}`, 'Un buen momento para prepararte.');
  }
  if (prefs.periodEnd.on && summary.onPeriod && summary.periodDay >= summary.periodLength) {
    add('period-end', prefs.periodEnd, '¿Terminó tu período?', 'Si ya terminó, marcalo para mejorar tus predicciones.');
  }
}

/** Ventana fértil y ovulación. */
function fertilityReminders(summary, prefs, add) {
  if (prefs.fertile.on && summary.cycleDay === summary.ovulationDay - 5) {
    add('fertile', prefs.fertile, 'Empieza tu ventana fértil', 'Probabilidad de embarazo alta durante los próximos días.');
  }
  if (prefs.ovulation.on && summary.cycleDay === summary.ovulationDay) {
    add('ovulation', prefs.ovulation, 'Hoy es tu día de ovulación estimado', 'Probabilidad de embarazo más alta del ciclo.');
  }
}

/** Sin registrar: el día N y después una vez por semana (nunca todos los días). */
function noLogReminder(prefs, today, last, add) {
  const nl = prefs.noLog;
  if (!nl?.on || !last) return;
  const since = diffDays(today, last);
  if (since >= nl.days && (since - nl.days) % NO_LOG_REPEAT_DAYS === 0) {
    add('no-log', nl, '¿Cómo venís? 🌙', `Hace ${since} días que no registrás nada. Anotar cómo te sentís ayuda a que tus predicciones sean más precisas.`);
  }
}

/** Cita médica: el día anterior y el mismo día. */
function appointmentReminder(prefs, today, add) {
  const ap = prefs.appointment;
  if (!ap.on || !ap.date) return;
  const what = ap.note ? `: ${ap.note}` : '';
  if (ap.date === today) add('appointment', ap, `Hoy tenés cita médica a las ${ap.time}`, `No te olvides${what}.`);
  else if (ap.date === addDays(today, 1)) add('appointment', { time: '09:00' }, `Mañana tenés cita médica a las ${ap.time}`, `Preparate${what}.`);
}

/**
 * @param summary  resultado de cycleSummary()
 * @param prefs    recordatorios normalizados
 * @param extra    { pillTaken, lastActivity }
 * @returns [{ id, type, title, body, time }] — el id incluye la fecha para no avisar dos veces el mismo día
 */
export function dueReminders(summary, prefs, today, { pillTaken = false, lastActivity: last = null } = {}) {
  const out = [];
  const add = (type, item, title, body) => out.push({ id: `${type}:${today}`, type, time: item.time, title, body });
  if (summary) {
    periodReminders(summary, prefs, add);
    fertilityReminders(summary, prefs, add);
  }
  if (prefs.pill.on && !pillTaken) add('pill', prefs.pill, 'Hora de tu píldora 💊', 'Marcala como tomada cuando la tomes.');
  noLogReminder(prefs, today, last, add);
  appointmentReminder(prefs, today, add);
  return out;
}

/** true si ya pasó la hora del recordatorio (formato 'HH:MM'). */
export function isTimeReached(time, now) {
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return hhmm >= time;
}
