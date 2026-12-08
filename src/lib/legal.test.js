import { describe, it, expect } from 'vitest';
import { inlineParts, blockHtml, legalPageBody, LEGAL_SECTIONS, SUBSCRIPTION_TERMS } from './legal.js';

describe('texto legal', () => {
  it('**negrita** en trozos', () => {
    expect(inlineParts('Hola **vos** y chau')).toEqual([
      { text: 'Hola ', bold: false }, { text: 'vos', bold: true }, { text: ' y chau', bold: false },
    ]);
  });

  it('escapa el HTML (el texto no puede romper la página)', () => {
    expect(blockHtml('a < b & **"c"**')).toBe('<p>a &lt; b &amp; <strong>&quot;c&quot;</strong></p>');
  });

  it('la página pública tiene todas las secciones, con las condiciones de Premium', () => {
    const html = legalPageBody();
    for (const s of LEGAL_SECTIONS) expect(html).toContain(`<h2>${s.title}</h2>`);
    for (const t of SUBSCRIPTION_TERMS) expect(html).toContain(t.replace(/"/g, '&quot;'));
  });

  it('no quedan ** sueltos (una negrita sin cerrar)', () => {
    const texts = LEGAL_SECTIONS.flatMap((s) => s.blocks).flatMap((b) => (typeof b === 'string' ? [b] : b.list ?? [b.note ?? '']));
    for (const t of texts) expect(t.split('**').length % 2, t).toBe(1);
  });
});
