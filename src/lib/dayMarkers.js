// Íconos de cada día del calendario: cada cosa del registro tiene su propio emoji.
// Función pura (fácil de testear). El emoji es decorativo; `label` es lo que se lee en voz alta.

const FLOW_LABEL = { spotting: 'Manchado', light: 'Flujo leve', medium: 'Flujo medio', heavy: 'Flujo abundante' };
const MOOD = {
  happy: ['😊', 'feliz'], calm: ['😌', 'tranquila'], sensitive: ['🥺', 'sensible'],
  sad: ['😢', 'triste'], irritable: ['😤', 'irritable'], anxious: ['😰', 'ansiosa'],
};

/** Referencias para la leyenda (en el mismo orden de prioridad que en el calendario). */
export const MARKER_LEGEND = [
  { key: 'spotting', emoji: '💧', text: 'Manchado' },
  { key: 'flow', emoji: '🩸', text: 'Flujo (leve, medio o abundante)' },
  { key: 'sex', emoji: '❤️', text: 'Relaciones sexuales' },
  { key: 'mood', emoji: '😊', text: 'Ánimo (muestra el emoji de cómo te sentiste)' },
  { key: 'symptoms', emoji: '🤕', text: 'Síntomas' },
  { key: 'pill', emoji: '💊', text: 'Píldora tomada', private: true },
  { key: 'partnerNote', emoji: '💌', text: 'Nota para tu pareja' },
  { key: 'note', emoji: '📝', text: 'Nota privada', private: true },
  { key: 'fromPartner', emoji: '💗', text: 'Nota que te dejó tu pareja', partnerText: 'Nota que le dejaste' },
  { key: 'temp', emoji: '🌡️', text: 'Temperatura' },
  { key: 'weight', emoji: '⚖️', text: 'Peso' },
];

/**
 * Íconos de un día, en orden de prioridad.
 * @param log     registro del día (o lo que ella compartió)
 * @param viewer  'self' (ella) | 'partner' (él: "te dejó una nota" en vez de "nota para tu pareja")
 * @param dayNote nota de él para ese día (texto), si hay
 */
/** Reglas, en orden de prioridad: cada una devuelve un marcador o nada. */
const RULES = [
  (l) => l.flow && { key: l.flow === 'spotting' ? 'spotting' : 'flow', emoji: l.flow === 'spotting' ? '💧' : '🩸', label: FLOW_LABEL[l.flow] },
  (l) => l.sex && { key: 'sex', emoji: '❤️', label: `Relaciones ${l.sex === 'protected' ? 'con protección' : 'sin protección'}${l.orgasm ? ', con orgasmo' : ''}` },
  (l) => MOOD[l.mood] && { key: 'mood', emoji: MOOD[l.mood][0], label: `Ánimo: ${MOOD[l.mood][1]}` },
  (l) => l.symptoms?.length > 0 && { key: 'symptoms', emoji: '🤕', label: `Síntomas: ${l.symptoms.join(', ')}` },
  (l) => l.pill && { key: 'pill', emoji: '💊', label: 'Píldora tomada' },
  (l, viewer) => l.partnerNote?.trim() && { key: 'partnerNote', emoji: '💌', label: viewer === 'partner' ? 'Te dejó una nota' : 'Nota para tu pareja' },
  (l) => l.note?.trim() && { key: 'note', emoji: '📝', label: 'Nota privada' },
  (l) => l.temp && { key: 'temp', emoji: '🌡️', label: `Temperatura ${l.temp} °C` },
  (l) => l.weight && { key: 'weight', emoji: '⚖️', label: `Peso ${l.weight} kg` },
];

export function dayMarkers(log, viewer = 'self', dayNote = '') {
  const out = [];
  if (dayNote?.trim()) out.push({ key: 'fromPartner', emoji: '💗', label: viewer === 'partner' ? 'Le dejaste una nota' : 'Tu pareja te dejó una nota' });
  if (!log) return out;
  for (const rule of RULES) {
    const m = rule(log, viewer);
    if (m) out.push(m);
  }
  return out;
}

/** Lo que entra en la celda del calendario: hasta `max` íconos y "+N" con el resto. */
export function cellMarkers(markers, max = 3) {
  // la celda tiene `max` lugares: si no entran todos, el último lo ocupa el "+N"
  const room = markers.length > max ? max - 1 : max;
  return { shown: markers.slice(0, room), more: markers.length - Math.min(room, markers.length) };
}
