// Notas de él para un día del calendario de ella ("pensando en vos el día de tu consulta").
// Viajan cifradas como mensaje { type: 'dayNote', date, text, name }; acá validamos lo que llega.

export const DAY_NOTE_MAX = 200;

/** Frases rápidas para no tener que escribir. */
export const DAY_NOTE_PRESETS = ['Pensando en vos 💗', 'Hoy te mimo 🍫', 'Fuerza, amor 💪', 'Te acompaño 🤝', '¡Vos podés! ✨'];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CONTROL = /[\u0000-\u001f\u007f]/g;

/**
 * Valida una nota que llega de la pareja antes de guardarla (aunque venga cifrada, no confiamos en su forma).
 * Devuelve { date, text, name } o null. Texto vacío = la borró.
 */
export function parseDayNote(p) {
  const date = typeof p?.date === 'string' ? DATE.exec(p.date)?.[0] : null;
  if (!date || typeof p.text !== 'string') return null;
  const text = p.text.replace(CONTROL, ' ').trim().slice(0, DAY_NOTE_MAX);
  const name = typeof p.name === 'string' ? p.name.replace(CONTROL, '').trim().slice(0, 40) : '';
  return { date, text, name };
}
