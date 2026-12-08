# My Days en producción

Todo lo que está funcionando hoy, dónde vive cada cosa y cómo se opera.
Estado a **diciembre de 2026 (v0.28)**. Todo corre en planes **gratis**.

## Cómo está armado

```
Teléfono (PWA)  ──HTTPS──►  GitHub Pages            la app (HTML/JS/CSS)
     │
     └────HTTPS──►  Render (mydays-server)          API en Java 21 + Spring Boot 4
                          │          ▲
                          ▼          │ webhook
                     Neon (PostgreSQL)   Mercado Pago (suscripciones)
```

| Pieza | Dónde | Dirección | Se publica |
|---|---|---|---|
| App (PWA) | GitHub Pages | https://vazquez-ernesto.github.io/My-days-and-your-days/ | sola, con cada merge a `main` (`deploy.yml`) |
| Presentación | GitHub Pages | `…/presentacion/` | junto con la app |
| Política de privacidad y términos | GitHub Pages | `…/privacidad/` | junto con la app (sale de `src/lib/legal.js`) |
| Servidor (API) | Render, plan free, región Ohio | https://mydays-server.onrender.com | solo, cuando un merge a `main` cambia algo de `server/` (`render.yaml`) |
| Base de datos | Neon, PostgreSQL 18, región us-east-2 | (privada) | las migraciones las corre Flyway al arrancar el servidor |
| Cobros | Mercado Pago (suscripciones "preapproval") | — | — |

- Abrir la raíz del servidor (`mydays-server.onrender.com`) **redirige a la app**: es solo una API.
- La app funciona **sin servidor**. El servidor solo hace falta para el modo pareja, las notificaciones
  con la app cerrada y los pagos. Lo que se comparte viaja **cifrado de extremo a extremo**:
  el servidor guarda datos que no puede leer.

## Variables de Render

Render → **mydays-server** → **Environment**. Ninguna va en el repo ni en el chat.

| Variable | Qué es | Estado |
|---|---|---|
| `DATABASE_URL` | URL **directa** de Neon (sin `-pooler`), tal como la da Neon | ✅ cargada |
| `ADMIN_TOKEN` | clave para ver las métricas (64 caracteres al azar) | ✅ cargada — **cambiala** si alguna vez la pegaste en algún lado |
| `MP_ACCESS_TOKEN` | Access Token de **producción** de Mercado Pago (`APP_USR-…`) | ✅ cargada (cobros activos) |
| `MP_USD_RATE` | pesos por dólar **de respaldo**, solo el número (ej. `1450`): se usa hasta que llega la cotización automática o si falla | ✅ cargada |
| `MP_BACK_URL` | opcional: a dónde vuelve la persona después de pagar | por defecto `…/#premium` |
| `APP_URL` | opcional: a dónde redirige la raíz del servidor | por defecto la app en GitHub Pages |
| `PLAY_PACKAGE_NAME` | Package ID de la app de Google Play (ej. `ar.mydays.app`). Sin esta y la siguiente, el cobro con Google Play queda apagado | ⏳ cuando esté la app en Play Console |
| `PLAY_SERVICE_ACCOUNT_JSON` | el JSON completo de la cuenta de servicio con acceso a la API de Google Play (**es una contraseña**) | ⏳ |
| `PLAY_RTDN_TOKEN` | clave al azar que va en la URL de los avisos de Google (Pub/Sub) | ⏳ |
| `PLAY_PRODUCT_MONTHLY` / `PLAY_PRODUCT_YEARLY` | opcionales: IDs de los productos | por defecto `premium_mensual` / `premium_anual` |
| `VAPID_SUBJECT` | opcional: quién manda las notificaciones push | por defecto la URL de la app (las claves VAPID las genera el servidor y las guarda en la base) |

Después de cambiar una variable: **Save, rebuild, and deploy**.

**Health check:** Settings → Health Check Path = `/actuator/health/liveness` (no consulta la base, así Neon puede dormir).

### Generar una clave al azar
En **Windows PowerShell** (no trae `openssl`):
```powershell
-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
```
En Linux / Mac / Git Bash:
```bash
openssl rand -hex 32
```

## Horas gratis (para no quedarse sin servidor)

- **Render free:** el servidor se duerme tras 15 min sin tráfico (despertarlo tarda ~50 s) y la cuenta tiene
  **750 h por mes**. Si se acaban, Render **suspende** el servicio hasta el mes siguiente (pasó el 25/11/2026).
  Por eso `keepalive.yml` lo despierta cada 5 min **solo de 07:00 a 01:00 de Argentina** (~560 h/mes).
  Si Render lo suspende, el workflow manda un mail una vez por día.
- **Neon free:** la base se apaga sola cuando nadie la usa, así no gasta horas de cómputo. Mirá el uso en
  Neon → **Usage** de vez en cuando.

## Mercado Pago

### Cómo se creó la integración (ya hecho)
1. mercadopago.com.ar → **Tus integraciones → Crear aplicación**.
2. Tipo de pago: **Pagos online** · ¿Cómo hiciste la tienda?: **Con un desarrollo propio** ·
   URL: la de GitHub Pages.
3. Solución de cobro: pestaña **Suscripciones → Suscripciones con integración**.
4. Confirmar. Después: **Credenciales de producción → Activar** y copiar el **Access Token** (`APP_USR-…`)
   a Render como `MP_ACCESS_TOKEN`.

### Webhook (obligatorio para que Premium se active solo)
En la app de Mercado Pago → **Webhooks → Configurar notificaciones → modo productivo**:
- URL: `https://mydays-server.onrender.com/api/billing/webhook`
- Evento: **Planes y suscripciones**

No hace falta cargar la "clave secreta": el servidor no confía en lo que llega al webhook,
vuelve a consultar la suscripción en Mercado Pago con el token.

### Precios
Se definen en dólares en `server/src/main/resources/application.yml` (USD 2,99 por mes y 19,99 por año,
7 días de prueba gratis) y se cobran en pesos al **dólar oficial (Banco Nación, venta)**, que el servidor consulta solo en
[dolarapi.com](https://dolarapi.com/v1/dolares/oficial) al arrancar y cada 6 horas. Las suscripciones ya creadas
mantienen su precio.
- La app muestra con qué dólar se calculó ("Al dólar oficial de hoy ($ …)"); `GET /api/billing/prices` trae `rate`
  con `source` (`oficial` o `manual`) y `updatedAt`. Si ves `manual`, la consulta automática está fallando:
  mirá el log de Render ("No se pudo consultar la cotización").
- Control contra datos rotos: si la cotización salta más de 50% de una vez, se ignora y queda la anterior
  ("Cotización ignorada" en el log). Si fue una devaluación real, actualizá `MP_USD_RATE` y reiniciá el servidor.
- `USD_RATE_URL` (opcional) cambia la fuente; vacía = solo `MP_USD_RATE`.

Ver los precios que está ofreciendo el servidor:
```bash
curl https://mydays-server.onrender.com/api/billing/prices
```
`"enabled": true` = cobros activos.

### Prueba de punta a punta (antes de anunciarlo)
Con **otra cuenta** de Mercado Pago (no te deja suscribirte a tu propio cobro). Durante los 7 días
de prueba gratis no se cobra nada.
1. En la app: **Premium → elegir plan → pagar**.
2. Al volver, la app muestra Premium (puede tardar unos segundos: llega por el webhook).
3. En Mercado Pago → **Tu negocio → Suscripciones** aparece activa.
4. En la app: **Ajustes → Borrar todo**. En Mercado Pago la suscripción queda **cancelada**
   (el servidor la cancela antes de borrar; si Mercado Pago falla, no borra nada).

### Cambio de teléfono (sin cuenta)
La suscripción queda atada al teléfono que pagó. Para pasarla a otro: **Premium → Si cambiás de teléfono →
Crear código**, y en el teléfono nuevo **Premium → ¿Ya tenés Premium en otro teléfono?**. El servidor guarda
solo el hash del código, que sirve una vez. Si perdió el código pero tiene el teléfono viejo, crea otro.
Si perdió el teléfono y el código, puede cancelar desde su cuenta de Mercado Pago y suscribirse de nuevo.

### Botón de arrepentimiento (Ley 24.240 art. 34, Res. 424/2020)
- Está en **Hoy** (pantalla principal), **Ajustes**, **Premium**, en la presentación (`…/?accion=arrepentimiento`)
  y en `…/privacidad/#arrepentimiento`. No pide registrarse.
- Dentro de los **10 días corridos** desde que se activó la suscripción: el servidor la cancela en Mercado Pago,
  devuelve **todos** los cobros (`POST /v1/payments/{id}/refunds`), termina Premium en el momento y le da a la persona
  un **código de trámite** (`ARR-XXXX-XXXX`). Pedirlo de nuevo devuelve el mismo código.
- Si Mercado Pago no deja cancelar, no cambia nada y la persona reintenta. Si cancela pero **la devolución falla**,
  el pedido queda con devolución **PENDIENTE**: hacela a mano y marcala (ver abajo). Tenés 24 horas para avisarle.
- **Sin el teléfono de la compra**: la persona te escribe por mail (el link ya arma el asunto). Respondé dentro de
  las 24 horas con un código de trámite (podés usar `ARR-` + la fecha), cancelá la suscripción desde tu panel de
  Mercado Pago (buscando por su mail) y devolvé los cobros desde el detalle de cada pago.

**Devoluciones pendientes** (PowerShell):
```powershell
Invoke-RestMethod https://mydays-server.onrender.com/api/admin/withdrawals -Headers @{ Authorization = "Bearer TU_ADMIN_TOKEN" }
```
Cada una trae `code` y `mpPreapprovalId`: en Mercado Pago → Suscripciones, buscá esa suscripción, devolvé sus pagos
y después marcala como hecha:
```powershell
Invoke-RestMethod -Method Post https://mydays-server.onrender.com/api/admin/withdrawals/ARR-XXXX-XXXX/refunded -Headers @{ Authorization = "Bearer TU_ADMIN_TOKEN" }
```
Las métricas muestran `withdrawalsLast30Days` y `pendingRefunds` (si es mayor a 0, hay algo para hacer).

> La API de facturas de Mercado Pago (`/authorized_payments/search`) todavía no se probó con un cobro real:
> en la primera prueba de punta a punta, arrepentite **después** del primer cobro y confirmá que llegue la devolución.
> Si no la encuentra, el pedido queda PENDIENTE (nunca se da por devuelto algo que no se devolvió).

### En Google Play
La versión de Play **no ofrece Mercado Pago** (Google exige su sistema de cobro): cobra con Google Play Billing.
Cómo configurarlo (productos, cuenta de servicio, avisos por Pub/Sub): [`GOOGLE-PLAY.md`](GOOGLE-PLAY.md#cobros-en-la-versión-de-play).
Los arrepentimientos de compras de Play se devuelven con Google (*revoke*); si Google no deja, quedan PENDIENTES
y se devuelven a mano desde Play Console → Pedidos.

## Métricas

Solo totales, ningún dato de nadie: teléfonos que usan el servidor, parejas, notificaciones y suscripciones.

PowerShell:
```powershell
Invoke-RestMethod https://mydays-server.onrender.com/api/admin/metrics -Headers @{ Authorization = "Bearer TU_ADMIN_TOKEN" }
```
bash:
```bash
curl -H "Authorization: Bearer TU_ADMIN_TOKEN" https://mydays-server.onrender.com/api/admin/metrics
```
- Sin token → **401**. Si `ADMIN_TOKEN` no está cargado en Render → **404**.
- `npm run test:prod` crea 2 teléfonos de prueba (ella y él) y **los borra al terminar**, así no inflan las
  métricas. Los de las corridas anteriores al 8/12/2026 siguen contando en el total (no se tocan datos de la base a mano).
- **Embudo (`funnel`, últimos 30 días)** con las métricas anónimas de la app (`POST /api/usage`, sin token):
  - `activeDays` / `activePartnerDays`: días-teléfono de uso de ella / de él (cada teléfono cuenta 1 vez por día).
    `activePerDayLast7`: promedio de teléfonos de ella por día en la última semana.
  - `onboarded`: bienvenidas completadas. `plansViews`: teléfonos que abrieron Premium (1 vez por día).
  - `checkoutsStarted` → `activated`: empezaron a pagar → suscripción activada (salen de la base, no de la app).
  - `byChannel`: lo mismo separado en `web` y `play` (Google Play).
  - Conversión aproximada: `activated / plansViews` (cuántos de los que miran Premium terminan pagando).
- Las métricas anónimas no guardan IP ni identificador: solo totales por día (`usage_counts`). Cada IP puede
  mandar hasta 30 avisos por hora (el límite vive en memoria). Quien las apaga en Ajustes no manda nada,
  y quien usa la app sin servidor configurado tampoco.

## Privacidad y datos

- Política y términos: una sola fuente, `src/lib/legal.js`. Se ven en la app (Ajustes → Privacidad) y en `…/privacidad/`.
- **Borrar todo** (Ajustes) borra el teléfono y también todo lo suyo en el servidor (pareja, mensajes, fotos,
  notificaciones, suscripción).
- Los mensajes del modo pareja se borran del servidor a los **90 días**.
- La nota privada y la píldora nunca salen del teléfono.

## Seguridad: checklist

- [ ] Cambiar la contraseña de Neon (se compartió en un chat): Neon → Roles → Reset password, y actualizar `DATABASE_URL` en Render.
- [ ] Cambiar `ADMIN_TOKEN` si se pegó en algún chat.
- [ ] Activar la verificación en dos pasos de GitHub (obligatoria desde el 6/1/2027).
- Nunca subir al repo ni pegar en chats: `DATABASE_URL`, `ADMIN_TOKEN`, `MP_ACCESS_TOKEN`, `PLAY_SERVICE_ACCOUNT_JSON`, `PLAY_RTDN_TOKEN`, claves VAPID, keystore de Android.

## Tests y publicación

Cada cambio pasa por un PR con **CI** (Vitest, Playwright E2E en dos navegadores, servidor con H2 y con PostgreSQL)
y **SonarCloud** (0 issues). Recién ahí se mergea a `main`.

| Qué | Comando |
|---|---|
| App, unitarios | `npm test` |
| App, E2E (levanta el servidor Java) | `npm run test:e2e -- --repeat-each 3` |
| Servidor | `cd server && ./mvnw verify` |
| Producción real (después de publicar) | `npm run test:prod` |

Después de un merge: esperar el workflow **Publicar en GitHub Pages** (y el deploy de Render si cambió `server/`)
y correr `npm run test:prod`.

## Pendientes

- [ ] Webhook de Mercado Pago en modo productivo + prueba de punta a punta con otra cuenta.
- [ ] Completar `assetlinks.json` en el repo `Vazquez-Ernesto.github.io` con el Package ID y la huella SHA-256 de Play (ver [`GOOGLE-PLAY.md`](GOOGLE-PLAY.md)).
- [ ] Cuenta de Play Console y prueba cerrada con 12 personas durante 14 días.
- [ ] Cobro con Google Play Billing en la versión de Play (etapa 2).
