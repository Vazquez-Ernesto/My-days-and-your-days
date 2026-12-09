// Modo "buscando embarazo" y modo embarazo (Premium). Todo se calcula en el teléfono: no se comparte ni sale de él.
// Las semanas se cuentan como en el control prenatal: desde el primer día de la última menstruación (FUM),
// y la fecha probable de parto es FUM + 280 días (regla de Naegele). Son estimaciones: manda lo que diga tu obstetra.
import { addDays, diffDays } from './dates.js';

/** Qué quiere hacer con la app. 'cycle' es el modo de siempre. */
export const GOALS = {
  cycle: { label: 'Llevar mi ciclo', help: 'Período, ventana fértil y predicciones.' },
  conceive: { label: 'Buscando embarazo', help: 'Tus mejores días para buscar y cuántos ciclos llevás.' },
  pregnant: { label: 'Estoy embarazada', help: 'Semana a semana hasta la fecha probable de parto.' },
};

export const PREGNANCY_DAYS = 280;

export const dueDateFromLmp = (lmp) => addDays(lmp, PREGNANCY_DAYS);
export const lmpFromDueDate = (due) => addDays(due, -PREGNANCY_DAYS);

/** ¿Es una FUM razonable? (no en el futuro y de hace menos de 44 semanas) */
export function validLmp(lmp, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lmp ?? '')) return false;
  const days = diffDays(today, lmp);
  return days >= 0 && days < 44 * 7;
}

/** Semana, trimestre y cuánto falta. null si la fecha no sirve. */
export function pregnancyInfo(lmp, today) {
  if (!validLmp(lmp, today)) return null;
  const days = diffDays(today, lmp);
  const week = Math.floor(days / 7);
  const dueDate = dueDateFromLmp(lmp);
  let trimester = 3;
  if (week < 14) trimester = 1;
  else if (week < 28) trimester = 2;
  return {
    days, week, weekDay: days % 7, trimester, dueDate,
    daysLeft: diffDays(dueDate, today),
    progress: Math.min(1, days / PREGNANCY_DAYS),
  };
}

/** "12 semanas y 3 días" */
export function weeksText({ week, weekDay }) {
  const w = `${week} ${week === 1 ? 'semana' : 'semanas'}`;
  if (!weekDay) return w;
  return `${w} y ${weekDay} ${weekDay === 1 ? 'día' : 'días'}`;
}

/** Tamaño aproximado del bebé, semana a semana (comparaciones de referencia, no medidas exactas). */
const SIZES = [
  [4, 'una semilla de amapola', '🌱'], [5, 'una semilla de sésamo', '🌱'], [6, 'una lenteja', '🫘'], [7, 'un arándano', '🫐'],
  [8, 'una frambuesa', '🍓'], [9, 'una aceituna', '🫒'], [10, 'una frutilla', '🍓'], [11, 'un higo', '🟣'],
  [12, 'una lima', '🍋'], [13, 'un limón', '🍋'], [14, 'un durazno', '🍑'], [15, 'una manzana', '🍎'],
  [16, 'una palta', '🥑'], [17, 'una pera', '🍐'], [18, 'un morrón', '🫑'], [19, 'un tomate grande', '🍅'],
  [20, 'una banana', '🍌'], [21, 'una zanahoria', '🥕'], [22, 'una papaya', '🥭'], [23, 'un pomelo', '🍊'],
  [24, 'un choclo', '🌽'], [25, 'una coliflor', '🥦'], [26, 'una lechuga', '🥬'], [27, 'un brócoli', '🥦'],
  [28, 'una berenjena', '🍆'], [29, 'un zapallito', '🎃'], [30, 'un repollo', '🥬'], [31, 'un coco', '🥥'],
  [32, 'un ananá chico', '🍍'], [33, 'un ananá', '🍍'], [34, 'un melón chico', '🍈'], [35, 'un melón', '🍈'],
  [36, 'una lechuga grande', '🥬'], [37, 'un zapallo', '🎃'], [38, 'un puerro largo', '🥬'], [39, 'una sandía chica', '🍉'],
  [40, 'una sandía', '🍉'],
];

export function babySize(week) {
  if (week < 4) return null;
  const [, size, emoji] = SIZES[Math.min(week, 40) - 4];
  return { size, emoji };
}

/** Una idea por trimestre. No son indicaciones médicas. */
export const TRIMESTER_TIPS = {
  1: 'Si todavía no lo hiciste, pedí turno para el primer control prenatal. Es normal sentir cansancio y náuseas estas semanas.',
  2: 'Muchas personas se sienten con más energía en este trimestre. Buen momento para organizar los controles y las ecografías.',
  3: 'Prepará con tiempo el bolso para la maternidad y consultá cómo reconocer las señales de trabajo de parto.',
};

export const PREGNANCY_WARNING = 'Ante sangrado, dolor fuerte, fiebre o si notás que el bebé se mueve menos, consultá enseguida.';

/** ¿Cuántos ciclos lleva buscando? Cuenta los períodos que empezaron desde que activó el modo (el actual incluido). */
export function cyclesTrying(periods, since) {
  if (!since) return null;
  const started = periods.filter((p) => p.start >= since).length;
  const current = periods.findLast((p) => p.start < since) ? 1 : 0;
  return Math.max(1, started + current);
}

/** Pasado un año buscando (o 6 meses con más de 35 años), la recomendación habitual es consultar. */
export const CONSULT_AFTER_CYCLES = 12;
