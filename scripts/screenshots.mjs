// Capturas para la página de presentación (public/presentacion/, tema claro y noche)
// y para la ficha de Google Play (docs/google-play/: 1080×1920 y la imagen destacada de 1024×500).
// Uso: npm run build && npm run preview -- --port 4173  (en otra terminal)  y después  node scripts/screenshots.mjs
import { chromium, devices } from 'playwright';
import { demoSnapshot } from '../src/lib/partner.js';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173/';
const OUT = new URL('../public/presentacion/img/', import.meta.url);
const PLAY = new URL('../docs/google-play/', import.meta.url);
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

/** Para las estadísticas: seis meses de historial con ciclos que varían un poco (si no, los gráficos salen vacíos). */
function statsState(theme) {
  const starts = ['2026-05-19', '2026-06-16', '2026-07-15', '2026-08-11', '2026-09-08', '2026-10-06', '2026-11-03'];
  const lengths = [5, 4, 5, 6, 5, 5, 5];
  return { ...herState(theme), periodDays: starts.flatMap((d, i) => days(d, lengths[i])) };
}

const partnerState = (theme) => ({
  onboarded: true, role: 'partner', plan: 'free', notified: [],
  partner: { snapshot: { ...demoSnapshot(), demo: false }, myName: 'Ernesto' },
  settings: { theme },
});

// Escritorio (capturas "wide" del manifest: Chrome las muestra al instalar en la compu)
const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };

// Google Play: 1080×1920 (9:16; rechaza capturas más alargadas que 2:1)
const PLAY_PHONE = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

async function shot(browser, name, state, theme, go, { device = devices['iPhone 13'], dir = OUT } = {}) {
  const ctx = await browser.newContext({
    ...device, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires',
    colorScheme: theme === 'dark' ? 'dark' : 'light', serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((s) => localStorage.setItem('mydays:v1', JSON.stringify(s)), state);
  await page.goto(BASE);
  if (go) await go(page);
  await page.waitForTimeout(400); // fuentes y animaciones
  const file = new URL(`${name}-${theme === 'dark' ? 'noche' : 'claro'}.jpg`, dir);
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
await Promise.all([
  shot(browser, 'escritorio-hoy', herState('light'), 'light', null, { device: DESKTOP }),
  shot(browser, 'escritorio-calendario', herState('dark'), 'dark', openCalendar, { device: DESKTOP }),
]);
const openStats = async (p) => {
  await p.getByRole('navigation').getByRole('button', { name: 'Yo' }).click();
  await p.getByRole('button', { name: /Estadísticas/ }).click();
};
const play = { device: PLAY_PHONE, dir: PLAY };
await Promise.all([
  shot(browser, '1-hoy', herState('light'), 'light', null, play),
  shot(browser, '2-calendario', herState('light'), 'light', openCalendar, play),
  shot(browser, '3-pareja', partnerState('light'), 'light', null, play),
  shot(browser, '4-hoy', herState('dark'), 'dark', null, play),
  shot(browser, '5-estadisticas', statsState('light'), 'light', openStats, play),
  featureGraphic(browser),
]);
await browser.close();

/** Imagen destacada de la ficha (1024×500): ícono, nombre y la frase principal. */
async function featureGraphic(b) {
  const page = await b.newPage({ viewport: { width: 1024, height: 500 } });
  const icon = new URL('../public/icons/icon-512.png', import.meta.url);
  const { readFile } = await import('node:fs/promises');
  const src = `data:image/png;base64,${(await readFile(icon)).toString('base64')}`;
  await page.setContent(`<body style="margin:0;width:1024px;height:500px;display:flex;align-items:center;gap:48px;padding:0 72px;box-sizing:border-box;
    background:linear-gradient(135deg,#fff5f8,#ffd6e4);font-family:Nunito,system-ui,sans-serif;color:#3b2030">
    <img src="${src}" width="200" height="200" style="border-radius:44px;box-shadow:0 12px 40px rgb(201 44 100 / .25)">
    <div><div style="font-size:72px;font-weight:800;line-height:1">My Days</div>
    <div style="font-size:34px;font-weight:700;margin-top:18px;color:#c2185b">Tu ciclo, privado y en pareja</div>
    <div style="font-size:24px;margin-top:14px;color:#7f5a6a">Sin cuenta · Cifrado · Funciona sin internet</div></div></body>`);
  const file = new URL('imagen-destacada.png', PLAY);
  await page.screenshot({ path: file.pathname });
  await page.close();
  console.log('✓', file.pathname);
}
