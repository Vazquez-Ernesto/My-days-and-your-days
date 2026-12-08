// Capturas para la página de presentación (public/presentacion/), en tema claro y noche.
// Uso: npm run build && npm run preview -- --port 4173  (en otra terminal)  y después  node scripts/screenshots.mjs
import { chromium, devices } from 'playwright';
import { demoSnapshot } from '../src/lib/partner.js';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173/';
const OUT = new URL('../public/presentacion/img/', import.meta.url);
const NOW = new Date('2026-11-20T10:00:00-03:00');

const days = (start, n) => Array.from({ length: n }, (_, i) => {
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + i);
  return d.toISOString().slice(0, 10);
});

function herState(theme) {
  return {
    onboarded: true, role: 'self', plan: 'premium', notified: [],
    periodDays: [...days('2026-09-08', 5), ...days('2026-10-06', 5), ...days('2026-11-03', 5)],
    logs: {
      '2026-11-03': { flow: 'heavy', symptoms: ['cramps'], mood: 'sensitive' },
      '2026-11-04': { flow: 'medium', symptoms: ['cramps', 'fatigue'] },
      '2026-11-10': { mood: 'happy', sex: 'protected' },
      '2026-11-15': { mood: 'calm', symptoms: ['bloating'] },
      '2026-11-19': { mood: 'happy' },
    },
    settings: { cycleLength: 28, periodLength: 5, theme, pin: null },
    sharing: { name: 'Ana' },
  };
}

const partnerState = (theme) => ({
  onboarded: true, role: 'partner', plan: 'free', notified: [],
  partner: { snapshot: { ...demoSnapshot(), demo: false }, myName: 'Ernesto' },
  settings: { theme },
});

async function shot(browser, name, state, theme, go) {
  const ctx = await browser.newContext({
    ...devices['iPhone 13'], locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires',
    colorScheme: theme === 'dark' ? 'dark' : 'light', serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((s) => localStorage.setItem('mydays:v1', JSON.stringify(s)), state);
  await page.goto(BASE);
  if (go) await go(page);
  await page.waitForTimeout(400); // fuentes y animaciones
  const file = new URL(`${name}-${theme === 'dark' ? 'noche' : 'claro'}.jpg`, OUT);
  await page.screenshot({ path: file.pathname, type: 'jpeg', quality: 78 });
  await ctx.close();
  console.log('✓', file.pathname);
}

const browser = await chromium.launch();
const openCalendar = (p) => p.getByRole('navigation').getByRole('button', { name: 'Calendario' }).click();
// cada captura usa su propio contexto: se pueden sacar todas en paralelo
await Promise.all(['light', 'dark'].flatMap((theme) => [
  shot(browser, 'hoy', herState(theme), theme),
  shot(browser, 'calendario', herState(theme), theme, openCalendar),
  shot(browser, 'pareja', partnerState(theme), theme),
]));
await browser.close();
