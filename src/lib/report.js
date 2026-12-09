// Informe para la médica/o. Funciones puras: arman los datos; la pantalla solo los muestra.
// Privacidad: se genera en el teléfono y no se envía a ningún lado. Por defecto solo incluye
// lo médicamente útil; las notas privadas y la vida sexual se suman solo si ella lo elige.
import { groupPeriods, cycleSummary, phaseOfDay, cycleDayOf, predictCycles } from './cycle.js';
import { cycleHistory, regularity, symptomsByPhase, moodCounts } from './stats.js';
import { addDays, diffDays } from './dates.js';
import { pregnancyInfo } from './pregnancy.js';
import { hasFeature } from '../state/plans.js';

const FLOW_ORDER = ['spotting', 'light', 'medium', 'heavy'];
export const FLOW_LABEL = { spotting: 'Manchado', light: 'Leve', medium: 'Medio', heavy: 'Abundante' };
export const MOOD_LABEL = { happy: 'Feliz', calm: 'Tranquila', sensitive: 'Sensible', sad: 'Triste', irritable: 'Irritable', anxious: 'Ansiosa' };

/** Flujo más abundante registrado entre dos fechas (incluidas). */
function maxFlow(logs, start, end) {
  let best = -1;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    best = Math.max(best, FLOW_ORDER.indexOf(logs[d]?.flow));
  }
  return best >= 0 ? FLOW_LABEL[FLOW_ORDER[best]] : null;
}

/** Edad gestacional en notación obstétrica ("15+6") de una fecha, o '' si es anterior a la FUM. */
export function gestationalAge(lmp, date) {
  const d = diffDays(date, lmp);
  return d < 0 ? '' : `${Math.floor(d / 7)}+${d % 7}`;
}

/** Embarazo en curso (modo embarazo, Premium), o null. */
function currentPregnancy(state, today) {
  if (!hasFeature(state.plan, 'pregnancyModes') || state.settings?.goal !== 'pregnant') return null;
  const info = pregnancyInfo(state.settings.pregnancyLmp, today);
  return info && { lmp: state.settings.pregnancyLmp, ...info, ga: gestationalAge(state.settings.pregnancyLmp, today) };
}

/** Síntomas registrados desde la FUM, por trimestre (semanas 0–13, 14–27 y 28 en adelante). */
function symptomsByTrimester(entries, lmp, top) {
  const rows = {};
  for (const [date, log] of entries) {
    if (date < lmp || !log.symptoms?.length) continue;
    const week = Math.floor(diffDays(date, lmp) / 7);
    let t = 3;
    if (week < 14) t = 1;
    else if (week < 28) t = 2;
    for (const s of log.symptoms) {
      rows[s] ??= { symptom: s, total: 0, byTrimester: { 1: 0, 2: 0, 3: 0 } };
      rows[s].total++;
      rows[s].byTrimester[t]++;
    }
  }
  return Object.values(rows).sort((a, b) => b.total - a.total || a.symptom.localeCompare(b.symptom)).slice(0, top);
}

/**
 * Arma el informe.
 * @param state  estado de la app
 * @param today  'YYYY-MM-DD'
 * @param opts   { months: 3|6|12, includeNotes, includeSex }
 */
export function buildReport(state, today, { months = 6, includeNotes = false, includeSex = false } = {}) {
  const from = addDays(today, -Math.round(months * 30.4));
  const periods = groupPeriods(state.periodDays);
  const summary = cycleSummary(periods, state.settings, today);
  const history = cycleHistory(periods);
  const logs = state.logs ?? {};
  const inRange = Object.entries(logs).filter(([d]) => d >= from && d <= today).sort(([a], [b]) => a.localeCompare(b));
  const predictions = summary ? predictCycles(periods, state.settings, today, 1) : [];
  const phaseOf = (d) => phaseOfDay(cycleDayOf(d, periods, predictions), summary?.cycleLength ?? 28, summary?.periodLength ?? 5);
  // En modo embarazo: lo anterior a la FUM se analiza por fase del ciclo y lo posterior, por trimestre
  const pregnancy = currentPregnancy(state, today);
  const cycleLogs = pregnancy ? Object.fromEntries(Object.entries(logs).filter(([d]) => d < pregnancy.lmp)) : logs;
  const withGa = (rows) => (pregnancy ? rows.map((x) => ({ ...x, ga: gestationalAge(pregnancy.lmp, x.date) })) : rows);

  // Ciclos del período elegido (el último puede estar en curso)
  const cycles = periods
    .map((p, i) => ({
      start: p.start,
      end: p.end,
      bleedingDays: p.length,
      length: periods[i + 1] ? diffDays(periods[i + 1].start, p.start) : null, // null = en curso
      flow: maxFlow(logs, p.start, p.end),
    }))
    .filter((c) => c.start >= from);
  const pregnancyCycle = (c) => Boolean(pregnancy) && c.length === null && c.start === pregnancy.lmp;

  // Píldora: días con la píldora marcada sobre los días con registro desde la primera toma
  const pillDays = inRange.filter(([, l]) => l.pill).map(([d]) => d);
  const pill = pillDays.length
    ? { taken: pillDays.length, days: diffDays(today, pillDays[0]) + 1 }
    : null;

  const temps = withGa(inRange.filter(([, l]) => l.temp).map(([d, l]) => ({ date: d, value: l.temp })));
  const weights = withGa(inRange.filter(([, l]) => l.weight).map(([d, l]) => ({ date: d, value: l.weight })));

  return {
    generatedOn: today,
    from,
    months,
    name: state.sharing?.name?.trim() || '',
    lastPeriodStart: pregnancy?.lmp ?? periods.at(-1)?.start ?? null, // FUM: fecha de última menstruación
    pregnancy: pregnancy && {
      lmp: pregnancy.lmp, dueDate: pregnancy.dueDate, ga: pregnancy.ga, week: pregnancy.week, weekDay: pregnancy.weekDay,
      trimester: pregnancy.trimester,
    },
    summary: summary && {
      cycleLength: summary.cycleLength,
      periodLength: summary.periodLength,
      nextPeriod: summary.expectedNext,
      daysLate: summary.phase === 'late' ? -summary.daysUntilNext : 0,
    },
    regularity: regularity(history),
    cycles: pregnancy ? cycles.map((c) => (pregnancyCycle(c) ? { ...c, pregnancy: true } : c)) : cycles,
    symptoms: symptomsByPhase(cycleLogs, phaseOf, { from, top: 8 }),
    pregnancySymptoms: pregnancy ? symptomsByTrimester(inRange, pregnancy.lmp, 8) : null,
    moods: moodCounts(Object.fromEntries(inRange)).map(([id, n]) => ({ label: MOOD_LABEL[id] ?? id, count: n })),
    pill,
    temps,
    weights,
    notes: includeNotes ? inRange.filter(([, l]) => l.note?.trim()).map(([d, l]) => ({ date: d, text: l.note.trim() })) : null,
    sex: includeSex ? {
      total: inRange.filter(([, l]) => l.sex).length,
      unprotected: inRange.filter(([, l]) => l.sex === 'unprotected').length,
    } : null,
  };
}

/** CSV con una fila por día registrado (para planillas). Respeta las mismas opciones de privacidad. */
export function reportCsv(state, today, opts = {}) {
  const r = buildReport(state, today, opts);
  const logs = state.logs ?? {};
  const dates = [...new Set([...state.periodDays, ...Object.keys(logs)])].filter((d) => d >= r.from && d <= today).sort((a, b) => a.localeCompare(b));
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const header = ['fecha', 'periodo', 'flujo', 'animo', 'sintomas', 'pildora', 'temperatura', 'peso'];
  if (r.pregnancy) header.push('semana_embarazo');
  if (opts.includeSex) header.push('relaciones');
  if (opts.includeNotes) header.push('notas');
  const rows = dates.map((d) => {
    const l = logs[d] ?? {};
    const row = [d, state.periodDays.includes(d) ? 'si' : 'no', FLOW_LABEL[l.flow] ?? '', MOOD_LABEL[l.mood] ?? '',
      (l.symptoms ?? []).join('; '), l.pill ? 'si' : '', l.temp ?? '', l.weight ?? ''];
    if (r.pregnancy) row.push(gestationalAge(r.pregnancy.lmp, d));
    if (opts.includeSex) row.push({ protected: 'con proteccion', unprotected: 'sin proteccion' }[l.sex] ?? '');
    if (opts.includeNotes) row.push(l.note ?? '');
    return row;
  });
  return [header, ...rows].map((r2) => r2.map(esc).join(',')).join('\n');
}
