import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { App, freezeDate, seed } from './helpers.js';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

for (const colorScheme of ['light', 'dark']) {
  test(`presentación accesible y sin scroll horizontal (${colorScheme === 'dark' ? 'noche' : 'claro'})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/presentacion/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tu ciclo, privado y en pareja');
    // la captura principal coincide con el tema del teléfono
    const hero = page.locator('.phone img');
    await expect.poll(() => hero.evaluate((img) => img.currentSrc)).toContain(colorScheme === 'dark' ? 'hoy-noche' : 'hoy-claro');
    await expect.poll(() => hero.evaluate((img) => img.complete && img.naturalWidth)).toBeGreaterThan(0);

    for (const d of await page.locator('.faq details').all()) await d.locator('summary').click(); // auditar también lo plegado
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('"Empezar gratis" abre la app', async ({ page }) => {
  await page.goto('/presentacion/');
  await page.getByRole('link', { name: 'Empezar gratis' }).click();
  await expect(page.getByRole('heading', { name: 'Te damos la bienvenida a My Days' })).toBeVisible();
});

test('visitar la presentación no rompe la app sin internet', async ({ page, context }) => {
  await freezeDate(page);
  await seed(page);
  const app = new App(page);
  await app.goto();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(app.ringBig).toBeVisible();

  await page.goto('/presentacion/'); // con el service worker activo
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await context.setOffline(true);
  await page.goto('/');
  await app.expectRing('11', 'días para tu período'); // sigue abriendo la app, no la presentación
});

for (const colorScheme of ['light', 'dark']) {
  test(`página pública de privacidad: accesible y con el mismo texto que la app (${colorScheme === 'dark' ? 'noche' : 'claro'})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/presentacion/');
    await page.getByRole('link', { name: 'Privacidad y términos' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacidad y términos');
    const publicText = await page.locator('main').innerText();
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);

    // la pantalla de la app sale del mismo src/lib/legal.js: comparamos una frase de cada sección
    await seed(page);
    await page.goto('/');
    await new App(page).openSettings();
    await page.getByRole('button', { name: 'Privacidad y términos' }).click();
    for (const s of await page.locator('details.legal-section').all()) {
      await s.evaluate((d) => { d.open = true; });
      const title = await s.locator('summary').innerText();
      expect(publicText).toContain(title);
      const firstLine = (await s.locator('.legal-section__body > *').first().innerText()).slice(0, 60);
      expect(publicText).toContain(firstLine);
    }
  });
}
