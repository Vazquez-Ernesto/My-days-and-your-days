import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { legalPageBody } from './src/lib/legal.js';

/**
 * PWA: al compilar,
 * 1) le pasa al service worker la lista de TODOS los archivos de la app, para que los guarde al instalarse
 *    (con el JS dividido, una pantalla que nunca se abrió también tiene que andar sin internet);
 * 2) precarga la fuente que se ve al abrir (Nunito latin), y solo esa (guía `performance`: no precargar todas).
 */
function pwaAssets() {
  let assets = [];
  return {
    name: 'mydays-pwa-assets',
    apply: 'build',
    generateBundle(_, bundle) {
      // las fuentes de otros alfabetos (cirílico, vietnamita…) no hacen falta: el navegador las pide solo si aparecen
      assets = Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f) || /nunito-latin-wght-normal.*\.woff2$/.test(f));
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        // Registro del service worker escrito EN el HTML (no dentro del JS compilado): PWABuilder lo busca
        // leyendo solo el HTML; si no lo encuentra, dice "no hay service worker" aunque la app lo tenga.
        // Se registra después de 'load' para no competir con la primera carga (solo al compilar: en desarrollo no hay).
        const tags = [{
          tag: 'script',
          children: "if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));",
          injectTo: 'body',
        }];
        const font = Object.keys(ctx.bundle ?? {}).find((f) => /nunito-latin-wght-normal.*\.woff2$/.test(f));
        if (font) tags.push({ tag: 'link', attrs: { rel: 'preload', href: `./${font}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head' });
        return tags;
      },
    },
    closeBundle() {
      const path = 'dist/sw.js';
      const sw = readFileSync(path, 'utf8');
      if (!sw.includes('/* __ASSETS__ */ []')) throw new Error('sw.js: falta el marcador /* __ASSETS__ */ []');
      writeFileSync(path, sw.replace('/* __ASSETS__ */ []', JSON.stringify(assets.map((f) => `./${f}`))));
    },
  };
}

/**
 * Página pública de privacidad y términos (dist/privacidad/index.html): la piden Google Play y Mercado Pago.
 * Sale del MISMO texto que la pantalla de la app (src/lib/legal.js), así nunca se desfasan.
 * HTML estático, sin JavaScript, con los colores de la app y los dos temas (guía `dark-mode`).
 */
function legalPage() {
  return {
    name: 'mydays-legal-page',
    apply: 'build',
    closeBundle() {
      mkdirSync('dist/privacidad', { recursive: true });
      writeFileSync('dist/privacidad/index.html', `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>Privacidad y términos — My Days</title>
  <meta name="description" content="Qué datos guarda My Days, dónde y cómo los podés borrar. Términos de uso y condiciones de Premium.">
  <link rel="icon" href="../icons/icon.svg" type="image/svg+xml">
  <style>
    :root { color-scheme: light dark; --bg: #fff5f8; --surface: #fff; --border: #f6d9e3; --text: #3b2030; --muted: #7f5a6a; --ink: #c2185b; }
    @media (prefers-color-scheme: dark) {
      :root { --bg: #0b1430; --surface: #14204a; --border: #26366e; --text: #e9ecff; --muted: #a3aed6; --ink: #ff7aa5; }
    }
    body { margin: 0; background: var(--bg); color: var(--text); line-height: 1.6;
      font-family: Nunito, ui-rounded, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    main { width: min(760px, 100% - 32px); margin: 0 auto; padding: 24px 0 48px; }
    a { color: var(--ink); }
    a:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
    h1 { font-size: clamp(1.8rem, 6vw, 2.4rem); line-height: 1.15; margin: 16px 0; }
    section { background: var(--surface); border: 1px solid var(--border); border-radius: 20px; padding: 4px 20px 12px; margin: 14px 0; }
    h2 { font-size: 1.15rem; margin: 16px 0 8px; }
    h3 { font-size: 1rem; margin: 14px 0 6px; }
    ul { padding-left: 1.2em; }
    .summary { font-size: 1.08rem; }
    .note { color: var(--muted); font-size: 0.9rem; }
  </style>
</head>
<body>
  <main>
    <p><a href="../">← Abrir My Days</a></p>
    <h1>Privacidad y términos</h1>
    ${legalPageBody()}
  </main>
</body>
</html>
`);
    },
  };
}

export default defineConfig({
  // Rutas relativas: la app funciona en la raíz (localhost) o en una subcarpeta (GitHub Pages)
  base: './',
  plugins: [react(), pwaAssets(), legalPage()],
  test: { environment: 'node', include: ['src/**/*.test.js'] },
});
