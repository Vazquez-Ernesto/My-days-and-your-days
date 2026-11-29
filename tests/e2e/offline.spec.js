import { test, expect } from '@playwright/test';
import { App, freezeDate, seed } from './helpers.js';
import { demoSnapshot } from '../../src/lib/partner.js';

// Lo que devuelve Render cuando suspende el servicio
const SUSPENDED = { status: 503, contentType: 'text/html', headers: { 'x-render-routing': 'suspend' },
  body: '<!DOCTYPE html><html><head><title>Service Suspended</title></head><body>This service has been suspended.</body></html>' };
const CLOUD = { status: 'active', token: 'x', deviceId: 'd', pairId: 'pair-123', key: 'A'.repeat(43), lastSyncAt: '2026-11-20T09:00:00-03:00' };

test.beforeEach(async ({ page }) => { await freezeDate(page); });

test('ella: con el servidor suspendido ve un aviso tranquilo y sus respuestas pendientes, sin códigos raros', async ({ page }) => {
  await seed(page, { cloud: CLOUD, quiz: { days: { '2026-11-20': { mine: [0, 1, 2, 3, 0], sent: false } } } });
  await page.route('http://localhost:8080/**', (r) => r.fulfill(SUSPENDED));
  const app = new App(page);
  await app.goto();
  const notice = page.locator('output.sync-notice');
  await expect(notice).toContainText('El servidor de My Days está descansando');
  await expect(notice).toContainText('Tus datos están a salvo en este teléfono');
  await expect(notice).toContainText('Última sincronización: hace 1 h.');
  await expect(notice).toContainText('1 respuesta del cuestionario espera para enviarse.');
  await expect(page.getByText(/HTTP_|503|revisá tu conexión/)).toHaveCount(0);

  // registrar sigue funcionando y queda guardado
  const sheet = await app.openLog();
  await sheet.getByRole('button', { name: /Feliz/ }).click();
  await sheet.getByRole('button', { name: 'Guardar' }).click();
  expect((await app.savedState()).logs['2026-11-20'].mood).toBe('happy');
});

test('él: sin conexión, el aviso dice que es la conexión (no el servidor)', async ({ page }) => {
  const snapshot = { ...demoSnapshot(), demo: false };
  await seed(page, { role: 'partner', partner: { snapshot }, cloud: CLOUD });
  await page.route('http://localhost:8080/**', (r) => r.abort('internetdisconnected'));
  const app = new App(page);
  await app.goto();
  await expect(page.locator('output.sync-notice')).toContainText('Sin conexión');
  await expect(page.getByText('revisá tu conexión')).toHaveCount(0);
});

test('cuando el servidor vuelve, se sincroniza solo y el aviso desaparece', async ({ page }) => {
  await seed(page, { cloud: CLOUD });
  let down = true;
  // servidor "sano" de mentira: listas vacías en los GET, 204 en lo que se sube
  const healthy = (r) => (r.request().method() === 'GET'
    ? r.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    : r.fulfill({ status: 204, body: '' }));
  await page.route('http://localhost:8080/**', (r) => (down ? r.fulfill(SUSPENDED) : healthy(r)));
  const app = new App(page);
  await app.goto();
  await expect(page.locator('output.sync-notice')).toBeVisible();

  down = false;
  // cualquier cambio que se comparte (acá, marcar el período) dispara una sincronización
  const sheet = await app.openLog();
  await sheet.getByRole('checkbox').first().check();
  await sheet.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('output.sync-notice')).toHaveCount(0, { timeout: 10_000 });
  expect((await app.savedState()).cloud.lastSyncAt > CLOUD.lastSyncAt).toBe(true);
});
