import { test, expect } from '@playwright/test';
import { App, freezeDate, seed } from './helpers.js';

// La app de Google Play (TWA) con un Google Play simulado: Digital Goods API para precios y compras,
// y Payment Request para pagar. El servidor también se simula (no se cobra nada).
const API = 'http://localhost:8080/api/billing';
const PRICES = { enabled: false, trialDays: 7, monthly: { usd: 2.99, ars: null }, yearly: { usd: 19.99, ars: null }, rate: null,
  play: { enabled: true, monthly: 'premium_mensual', yearly: 'premium_anual' } };
const PREMIUM = { plan: 'premium', status: 'authorized', period: 'YEARLY', nextPaymentAt: '2027-11-20T12:00:00Z', amountArs: null,
  withdrawUntil: '2026-11-30T12:00:00Z', withdrawn: false, provider: 'play' };
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** Simula Google Play dentro de la página. `sheet`: 'pay' (paga), 'close' (cierra la hoja de pago). */
async function fakePlay(page, { owned = [], sheet = 'pay' } = {}) {
  await page.addInitScript(({ owned, sheet }) => {
    window.__play = { requests: [], completed: [] };
    window.getDigitalGoodsService = async (url) => {
      if (url !== 'https://play.google.com/billing') throw new Error('no soportado');
      return {
        getDetails: async (ids) => ids.map((itemId) => ({
          itemId, title: itemId, price: { currency: 'ARS', value: itemId === 'premium_anual' ? '32884.00' : '4919.00' },
        })),
        listPurchases: async () => owned.map((purchaseToken) => ({ itemId: 'premium_anual', purchaseToken })),
      };
    };
    window.PaymentRequest = class {
      constructor(methods) { window.__play.requests.push(methods); }
      async show() {
        if (sheet === 'close') throw new DOMException('El usuario cerró la hoja', 'AbortError');
        return { details: { purchaseToken: 'tok-compra' }, complete: async (r) => { window.__play.completed.push(r); } };
      }
    };
  }, { owned, sheet });
}

async function mockServer(page, { verify = (t) => (t === 'tok-compra' || t === 'tok-vieja' ? json(PREMIUM) : json({ code: 'PURCHASE_NOT_FOUND' }, 404)) } = {}) {
  const calls = { verify: [], withdraw: 0 };
  let me = { plan: 'free' };
  await page.route(`${API}/prices`, (r) => r.fulfill(json(PRICES)));
  await page.route(`${API}/me`, (r) => r.fulfill(json(me)));
  await page.route('http://localhost:8080/api/devices', (r) => r.fulfill(json({ token: 'tok', deviceId: 'dev' })));
  await page.route(`${API}/play/verify`, (r) => {
    calls.verify.push(r.request().postDataJSON().purchaseToken);
    const res = verify(calls.verify.at(-1));
    if (res.status === 200) me = JSON.parse(res.body);
    return r.fulfill(res);
  });
  await page.route(`${API}/withdraw`, (r) => {
    calls.withdraw++;
    me = { ...PREMIUM, plan: 'free', status: 'cancelled', withdrawUntil: null, withdrawn: true };
    return r.fulfill(json({ code: 'ARR-K7QM-2XWD', refund: 'REFUNDED', refundedArs: 0, subscription: me }));
  });
  return calls;
}

test.beforeEach(async ({ page }) => { await freezeDate(page); });

test('en la app de Google Play: ve el precio de Google, paga con Google Play y el servidor confirma Premium', async ({ page }) => {
  await fakePlay(page);
  await seed(page);
  const calls = await mockServer(page);
  await page.goto('/?origen=play');
  await page.getByText('Probá Premium').click();

  const dialog = page.getByRole('dialog', { name: 'My Days Premium' });
  await expect(dialog.getByRole('radio', { name: /Anual/ })).toBeChecked();
  await expect(dialog.getByText('$ 32.884')).toBeVisible(); // el precio de Google, en pesos
  await expect(dialog.getByText('$ 4.919')).toBeVisible();
  await expect(dialog.getByText(/Mercado Pago/)).toHaveCount(0);
  await dialog.getByText('Condiciones de la suscripción').click();
  await expect(dialog.getByText(/se cancela la suscripción, termina Premium y Google Play te devuelve todo lo cobrado/)).toBeVisible();

  await dialog.getByRole('button', { name: 'Suscribirme' }).click();
  await expect(page.getByRole('dialog', { name: 'Ya sos Premium 🎉' })).toBeVisible();
  expect(calls.verify).toEqual(['tok-compra']);
  const play = await page.evaluate(() => window.__play);
  expect(play.requests[0]).toEqual([{ supportedMethods: 'https://play.google.com/billing', data: { sku: 'premium_anual' } }]);
  expect(play.completed).toEqual(['success']); // la hoja de Google se cierra con éxito recién cuando confirmó el servidor

  const premium = page.getByRole('dialog', { name: 'Ya sos Premium 🎉' });
  await expect(premium.getByText('Plan anual · se renueva el')).toBeVisible();
  await expect(premium.getByRole('link', { name: 'Google Play → Pagos y suscripciones' }))
    .toHaveAttribute('href', 'https://play.google.com/store/account/subscriptions');
});

test('si cierra la hoja de pago de Google no pasa nada (y el mensual pide el producto mensual)', async ({ page }) => {
  await fakePlay(page, { sheet: 'close' });
  await seed(page, { cloud: { token: 'tok', deviceId: 'dev' } });
  const calls = await mockServer(page);
  await page.goto('/?origen=play');
  await page.getByText('Probá Premium').click();
  const dialog = page.getByRole('dialog', { name: 'My Days Premium' });
  await dialog.getByRole('radio', { name: /Mensual/ }).check();
  await dialog.getByRole('button', { name: 'Suscribirme' }).click();
  await expect(dialog.getByRole('button', { name: 'Suscribirme' })).toBeEnabled();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  expect(calls.verify).toHaveLength(0);
  const play = await page.evaluate(() => window.__play);
  expect(play.requests[0][0].data).toEqual({ sku: 'premium_mensual' });
});

test('el comprobante que Google no reconoce no da Premium y la hoja de pago se cierra con error', async ({ page }) => {
  await fakePlay(page);
  await seed(page, { cloud: { token: 'tok', deviceId: 'dev' } });
  await mockServer(page, { verify: () => json({ code: 'PURCHASE_NOT_FOUND' }, 404) });
  await page.goto('/?origen=play');
  await page.getByText('Probá Premium').click();
  const dialog = page.getByRole('dialog', { name: 'My Days Premium' });
  await dialog.getByRole('button', { name: 'Suscribirme' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(/Google Play no confirmó la compra/);
  expect(await page.evaluate(() => window.__play.completed)).toEqual(['fail']);
});

test('restaurar: en un teléfono nuevo recupera lo que pagó con su cuenta de Google', async ({ page }) => {
  await fakePlay(page, { owned: ['tok-vieja'] });
  await seed(page);
  const calls = await mockServer(page);
  await page.goto('/?origen=play');
  await page.getByText('Probá Premium').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ya compré, restaurar' }).click();
  await expect(page.getByRole('dialog', { name: 'Ya sos Premium 🎉' })).toBeVisible();
  expect(calls.verify).toEqual(['tok-vieja']);
});

test('restaurar sin compras en la cuenta de Google lo dice claro', async ({ page }) => {
  await fakePlay(page);
  await seed(page);
  const calls = await mockServer(page);
  await page.goto('/?origen=play');
  await page.getByText('Probá Premium').click();
  const dialog = page.getByRole('dialog', { name: 'My Days Premium' });
  await dialog.getByRole('button', { name: 'Ya compré, restaurar' }).click();
  await expect(dialog.getByRole('status')).toHaveText('No encontramos una suscripción a Premium en esta cuenta de Google.');
  expect(calls.verify).toHaveLength(0);
});

test('arrepentirse de una compra de Google Play: Google devuelve lo cobrado', async ({ page }) => {
  await fakePlay(page);
  await seed(page, { plan: 'premium', billing: PREMIUM, cloud: { token: 'tok', deviceId: 'dev' } });
  const calls = await mockServer(page);
  await page.route(`${API}/me`, (r) => r.fulfill(json(calls.withdraw ? { plan: 'free' } : PREMIUM)));
  const app = new App(page);
  await page.goto('/?origen=play');
  await app.openSettings();
  await page.getByRole('button', { name: 'Botón de arrepentimiento' }).click();
  const dialog = page.getByRole('dialog', { name: /arrepentimiento/i });
  await dialog.getByRole('button', { name: /Arrepentirme/ }).first().click();
  await dialog.getByRole('button', { name: /Sí, arrepentirme/ }).click();
  await expect(dialog.getByLabel('Tu código de trámite')).toHaveValue('ARR-K7QM-2XWD');
  await expect(dialog.getByText(/Google Play te devuelve todo lo cobrado/)).toBeVisible();
});

test('si el teléfono no tiene el cobro de Google Play (app vieja), pide actualizarla', async ({ page }) => {
  await seed(page);
  await mockServer(page);
  await page.addInitScript(() => { delete window.getDigitalGoodsService; });
  await page.goto('/?origen=play');
  await page.getByText('Probá Premium').click();
  await expect(page.getByRole('dialog').getByText(/abrí My Days desde Google Play y actualizala/)).toBeVisible();
});
