import { test, expect } from '@playwright/test';
import { App, freezeDate, seed } from './helpers.js';

// Métricas anónimas: lo que sale del teléfono es solo { event, channel }, sin token ni datos.
async function spyUsage(page) {
  const sent = [];
  await page.route('http://localhost:8080/api/usage', (r) => {
    sent.push({ body: r.request().postDataJSON(), auth: r.request().headers().authorization ?? null });
    return r.fulfill({ status: 204 });
  });
  return sent;
}

test.beforeEach(async ({ page }) => { await freezeDate(page); });

test('cuenta "usó la app hoy" y "vio Premium" una vez por día, sin decir quién', async ({ page }) => {
  await seed(page, { cloud: { token: 'tok-secreto', deviceId: 'dev' } });
  const sent = await spyUsage(page);
  const app = new App(page);
  await app.goto();
  await expect.poll(() => sent.length).toBe(1);
  await page.getByText('Probá Premium').click();
  await expect.poll(() => sent.length).toBe(2);
  await page.getByRole('button', { name: 'Cerrar' }).click();
  await page.getByText('Probá Premium').click(); // otra vez el mismo día: no cuenta
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ajustes' })).toBeVisible();

  expect(sent.map((s) => s.body)).toEqual([{ event: 'active', channel: 'web' }, { event: 'plans_view', channel: 'web' }]);
  expect(sent.every((s) => s.auth === null)).toBe(true); // el token del teléfono no viaja
});

test('se apagan en Ajustes y no se manda nada más', async ({ page }) => {
  await seed(page);
  const sent = await spyUsage(page);
  const app = new App(page);
  await app.goto();
  await app.openSettings();
  const toggle = page.getByRole('switch', { name: 'Estadísticas anónimas de uso' });
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  expect((await app.savedState()).settings.usageStats).toBe(false);

  sent.length = 0;
  await page.evaluate(() => localStorage.removeItem('mydays:usage:active')); // como si fuera otro día
  await page.reload();
  await page.getByText('Probá Premium').click();
  await expect(page.getByRole('dialog', { name: 'My Days Premium' })).toBeVisible();
  expect(sent).toEqual([]);
});

test('la bienvenida completada se cuenta', async ({ page }) => {
  const sent = await spyUsage(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Llevo mi ciclo/ }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeVisible();
  await expect.poll(() => sent.map((s) => s.body.event)).toContain('onboarded');
});
