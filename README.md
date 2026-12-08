# My Days 🌸

App para llevar el control del ciclo menstrual — para ella y para su pareja ("my days and your days").

PWA en **React 18 + Vite** y servidor en **Java 21 + Spring Boot 4** (modo pareja, notificaciones y pagos).
Los datos del ciclo se guardan en el teléfono; lo que se comparte con la pareja viaja cifrado de extremo a extremo.

- App: https://vazquez-ernesto.github.io/My-days-and-your-days/
- Presentación: https://vazquez-ernesto.github.io/My-days-and-your-days/presentacion/
- Privacidad y términos: https://vazquez-ernesto.github.io/My-days-and-your-days/privacidad/

## Guías

| Guía | Para qué |
|---|---|
| [`docs/PRODUCCION.md`](docs/PRODUCCION.md) | **cómo está en producción**: Render, Neon, Mercado Pago, métricas, seguridad y pendientes |
| [`docs/GOOGLE-PLAY.md`](docs/GOOGLE-PLAY.md) | publicar en Google Play (capturas y textos de la ficha incluidos) |
| [`docs/MODO-PAREJA.md`](docs/MODO-PAREJA.md) | diseño del modo pareja y del cifrado |
| [`docs/ANALISIS-Y-ROADMAP.md`](docs/ANALISIS-Y-ROADMAP.md) | competencia y hoja de ruta |
| [`server/README.md`](server/README.md) | API del servidor, endpoints y cómo correrlo |

## Cómo correrla

Requisito: **Node.js 20.19 o más nuevo** (`node -v` para verlo).

```bash
npm install
npm run dev      # abre http://localhost:5173
npm test         # tests unitarios (Vitest)
npm run test:e2e # tests E2E (Playwright, compila y levanta la app sola)
npm run build    # build de producción en dist/
npm run preview  # sirve el build (acá sí funciona offline / instalable)
npm run test:prod # prueba la app publicada contra el servidor real
cd server && ./mvnw verify  # tests del servidor (Java 21)
```

### En Windows PowerShell 5.1
PowerShell 5.1 no acepta `&&`. Corré los comandos de a uno, o separalos con `;`:

```powershell
npm run build; npm run preview
```

## Estructura

```
src/
  lib/          lógica pura (predicción, cifrado, pareja, textos legales) + tests
  state/        estado global (Context + localStorage) y planes Gratis/Premium
  components/   anillo del ciclo, calendario, registro diario, candados Premium
  screens/      Onboarding, Hoy, Calendario, Recordatorios, Yo, Ajustes, Planes, PIN
  styles.css    temas claro (blanco/rosa) y noche (azul/rosa oscuro)
public/         manifest, service worker (offline) e íconos
public/presentacion/  página de presentación (HTML estático) para compartir
scripts/screenshots.mjs  regenera las capturas de la presentación
tests/e2e/      tests Playwright + helpers (page object, fecha congelada, mocks)
server/       servidor Java + Spring Boot (pareja, push, pagos, métricas)
docs/         guías (ver arriba) y capturas para Google Play
```

Qué es Premium se define en un solo lugar: `src/state/plans.js`.

> Las predicciones son estimaciones y no sirven como método anticonceptivo.

## Instalar en iPhone

La app se publica sola en **GitHub Pages** cada vez que se sube código a `main`
(workflow `.github/workflows/deploy.yml`). Desde el iPhone:

1. Abrí el link de GitHub Pages en **Safari** (no en Chrome).
2. Tocá **Compartir** → **Agregar a inicio** → **Agregar**.
3. Abrí My Days desde el ícono: funciona a pantalla completa y sin internet.

Para recibir notificaciones en iPhone, la app tiene que estar instalada en el inicio (iOS 16.4 o más nuevo).
Cada teléfono guarda sus propios datos. Para pasarlos a otro teléfono: Ajustes → copia de seguridad.

## Métricas (para saber si se vende)

El servidor muestra **solo totales** (ningún dato de nadie). Cómo consultarlas desde PowerShell o bash:
ver [`docs/PRODUCCION.md`](docs/PRODUCCION.md#métricas).
