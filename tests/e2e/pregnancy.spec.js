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

test.describe('compartir el embarazo con la pareja', () => {
  const pregnant = { plan: 'premium', sharing: { name: 'Ana', shares: {}, moments: [] },
    settings: { goal: 'pregnant', pregnancyLmp: '2026-08-01' } };

  test('apagado por defecto: él no ve el embarazo; al activarlo ve semanas, parto y consejos (y ya no el ciclo)', async ({ page }) => {
    await seed(page, pregnant);
    const app = new App(page);
    await app.goto();
    await app.openSettings();
    const share = page.getByRole('switch', { name: 'Compartir: Mi embarazo 🤰' });
    await expect(share).not.toBeChecked();

    await page.getByRole('button', { name: 'Ver lo que ve tu pareja' }).click();
    await expect(page.getByText('Así te ve tu pareja, Ana')).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Embarazo de Ana' })).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText(/embarazo|semana \d|bebé/i);
    await page.getByRole('button', { name: 'Volver' }).click();

    await share.check();
    await page.getByRole('button', { name: 'Ver lo que ve tu pareja' }).click();
    await expect(page.getByRole('progressbar', { name: 'Embarazo de Ana' })).toHaveAttribute('aria-valuetext', '15 semanas y 6 días de embarazo');
    await expect(page.getByText('8 de mayo de 2027')).toBeVisible();
    await expect(page.getByText(/El bebé tiene más o menos el tamaño de una manzana/)).toBeVisible();
    await expect(page.getByText(/ecografías/)).toBeVisible(); // consejo del segundo trimestre
    await expect(page.getByText('Su próximo período')).toHaveCount(0);
    await expect(page.locator('.ring svg')).toHaveCount(0); // sin anillo del ciclo
  });

  test('llevando el ciclo, la opción "Mi embarazo" ni aparece', async ({ page }) => {
    await seed(page, { plan: 'premium' });
    const app = new App(page);
    await app.goto();
    await app.openSettings();
    await expect(page.getByRole('switch', { name: 'Compartir: Ventana fértil y ovulación' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Compartir: Mi embarazo 🤰' })).toHaveCount(0);
  });

  test('él: aviso el día que empieza una semana nueva y el calendario no se rompe sin ciclo', async ({ page }) => {
    const snapshot = { v: 1, name: 'Ana', updatedAt: '2026-11-20T12:00:00Z', shares: { pregnancy: true }, pregnancy: { lmp: '2026-08-07' } };
    await seed(page, { role: 'partner', periodDays: [], partner: { snapshot, myName: 'Leo', replies: [] } });
    const app = new App(page);
    await app.goto();
    await expect(page.getByRole('status').filter({ hasText: 'Ana entra en la semana 15 de embarazo 💗' })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Embarazo de Ana' })).toHaveAttribute('aria-valuetext', '15 semanas de embarazo');
    await app.openTab('Avisos');
    await expect(page.getByRole('switch', { name: 'Empieza una semana nueva de embarazo' })).toBeChecked();
    await app.openTab('Calendario');
    await expect(page.getByRole('heading', { name: 'Calendario de Ana' })).toBeVisible();
    await expect(page.getByText(/Ana está de 15 semanas: su ciclo está en pausa/)).toBeVisible();
    await expect(page.getByText('14 de mayo de 2027')).toBeVisible();
  });
});
