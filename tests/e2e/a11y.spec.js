import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { App, freezeDate, seed, days } from './helpers.js';
import { demoSnapshot } from '../../src/lib/partner.js';

/**
 * Repaso automático de accesibilidad (axe-core, reglas WCAG 2.2 A/AA) en cada pantalla y en los dos temas.
 * axe no reemplaza probar con lector de pantalla, pero agarra lo básico: contraste, nombres, roles, etiquetas.
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function audit(page, label) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(summary, `Problemas de accesibilidad en "${label}"`).toEqual([]);
}

const logs = {
  '2026-11-03': { flow: 'heavy', symptoms: ['Cólicos'], mood: 'sad', note: 'nota' },
  '2026-11-10': { sex: 'protected', mood: 'happy', temp: 36.5, weight: 60 },
};
const richPeriods = [...days('2026-07-14', 5), ...days('2026-08-11', 5), ...days('2026-09-08', 5), ...days('2026-10-06', 5), ...days('2026-11-03', 5)];

for (const theme of ['light', 'dark']) {
  test.describe(`accesibilidad (tema ${theme === 'light' ? 'claro' : 'noche'})`, () => {
    test.beforeEach(async ({ page }) => {
      await freezeDate(page);
      // sin animaciones de entrada: axe mide el color final, no un texto a medio aparecer
      await page.emulateMedia({ reducedMotion: 'reduce' });
    });

    test('bienvenida y pasos', async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('mydays:v1', JSON.stringify({ onboarded: false, settings: { theme: t } })), theme);
      await page.goto('/');
      await audit(page, 'bienvenida');
      await page.getByRole('button', { name: /Llevo mi ciclo/ }).click();
      await audit(page, 'último período');
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await audit(page, 'duración');
    });

    test('pantallas de ella', async ({ page }) => {
      await seed(page, { plan: 'premium', periodDays: richPeriods, logs, sharing: { name: 'Ana' }, settings: { theme } });
      const app = new App(page);
      await app.goto();
      await audit(page, 'Hoy');
      await app.openTab('Calendario');
      await page.getByText('¿Qué significa cada ícono?').click();
      await audit(page, 'Calendario');
      await page.getByRole('tab', { name: 'Año' }).click();
      await audit(page, 'Calendario anual');
      const sheet = await app.openLog();
      await expect(sheet).toBeVisible();
      await audit(page, 'Registrar');
      await sheet.getByRole('button', { name: 'Cerrar' }).click();
      await expect(sheet).toBeHidden();
      await app.openTab('Avisos');
      await audit(page, 'Avisos');
      await app.openTab('Yo');
      await audit(page, 'Yo');
      await page.getByRole('button', { name: /Estadísticas/ }).click();
      await audit(page, 'Estadísticas');
      await app.openTab('Hoy');
      await app.openSettings();
      await audit(page, 'Ajustes');
      await page.getByRole('button', { name: 'Borrar todo' }).click();
      await audit(page, 'Ajustes (confirmar borrar todo)');
      await page.getByRole('button', { name: 'Cancelar' }).click();
      await page.getByRole('button', { name: /Informe para tu médica\/o/ }).click();
      await audit(page, 'Informe');
    });

    test('copia de seguridad', async ({ page }) => {
      await seed(page, { settings: { theme } });
      const app = new App(page);
      await app.goto();
      await app.openSettings();
      await page.getByRole('button', { name: 'Copia de seguridad' }).click();
      await audit(page, 'Copia de seguridad');
    });

    test('privacidad y términos (todas las secciones abiertas)', async ({ page }) => {
      await seed(page, { settings: { theme } });
      const app = new App(page);
      await app.goto();
      await app.openSettings();
      await page.getByRole('button', { name: 'Privacidad y términos' }).click();
      const closed = page.locator('details.legal-section:not([open]) summary');
      while (await closed.count()) await closed.first().click();
      await audit(page, 'Privacidad');
    });

    test('planes (gratis)', async ({ page }) => {
      await seed(page, { settings: { theme } });
      const app = new App(page);
      await app.goto();
      await page.getByText('Probá Premium').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await audit(page, 'Planes');
    });

    test('modo embarazo (Hoy) y tu objetivo (Ajustes)', async ({ page }) => {
      await seed(page, { plan: 'premium', settings: { theme, goal: 'pregnant', pregnancyLmp: '2026-08-01' } });
      const app = new App(page);
      await app.goto();
      await expect(page.getByRole('progressbar', { name: 'Avance del embarazo' })).toBeVisible();
      await audit(page, 'Modo embarazo');
      await app.openSettings();
      await expect(page.getByLabel('Primer día de tu última menstruación')).toBeVisible();
      await audit(page, 'Tu objetivo');
    });

    test('embarazo compartido: lo que ve él (Hoy y calendario)', async ({ page }) => {
      const snapshot = { v: 1, name: 'Ana', updatedAt: '2026-11-20T12:00:00Z', shares: { pregnancy: true }, pregnancy: { lmp: '2026-08-07' } };
      await seed(page, { role: 'partner', periodDays: [], partner: { snapshot, myName: 'Leo', replies: [] }, settings: { theme } });
      const app = new App(page);
      await app.goto();
      await expect(page.getByRole('progressbar', { name: 'Embarazo de Ana' })).toBeVisible();
      await audit(page, 'Embarazo compartido');
      await app.openTab('Calendario');
      await expect(page.getByText(/su ciclo está en pausa/)).toBeVisible();
      await audit(page, 'Calendario con embarazo');
    });

    test('informe en modo embarazo', async ({ page }) => {
      await seed(page, { plan: 'premium', settings: { theme, goal: 'pregnant', pregnancyLmp: '2026-08-01' },
        logs: { '2026-11-10': { symptoms: ['Náuseas'], weight: 62.5 } } });
      const app = new App(page);
      await app.goto();
      await app.openSettings();
      await page.getByRole('button', { name: /Informe para tu médica\/o/ }).click();
      await expect(page.getByRole('heading', { name: 'Síntomas durante el embarazo' })).toBeVisible();
      await audit(page, 'Informe del embarazo');
    });

    test('buscando embarazo (Hoy)', async ({ page }) => {
      await seed(page, { plan: 'premium', settings: { theme, goal: 'conceive', conceiveSince: '2026-11-01' } });
      await new App(page).goto();
      await expect(page.locator('.conceive-card')).toBeVisible();
      await audit(page, 'Buscando embarazo');
    });

    test('planes en la app de Google Play (precios de Google)', async ({ page }) => {
      const json = (body) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      await page.route('http://localhost:8080/api/billing/prices', (r) => r.fulfill(json({ enabled: false, trialDays: 7,
        monthly: { usd: 2.99, ars: null }, yearly: { usd: 19.99, ars: null }, play: { enabled: true, monthly: 'premium_mensual', yearly: 'premium_anual' } })));
      await page.addInitScript(() => {
        window.getDigitalGoodsService = async () => ({
          getDetails: async (ids) => ids.map((itemId) => ({ itemId, price: { currency: 'ARS', value: '4919' } })),
          listPurchases: async () => [],
        });
      });
      await seed(page, { settings: { theme } });
      await page.goto('/?origen=play');
      await page.getByText('Probá Premium').click();
      await page.getByRole('button', { name: 'Ya compré, restaurar' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'No encontramos' })).toBeVisible();
      await audit(page, 'Planes en Google Play');
    });

    test('recuperar Premium: código creado (Premium) y formulario con error (gratis)', async ({ page }) => {
      const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
      const premium = { plan: 'premium', status: 'authorized', period: 'MONTHLY', nextPaymentAt: '2026-12-22T12:00:00Z', amountArs: 4485 };
      let me = premium;
      await page.route('http://localhost:8080/api/billing/prices', (r) => r.fulfill(json({ enabled: true, trialDays: 7, monthly: { usd: 2.99, ars: 4485 }, yearly: { usd: 19.99, ars: 29985 } })));
      await page.route('http://localhost:8080/api/billing/me', (r) => r.fulfill(json(me)));
      await page.route('http://localhost:8080/api/billing/recovery-code', (r) => r.fulfill(json({ code: 'K7QM-2XWD-PH4T-9RNC-B6YE' })));
      await page.route('http://localhost:8080/api/billing/recover', (r) => r.fulfill(json({ code: 'RECOVERY_CODE_INVALID' }, 404)));
      await seed(page, { plan: 'premium', billing: premium, cloud: { token: 'tok', deviceId: 'dev' }, settings: { theme } });
      const app = new App(page);
      await app.goto();
      await app.openSettings();
      await page.getByRole('button', { name: 'Administrar' }).click();
      await page.getByText('Si cambiás de teléfono').click();
      await page.getByRole('button', { name: 'Crear código de recuperación' }).click();
      await expect(page.getByLabel('Tu código')).toHaveValue(/K7QM/);
      await audit(page, 'Código de recuperación');

      me = { plan: 'free' };
      await seed(page, { settings: { theme }, cloud: { token: 'tok', deviceId: 'dev' } });
      await app.goto();
      await page.getByText('Probá Premium').click();
      await page.getByText('¿Ya tenés Premium en otro teléfono?').click();
      await page.getByLabel('Código de recuperación').fill('AAAA');
      await page.getByRole('button', { name: 'Recuperar Premium' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
      await audit(page, 'Recuperar Premium');
    });

    test('botón de arrepentimiento: confirmar y código de trámite', async ({ page }) => {
      const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
      const premium = { plan: 'premium', status: 'authorized', period: 'MONTHLY', nextPaymentAt: '2026-12-22T12:00:00Z', amountArs: 4485, withdrawUntil: '2026-11-25T12:00:00Z' };
      await page.route('http://localhost:8080/api/billing/prices', (r) => r.fulfill(json({ enabled: true, trialDays: 7, monthly: { usd: 2.99, ars: 4485 }, yearly: { usd: 19.99, ars: 29985 } })));
      await page.route('http://localhost:8080/api/billing/me', (r) => r.fulfill(json(premium)));
      await page.route('http://localhost:8080/api/billing/withdraw', (r) => r.fulfill(json({
        code: 'ARR-K7QM-2XWD', refund: 'NOTHING_CHARGED', refundedArs: 0, subscription: { ...premium, plan: 'free', status: 'cancelled', withdrawUntil: null, withdrawn: true },
      })));
      await seed(page, { plan: 'premium', billing: premium, cloud: { token: 'tok', deviceId: 'dev' }, settings: { theme } });
      await new App(page).goto();
      await page.getByRole('button', { name: 'Botón de arrepentimiento' }).click();
      await page.getByRole('button', { name: 'Arrepentirme de la compra' }).click();
      await page.getByText('¿Compraste desde otro teléfono o ya no lo tenés?').click();
      await audit(page, 'Arrepentimiento (confirmar)');
      await page.getByRole('button', { name: 'Sí, arrepentirme' }).click();
      await expect(page.getByLabel('Tu código de trámite')).toBeVisible();
      await audit(page, 'Arrepentimiento (código de trámite)');
    });

    test('nota de él para un día (editor)', async ({ page }) => {
      await seed(page, {
        role: 'partner', partner: { snapshot: { ...demoSnapshot(), demo: false } }, settings: { theme },
        cloud: { status: 'active', token: 'x', deviceId: 'd', pairId: 'p', key: 'A'.repeat(43) },
      });
      await page.route('http://localhost:8080/**', (r) => r.fulfill({ status: 503, body: '' }));
      const app = new App(page);
      await app.goto();
      await app.openTab('Calendario');
      await page.getByRole('button', { name: 'Pensando en vos 💗' }).click();
      await audit(page, 'Nota para un día');
    });

    test('pantallas de él', async ({ page }) => {
      await seed(page, { role: 'partner', partner: { snapshot: demoSnapshot() }, settings: { theme } });
      const app = new App(page);
      await app.goto();
      await audit(page, 'Hoy (él)');
      await app.openTab('Calendario');
      await audit(page, 'Calendario (él)');
      await app.openTab('Avisos');
      await audit(page, 'Avisos (él)');
      await app.openSettings();
      await page.getByRole('button', { name: 'Borrar todo' }).click();
      await audit(page, 'Ajustes (él)');
    });
  });
}
