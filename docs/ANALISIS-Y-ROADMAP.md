# My Days — Análisis de mercado y hoja de ruta

## 1. Análisis de la competencia ("ingeniería inversa" de producto)

Estudiamos **qué funciones y qué modelo de negocio** usan las apps líderes.
No copiamos nombre, logo, diseño ni código de ninguna: eso nos expondría a
reclamos de marca/copyright y rechazo en las tiendas.

| App | Modelo | Gratis | Pago |
|---|---|---|---|
| Period Calendar / Period Tracker ("P.C") | Freemium + anuncios | Calendario, predicción, ovulación, registro diario | Quitar anuncios (~USD 3 pago único) o Premium anual (~USD 50/año) |
| Flo | Freemium, suscripción | Seguimiento básico y predicciones | ~USD 4.99/mes o 39.99/año: sin anuncios, análisis, contenido, modo anónimo |
| Clue | Freemium, suscripción | Seguimiento, síntomas, predicción básica | Clue Plus ~USD 9.99/mes: reportes de salud, exportar historial, análisis avanzado |
| iPeriod | Freemium | Seguimiento | Sin anuncios, gráficos personalizables, exportar PDF |

### El patrón que funciona (y que replicamos)
1. **Pantalla principal = una sola pregunta:** "¿cuántos días faltan?" → anillo del ciclo con número grande.
2. **Un botón de acción principal:** "Me vino hoy" / "Terminó hoy".
3. **Calendario con código de colores:** período real, previsto, ventana fértil, ovulación.
4. **Registro diario rápido** con chips (flujo, síntomas, ánimo) + nota.
5. **Gratis generoso** (para atraer usuarias y buenas reseñas) y Premium que vende
   **comodidad, profundidad y privacidad**: sin anuncios, gráficos, exportar, PIN.
6. **Anuncios en el plan gratis** como fuente de ingresos + empuje hacia Premium.

### Nuestro diferencial
- **Privacidad primero:** sin cuenta, datos solo en el teléfono (tema sensible desde 2022; Flo y Clue tuvieron problemas legales por datos).
- **Modo pareja** ("My days and your days"): la pareja recibe avisos de las fases. Casi nadie lo hace bien → es el gancho Premium.
- Precio más bajo que Flo/Clue: **USD 2.99/mes o 19.99/año**, 7 días de prueba.

## 2. Qué incluye el MVP (v0.1 — este commit)

- Onboarding en 3 pasos (último período, duración del período y del ciclo)
- Inicio: anillo del ciclo, días restantes, fase actual con consejo, "Me vino / Terminó hoy", próximos períodos
- Calendario mensual con período, previsto, fértil, ovulación y días con registro
- Registro diario: período sí/no, flujo, ánimo, 10 síntomas, notas
- Estadísticas: promedios reales (últimos 6 ciclos) + historial
- Premium (simulado): gráficos de ciclos y síntomas, predicciones a 12 meses, exportar CSV, PIN, modo pareja (placeholder), sin anuncios
- Tema claro (blanco/rosa), noche (azul cielo nocturno/rosa oscuro) o automático según el sistema
- 21 tests unitarios del motor de predicción

## 3. Hoja de ruta hacia la venta

### v0.2 — PWA instalable ✅
- [x] `manifest.webmanifest` + service worker → se instala en el celular y funciona offline
- [x] Botón "Instalar app" (Android/Chrome) e instrucciones para iPhone
- [x] Recordatorios: aviso en la app + notificación del sistema (1 a 5 días antes, ventana fértil, ovulación, atraso), una sola vez por día
- [x] 16 tests E2E con Playwright (fecha congelada, page object, mocks de notificaciones) + CI en GitHub Actions
- [x] Ícono propio (luna creciente)
- [ ] Nombre definitivo (verificar que la marca esté libre)

> Limitación conocida: en la web, la notificación sale cuando se abre la app.
> Los avisos con la app cerrada requieren *Local Notifications* de Capacitor (v0.6)
> o un servidor de push — por eso quedan para la versión de tiendas.

### v0.3 — Interfaz y funciones nuevas ✅
A partir de capturas de referencia (solo funciones y patrones de uso, con diseño y colores propios):
- [x] Barra flotante con botón central **+ Registrar**; Ajustes en el engranaje
- [x] Pantalla **Recordatorios** con hora configurable: inicio/fin del período, ovulación, ventana fértil, atraso, **píldora** (botón "Tomada") y **cita médica**
- [x] Calendario: número de día del ciclo en cada celda, modo **Editar período**, vista **Año** (Premium)
- [x] Hoy: "Día del ciclo", **probabilidad de embarazo**, barra de fases y ventana fértil
- [x] Pestaña **Yo**: síntomas recientes (filtros por rango y fase), **patrón por ciclo** (Premium), vida sexual, peso, temperatura, cronología
- [x] Registro diario: relaciones (con/sin protección, orgasmo), peso, temperatura, píldora
- [x] Publicación automática en GitHub Pages (HTTPS) para instalar en iPhone
- [x] Modo pareja → v0.4 (etapa A) y v0.5 (servidor)

### v0.4 — Modo pareja, etapa A ✅
Diseño completo en [`MODO-PAREJA.md`](MODO-PAREJA.md).
- [x] Elección de rol: "Llevo mi ciclo" / "Soy la pareja"
- [x] Él: Hoy con su estado, su momento, consejos "Cómo acompañarla hoy", respuestas rápidas, calendario y avisos
- [x] Ella: "Mi momento" + deseo, permisos de qué comparte, invitación con QR, "Ver lo que ve tu pareja"
- [x] Modo pareja gratis (decisión de producto)
- [ ] Vinculación real entre dos teléfonos → v0.5

### v0.5 a v0.7 — Servidor y modo pareja real ✅
- [x] Servidor **Java 21 + Spring Boot 4** en Render + PostgreSQL en Neon (planes gratis)
- [x] Vinculación entre dos teléfonos y sincronización **cifrada de extremo a extremo**
- [x] Notificaciones push con la app cerrada (Web Push cifrado)
- [x] Su día compartido y cuestionario en pareja (más de 95 preguntas, por rondas)

### v0.8 a v0.24 — Producto ✅
- [x] Interfaz rediseñada, calendario nuevo, **Luni** (mascota) e ilustraciones
- [x] **Premium con Mercado Pago** (suscripción mensual o anual en pesos, 7 días gratis)
- [x] Estadísticas con gráficos, informe para la médica/o (PDF y planilla)
- [x] Él le deja notas en el calendario de ella; fotos de perfil
- [x] Copia de seguridad (exportar e importar, con contraseña opcional)
- [x] Accesibilidad revisada con axe (WCAG 2.2 AA) en los dos temas
- [x] Atajos, links directos, globito en el ícono; la app abre más rápido y sigue andando sin internet

### v0.25 a v0.28 — Listo para vender ✅
- [x] **Borrar todo** borra también del servidor y cancela la suscripción
- [x] Los mensajes del modo pareja se borran del servidor a los 90 días
- [x] Política de privacidad y términos, en la app y públicos (`/privacidad/`)
- [x] Página de presentación para compartir (`/presentacion/`)
- [x] Métricas del negocio sin datos personales (`/api/admin/metrics`)
- [x] Preparación para Google Play: capturas, ficha, versión sin Mercado Pago ([`GOOGLE-PLAY.md`](GOOGLE-PLAY.md))
- [x] **Cobros con Mercado Pago en producción** (diciembre 2026) — operación en [`PRODUCCION.md`](PRODUCCION.md)

### Próximo — Tiendas
> Cambio de plan: en vez de Capacitor + RevenueCat, Android usa la **misma PWA** empaquetada como TWA
> (PWABuilder). No hay otro código que mantener.
- [x] Dominio para `assetlinks.json` (`Vazquez-Ernesto.github.io`)
- [x] Cuenta de Play Console creada (diciembre 2026) — faltan 4 validaciones de Google
- [ ] Prueba cerrada (12 personas, 14 días)
- [x] Google Play Billing en la versión de Play (Digital Goods API) — v0.35; falta configurarlo en Play Console ([`GOOGLE-PLAY.md`](GOOGLE-PLAY.md#cobros-en-la-versión-de-play))
- [ ] iOS: por ahora se instala desde Safari ("Agregar a inicio"); App Store más adelante
- [ ] Nombre definitivo (verificar que la marca esté libre)

### v1.0 — Lanzamiento
- [ ] Mail de contacto y, si se puede, dominio propio
- [ ] ASO en español
- [ ] Conversión Gratis → Premium medida con las métricas (objetivo inicial 2–4%) — las métricas anónimas ya están (v0.34, `/api/admin/metrics` → `funnel`)
- [x] Modo embarazo y modo "buscando embarazo" (contenido Premium) — v0.36, en Ajustes → Tu objetivo
- [x] Compartir el embarazo con la pareja (opcional, cifrado, apagado por defecto) — v0.37
- [x] Semanas de embarazo en el informe para la médica/o (edad gestacional, FPP, síntomas por trimestre, semana en cada peso) — v0.38

### Informe de PWABuilder (v0.38.1)
- [x] Service worker detectado: PWABuilder busca `navigator.serviceWorker.register(...)` **solo en el HTML**;
  ahora el registro va escrito en `index.html` (lo agrega `vite.config.js` al compilar)
- [x] Manifest: `launch_handler` (recomendado), `dir` y `edge_side_panel`
- [x] Capturas con su tamaño real (decían 1170×2532 y miden 1170×1992) y dos capturas "wide" para la compu — v0.38.2
- [ ] `iarc_rating_id`: sale del cuestionario de clasificación de Play Console (cuando esté hecho)
- [ ] `related_applications`: con el Package ID de Play (cuando exista el paquete). Dejar
  `prefer_related_applications: false` para que la web siga ofreciendo instalar la PWA
- No van, a propósito: `display_override` con `window-controls-overlay` (es para ventanas de escritorio),
  `file_handlers`, `protocol_handlers`, `scope_extensions`, `note_taking` y `tabbed`: no le sirven a la app.
  Tampoco ponemos eventos vacíos en el service worker solo para sumar puntos.

## 4. Evolutivos (después del lanzamiento)
Ordenados por valor para la usuaria / esfuerzo. Ninguno es necesario para publicar en Play.

| # | Evolutivo | Para qué | Esfuerzo | Plan |
|---|---|---|---|---|
| 1 | **Origen de la fecha de parto** (FUM o ecografía) | El informe dice de dónde sale la FPP; la obstetra corrige por ecografía | Bajo | Premium |
| 2 | ✅ **Background Sync** (`sync` en el service worker) — v0.39 | Lo que se comparte con la pareja sin internet sale solo cuando vuelve la conexión, aunque la app esté cerrada | Medio: el SW tiene que leer la clave de IndexedDB y cifrar | Gratis |
| 3 | ✅ **Periodic Background Sync** (`periodicsync`) — v0.40 | Una vez por día, sin abrir la app: baja la versión nueva y reintenta lo pendiente para la pareja (solo Chrome/Edge con la app instalada) | Bajo | Gratis |
| 4 | **Share Target** | Compartir a My Days un texto (por ej. lo que dijo la médica) y que quede en la nota del día | Bajo-medio | Gratis |
| 5 | **Widgets** (Windows; Android todavía no los soporta en PWA) | Ver "faltan N días" sin abrir la app | Alto, poco alcance hoy | — |
| 6 | Modo posparto / lactancia | Seguir después del parto (vuelta del ciclo, tomas) | Alto | Premium |
| 7 | App Store (iOS) | Hoy se instala desde Safari | Alto (cuenta paga, revisión de Apple) | — |
| 8 | Idiomas (portugués, inglés) | Brasil y resto de LatAm | Medio (todos los textos están en castellano) | — |

Privacidad en todos: lo compartido sigue cifrado de punta a punta; la nota privada y la píldora nunca se comparten.

## 5. Aviso importante
Las predicciones son estimaciones estadísticas. La app debe decir claramente que
**no es un método anticonceptivo ni un dispositivo médico** (ya está en la pantalla de inicio).
