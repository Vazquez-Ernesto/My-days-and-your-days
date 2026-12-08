# Publicar My Days en Google Play

La app de Play es la **misma PWA** empaquetada como *Trusted Web Activity* (TWA): Android la abre
con Chrome a pantalla completa, sin barra de dirección. No hay que mantener otro código: cada vez que
se publica en GitHub Pages, la app de Play se actualiza sola.

> Los requisitos y precios de Google cambian seguido. Lo que dice esta guía es de diciembre de 2026:
> confirmalo en Play Console al hacerlo.

## Estado (8/12/2026)

| Paso | Estado |
|---|---|
| App publicada en GitHub Pages, instalable y offline | ✅ |
| Política de privacidad y términos públicos | ✅ `…/privacidad/` |
| Capturas, imagen destacada y textos de la ficha | ✅ `docs/google-play/` y abajo |
| Versión de Play sin Mercado Pago | ✅ |
| Cobros en la web con Mercado Pago (producción) | ✅ activos — ver [`PRODUCCION.md`](PRODUCCION.md#mercado-pago) |
| Mail de contacto en la ficha y en la política | ✅ `ernestoalexisvazquez@gmail.com` (en la política, la presentación y la ficha) |
| Dominio para `assetlinks.json` (paso 0) | ✅ repo [`Vazquez-Ernesto.github.io`](https://github.com/Vazquez-Ernesto/Vazquez-Ernesto.github.io) publicado con `.nojekyll`; `/.well-known/assetlinks.json` responde `[]` y la raíz redirige a la app. Falta completarlo en el paso 3 |
| Cuenta de Play Console | ✅ creada — ⏳ faltan 4 validaciones de Google (identidad/datos de la cuenta) |
| Testers para la prueba cerrada (12+) | ⏳ buscando |
| Paquete `.aab` con PWABuilder (paso 1) | ⏳ |
| Prueba cerrada 12 personas × 14 días | ⏳ |
| Cobro con Google Play Billing (código) | ✅ v0.35 — falta configurarlo en Play Console y Google Cloud (ver "Cobros en la versión de Play") |

## Lo que ya está listo en el repo

| Qué | Dónde |
|---|---|
| Manifest con ícono, íconos *maskable*, atajos y capturas | `public/manifest.webmanifest` |
| Funciona sin internet (requisito de calidad de las TWA) | `public/sw.js` |
| Política de privacidad pública (Play exige el link) | `https://vazquez-ernesto.github.io/My-days-and-your-days/privacidad/` |
| Capturas de 1080×1920 e imagen destacada de 1024×500 | `docs/google-play/` (se regeneran con `node scripts/screenshots.mjs`) |
| La versión de Play **no ofrece Mercado Pago**: cobra con Google Play | `src/lib/distribution.js`, `src/lib/playBilling.js` (ver "Cobros" abajo) |

## Paso 0 — Antes de empezar

1. **Cuenta de desarrollador** en [Play Console](https://play.google.com/console). Tiene un pago único de registro.
   Las cuentas personales nuevas tienen que hacer una **prueba cerrada con al menos 12 personas durante 14 días**
   antes de poder publicar para todos: andá juntando testers (amigas, familia).
2. **Verificar el dominio (el único bloqueo real).** Para que la app se abra sin barra de dirección, Android busca
   `https://<dominio>/.well-known/assetlinks.json` en la **raíz** del dominio. La app vive en
   `vazquez-ernesto.github.io/My-days-and-your-days/`, así que ese archivo NO puede salir de este repo. Opciones:
   - **A (gratis):** crear el repo `Vazquez-Ernesto.github.io` (tu sitio personal de GitHub Pages) y poner ahí
     `.well-known/assetlinks.json` (el contenido te lo da PWABuilder o Play Console, ver paso 3).
     Agregá también un archivo vacío `.nojekyll` en ese repo, o GitHub Pages ignora la carpeta `.well-known`.
   - **B (recomendada si vas a vender):** un dominio propio (por ejemplo `mydays.com.ar`, se registra en NIC Argentina)
     apuntado a GitHub Pages. Queda más profesional para la tienda, la presentación y Mercado Pago.
   Sin esto la app funciona igual, pero muestra una barra con la dirección arriba.

### Crear el sitio `Vazquez-Ernesto.github.io` (opción A, elegida)
1. GitHub → **New repository** → nombre exacto **`Vazquez-Ernesto.github.io`**, **público**, tildá "Add a README".
2. **Settings → Pages:** Source = *Deploy from a branch*, rama `main`, carpeta `/ (root)`.
3. Avisale a Claude: suma al repo un `.nojekyll`, un `index.html` que redirige a My Days y, cuando tengas
   el paquete (paso 1) y la huella de Play (paso 3), el `.well-known/assetlinks.json`.
4. Probalo: `https://vazquez-ernesto.github.io/` tiene que llevarte a la app.

## Paso 1 — Generar el paquete con PWABuilder

1. Entrá a [pwabuilder.com](https://www.pwabuilder.com), pegá `https://vazquez-ernesto.github.io/My-days-and-your-days/` y tocá **Start**.
2. **Package for stores → Android → Generate package**. En las opciones:
   - **Package ID:** algo tuyo y definitivo, por ejemplo `ar.mydays.app` (no se puede cambiar nunca más).
   - **App name:** `My Days` · **Launcher name:** `My Days`
   - **Start URL:** `./?origen=play` ← importante: así la app sabe que es la versión de Play.
   - **Theme / background color:** `#ff5c8d` / `#fff5f8`
   - **Notifications:** activadas (delegación a Chrome).
   - **Play Billing / Digital Goods API:** activado (en *All settings*). Sin esto, la app no puede cobrar con Google Play
     y muestra "actualizá la app".
   - **Signing key:** "Create new". PWABuilder te da un `.keystore` con su contraseña: **guardalos en un lugar
     seguro (gestor de contraseñas) y nunca los subas al repo**. Sin esa clave no podés publicar actualizaciones.
3. Te descarga un `.zip` con el `.aab` (lo que se sube a Play) y un `assetlinks.json`.

## Paso 2 — Crear la app en Play Console

1. **Crear app:** nombre `My Days`, idioma español (Latinoamérica), app, gratis.
2. **Ficha de la tienda** (textos abajo) con el ícono `public/icons/icon-512.png`, la imagen destacada y las capturas de `docs/google-play/`.
3. **Contenido de la app:**
   - **Política de privacidad:** `https://vazquez-ernesto.github.io/My-days-and-your-days/privacidad/`
   - **Declaración de apps de salud:** marcá seguimiento del ciclo menstrual / salud reproductiva.
   - **Público objetivo:** 18 años o más (la app registra actividad sexual; así evitás las reglas de apps para menores).
   - **Clasificación de contenido:** completá el cuestionario (no hay violencia ni compras de contenido para adultos).
   - **Seguridad de los datos:** ver abajo.
   - **Anuncios:** no tiene.
4. **Prueba cerrada:** subí el `.aab`, agregá a tus 12+ testers por mail y esperá los 14 días.

## Paso 3 — Verificar el dominio con la clave de Google

Play Console firma la app con **su** clave (Play App Signing). Andá a **Configuración → Integridad de la app**,
copiá la huella **SHA-256** del certificado de firma de la app y agregala al `assetlinks.json` (podés dejar
también la de PWABuilder). Publicalo en `https://<dominio>/.well-known/assetlinks.json` (paso 0).
Probalo con: `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://vazquez-ernesto.github.io&relation=delegate_permission/common.handle_all_urls`

## Seguridad de los datos (respuestas sugeridas — revisalas)

Lo que queda **solo en el teléfono** no cuenta como "recopilado" para Google. Lo que sí pasa por el servidor:

| Tipo de dato (Play) | ¿Se recopila? | Para qué | Notas |
|---|---|---|---|
| IDs del dispositivo u otros | Sí | Funcionalidad de la app | Token al azar del teléfono (el servidor guarda solo su hash) |
| Historial de compras | Sí | Funcionalidad | Estado de la suscripción, plan y próxima fecha. En la app el pago lo procesa Google Play (guardamos el comprobante de compra para verificarlo con Google); en la web, Mercado Pago. Nunca vemos la tarjeta |
| Dirección de email | No (para el servidor) | — | El email de Mercado Pago se le pasa a Mercado Pago al suscribirse; el servidor no lo guarda |
| Fotos | Solo en modo pareja, si sube foto de perfil | Funcionalidad | Cifradas de extremo a extremo |
| Mensajes en la app | Solo en modo pareja | Funcionalidad | Cifrados de extremo a extremo; el servidor los borra a los 90 días |
| Notificaciones push | Si las activa | Funcionalidad | Dirección de push del navegador, para mandarle los avisos |
| Información de salud | Ver nota | Funcionalidad | Solo en modo pareja y **cifrada de extremo a extremo** (el servidor no la puede leer). Si Play te obliga a declararla, marcala como "Recopilada", "Funcionalidad", no compartida con terceros |
| ¿Datos cifrados en tránsito? | Sí | | HTTPS + cifrado de extremo a extremo |
| ¿Se pueden borrar? | Sí | | Ajustes → Borrar todo: borra el teléfono y todo lo suyo en el servidor (y cancela la suscripción) |
| ¿Se comparten con terceros? | No | | Render/Neon/Mercado Pago/Google Play son proveedores que procesan por nosotros |

## Cobros en la versión de Play

Google exige su propio sistema de cobro (Google Play Billing) para suscripciones digitales dentro de apps de la tienda.
La versión de Play (la que abre con `?origen=play`) **no ofrece Mercado Pago ni lo menciona**: cobra con Google Play.
La web sigue cobrando con Mercado Pago. Google se queda con una comisión (15 % en suscripciones).

**Cómo funciona** (v0.35):
1. La app pide los precios a Google (*Digital Goods API*), en la moneda de cada país.
2. Al tocar **Suscribirme** se abre la hoja de pago de Google (*Payment Request*).
3. La app manda el comprobante de compra (`purchaseToken`) al servidor (`POST /api/billing/play/verify`), que lo
   **verifica con la API de Google Play** y la confirma (*acknowledge*; si no, Google la devuelve a los 3 días).
   La app nunca decide sola si hay Premium.
4. **Ya compré, restaurar**: en un teléfono nuevo (misma cuenta de Google) recupera la suscripción.
5. Cancelar (Ajustes o Google Play), "Borrar todo" y el botón de arrepentimiento (devuelve lo cobrado con Google) funcionan igual que en la web.
6. Google avisa los cambios (renovó, canceló, venció) por Pub/Sub al servidor (`/api/billing/play/rtdn`).

### Configurarlo (una vez, cuando la app ya esté en Play Console)

1. **Productos** — Play Console → tu app → *Monetizar → Productos → Suscripciones* → crear dos:
   - `premium_mensual`: plan base mensual, renovación automática, precio equivalente a USD 2,99.
   - `premium_anual`: plan base anual, renovación automática, precio equivalente a USD 19,99.
   - (Opcional) una *oferta* de prueba gratis de 7 días en cada una. Si usás otros IDs, cargalos en
     `PLAY_PRODUCT_MONTHLY` / `PLAY_PRODUCT_YEARLY`.
2. **Cuenta de servicio** (para que el servidor le pregunte a Google):
   - Google Cloud Console → crear un proyecto → habilitar **Google Play Android Developer API**.
   - *IAM → Cuentas de servicio* → crear una → *Claves → Agregar clave → JSON*. Se descarga un archivo:
     **es una contraseña: no lo subas al repo ni lo pegues en chats**.
   - Play Console → *Usuarios y permisos* → invitar el mail de la cuenta de servicio con permiso
     **Ver información financiera** y **Administrar pedidos y suscripciones**.
3. **Avisos en tiempo real (RTDN)**:
   - Google Cloud → *Pub/Sub* → crear el tema `play-rtdn` y darle el rol *Publicador de Pub/Sub* a
     `google-play-developer-notifications@system.gserviceaccount.com`.
   - Crear una suscripción **push** a ese tema con la URL
     `https://mydays-server.onrender.com/api/billing/play/rtdn?token=TU_PLAY_RTDN_TOKEN`
     (`TU_PLAY_RTDN_TOKEN` = una clave larga al azar, la misma que cargás en Render).
   - Play Console → *Monetizar → Configuración de monetización* → pegar el nombre completo del tema
     (`projects/…/topics/play-rtdn`) → *Enviar mensaje de prueba* (el servidor lo recibe y lo ignora).
4. **Render** → Environment: `PLAY_PACKAGE_NAME` (el Package ID, ej. `ar.mydays.app`),
   `PLAY_SERVICE_ACCOUNT_JSON` (pegá el contenido completo del JSON) y `PLAY_RTDN_TOKEN`. Save, rebuild, and deploy.
   Ver [`PRODUCCION.md`](PRODUCCION.md#variables-de-render).
5. **Probar** con un *tester de licencias* (Play Console → *Configuración → Prueba de licencias*): las compras de prueba
   no se cobran y las renovaciones son cada pocos minutos. Probá: comprar, restaurar en otro teléfono, cancelar y arrepentirse.

> Los detalles de la API de Google (respuesta de `subscriptionsv2`, `:acknowledge`, `:revoke`) se tomaron de la
> documentación de Google sin poder probarlos con una compra real: en la primera compra de prueba, mirá el log de
> Render. Si Google no deja devolver una compra, el arrepentimiento queda PENDIENTE (como en Mercado Pago) y hay que
> devolverla a mano desde Play Console → *Pedidos*.

## Textos de la ficha

**Nombre (30):** My Days: ciclo y pareja

**Descripción breve (80):** Tu ciclo menstrual, privado y en pareja. Sin cuenta y cifrado de punta a punta.

**Descripción completa:**

> My Days te ayuda a seguir tu ciclo menstrual sin crear una cuenta y sin que tus datos salgan de tu teléfono.
>
> 🔒 PRIVACIDAD DE VERDAD
> Tus registros se guardan solo en tu teléfono. No hay cuenta, ni mail, ni rastreadores, ni publicidad.
>
> 💞 MODO PAREJA
> Si querés, compartí tu ciclo con tu pareja: ve tu fase, cómo te sentís y consejos para acompañarte.
> Vos elegís qué ve, y todo viaja cifrado de extremo a extremo: ni nosotros lo podemos leer.
>
> 📅 TODO LO QUE NECESITÁS
> • Calendario con período, días fértiles y ovulación
> • Predicción del próximo período
> • Registro diario: flujo, síntomas, ánimo, relaciones, peso y temperatura
> • Recordatorios: período, ventana fértil, píldora y cita médica
> • Copia de seguridad para cambiar de teléfono
> • Tema claro y tema noche
> • Funciona sin internet
>
> ⭐ PREMIUM (opcional)
> Estadísticas con gráficos, patrones de síntomas, predicciones a 12 meses, vista anual e informe en PDF para tu médica/o.
>
> My Days no es un dispositivo médico: las predicciones son estimaciones y no sirven como método anticonceptivo.

**Mail de contacto (obligatorio en la ficha):** ernestoalexisvazquez@gmail.com

**Categoría:** Salud y bienestar · **Etiquetas:** ciclo menstrual, período, fertilidad
