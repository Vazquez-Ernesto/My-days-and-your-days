import { test, expect } from '@playwright/test';
import { App, seed } from './helpers.js';

test('privacidad y términos: secciones plegables y condiciones de Premium antes de pagar', async ({ page }) => {
  await seed(page);
  const app = new App(page);
  await app.goto();
  await app.openSettings();
  await page.getByRole('button', { name: 'Privacidad y términos' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacidad y términos' })).toBeVisible();

  // la primera sección viene abierta; las demás se abren con teclado
  await expect(page.getByText(/solo en este teléfono/)).toBeVisible();
  const terms = page.locator('summary', { hasText: 'Términos de uso' });
  await terms.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('My Days no es un dispositivo médico.')).toBeVisible();

  await page.getByRole('button', { name: 'Volver' }).click();
  await app.openTab('Hoy');
  await page.getByText('Probá Premium').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Condiciones de la suscripción').click();
  await expect(dialog.getByText(/10 días corridos/)).toBeVisible();
});
