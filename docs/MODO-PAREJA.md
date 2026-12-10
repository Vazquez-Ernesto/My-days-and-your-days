# Modo pareja: diseño

## Roles
- **Ella** ("Llevo mi ciclo"): registra su ciclo y decide qué comparte.
- **Él** ("Soy la pareja"): ve lo que ella comparte, recibe avisos y le responde.

Decisión de producto: el modo pareja es **gratis** mientras crecemos.

## Qué comparte ella (lo decide con interruptores)
| Permiso | Por defecto | Contenido |
|---|---|---|
| Fase y días hasta el período | ✅ | días de período, largo de ciclo y de período |
| Mi momento | ✅ | últimos 10 momentos ("Sensible", "Extraño tu voz"…) y su deseo |
| Síntomas y ánimo | ⬜ | síntomas y ánimo de los últimos 30 días |
| Ventana fértil y ovulación | ⬜ | si está apagado, él no ve fertilidad en ningún lado |
| Mi embarazo 🤰 | ⬜ | solo en modo embarazo (Premium): la fecha de la última menstruación (`pregnancy.lmp`); él calcula semanas y fecha probable de parto. Mientras está activo, **no** se manda el ciclo. Aviso para él al empezar cada semana |

**Nunca se comparten:** notas, relaciones sexuales, peso, temperatura ni píldora.
Lo garantiza `buildSnapshot()` en `src/lib/partner.js` (con tests).

## Snapshot (lo que viaja de ella a él)
```json
{
  "v": 1, "name": "Ana", "updatedAt": "2026-11-16T18:00:00Z",
  "shares": { "cycle": true, "moments": true, "symptoms": false, "fertile": false },
  "cycle": { "periodDays": ["2026-10-25", "..."], "cycleLength": 28, "periodLength": 5 },
  "moments": [{ "id": "sensitive", "at": "2026-11-16T17:20:00Z" }],
  "desire": { "level": 35, "at": "..." },
  "days": { "2026-11-16": { "symptoms": ["Antojos"], "mood": "sensitive" } }
}
```

## Etapa A ✅ (sin servidor)
- Elección de rol al empezar, pantallas de él (Hoy, Calendario, Avisos, Ajustes).
- Ella: "Mi momento" + deseo en Hoy; en Ajustes: nombre, permisos, **Invitar** (QR + link) y **Ver lo que ve tu pareja**.
- Él puede probar con **datos de ejemplo**. Sus respuestas quedan guardadas para enviarse en la etapa B.

## Etapa B — Servidor (Java 21 + Spring Boot 4 + PostgreSQL)

Avance:
- [x] **B1 — API** en `server/`: dispositivos, invitaciones, vínculo, snapshot y mensajes cifrados.
  27 tests (unitarios, Mockito e integración), verificados también contra PostgreSQL 16 real.
- [x] **B2 — App conectada**: cifrado AES-GCM en el teléfono (`src/lib/crypto.js`), cliente de la API (`src/lib/api.js`),
  sincronización (`src/lib/useCloudSync.js`), vincular pegando el link, respuestas de él, desvincular.
  Test E2E con dos navegadores contra el servidor real que verifica que **nada legible viaja por la red**.
- [x] **B3 — Hosting**: servidor en Render (`https://mydays-server.onrender.com`), base en Neon (PostgreSQL 18).
- [x] **B4 — Notificaciones push** (Web Push / VAPID), con la app cerrada:
  - Al instante: "Tu pareja aceptó", momento de ella → él, respuesta de él → ella.
  - Programadas: recordatorios de los próximos 7 días (período, píldora, ovulación, cita), cifrados en el teléfono.
  - El cifrado de Web Push (RFC 8291) y la firma VAPID (RFC 8292) están hechos con la JDK y verificados contra
    `http_ece` y `crypto` de Node.js. El service worker real se prueba en `src/lib/sw.test.js`.
  - Claves VAPID generadas por el servidor y guardadas en la base (`app_settings`): no hay secretos que configurar.
  - Solo se aceptan endpoints de Apple, Google, Mozilla y Microsoft (protección contra SSRF).
  - `.github/workflows/keepalive.yml` mantiene despierto el servidor gratis de Render para que los avisos salgan a horario.
  - El servidor conoce la **hora** de cada recordatorio, pero no su contenido.

### Cifrado de extremo a extremo
1. Ella genera una clave AES-256-GCM en su teléfono (Web Crypto API).
2. El link de invitación lleva el código **y la clave en el fragmento** (`#invitacion-CODIGO.CLAVE`).
   El fragmento nunca se envía al servidor.
   En iPhone, Safari y la app instalada no comparten datos: él vincula **desde la app** con "Pegar link de invitación".
3. Ella sube el snapshot **cifrado**; él lo baja y lo descifra. El servidor solo guarda bytes ilegibles.

### Sin internet: bandeja de salida (Background Sync, v0.39)
- Lo que se comparte con la pareja (snapshot, mensajes, foto) se cifra **antes** de salir. Si no hay conexión,
  el pedido ya cifrado queda en IndexedDB (`mydays-outbox`, `src/lib/outbox.js`) y la app no muestra error de envío:
  el aviso dice "1 envío a tu pareja espera conexión".
- Lo manda **solo el service worker** (`public/sw.js` → `flushOutbox`), así nunca sale dos veces:
  - Chrome/Android: evento `sync` de Background Sync → sale cuando vuelve internet **aunque la app esté cerrada**.
  - iPhone y Firefox (sin Background Sync): sale cuando la app vuelve a sincronizar (al volver internet o al abrirla).
- Orden: si ya hay algo esperando, lo nuevo va detrás. Un snapshot nuevo reemplaza al viejo en la bandeja.
- Servidor caído (5xx/429): se reintenta. Rechazado para siempre (ej. el vínculo ya no existe): se descarta.
- "Borrar todo" borra también la bandeja.
- **Periodic Sync (v0.40)**: con la app instalada en Chrome/Edge, una vez por día el service worker reintenta la
  bandeja (Background Sync se rinde a los pocos intentos) y baja la versión nueva de la app. No lee ni manda nada nuevo.

### Endpoints (detalle en [`server/README.md`](../server/README.md))
| Método | Ruta | Qué hace |
|---|---|---|
| POST | `/api/devices` | registra un dispositivo, devuelve `deviceId` + token |
| POST | `/api/pairs` | ella crea una invitación → `code` (vence en 24 h) |
| POST | `/api/pairs/join` | él acepta la invitación (`{ code }`) |
| DELETE | `/api/pairs/{id}` | cualquiera de los dos desvincula |
| PUT | `/api/pairs/{id}/snapshot` | ella sube el snapshot cifrado |
| GET | `/api/pairs/{id}/snapshot` | él lo descarga |
| POST/GET | `/api/pairs/{id}/messages` | momentos y respuestas (cifrados) |
| POST | `/api/push/subscriptions` | guarda la suscripción Web Push del dispositivo (B4) |

### Notificaciones push
- **Web Push (VAPID)**: funciona en iPhone con la app instalada en el inicio (iOS 16.4+).
- Ella sube junto al snapshot una lista de **horarios de aviso** (sin texto); el servidor envía el push a esa
  hora con el contenido cifrado y el service worker de él lo descifra y lo muestra.
- Esto también resuelve los avisos **con la app cerrada** para ella.

### Tests
- Unitarios con JUnit 5 + Mockito; integración con MockMvc (H2) y en CI contra PostgreSQL 16 real.
- Contrato de la API con los tests E2E de Playwright existentes.

## v0.7 — Su día compartido y cuestionario en pareja
- **Registro compartido con permisos por categoría** (ella decide): flujo ✅, notas para su pareja ✅, síntomas y ánimo,
  vida sexual, peso y temperatura. La nota privada y la píldora **nunca** se comparten. Él lo ve en "Su día hoy" y en el
  calendario. Una nota nueva le llega como notificación ("Ana te dejó una nota 💌").
- **Cuestionario en pareja**: 5 preguntas por día en castellano rioplatense (banco de 64 en `src/lib/quiz.js`).
  Las preguntas se eligen de forma determinística (vínculo + fecha): las mismas para los dos, sin repetir por 12 días.
  La app no muestra las respuestas del otro hasta que respondés. Notificaciones: recordatorio diario (19:00),
  "Ana ya respondió 👀" y "¡Ya están los resultados!". Todo viaja cifrado.
  - Límite conocido: la regla "no ver antes de responder" la aplica la app. Si en el futuro hiciera falta garantizarlo
    criptográficamente, se puede usar *commit-reveal* (primero se envía un hash de las respuestas y después las respuestas).

## Etapa C — Antes de vender
- Recuperar el vínculo al cambiar de teléfono (código de respaldo).
- Límite de intentos para códigos de invitación y vencimiento.
- Política de privacidad específica para datos de salud.
