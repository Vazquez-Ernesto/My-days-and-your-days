import { describe, it, expect } from 'vitest';
import { detectDistribution } from './distribution.js';

function memory() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
}

describe('detectDistribution', () => {
  it('en la web es "web"', () => {
    expect(detectDistribution({ search: '', referrer: 'https://google.com/', storage: memory() })).toBe('web');
  });

  it('la app de Google Play abre con ?origen=play', () => {
    expect(detectDistribution({ search: '?origen=play', referrer: '', storage: memory() })).toBe('play');
  });

  it('o Android avisa que viene de una app', () => {
    expect(detectDistribution({ search: '', referrer: 'android-app://com.mydays.app/', storage: memory() })).toBe('play');
  });

  it('se recuerda durante la sesión (al navegar dentro de la app ya no está en la URL)', () => {
    const storage = memory();
    detectDistribution({ search: '?origen=play', referrer: '', storage });
    expect(detectDistribution({ search: '?accion=registrar', referrer: '', storage })).toBe('play');
  });

  it('sin almacenamiento, decide solo con esta carga', () => {
    const broken = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } };
    expect(detectDistribution({ search: '?origen=play', referrer: '', storage: broken })).toBe('play');
    expect(detectDistribution({ search: '', referrer: '', storage: broken })).toBe('web');
  });
});
