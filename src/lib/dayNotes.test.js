import { describe, it, expect } from 'vitest';
import { parseDayNote, DAY_NOTE_MAX } from './dayNotes.js';
import { dayMarkers } from './dayMarkers.js';

describe('notas de él para un día', () => {
  it('acepta una nota bien formada y limpia el texto', () => {
    expect(parseDayNote({ type: 'dayNote', date: '2026-12-03', text: '  Pensando en vos 💗 ', name: 'Leo' }))
      .toEqual({ date: '2026-12-03', text: 'Pensando en vos 💗', name: 'Leo' });
    expect(parseDayNote({ date: '2026-12-03', text: 'x'.repeat(500) }).text).toHaveLength(DAY_NOTE_MAX);
    expect(parseDayNote({ date: '2026-12-03', text: 'hola\u0000chau' }).text).toBe('hola chau');
    expect(parseDayNote({ date: '2026-12-03', text: '' })).toEqual({ date: '2026-12-03', text: '', name: '' }); // la borró
  });

  it.each([
    ['sin fecha', { text: 'hola' }],
    ['fecha rara', { date: '03/12/2026', text: 'hola' }],
    ['texto que no es texto', { date: '2026-12-03', text: 42 }],
  ])('descarta: %s', (_, msg) => expect(parseDayNote(msg)).toBeNull());

  it('en el calendario: 💗 para ella ("te dejó") y para él ("le dejaste"), aunque ese día no haya registro', () => {
    expect(dayMarkers(undefined, 'self', 'Pensando en vos')).toEqual([{ key: 'fromPartner', emoji: '💗', label: 'Tu pareja te dejó una nota' }]);
    expect(dayMarkers(undefined, 'partner', 'Pensando en vos')[0].label).toBe('Le dejaste una nota');
    expect(dayMarkers({ mood: 'happy' }, 'self', '').map((m) => m.key)).toEqual(['mood']);
  });
});
