import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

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
      handler(html, ctx) {
        const font = Object.keys(ctx.bundle ?? {}).find((f) => /nunito-latin-wght-normal.*\.woff2$/.test(f));
        if (!font) return html;
        return [{ tag: 'link', attrs: { rel: 'preload', href: `./${font}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head' }];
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

export default defineConfig({
  // Rutas relativas: la app funciona en la raíz (localhost) o en una subcarpeta (GitHub Pages)
  base: './',
  plugins: [react(), pwaAssets()],
  test: { environment: 'node', include: ['src/**/*.test.js'] },
});
