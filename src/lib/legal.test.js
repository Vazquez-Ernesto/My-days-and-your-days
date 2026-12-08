import { describe, it, expect } from 'vitest';
import { inlineParts, blockHtml, legalPageBody, LEGAL_SECTIONS, SUBSCRIPTION_TERMS, CONTACT_EMAIL, withdrawalMailto } from './legal.js';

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

  it('el mail de contacto es un link mailto, en Derechos y en Contacto', () => {
    expect(blockHtml({ email: 'a@b.com' })).toBe('<p><a href="mailto:a@b.com">a@b.com</a></p>');
    const html = legalPageBody();
    expect(html.split(`href="mailto:${CONTACT_EMAIL}"`).length - 1).toBe(2);
    expect(html).toContain('<section id="contacto">');
  });

  it('no quedan ** sueltos (una negrita sin cerrar)', () => {
    const texts = LEGAL_SECTIONS.flatMap((s) => s.blocks).flatMap((b) => (typeof b === 'string' ? [b] : b.list ?? [b.note ?? b.email ?? '']));
    for (const t of texts) expect(t.split('**').length % 2, t).toBe(1);
  });

  it('el mail de arrepentimiento ya viene armado y la página pública lo enlaza', () => {
    const link = withdrawalMailto();
    expect(link.startsWith(`mailto:${CONTACT_EMAIL}?subject=`)).toBe(true);
    const params = new URLSearchParams(link.split('?')[1]);
    expect(params.get('subject')).toBe('Botón de arrepentimiento - My Days Premium');
    expect(params.get('body')).toContain('Mail de mi cuenta de Mercado Pago');
    expect(legalPageBody()).toContain('<section id="arrepentimiento"><h2>Botón de arrepentimiento</h2>');
    expect(legalPageBody()).toContain('>Pedir el arrepentimiento por mail</a>');
  });
});
