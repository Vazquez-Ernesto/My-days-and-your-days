import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { App, freezeDate, seed } from './helpers.js';

const logs = {
  '2026-11-03': { flow: 'heavy', symptoms: ['Cólicos'], note: 'Dolor fuerte el primer día', sex: 'unprotected' },
  '2026-11-04': { flow: 'medium', pill: true, temp: 36.5 },
};

test.beforeEach(async ({ page }) => { await freezeDate(page); });

async function openReport(page, plan = 'premium') {
  await seed(page, { plan, logs, sharing: { name: 'Ana' } });
  const app = new App(page);
  await app.goto();
  await app.openSettings();
  return app;
}

test('informe para la médica/o: resumen con FUM, ciclos y síntomas; sin datos íntimos por defecto', async ({ page }) => {
  await openReport(page);
  await page.getByRole('button', { name: /Informe para tu médica\/o/ }).click();
  const report = page.getByRole('article', { name: 'Informe del ciclo menstrual' });
  await expect(report).toContainText('Ana');
  await expect(report.getByRole('definition').first()).toHaveText('3 de noviembre de 2026'); // FUM
  await expect(report.getByRole('row', { name: /03\/11\/2026 5 Abundante En curso/ })).toBeVisible();
  await expect(report.getByRole('row', { name: /Cólicos/ })).toBeVisible();
  await expect(report).toContainText('No reemplaza una consulta médica');
  await expect(report.getByRole('row', { name: /04\/11\/2026 36,5 °C/ })).toBeVisible(); // decimales con coma
  // privacidad: notas y relaciones no van salvo que ella las sume
  await expect(report).not.toContainText('Dolor fuerte');
  await expect(report.getByRole('heading', { name: 'Relaciones sexuales' })).toHaveCount(0);

  await page.getByLabel('Mis notas privadas').check();
  await page.getByLabel('Relaciones sexuales').check();
  await expect(report).toContainText('Dolor fuerte el primer día');
  await expect(report).toContainText('1 registradas en el período, 1 sin protección.');
});

test('guardar como PDF abre "Imprimir" y al imprimir solo sale el informe', async ({ page }) => {
  await openReport(page);
  await page.getByRole('button', { name: /Informe para tu médica\/o/ }).click();
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await page.getByRole('button', { name: 'Guardar como PDF o imprimir' }).click();
  expect(await page.evaluate(() => window.__printed)).toBe(1);

  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('article', { name: 'Informe del ciclo menstrual' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar como PDF o imprimir' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Navegación principal' })).toBeHidden();
});

test('descargar planilla CSV respeta las opciones de privacidad', async ({ page }) => {
  await openReport(page);
  await page.getByRole('button', { name: /Informe para tu médica\/o/ }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar planilla (CSV)' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('my-days-2026-11-20.csv');
  const csv = await readFile(await download.path(), 'utf8');
  expect(csv.split('\n')[0]).toBe('"fecha","periodo","flujo","animo","sintomas","pildora","temperatura","peso"');
  expect(csv).toContain('"2026-11-04","si","Medio","","","si","36.5",""');
  expect(csv).not.toContain('Dolor fuerte');
});

test('en el plan gratis, el informe pide Premium', async ({ page }) => {
  await openReport(page, 'free');
  await expect(page.getByText('Informe para tu médica/o')).toBeVisible();
  await expect(page.getByRole('button', { name: /Informe para tu médica\/o/ })).toHaveCount(0);
});

test('en modo embarazo: edad gestacional, FPP, síntomas por trimestre y semana en cada peso (también en la planilla)', async ({ page }) => {
  // FUM 1/8/2026; hoy 20/11/2026 = 15+6
  await seed(page, {
    plan: 'premium', sharing: { name: 'Ana' },
    settings: { goal: 'pregnant', pregnancyLmp: '2026-08-01' },
    logs: { ...logs, '2026-11-10': { symptoms: ['Náuseas'], weight: 62.5 } },
  });
  const app = new App(page);
  await app.goto();
  await app.openSettings();
  await page.getByRole('button', { name: /Informe para tu médica\/o/ }).click();

  const report = page.getByRole('article', { name: 'Informe del embarazo y del ciclo menstrual' });
  await expect(report.getByRole('definition').first()).toHaveText('1 de agosto de 2026'); // FUM del embarazo
  await expect(report).toContainText('15+6 semanas (15 semanas y 6 días)');
  await expect(report).toContainText('2.º trimestre');
  await expect(report).toContainText('8 de mayo de 2027');
  await expect(report).not.toContainText('Próximo período estimado');
  await expect(report.getByRole('heading', { name: 'Síntomas durante el embarazo' })).toBeVisible();
  await expect(report.getByRole('row', { name: /Náuseas 1 — 1 —/ })).toBeVisible(); // semana 14: 2.º trimestre
  await expect(report.getByRole('row', { name: /Cólicos 1 1 — —/ })).toBeVisible(); // 3/11 = semana 13: 1.er trimestre
  await expect(report.getByRole('row', { name: /10\/11\/2026 14\+3 — 62,5 kg/ })).toBeVisible();
  await expect(report).toContainText('regla de Naegele');

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar planilla (CSV)' }).click()]);
  const csv = await readFile(await download.path(), 'utf8');
  expect(csv.split('\n')[0]).toMatch(/"peso","semana_embarazo"$/);
  expect(csv).toContain('"2026-11-10","no","","","Náuseas","","","62.5","14+3"');
});
