import { describe, it, expect } from 'vitest';
import { buildReport, reportCsv } from './report.js';
import { addDays } from './dates.js';

const days = (start, n) => Array.from({ length: n }, (_, i) => addDays(start, i));
const state = {
  sharing: { name: 'Ana' },
  settings: { cycleLength: 28, periodLength: 5 },
  periodDays: [...days('2026-08-10', 5), ...days('2026-09-07', 5), ...days('2026-10-06', 4), ...days('2026-11-03', 5)],
  logs: {
    '2026-10-06': { flow: 'medium', symptoms: ['Cólicos'], mood: 'sad' },
    '2026-10-07': { flow: 'heavy', symptoms: ['Cólicos'] },
    '2026-11-03': { flow: 'light', pill: true, note: 'Me dolió mucho', sex: 'unprotected' },
    '2026-11-04': { pill: true, temp: 36.4, weight: 60 },
    '2026-11-10': { pill: true, sex: 'protected', mood: 'happy' },
  },
};

describe('informe para la médica/o', () => {
  const r = buildReport(state, '2026-11-20', { months: 6 });

  it('resumen: FUM, promedios, próximo período y regularidad', () => {
    expect(r.lastPeriodStart).toBe('2026-11-03');
    expect(r.summary).toMatchObject({ cycleLength: 28, nextPeriod: '2026-12-01', daysLate: 0 });
    expect(r.regularity).toMatchObject({ status: 'regular', min: 28, max: 29 });
    expect(r.name).toBe('Ana');
  });

  it('tabla de ciclos con días de sangrado, largo y flujo máximo (el último, en curso)', () => {
    expect(r.cycles).toEqual([
      { start: '2026-08-10', end: '2026-08-14', bleedingDays: 5, length: 28, flow: null },
      { start: '2026-09-07', end: '2026-09-11', bleedingDays: 5, length: 29, flow: null },
      { start: '2026-10-06', end: '2026-10-09', bleedingDays: 4, length: 28, flow: 'Abundante' },
      { start: '2026-11-03', end: '2026-11-07', bleedingDays: 5, length: null, flow: 'Leve' },
    ]);
  });

  it('síntomas, ánimo, píldora y medidas', () => {
    expect(r.symptoms[0]).toMatchObject({ symptom: 'Cólicos', total: 2, peak: 'menstrual' });
    expect(r.moods).toEqual([{ label: 'Feliz', count: 1 }, { label: 'Triste', count: 1 }]);
    expect(r.pill).toEqual({ taken: 3, days: 18 }); // desde el 3/11 hasta el 20/11
    expect(r.temps).toEqual([{ date: '2026-11-04', value: 36.4 }]);
    expect(r.weights).toEqual([{ date: '2026-11-04', value: 60 }]);
  });

  it('privacidad: sin notas ni vida sexual salvo que ella lo elija', () => {
    expect(r.notes).toBeNull();
    expect(r.sex).toBeNull();
    const full = buildReport(state, '2026-11-20', { includeNotes: true, includeSex: true });
    expect(full.notes).toEqual([{ date: '2026-11-03', text: 'Me dolió mucho' }]);
    expect(full.sex).toEqual({ total: 2, unprotected: 1 });
  });

  it('el rango elegido filtra ciclos', () => {
    expect(buildReport(state, '2026-11-20', { months: 3 }).cycles.map((c) => c.start)).toEqual(['2026-09-07', '2026-10-06', '2026-11-03']);
  });

  it('CSV: una fila por día, sin notas ni relaciones por defecto', () => {
    const csv = reportCsv(state, '2026-11-20', { months: 6 });
    const lines = csv.split('\n');
    expect(lines[0]).toBe('"fecha","periodo","flujo","animo","sintomas","pildora","temperatura","peso"');
    expect(lines).toContain('"2026-10-07","si","Abundante","","Cólicos","","",""');
    expect(csv).not.toMatch(/dolió|proteccion/);
    const full = reportCsv(state, '2026-11-20', { months: 6, includeNotes: true, includeSex: true });
    expect(full).toMatch(/"sin proteccion","Me dolió mucho"/);
  });
});
