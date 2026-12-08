import { test, expect } from '@playwright/test';
import { App, freezeDate, seed } from './helpers.js';

// Simulamos las respuestas de /api/billing para no depender de Mercado Pago (el resto de la API es real).
const API = 'http://localhost:8080/api/billing';
const PRICES = { enabled: true, trialDays: 7, monthly: { usd: 2.99, ars: 4485 }, yearly: { usd: 19.99, ars: 29985 },
  rate: { arsPerUsd: 1500, source: 'oficial', updatedAt: '2026-11-20T12:00:00Z' } };
const MP_CHECKOUT = 'https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=pre_1';
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function mockBilling(page, { me = { plan: 'free' }, checkout, cancel, recover, withdraw } = {}) {
  const calls = { checkout: [], cancel: 0, recover: [], recoveryCode: 0, withdraw: 0 };
  let current = me;
  await page.route(`${API}/prices`, (r) => r.fulfill(json(PRICES)));
  await page.route(`${API}/me`, (r) => r.fulfill(json(current)));
  await page.route(`${API}/checkout`, (r) => {
    calls.checkout.push(r.request().postDataJSON());
    return r.fulfill(checkout ? checkout() : json({ checkoutUrl: MP_CHECKOUT }));
  });
  // "Mercado Pago": al terminar de pagar, vuelve a la app (back_url) como el real
  await page.route('https://www.mercadopago.com.ar/**', (r) => r.fulfill({
    status: 302, headers: { location: 'http://localhost:4173/?preapproval_id=pre_1#premium' },
  }));
  await page.route(`${API}/cancel`, (r) => {
    calls.cancel++;
    current = cancel;
    return r.fulfill(json(cancel));
  });
  await page.route(`${API}/recovery-code`, (r) => {
    calls.recoveryCode++;
    return r.fulfill(json({ code: calls.recoveryCode === 1 ? 'K7QM-2XWD-PH4T-9RNC-B6YE' : 'ZZZZ-2XWD-PH4T-9RNC-B6YE' }));
  });
  await page.route(`${API}/recover`, (r) => {
    calls.recover.push(r.request().postDataJSON().code);
    const res = recover ? recover(calls.recover.at(-1)) : json({ code: 'RECOVERY_CODE_INVALID' }, 404);
    if (res.status === 200) current = JSON.parse(res.body);
    return r.fulfill(res);
  });
  await page.route(`${API}/withdraw`, (r) => {
    calls.withdraw++;
    const res = withdraw ?? json({ code: 'NO_SUBSCRIPTION' }, 404);
    if (res.status === 200) current = JSON.parse(res.body).subscription;
    return r.fulfill(res);
  });
  return { calls, setMe: (m) => { current = m; } };
}

test.beforeEach(async ({ page }) => { await freezeDate(page); });

test('suscribirse con Mercado Pago: elige plan, va a pagar y vuelve con Premium', async ({ page }) => {
  await seed(page);
  const billing = await mockBilling(page);
  const app = new App(page);
  await app.goto();
  await page.getByText('Probá Premium').click();

  const dialog = page.getByRole('dialog', { name: 'My Days Premium' });
  await expect(dialog.getByRole('radio', { name: /Anual/ })).toBeChecked();
  await expect(dialog.getByText('Se cobra $ 29.985 por año')).toBeVisible();
  await expect(dialog.getByText(/Al dólar oficial de hoy \(\$ 1\.500\)\./)).toBeVisible(); // con qué dólar se calculó
  await expect(dialog.getByRole('table', { name: 'Qué incluye cada plan' })).toBeVisible();
  await dialog.getByRole('radio', { name: /Mensual/ }).check();

  // sin email no avanza (validación nativa) y no llama al servidor
  await dialog.getByRole('button', { name: 'Probar 7 días gratis' }).click();
  expect(billing.calls.checkout).toHaveLength(0);

  // Mercado Pago confirma el pago: al volver, el servidor dice premium
  billing.setMe({ plan: 'premium', status: 'authorized', period: 'MONTHLY', nextPaymentAt: '2026-11-27T12:00:00Z', amountArs: 4485 });
  await dialog.getByLabel('Tu email de Mercado Pago').fill('ana@example.com');
  await dialog.getByRole('button', { name: 'Probar 7 días gratis' }).click();

  await expect(page.getByRole('dialog', { name: 'Ya sos Premium 🎉' })).toBeVisible();
  expect(billing.calls.checkout).toEqual([{ period: 'MONTHLY', email: 'ana@example.com' }]);
  await expect(page.getByText('Plan mensual · se renueva el 27 de noviembre')).toBeVisible();
  await expect(page).not.toHaveURL(/premium|preapproval_id/); // limpiamos la URL de vuelta

  await page.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('button', { name: 'Probar Premium' })).toHaveCount(0);
  const state = await app.savedState();
  expect(state.plan).toBe('premium');
  expect(state.cloud.token).toBeTruthy(); // registró el teléfono para asociar la suscripción
});

test('cancelar la suscripción: confirma y sigue con Premium hasta fin del período', async ({ page }) => {
  const authorized = { plan: 'premium', status: 'authorized', period: 'YEARLY', nextPaymentAt: '2026-12-22T12:00:00Z', amountArs: 29985 };
  await seed(page, { plan: 'premium', billing: authorized, cloud: { token: 'tok', deviceId: 'dev' } });
  const billing = await mockBilling(page, {
    me: authorized,
    cancel: { ...authorized, status: 'cancelled' },
  });
  const app = new App(page);
  await app.goto();
  await app.openSettings();
  await expect(page.getByText('Plan anual · se renueva el 22 de diciembre')).toBeVisible();
  await page.getByRole('button', { name: 'Administrar' }).click();

  const dialog = page.getByRole('dialog', { name: 'Ya sos Premium 🎉' });
  await expect(dialog.getByText('$ 29.985 por año, con Mercado Pago')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar suscripción' }).click();
  await expect(dialog.getByRole('button', { name: 'Mantener Premium' })).toBeFocused(); // el foco va a la opción segura
  await dialog.getByRole('button', { name: 'Sí, cancelar' }).click();

  await expect(dialog.getByText('Cancelada · tenés Premium hasta el 22 de diciembre')).toBeVisible();
  expect(billing.calls.cancel).toBe(1);
  expect((await app.savedState()).plan).toBe('premium');
});

test('si Mercado Pago falla, muestra el error y deja reintentar', async ({ page }) => {
  await seed(page);
  await mockBilling(page, {
    checkout: () => json({ code: 'PAYMENT_PROVIDER_ERROR', detail: 'caído' }, 502),
  });
  const app = new App(page);
  await app.goto();
  await page.getByText('Probá Premium').click();
  const dialog = page.getByRole('dialog', { name: 'My Days Premium' });
  await dialog.getByLabel('Tu email de Mercado Pago').fill('ana@example.com');
  await dialog.getByRole('button', { name: 'Probar 7 días gratis' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Mercado Pago no respondió bien. Probá de nuevo en un rato.');
  await expect(dialog.getByRole('alert')).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Probar 7 días gratis' })).toBeEnabled();
});

test('con pagos habilitados, el servidor manda: un Premium de demo vuelve a Gratis', async ({ page }) => {
  await seed(page, { plan: 'premium' });
  await mockBilling(page);
  const app = new App(page);
  await app.goto();
  await expect(page.getByRole('button', { name: 'Probar Premium' })).toBeVisible();
  expect((await app.savedState()).plan).toBe('free');
});

test('si el link de pago no es de Mercado Pago, no sale de la app', async ({ page }) => {
  await seed(page);
  await mockBilling(page, { checkout: () => json({ checkoutUrl: 'https://mercadopago.com.ar.sitio-falso.com/pagar' }) });
  const app = new App(page);
  await app.goto();
  await page.getByText('Probá Premium').click();
  const dialog = page.getByRole('dialog', { name: 'My Days Premium' });
  await dialog.getByLabel('Tu email de Mercado Pago').fill('ana@example.com');
  await dialog.getByRole('button', { name: 'Probar 7 días gratis' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Mercado Pago no respondió bien. Probá de nuevo en un rato.');
  await expect(page).toHaveURL(/localhost:4173/);
});

test('en la app de Google Play no se ofrece Mercado Pago (Google exige su sistema de cobro)', async ({ page }) => {
  await freezeDate(page);
  await seed(page);
  const { calls } = await mockBilling(page);
  await page.goto('/?origen=play');
  await page.getByText('Probá Premium').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('En la versión de Google Play todavía no se puede contratar Premium.', { exact: false })).toBeVisible();
  await expect(dialog.getByLabel('Tu email de Mercado Pago')).toHaveCount(0);
  await expect(dialog.getByText(/Mercado Pago/)).toHaveCount(0); // tampoco se la menciona
  await expect(dialog.getByRole('table')).toBeVisible(); // la comparación Gratis vs Premium sigue
  await expect(dialog.getByText('¿Ya tenés Premium en otro teléfono?')).toBeVisible(); // lo ya pagado se puede recuperar
  expect(calls.checkout).toHaveLength(0);
});

const AUTHORIZED = { plan: 'premium', status: 'authorized', period: 'MONTHLY', nextPaymentAt: '2026-12-22T12:00:00Z', amountArs: 4485 };

test('si cambia de teléfono: crea un código de recuperación y lo copia', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await seed(page, { plan: 'premium', billing: AUTHORIZED, cloud: { token: 'tok', deviceId: 'dev' } });
  const billing = await mockBilling(page, { me: AUTHORIZED });
  const app = new App(page);
  await app.goto();
  await app.openSettings();
  await page.getByRole('button', { name: 'Administrar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ya sos Premium 🎉' });

  await dialog.getByText('Si cambiás de teléfono').click();
  await dialog.getByRole('button', { name: 'Crear código de recuperación' }).click();
  await expect(dialog.getByLabel('Tu código')).toHaveValue('K7QM-2XWD-PH4T-9RNC-B6YE');
  await expect(dialog.getByText('Sirve una sola vez. Si creás otro, este deja de servir.')).toBeVisible();

  await dialog.getByRole('button', { name: 'Copiar código' }).click();
  await expect(dialog.getByRole('status').filter({ hasText: 'Copiado ✓' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('K7QM-2XWD-PH4T-9RNC-B6YE');
  expect(billing.calls.recoveryCode).toBe(1);
});

test('en el teléfono nuevo: escribe el código y recupera Premium (un código mal escrito da un error claro)', async ({ page }) => {
  await seed(page);
  const billing = await mockBilling(page, {
    recover: (code) => (code.toUpperCase().replaceAll(/[\s-]/g, '') === 'K7QM2XWDPH4T9RNCB6YE'
      ? json(AUTHORIZED) : json({ code: 'RECOVERY_CODE_INVALID' }, 404)),
  });
  const app = new App(page);
  await app.goto();
  await page.getByText('Probá Premium').click();
  const dialog = page.getByRole('dialog', { name: 'My Days Premium' });

  await dialog.getByText('¿Ya tenés Premium en otro teléfono?').click();
  const field = dialog.getByLabel('Código de recuperación');
  await field.fill('AAAA-BBBB-CCCC-DDDD-EEEE');
  await dialog.getByRole('button', { name: 'Recuperar Premium' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(/Ese código no corresponde a una suscripción activa/);
  await expect(dialog.getByRole('alert')).toBeFocused();

  await field.fill('k7qm 2xwd ph4t 9rnc b6ye'); // como lo dicte o lo copie, con espacios y en minúsculas
  await dialog.getByRole('button', { name: 'Recuperar Premium' }).click();
  await expect(page.getByRole('dialog', { name: 'Ya sos Premium 🎉' })).toBeVisible();
  expect((await app.savedState()).plan).toBe('premium');
  expect(billing.calls.recover).toHaveLength(2);
  expect((await app.savedState()).cloud.token).toBeTruthy(); // el teléfono nuevo se registró para poder recuperarla
});


const WITHDRAWABLE = { ...AUTHORIZED, withdrawUntil: '2026-11-25T12:00:00Z', withdrawn: false };

test('botón de arrepentimiento: desde Hoy, confirma, termina Premium y recibe el código de trámite', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await seed(page, { plan: 'premium', billing: WITHDRAWABLE, cloud: { token: 'tok', deviceId: 'dev' } });
  const withdrawn = { plan: 'free', status: 'cancelled', period: 'MONTHLY', nextPaymentAt: '2026-12-22T12:00:00Z', amountArs: 4485, withdrawUntil: null, withdrawn: true };
  const billing = await mockBilling(page, {
    me: WITHDRAWABLE,
    withdraw: json({ code: 'ARR-K7QM-2XWD', refund: 'REFUNDED', refundedArs: 4485, subscription: withdrawn }),
  });
  const app = new App(page);
  await app.goto();

  // está en la pantalla principal (Res. 424/2020)
  await page.getByRole('button', { name: 'Botón de arrepentimiento' }).click();
  const dialog = page.getByRole('dialog', { name: 'Botón de arrepentimiento' });
  await expect(dialog.getByText('Podés arrepentirte hasta el 25 de noviembre.')).toBeVisible();

  // pide confirmación y el foco va a la opción segura
  await dialog.getByRole('button', { name: 'Arrepentirme de la compra' }).click();
  await expect(dialog.getByRole('button', { name: 'No, volver' })).toBeFocused();
  expect(billing.calls.withdraw).toBe(0);
  await dialog.getByRole('button', { name: 'Sí, arrepentirme' }).click();

  await expect(dialog.getByText('Listo: te arrepentiste de la compra y terminó Premium.')).toBeVisible();
  await expect(dialog.getByLabel('Tu código de trámite')).toHaveValue('ARR-K7QM-2XWD');
  await expect(dialog.getByText(/Te devolvimos \$ 4\.485 al mismo medio de pago/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Copiar código' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ARR-K7QM-2XWD');

  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('button', { name: 'Probar Premium' })).toBeVisible();
  const state = await app.savedState();
  expect(state.plan).toBe('free');
  expect(state.billing.withdrawn).toBe(true);

  // en Ajustes queda claro y se puede volver a ver el código
  await app.openSettings();
  await expect(page.getByText('Te arrepentiste de la compra: no se cobra más')).toBeVisible();
  await page.getByRole('button', { name: 'Botón de arrepentimiento' }).click();
  await page.getByRole('button', { name: 'Ver mi código de trámite' }).click();
  await expect(page.getByLabel('Tu código de trámite')).toHaveValue('ARR-K7QM-2XWD');
});

test('pasados los 10 días no ofrece arrepentirse, y sin el teléfono de la compra se pide por mail', async ({ page }) => {
  await seed(page, { plan: 'premium', billing: AUTHORIZED, cloud: { token: 'tok', deviceId: 'dev' } });
  const billing = await mockBilling(page, { me: AUTHORIZED });
  const app = new App(page);
  await app.goto();
  await app.openSettings();
  await page.getByRole('button', { name: 'Administrar' }).click();
  await page.getByRole('dialog', { name: 'Ya sos Premium 🎉' }).getByRole('button', { name: 'Botón de arrepentimiento' }).click();

  const dialog = page.getByRole('dialog', { name: 'Botón de arrepentimiento' });
  await expect(dialog.getByText(/Ya pasaron los 10 días/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Arrepentirme de la compra' })).toHaveCount(0);
  await dialog.getByText('¿Compraste desde otro teléfono o ya no lo tenés?').click();
  await expect(dialog.getByRole('link', { name: 'Pedirlo por mail' })).toHaveAttribute('href', /^mailto:.+\?subject=Bot%C3%B3n%20de%20arrepentimiento/);
  expect(billing.calls.withdraw).toBe(0);
});

test('el link de la presentación abre el botón de arrepentimiento aunque la app no esté configurada', async ({ page }) => {
  await mockBilling(page);
  await page.goto('/presentacion/');
  await page.getByRole('link', { name: 'Botón de arrepentimiento' }).click();
  const dialog = page.getByRole('dialog', { name: 'Botón de arrepentimiento' });
  await expect(dialog.getByText('En este teléfono no hay una compra de Premium.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).not.toHaveURL(/accion=/); // recargar no lo vuelve a abrir
});
