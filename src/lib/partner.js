// Modo pareja: qué comparte ella, cómo lo ve él, consejos y avisos para él.
// Todo son funciones puras: en la etapa B el "snapshot" viajará cifrado por el servidor.
import { groupPeriods, predictCycles, cycleSummary, averages } from './cycle.js';
import { addDays, diffDays, todayISO } from './dates.js';
import { pregnancyInfo, validLmp, babySize } from './pregnancy.js';
import { hasFeature } from '../state/plans.js';

export const MOMENTS = [
  { id: 'good', emoji: '🌸', label: 'Bien' },
  { id: 'meh', emoji: '🌻', label: 'Más o menos' },
  { id: 'sad', emoji: '🥀', label: 'Triste' },
  { id: 'sensitive', emoji: '🥺', label: 'Sensible' },
  { id: 'tired', emoji: '😴', label: 'Cansada' },
  { id: 'thinking', emoji: '💭', label: 'Pensando en ti' },
  { id: 'missYou', emoji: '📞', label: 'Extraño tu voz' },
  { id: 'cuddles', emoji: '🤗', label: 'Necesito mimos' },
];

export const REPLIES = ['Te llevo chocolate 🍫', '¿Necesitás algo? 💗', 'Te llamo en un rato 📞', 'Te amo ❤️', 'Paso a buscarte 🚗', 'Hoy cocino yo 🍝'];

export const DEFAULT_SHARES = {
  cycle: true, moments: true, flow: true, notes: true, symptoms: false, sex: false, body: false, fertile: false,
  pregnancy: false, // el embarazo se comparte solo si ella lo activa
};
export const SHARED_DAYS = 60;

export const SHARE_LABELS = {
  cycle: { label: 'Fase y días hasta el período', help: 'Tu anillo del ciclo y el calendario de períodos' },
  moments: { label: 'Mi momento', help: 'Cómo te sentís y tu deseo, cuando vos lo compartas' },
  flow: { label: 'Flujo del período', help: 'Manchado, leve, medio o abundante' },
  notes: { label: 'Notas para mi pareja 💌', help: 'Lo que escribas en “Nota para tu pareja”. Tus notas privadas nunca se comparten' },
  symptoms: { label: 'Síntomas y ánimo', help: 'Para que sepa cómo ayudarte' },
  sex: { label: 'Vida sexual', help: 'Los días con relaciones (con o sin protección, orgasmo)' },
  body: { label: 'Peso y temperatura', help: 'Lo que registres en el día' },
  fertile: { label: 'Ventana fértil y ovulación', help: 'Si buscan (o evitan) un embarazo' },
  pregnancy: { label: 'Mi embarazo 🤰', help: 'Las semanas y la fecha probable de parto, si estás en modo embarazo. Mientras lo compartas, el ciclo no se comparte' },
};

export const DEFAULT_PARTNER_PREFS = {
  enabled: false, // notificaciones del sistema en el teléfono de él
  periodSoon: { on: true, daysBefore: 2 },
  periodStart: { on: true },
  moments: { on: true },
  pregnancyWeek: { on: true }, // cada semana nueva de embarazo (si ella lo comparte)
};

/** Arma lo que ella comparte, respetando sus permisos. */
export function buildSnapshot(state, now = new Date()) {
  const { sharing, periodDays, settings, logs } = state;
  const s = sharing.shares;
  const snap = { v: 1, name: sharing.name?.trim() || 'Tu pareja', updatedAt: now.toISOString(), shares: { ...s } };
  // Embarazo (Premium): solo si ella lo comparte. Mientras tanto el ciclo está en pausa y no se manda.
  const pregnant = hasFeature(state.plan, 'pregnancyModes') && settings.goal === 'pregnant'
    && validLmp(settings.pregnancyLmp, todayISO(now));
  if (s.pregnancy && pregnant) {
    snap.pregnancy = { lmp: settings.pregnancyLmp };
  } else if (s.cycle) {
    snap.cycle = { periodDays: [...periodDays], cycleLength: settings.cycleLength, periodLength: settings.periodLength };
  }
  if (s.moments) {
    snap.moments = sharing.moments.slice(-10);
    snap.desire = sharing.desire;
  }
  // Registro diario: solo los campos que ella habilitó. La nota privada y la píldora NUNCA se comparten.
  const from = addDays(todayISO(now), -SHARED_DAYS);
  const days = {};
  for (const [date, log] of Object.entries(logs)) {
    if (date < from) continue;
    const d = {};
    if (s.symptoms && log.symptoms?.length) d.symptoms = log.symptoms;
    if (s.symptoms && log.mood) d.mood = log.mood;
    if (s.flow && log.flow) d.flow = log.flow;
    if (s.sex && log.sex) { d.sex = log.sex; d.orgasm = Boolean(log.orgasm); }
    if (s.body && log.weight) d.weight = log.weight;
    if (s.body && log.temp) d.temp = log.temp;
    if (s.notes && log.partnerNote?.trim()) d.partnerNote = log.partnerNote.trim();
    if (Object.keys(d).length) days[date] = d;
  }
  if (Object.keys(days).length) snap.days = days;
  return snap;
}

/**
 * Si ella NO comparte la fertilidad, él no puede ver las fases "fértil" ni "ovulación":
 * se muestran como folicular (antes de la ovulación) o lútea (después).
 */
export function visiblePhase(summary, showFertile) {
  if (!summary || showFertile || !['fertile', 'ovulation'].includes(summary.phase)) return summary?.phase ?? null;
  return summary.cycleDay < summary.ovulationDay ? 'follicular' : 'luteal';
}

/** Semanas de embarazo de ella (null si no está embarazada o no lo comparte). */
export const snapshotPregnancy = (snap, today) => pregnancyInfo(snap?.pregnancy?.lmp, today);

/** Calcula el ciclo de ella a partir del snapshot (null si no comparte el ciclo). */
export function snapshotView(snap, today) {
  if (!snap?.cycle) return null;
  const settings = { cycleLength: snap.cycle.cycleLength, periodLength: snap.cycle.periodLength };
  const periods = groupPeriods(snap.cycle.periodDays);
  return {
    settings,
    periods,
    periodDays: snap.cycle.periodDays,
    averages: averages(periods, settings),
    predictions: predictCycles(periods, settings, today, 3),
    summary: cycleSummary(periods, settings, today),
  };
}

export function latestMoment(snap) {
  const m = snap?.moments?.at(-1);
  if (!m) return null;
  return { ...m, ...MOMENTS.find((x) => x.id === m.id) };
}

const PHASE_TIPS = {
  menstrual: ['Los primeros días suelen ser los más pesados: ofrecé encargarte de la comida o de la casa.',
    'Una bolsa de agua caliente o un té calentito ayudan con los cólicos.'],
  follicular: ['Suele tener más energía estos días: buen momento para proponer un plan o una salida.'],
  fertile: ['Su energía y su deseo suelen estar más altos estos días.'],
  ovulation: ['Su energía y su deseo suelen estar más altos estos días.'],
  luteal: ['Pueden aparecer síntomas premenstruales: paciencia y planes tranquilos.',
    'Los antojos son normales en esta fase: un snack sorpresa suma puntos.'],
  late: ['Su período está atrasado y puede estar preocupada: preguntale cómo se siente, sin presionar.'],
};

const SYMPTOM_TIPS = {
  'Cólicos': 'Tiene cólicos: bolsa de agua caliente, té y mimos.',
  'Dolor de cabeza': 'Le duele la cabeza: luz tenue, silencio y un vaso de agua.',
  'Cansancio': 'Está cansada: ofrecé encargarte de las tareas de hoy.',
  'Antojos': 'Tiene antojos: un chocolate puede ser un gran gesto.',
  'Hinchazón': 'Se siente hinchada: evitá comentarios sobre su cuerpo y proponé algo cómodo.',
  'Dolor lumbar': 'Le duele la espalda: un masaje suave puede ayudar.',
  'Insomnio': 'Durmió mal: dejala descansar y bajá el ritmo.',
  'Náuseas': 'Tiene náuseas: comidas livianas y mucho líquido.',
};

const MOMENT_TIPS = {
  sad: 'Compartió que está triste: escuchala sin intentar resolver todo.',
  sensitive: 'Compartió que está sensible: un abrazo vale más que un consejo.',
  tired: 'Está cansada: un plan tranquilo en casa puede ser ideal.',
  thinking: 'Está pensando en vos 💭: mandale un mensaje.',
  missYou: 'Te extraña: una llamada corta le alegra el día.',
  cuddles: 'Necesita mimos: ya sabés qué hacer 🤗',
};

/** Consejos para él durante el embarazo, por trimestre. */
const PREGNANCY_TIPS = {
  1: ['Las náuseas y el cansancio son comunes estas semanas: encargate de las comidas y de lo que puedas en casa.',
    'Acompañala al primer control prenatal si puede ser.'],
  2: ['Acompañala a los controles y a las ecografías: es lindo vivirlo juntos.',
    'Buen momento para organizar juntos lo que van a necesitar.'],
  3: ['Armen juntos el bolso para la maternidad y tené a mano cómo llegar al hospital.',
    'Dormir le puede costar: un almohadón extra y paciencia ayudan.'],
};

/** Consejos para él, priorizando lo más concreto: momento > síntomas de hoy > fase (o trimestre). Máximo 3. */
export function partnerTips({ summary, symptomsToday = [], moment = null, pregnancy = null }) {
  const tips = [];
  if (moment && MOMENT_TIPS[moment.id]) tips.push(MOMENT_TIPS[moment.id]);
  for (const s of symptomsToday) if (SYMPTOM_TIPS[s]) tips.push(SYMPTOM_TIPS[s]);
  if (pregnancy) tips.push(...PREGNANCY_TIPS[pregnancy.trimester]);
  else if (summary) tips.push(...(PHASE_TIPS[summary.phase] ?? []));
  return [...new Set(tips)].slice(0, 3);
}

/** Avisos del período de ella (si comparte el ciclo). */
function periodPartnerReminders(s, prefs, name, add) {
  if (!s) return;
  const d = s.daysUntilNext;
  if (prefs.periodStart.on && s.onPeriod && s.periodDay === 1) {
    add('p-started', `Empezó el período de ${name}`, 'Hoy puede necesitar un poco más de cuidado 💗');
  } else if (prefs.periodSoon.on && !s.onPeriod && s.phase !== 'late' && d === 0) {
    add('p-today', `El período de ${name} podría llegar hoy`, 'Estate atento a cómo se siente.');
  } else if (prefs.periodSoon.on && !s.onPeriod && d > 0 && d <= prefs.periodSoon.daysBefore) {
    add('p-soon', `El período de ${name} llega en ${d} día${d === 1 ? '' : 's'}`, 'Buen momento para tener paciencia extra y algún mimo preparado.');
  }
}

/** El día que empieza una semana nueva de embarazo (si ella lo comparte). */
function pregnancyPartnerReminder(snap, prefs, today, name, add) {
  const p = snapshotPregnancy(snap, today);
  if (!prefs.pregnancyWeek?.on || p?.weekDay !== 0 || p.week < 4) return;
  const baby = babySize(p.week);
  add('preg-week', `${name} entra en la semana ${p.week} de embarazo 💗`,
    baby ? `El bebé tiene más o menos el tamaño de ${baby.size}.` : 'Preguntale cómo se siente hoy.', `w${p.week}:${snap.pregnancy.lmp}`);
}

/** Avisos para él. El id lleva fecha (o la hora del momento) para no repetirse. */
export function partnerReminders(snap, prefs, today, seenMomentAt = null) {
  if (!snap) return [];
  const out = [];
  const name = snap.name;
  const add = (type, title, body, idSuffix = today) => out.push({ id: `${type}:${idSuffix}`, type, time: '09:00', title, body });
  periodPartnerReminders(snapshotView(snap, today)?.summary, prefs, name, add);
  pregnancyPartnerReminder(snap, prefs, today, name, add);
  const m = latestMoment(snap);
  if (prefs.moments.on && m && (!seenMomentAt || m.at > seenMomentAt)) {
    out.push({ id: `moment:${m.at}`, type: 'moment', time: '00:00', title: `${name} compartió: ${m.emoji} ${m.label}`, body: 'Tocá para responderle.' });
  }
  return out;
}

/** "hace 5 min", "hace 2 h", "hace 3 días". */
export function timeAgo(iso, now = new Date()) {
  const min = Math.max(0, Math.round((now - new Date(iso)) / 60000));
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} día${d === 1 ? '' : 's'}`;
}

/** Código de invitación legible (sin letras que se confunden: 0/O, 1/I/L). */
export function makeInviteCode(random = Math.random) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => chars[Math.floor(random() * chars.length)]).join('').replace(/^(.{4})/, '$1-');
}

/** Link de invitación: el código va al servidor; la clave de cifrado queda solo en el link (después del #). */
export function inviteLink(code, key, base = window.location.href) {
  const url = new URL(base);
  url.hash = `invitacion-${code}.${key}`;
  return url.toString();
}

/** Lee una invitación desde un link completo, un hash o el texto pegado. null si no es válida. */
export function parseInvite(text) {
  const m = /invitacion-([A-Za-z0-9]{4}-[A-Za-z0-9]{4})\.([A-Za-z0-9_-]{43})/.exec(text ?? '');
  return m ? { code: m[1].toUpperCase(), key: m[2] } : null;
}

/** Datos de ejemplo para probar el rol pareja sin servidor. */
export function demoSnapshot(now = new Date()) {
  const today = todayISO(now);
  const start = addDays(today, -26); // ciclo de 28: su período llega en 2 días
  const days = (s, n) => Array.from({ length: n }, (_, i) => addDays(s, i));
  const minutesAgo = (m) => new Date(now.getTime() - m * 60000).toISOString();
  return {
    v: 1, name: 'Ana', demo: true, updatedAt: minutesAgo(5),
    shares: { cycle: true, moments: true, symptoms: true, fertile: false },
    cycle: { periodDays: [...days(addDays(start, -56), 5), ...days(addDays(start, -28), 5), ...days(start, 5)], cycleLength: 28, periodLength: 5 },
    moments: [{ id: 'good', at: minutesAgo(60 * 26) }, { id: 'sensitive', at: minutesAgo(40) }],
    desire: { level: 35, at: minutesAgo(40) },
    days: { [today]: { symptoms: ['Antojos', 'Hinchazón'], mood: 'sensitive' } },
  };
}

export { diffDays };
