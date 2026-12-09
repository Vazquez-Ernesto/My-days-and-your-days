import { describe, it, expect } from 'vitest';
import { pregnancyInfo, dueDateFromLmp, lmpFromDueDate, validLmp, weeksText, babySize, cyclesTrying } from './pregnancy.js';

describe('modo embarazo', () => {
  it('fecha probable de parto: FUM + 280 días (y al revés)', () => {
    expect(dueDateFromLmp('2026-08-01')).toBe('2027-05-08');
    expect(lmpFromDueDate('2027-05-08')).toBe('2026-08-01');
  });

  it('semanas, días, trimestre y cuánto falta', () => {
    const info = pregnancyInfo('2026-08-01', '2026-11-20');
    expect(info).toMatchObject({ days: 111, week: 15, weekDay: 6, trimester: 2, dueDate: '2027-05-08', daysLeft: 169 });
    expect(weeksText(info)).toBe('15 semanas y 6 días');
    expect(weeksText({ week: 1, weekDay: 1 })).toBe('1 semana y 1 día');
    expect(weeksText({ week: 8, weekDay: 0 })).toBe('8 semanas');
    expect(pregnancyInfo('2026-11-01', '2026-11-20').trimester).toBe(1);
    expect(pregnancyInfo('2026-05-01', '2026-11-20').trimester).toBe(3);
    expect(pregnancyInfo('2026-02-01', '2026-11-20').daysLeft).toBeLessThan(0); // pasó la fecha probable
  });

  it('descarta fechas que no sirven', () => {
    expect(validLmp('2026-11-21', '2026-11-20')).toBe(false); // futura
    expect(validLmp('2025-12-01', '2026-11-20')).toBe(false); // más de 44 semanas
    expect(validLmp('', '2026-11-20')).toBe(false);
    expect(pregnancyInfo(null, '2026-11-20')).toBeNull();
  });

  it('tamaño aproximado del bebé desde la semana 4', () => {
    expect(babySize(3)).toBeNull();
    expect(babySize(4).size).toBe('una semilla de amapola');
    expect(babySize(16).size).toBe('una palta');
    expect(babySize(42).size).toBe('una sandía');
  });
});

describe('buscando embarazo', () => {
  const periods = [{ start: '2026-09-08' }, { start: '2026-10-06' }, { start: '2026-11-03' }];
  it('cuenta los ciclos desde que empezó a buscar (el actual incluido)', () => {
    expect(cyclesTrying(periods, null)).toBeNull();
    expect(cyclesTrying(periods, '2026-11-10')).toBe(1);
    expect(cyclesTrying(periods, '2026-10-20')).toBe(2);
    expect(cyclesTrying(periods, '2026-09-08')).toBe(3);
    expect(cyclesTrying([], '2026-09-08')).toBe(1);
  });
});
