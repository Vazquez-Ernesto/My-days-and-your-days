import { test, expect, devices } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { App, freezeDate, seed } from './helpers.js';

test('el manifest es válido para instalar la app', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBeTruthy();
  const manifest = await res.json();
  expect(manifest).toMatchObject({ short_name: 'My Days', display: 'standalone', start_url: './' });
  expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBeTruthy();
  // capturas: las usa Chrome en la ventana de instalación (y PWABuilder para Google Play)
  expect(manifest.screenshots.length).toBeGreaterThanOrEqual(2);
  for (const s of manifest.screenshots) {
    expect(s.label).toBeTruthy();
    expect((await request.get(s.src)).ok()).toBeTruthy();
  }
  // Chrome muestra las "wide" al instalar en la compu y las "narrow" en el celular
  expect(manifest.screenshots.map((s) => s.form_factor)).toEqual(expect.arrayContaining(['narrow', 'wide']));
});

test('cada captura del manifest mide lo que declara (si no, PWABuilder avisa y Chrome no la muestra)', async ({ page }) => {
  await page.goto('/manifest.webmanifest');
  const sizes = await page.evaluate(async () => {
    const { screenshots } = await (await fetch('./manifest.webmanifest')).json();
    return Promise.all(screenshots.map(async (s) => {
      const img = new Image();
      img.src = s.src;
      await img.decode();
      return { src: s.src, declared: s.sizes, real: `${img.naturalWidth}x${img.naturalHeight}` };
    }));
  });
  for (const s of sizes) expect(s.real, s.src).toBe(s.declared);
});

test('PWABuilder encuentra el service worker y el manifest completo', async ({ request }) => {
  // PWABuilder busca el registro SOLO en el HTML, con esta misma expresión (ServiceWorkerDetector.cs)
  const html = await (await request.get('/')).text();
  const found = html.match(/navigator\.serviceWorker\.register\(\s*(['"])(.*?)\1/);
  expect(found?.[2]).toBe('./sw.js');
  const sw = await (await request.get(found[2])).text();
  for (const event of ['install', 'fetch', 'push']) expect(sw).toContain(`addEventListener('${event}'`);
  // campos "recomendados" y "opcionales" que puntúa PWABuilder
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ id: './', dir: 'ltr', lang: 'es', launch_handler: { client_mode: expect.any(Array) } });
  expect(manifest.icons.some((i) => !i.purpose || i.purpose === 'any')).toBeTruthy();
  expect(manifest.icons.some((i) => i.purpose === 'any maskable')).toBeFalsy();
});

test('funciona sin internet después de la primera visita', async ({ page, context }) => {
  await freezeDate(page);
  await seed(page);
  const app = new App(page);
  await app.goto();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // ahora el service worker controla la página y cachea los assets
  await expect(app.ringBig).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await app.expectRing('11', 'días para tu período');
});

test('tema noche cuando el sistema está en modo oscuro', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await freezeDate(page);
  await seed(page, { settings: { theme: 'system' } });
  await new App(page).goto();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('atajos del ícono: el manifest los declara y cada link abre su acción', async ({ page, request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.shortcuts.map((s) => [s.short_name, s.url])).toEqual([
    ['Registrar', './?accion=registrar'],
    ['Calendario', './?accion=calendario'],
  ]);

  await freezeDate(page);
  await seed(page);
  await page.goto('/?accion=registrar');
  await expect(page.getByRole('dialog', { name: /20 de noviembre/ })).toBeVisible(); // hoja de hoy abierta
  await expect(page).not.toHaveURL(/accion=/); // recargar no la repite

  await page.goto('/?accion=calendario');
  await expect(page.getByRole('button', { name: 'Calendario' })).toHaveClass(/is-on/);

  await page.goto('/?accion=cualquier-cosa');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('al abrir la app se limpia el globito del ícono', async ({ page }) => {
  await page.addInitScript(() => {
    window.__badgeCleared = 0;
    navigator.clearAppBadge = () => { window.__badgeCleared++; return Promise.resolve(); };
  });
  await freezeDate(page);
  await seed(page);
  await new App(page).goto();
  await expect.poll(() => page.evaluate(() => window.__badgeCleared)).toBeGreaterThan(0);
});

test('sin internet se abren hasta las pantallas que nunca se habían abierto (el JS dividido está guardado)', async ({ page, context }) => {
  await freezeDate(page);
  await seed(page, { plan: 'premium' });
  const app = new App(page);
  await app.goto();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => {
    const keys = await caches.keys();
    const c = await caches.open(keys[0]);
    return (await c.keys()).filter((r) => r.url.includes('/assets/') && r.url.endsWith('.js')).length;
  })).toBeGreaterThan(10); // todos los pedazos de JS, no solo el inicial

  await context.setOffline(true);
  await page.reload();
  await app.openTab('Yo');
  await page.getByRole('button', { name: /Estadísticas/ }).click();
  await expect(page.getByRole('heading', { name: 'Estadísticas' })).toBeVisible();
  await app.openTab('Hoy');
  await app.openSettings();
  await page.getByRole('button', { name: 'Copia de seguridad' }).click();
  await expect(page.getByRole('heading', { name: 'Copia de seguridad' })).toBeVisible();
});

test('Periodic Sync (Chrome, app instalada): registra el chequeo diario y, al dispararse con la app cerrada, manda lo pendiente', async ({ playwright, baseURL }) => {
  test.setTimeout(60_000);
  // Periodic Sync no existe en incógnito ni en el Chromium "headless shell": Chrome completo con perfil
  const { defaultBrowserType, ...pixel } = devices['Pixel 7'];
  const context = await playwright.chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'mydays-ps-')), {
    ...pixel, baseURL, channel: 'chromium', locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires',
  });
  try {
    // Lo que pide el service worker (context.route también ve sus pedidos en Chromium)
    const sent = [];
    await context.route('https://srv.test/**', (route) => { sent.push(route.request().postData()); return route.fulfill({ status: 201, body: '{}' }); });

    const page = context.pages()[0] ?? await context.newPage();
    // Chrome da este permiso cuando la app está instalada (Playwright no lo conoce: va por DevTools)
    await (await context.newCDPSession(page)).send('Browser.setPermission', {
      permission: { name: 'periodic-background-sync' }, setting: 'granted', origin: new URL(baseURL).origin,
    });
    await page.goto('/');
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).periodicSync.getTags())).toContain('mydays-daily');

    // Algo quedó pendiente para la pareja (como si Background Sync se hubiera rendido)
    await page.evaluate(() => new Promise((resolve) => {
      const req = indexedDB.open('mydays-outbox', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('requests', { autoIncrement: true });
      req.onsuccess = () => {
        const tx = req.result.transaction('requests', 'readwrite');
        tx.objectStore('requests').add({ url: 'https://srv.test/api/pairs/p/messages', method: 'POST', headers: {}, body: '{"ciphertext":"c","iv":"i"}' });
        tx.oncomplete = resolve;
      };
    }));
    await page.close(); // la app está cerrada

    // Chrome dispara el chequeo diario (en la prueba lo forzamos con DevTools)
    const helper = await context.newPage();
    const cdp = await context.newCDPSession(helper);
    const registration = new Promise((resolve) => cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const r = registrations.find((x) => x.scopeURL.startsWith(baseURL) && !x.isDeleted);
      if (r) resolve(r.registrationId);
    }));
    await cdp.send('ServiceWorker.enable');
    await cdp.send('ServiceWorker.dispatchPeriodicSyncEvent', { origin: new URL(baseURL).origin, registrationId: await registration, tag: 'mydays-daily' });
    await expect.poll(() => sent).toEqual(['{"ciphertext":"c","iv":"i"}']);
    // registration.update() (bajar la versión nueva) lo pide Chrome por fuera de lo que intercepta Playwright:
    // lo cubre el test unitario del service worker real (src/lib/sw.test.js)
  } finally {
    await context.close();
  }
});

