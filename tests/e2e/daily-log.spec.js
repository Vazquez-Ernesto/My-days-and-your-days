import { test, expect } from '@playwright/test';
import { App, freezeDate, seed } from './helpers.js';

test('registrar síntomas, ánimo y nota de un día', async ({ page }) => {
  await freezeDate(page);
  await seed(page);
  const app = new App(page);
  await app.goto();

  const sheet = await app.openLog();
  await sheet.getByRole('button', { name: /Irritable/ }).click();
  await sheet.getByRole('button', { name: 'Cólicos' }).click();
  await sheet.getByRole('button', { name: 'Hinchazón' }).click();
  await sheet.getByPlaceholder('¿Algo más que quieras recordar?').fill('Día pesado');
  await sheet.getByRole('button', { name: 'Guardar' }).click();
  await expect(sheet).toBeHidden();

  await app.openTab('Calendario');
  await expect(page.getByText('Cólicos')).toBeVisible();
  await expect(page.getByText('“Día pesado”')).toBeVisible();

  // persiste al recargar
  await page.reload();
  const state = await app.savedState();
  expect(state.logs['2026-11-20']).toMatchObject({ mood: 'irritable', symptoms: ['Cólicos', 'Hinchazón'] });
});

test('la hoja de registro se cierra sin guardar: botón Cerrar, Escape o tocando afuera', async ({ page }) => {
  await freezeDate(page);
  await seed(page);
  const app = new App(page);
  await app.goto();

  let sheet = await app.openLog();
  await sheet.getByRole('button', { name: /Feliz/ }).click();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  sheet = await app.openLog();
  await page.mouse.click(195, 20); // arriba de todo, fuera de la hoja
  await expect(sheet).toBeHidden();

  sheet = await app.openLog();
  await sheet.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(sheet).toBeHidden();
  expect((await app.savedState()).logs['2026-11-20']).toBeUndefined(); // no se guardó nada
});
