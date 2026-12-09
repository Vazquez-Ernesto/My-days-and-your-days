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

describe('informe en modo embarazo', () => {
  // FUM 3/11 (el último período); hoy 15/1/2027 = 10+3 semanas
  const pregnant = {
    ...state, plan: 'premium',
    settings: { cycleLength: 28, periodLength: 5, goal: 'pregnant', pregnancyLmp: '2026-11-03' },
    logs: {
      ...state.logs,
      '2026-12-20': { symptoms: ['Náuseas', 'Cansancio'], weight: 61 },
      '2027-01-10': { symptoms: ['Náuseas'], weight: 61.5 },
    },
  };
  const r = buildReport(pregnant, '2027-01-15', { months: 6 });

  it('resumen con edad gestacional, trimestre y fecha probable de parto', () => {
    expect(r.pregnancy).toEqual({ lmp: '2026-11-03', dueDate: '2027-08-10', ga: '10+3', week: 10, weekDay: 3, trimester: 1 });
    expect(r.lastPeriodStart).toBe('2026-11-03');
    expect(r.cycles.at(-1)).toMatchObject({ start: '2026-11-03', length: null, pregnancy: true }); // "Embarazo", no "En curso"
  });

  it('síntomas: los de antes de la FUM por fase del ciclo y los del embarazo por trimestre', () => {
    expect(r.symptoms.map((s) => s.symptom)).toEqual(['Cólicos']);
    expect(r.pregnancySymptoms).toEqual([
      { symptom: 'Náuseas', total: 2, byTrimester: { 1: 2, 2: 0, 3: 0 } },
      { symptom: 'Cansancio', total: 1, byTrimester: { 1: 1, 2: 0, 3: 0 } },
    ]);
  });

  it('peso con la semana de embarazo (y la planilla suma la columna)', () => {
    expect(r.weights).toEqual([
      { date: '2026-11-04', value: 60, ga: '0+1' },
      { date: '2026-12-20', value: 61, ga: '6+5' },
      { date: '2027-01-10', value: 61.5, ga: '9+5' },
    ]);
    const csv = reportCsv(pregnant, '2027-01-15', { months: 6 }).split('\n');
    expect(csv[0]).toMatch(/"peso","semana_embarazo"$/);
    expect(csv).toContain('"2027-01-10","no","","","Náuseas","","","61.5","9+5"');
    expect(csv).toContain('"2026-10-07","si","Abundante","","Cólicos","","","",""'); // antes de la FUM: vacía
  });

  it('sin Premium o fuera del modo embarazo, el informe es el de siempre', () => {
    expect(buildReport({ ...pregnant, plan: 'free' }, '2027-01-15').pregnancy).toBeNull();
    expect(buildReport(state, '2026-11-20').pregnancySymptoms).toBeNull();
    expect(reportCsv(state, '2026-11-20').split('\n')[0]).not.toMatch(/semana_embarazo/);
  });
});
