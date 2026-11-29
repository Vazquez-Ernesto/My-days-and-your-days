// Informe para la médica/o. Funciones puras: arman los datos; la pantalla solo los muestra.
// Privacidad: se genera en el teléfono y no se envía a ningún lado. Por defecto solo incluye
// lo médicamente útil; las notas privadas y la vida sexual se suman solo si ella lo elige.
import { groupPeriods, cycleSummary, phaseOfDay, cycleDayOf, predictCycles } from './cycle.js';
import { cycleHistory, regularity, symptomsByPhase, moodCounts } from './stats.js';
import { addDays, diffDays } from './dates.js';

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

  // Píldora: días con la píldora marcada sobre los días con registro desde la primera toma
  const pillDays = inRange.filter(([, l]) => l.pill).map(([d]) => d);
  const pill = pillDays.length
    ? { taken: pillDays.length, days: diffDays(today, pillDays[0]) + 1 }
    : null;

  const temps = inRange.filter(([, l]) => l.temp).map(([d, l]) => ({ date: d, value: l.temp }));
  const weights = inRange.filter(([, l]) => l.weight).map(([d, l]) => ({ date: d, value: l.weight }));

  return {
    generatedOn: today,
    from,
    months,
    name: state.sharing?.name?.trim() || '',
    lastPeriodStart: periods.at(-1)?.start ?? null, // FUM: fecha de última menstruación
    summary: summary && {
      cycleLength: summary.cycleLength,
      periodLength: summary.periodLength,
      nextPeriod: summary.expectedNext,
      daysLate: summary.phase === 'late' ? -summary.daysUntilNext : 0,
    },
    regularity: regularity(history),
    cycles,
    symptoms: symptomsByPhase(logs, phaseOf, { from, top: 8 }),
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
  if (opts.includeSex) header.push('relaciones');
  if (opts.includeNotes) header.push('notas');
  const rows = dates.map((d) => {
    const l = logs[d] ?? {};
    const row = [d, state.periodDays.includes(d) ? 'si' : 'no', FLOW_LABEL[l.flow] ?? '', MOOD_LABEL[l.mood] ?? '',
      (l.symptoms ?? []).join('; '), l.pill ? 'si' : '', l.temp ?? '', l.weight ?? ''];
    if (opts.includeSex) row.push({ protected: 'con proteccion', unprotected: 'sin proteccion' }[l.sex] ?? '');
    if (opts.includeNotes) row.push(l.note ?? '');
    return row;
  });
  return [header, ...rows].map((r2) => r2.map(esc).join(',')).join('\n');
}
