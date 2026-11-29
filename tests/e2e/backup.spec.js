import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { App, freezeDate, seed } from './helpers.js';

// cifrar o abrir con contraseña es lento a propósito (PBKDF2 de 600.000 iteraciones): margen para máquinas lentas
const CRYPTO = 15_000;

const logs = { '2026-11-10': { mood: 'happy', symptoms: ['Cólicos'], note: 'Algo muy privado' } };

async function openBackup(page) {
  const app = new App(page);
  await app.goto();
  await app.openSettings();
  await page.getByRole('button', { name: 'Copia de seguridad' }).click();
  return app;
}

test.beforeEach(async ({ page }) => {
  await freezeDate(page);
  await page.addInitScript(() => { delete Navigator.prototype.share; delete Navigator.prototype.canShare; }); // en la compu: descarga
});

test('guardar con contraseña y restaurar en otro teléfono', async ({ page, browser }, testInfo) => {
  await seed(page, { logs, sharing: { name: 'Ana' }, cloud: { token: 'SECRETO-DEL-SERVIDOR', key: 'CLAVE-DEL-VINCULO', pairId: 'p1', status: 'active' } });
  await openBackup(page);
  await expect(page.getByLabel('Proteger con contraseña (recomendado)')).toBeChecked();
  await page.getByLabel('Contraseña para la copia').fill('una clave larga');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Guardar copia' }).click()]);
  expect(download.suggestedFilename()).toBe('my-days-copia-2026-11-20.json');
  const file = testInfo.outputPath('copia.json');
  await download.saveAs(file);
  const text = await readFile(file, 'utf8');
  expect(JSON.parse(text)).toMatchObject({ format: 'my-days-backup', encrypted: true });
  for (const secret of ['Cólicos', 'Algo muy privado', 'Ana', 'SECRETO-DEL-SERVIDOR', 'CLAVE-DEL-VINCULO']) expect(text).not.toContain(secret);
  await expect(page.getByText('✓ Copia lista.')).toBeVisible({ timeout: CRYPTO });

  // "Otro teléfono": otros datos y su propia conexión
  const other = await (await browser.newContext()).newPage();
  await freezeDate(other);
  await other.addInitScript(() => { delete Navigator.prototype.share; delete Navigator.prototype.canShare; });
  await seed(other, { logs: { '2026-11-19': { mood: 'sad' } }, cloud: { token: 'TOKEN-DEL-NUEVO', deviceId: 'nuevo' } });
  const app2 = await openBackup(other);
  // se carga el contenido (no la ruta): la carga por ruta falla en silencio si la carpeta tiene tildes
  await other.getByLabel('Elegí el archivo de la copia').setInputFiles({ name: 'copia.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(other.getByRole('alert')).toHaveText('Esta copia está protegida: escribí la contraseña.', { timeout: CRYPTO });
  await other.getByLabel('Contraseña de la copia').fill('equivocada');
  await other.getByRole('button', { name: 'Abrir' }).click();
  await expect(other.getByRole('alert')).toHaveText('La contraseña no es correcta (o el archivo está dañado).', { timeout: CRYPTO });
  await other.getByLabel('Contraseña de la copia').fill('una clave larga');
  await expect(other.getByRole('button', { name: 'Abrir' })).toBeEnabled({ timeout: CRYPTO });
  await other.getByRole('button', { name: 'Abrir' }).click();
  await expect(other.getByText(/3 períodos y 1 días registrados/)).toBeVisible({ timeout: CRYPTO });

  await other.getByRole('button', { name: 'Reemplazar mis datos con esta copia' }).click();
  const confirm = other.getByRole('dialog', { name: '¿Reemplazar tus datos?' });
  await expect(confirm.getByRole('button', { name: 'Cancelar' })).toBeFocused(); // la opción segura
  await confirm.getByRole('button', { name: 'Sí, reemplazar' }).click();
  await expect(other.getByText('✓ Listo, tus datos están restaurados.')).toBeVisible();

  const restored = await app2.savedState();
  expect(restored.logs).toEqual({ '2026-11-10': expect.objectContaining({ mood: 'happy', symptoms: ['Cólicos'], note: 'Algo muy privado' }) });
  expect(restored.sharing.name).toBe('Ana');
  expect(restored.cloud.token).toBe('TOKEN-DEL-NUEVO'); // la conexión del teléfono nuevo no se toca
});

test('cancelar no cambia nada, y un archivo cualquiera se rechaza', async ({ page }, testInfo) => {
  await seed(page, { logs });
  await openBackup(page);
  await page.getByLabel('Proteger con contraseña (recomendado)').uncheck();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Guardar copia' }).click()]);
  const file = testInfo.outputPath('abierta.json');
  await download.saveAs(file);

  await page.getByLabel('Elegí el archivo de la copia').setInputFiles({ name: 'abierta.json', mimeType: 'application/json', buffer: await readFile(file) });
  await page.getByRole('button', { name: 'Reemplazar mis datos con esta copia' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByLabel('Elegí el archivo de la copia').setInputFiles({ name: 'cualquiera.json', mimeType: 'application/json', buffer: Buffer.from('{"hola": "mundo"}') });
  await expect(page.getByRole('alert')).toHaveText('Ese archivo no es una copia de My Days.');
  await expect(page.getByRole('button', { name: 'Reemplazar mis datos con esta copia' })).toHaveCount(0);
});
