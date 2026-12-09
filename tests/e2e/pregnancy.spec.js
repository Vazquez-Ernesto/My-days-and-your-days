import { test, expect } from '@playwright/test';
import { App, freezeDate, seed } from './helpers.js';

// Hoy (congelado): 20/11/2026. Último período: 3/11/2026.
test.beforeEach(async ({ page }) => { await freezeDate(page); });

async function openGoal(page) {
  const app = new App(page);
  await app.goto();
  await app.openSettings();
  return page.getByRole('group', { name: 'Tu objetivo' });
}

test('en el plan gratis, los modos de embarazo son Premium: elegirlos abre Premium y no cambia nada', async ({ page }) => {
  await seed(page);
  const goal = await openGoal(page);
  await expect(goal.getByRole('radio', { name: /Llevar mi ciclo/ })).toBeChecked();
  await goal.getByRole('radio', { name: /Estoy embarazada/ }).click();
  await expect(page.getByRole('dialog', { name: 'My Days Premium' })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('row', { name: /Modo buscando embarazo y modo embarazo/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(goal.getByRole('radio', { name: /Llevar mi ciclo/ })).toBeChecked();
});

test('buscando embarazo: Hoy muestra los mejores días y el ciclo; con un positivo pasa a modo embarazo', async ({ page }) => {
  await seed(page, { plan: 'premium' });
  const goal = await openGoal(page);
  await goal.getByRole('radio', { name: /Buscando embarazo/ }).check();
  await page.getByRole('button', { name: 'Volver' }).click();

  const card = page.locator('.conceive-card');
  await expect(card.getByRole('heading', { name: 'Buscando embarazo' })).toBeVisible();
  await expect(card.getByText('Ciclo 1')).toBeVisible();
  await expect(card.getByText(/Tus mejores días: del/)).toBeVisible();

  await card.getByRole('button', { name: '¡Dio positivo! Pasar a modo embarazo' }).click();
  // FUM = 3/11 → hoy 2 semanas y 3 días; parto probable 10/8/2027
  await expect(page.getByRole('progressbar', { name: 'Avance del embarazo' })).toHaveAttribute('aria-valuetext', '2 semanas y 3 días de embarazo');
  await expect(page.getByText(/10 de agosto de 2027/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Me vino hoy' })).toHaveCount(0); // sin cosas del ciclo
});

test('estoy embarazada: carga la fecha probable de parto y Hoy cuenta las semanas', async ({ page }) => {
  await seed(page, { plan: 'premium' });
  const goal = await openGoal(page);
  await goal.getByRole('radio', { name: /Estoy embarazada/ }).check();
  await expect(page.getByLabel('Primer día de tu última menstruación')).toHaveValue('2026-11-03'); // el último período
  await page.getByLabel('O la fecha probable de parto').fill('2027-05-08');
  await expect(page.getByLabel('Primer día de tu última menstruación')).toHaveValue('2026-08-01');
  await page.getByLabel('Primer día de tu última menstruación').fill('2027-01-01');
  await expect(page.getByRole('alert')).toContainText('no puede ser futura');
  await expect(page.getByLabel('O la fecha probable de parto')).toHaveValue('2027-05-08'); // no cambió
  await page.getByRole('button', { name: 'Volver' }).click();

  const ring = page.getByRole('progressbar', { name: 'Avance del embarazo' });
  await expect(ring).toHaveAttribute('aria-valuetext', '15 semanas y 6 días de embarazo');
  await expect(page.getByText('Segundo trimestre').first()).toBeVisible();
  await expect(page.getByText('8 de mayo de 2027')).toBeVisible();
  await expect(page.getByText('Faltan 169 días')).toBeVisible();
  await expect(page.getByText(/más o menos el tamaño de una manzana/)).toBeVisible();
  await expect(page.getByText(/consultá enseguida/)).toBeVisible();
});

test('si vence Premium, vuelve a mostrar el ciclo (los datos del embarazo se guardan)', async ({ page }) => {
  await seed(page, { settings: { goal: 'pregnant', pregnancyLmp: '2026-08-01' } });
  await new App(page).goto();
  await expect(page.getByRole('progressbar', { name: 'Avance del embarazo' })).toHaveCount(0);
  await expect(page.getByText('Próximo período')).toBeVisible();
});
