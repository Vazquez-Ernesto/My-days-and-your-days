import { describe, it, expect, vi } from 'vitest';
import { readAction, actionForTag, clearBadge } from './deepLinks.js';

describe('links directos y globito del ícono', () => {
  it('lee solo acciones conocidas', () => {
    expect(readAction('?accion=registrar')).toBe('registrar');
    expect(readAction('?accion=calendario&x=1')).toBe('calendario');
    expect(readAction('?accion=borrar-todo')).toBeNull();
    expect(readAction('')).toBeNull();
  });

  it('cada notificación abre lo que corresponde', () => {
    expect(actionForTag('no-log:2026-11-29')).toBe('registrar');
    expect(actionForTag('pill:2026-11-29')).toBe('registrar');
    expect(actionForTag('daynote:2026-12-03')).toBe('calendario');
    expect(actionForTag('quiz:r3')).toBeNull();
  });

  it('limpia el globito si el navegador lo soporta (y no rompe si no)', () => {
    const nav = { clearAppBadge: vi.fn(() => Promise.resolve()) };
    clearBadge(nav);
    expect(nav.clearAppBadge).toHaveBeenCalled();
    expect(() => clearBadge({})).not.toThrow();
  });
});
