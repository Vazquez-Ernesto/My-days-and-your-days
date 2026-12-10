// Service worker de My Days: hace que la app funcione sin internet.
// Al cambiar algo importante, subí la versión para que se borre la caché vieja.
const CACHE = 'mydays-v0.40.0';
// Rutas relativas a la ubicación del service worker (funciona también en una subcarpeta)
// Al compilar, vite.config.js reemplaza el marcador por la lista de JS, CSS y la fuente de la app
// (así hasta las pantallas que nunca se abrieron funcionan sin internet). En desarrollo queda vacía.
const ASSETS = /* __ASSETS__ */ [];
// Carpetas del sitio que no son parte de la app
const OTHER_PAGES = ['./presentacion/', './privacidad/'];
const PRECACHE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon.svg', ...ASSETS];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Otras páginas del sitio (la presentación) no son la app: van por la red, sin pasar por la caché.
  // Si no, al visitarlas se guardaban como si fueran la app y sin internet se abría la página equivocada.
  if (OTHER_PAGES.some((p) => url.pathname.startsWith(new URL(p, self.registration.scope).pathname))) return;

  if (request.mode === 'navigate') {
    // Páginas: primero red (para tener la última versión), si falla usamos la caché.
    event.respondWith(
      fetch(request)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html')),
    );
    return;
  }

  // JS, CSS, imágenes: primero caché (los nombres llevan hash, nunca cambian).
  // ignoreVary: el servidor responde "Vary: Origin" y los scripts de módulo se piden CON Origin, mientras que
  // lo guardado al instalar se pidió sin él; sin esto, sin internet no encontraba ni el JS (pantalla en blanco).
  event.respondWith(cacheFirst(request));
});

async function cacheFirst(request) {
  const cached = await caches.match(request, { ignoreVary: true });
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, res.clone());
  }
  return res;
}

// Al tocar una notificación, abrimos (o enfocamos) la app.
// Qué abre cada notificación (misma regla que actionForTag en src/lib/deepLinks.js)
function actionForTag(tag = '') {
  if (/^(no-log|late|period-end|pill)/.test(tag)) return 'registrar';
  if (/^(daynote|period-soon|period-today|fertile|ovulation)/.test(tag)) return 'calendario';
  return null;
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = actionForTag(event.notification.tag);
  const url = action ? `${self.registration.scope}?accion=${action}` : self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((wins) => {
      const open = wins.find((w) => 'focus' in w);
      if (!open) return self.clients.openWindow(url);
      return (action && 'navigate' in open ? open.navigate(url) : Promise.resolve(open)).then((w) => (w ?? open).focus());
    }),
  );
});

// ===================== Notificaciones push =====================
// El servidor manda el contenido CIFRADO; acá lo desciframos con la clave que guardó la app en IndexedDB.

const MOMENTS = {
  good: '🌸 Bien', meh: '🌻 Más o menos', sad: '🥀 Triste', sensitive: '🥺 Sensible', tired: '😴 Cansada',
  thinking: '💭 Pensando en ti', missYou: '📞 Extraño tu voz', cuddles: '🤗 Necesito mimos',
};

function readKey(name) {
  return new Promise((resolve) => {
    const req = indexedDB.open('mydays', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('keys');
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      const get = db.transaction('keys', 'readonly').objectStore('keys').get(name);
      get.onsuccess = () => { resolve(get.result ?? null); db.close(); };
      get.onerror = () => { resolve(null); db.close(); };
    };
  });
}

const fromB64 = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function decrypt(keyName, ciphertext, iv) {
  const raw = await readKey(keyName);
  if (!raw || !ciphertext) return null;
  const key = await crypto.subtle.importKey('raw', fromB64(raw), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(ciphertext));
  return JSON.parse(new TextDecoder().decode(plain));
}

async function buildNotification(data) {
  const generic = { title: 'My Days', body: 'Tenés novedades 💞', tag: 'mydays' };
  try {
    if (data.type === 'test') return { title: '¡Las notificaciones funcionan! 🎉', body: 'Así te van a llegar los avisos de My Days.', tag: 'test' };
    if (data.type === 'joined') return { title: 'Tu pareja aceptó la invitación 💞', body: 'Ya pueden compartir sus días.', tag: 'joined' };
    const p = await decrypt(data.key, data.ciphertext, data.iv);
    if (!p) return generic;
    if (data.type === 'reminder') return { title: p.title, body: p.body, tag: p.tag || 'reminder' };
    if (p.type === 'reply') return { title: `${p.name || 'Tu pareja'} te respondió 💌`, body: p.text, tag: 'reply' };
    if (p.type === 'moment') return { title: `${p.name || 'Tu pareja'} compartió cómo se siente`, body: MOMENTS[p.id] || '💞', tag: 'moment' };
    if (p.type === 'note') return { title: `${p.name || 'Tu pareja'} te dejó una nota 💌`, body: p.text, tag: 'note' };
    if (p.type === 'quiz' && p.complete) return { title: '¡Ya están los resultados! 💞', body: 'Veamos qué tan en sintonía están 🔥', tag: `quiz:${p.round ?? p.date}` };
    if (p.type === 'quiz') return { title: `${p.name || 'Tu pareja'} ya respondió el cuestionario 👀`, body: 'Respondé vos para ver los resultados.', tag: `quiz:${p.round ?? p.date}` };
    if (p.type === 'dayNote' && p.text) {
      const [, m, d] = String(p.date).split('-');
      return { title: `${p.name || 'Tu pareja'} te dejó una nota para el ${d}/${m} 💗`, body: p.text, tag: `daynote:${p.date}` };
    }
    return generic;
  } catch {
    return generic; // en iPhone SIEMPRE hay que mostrar algo, o iOS desactiva las notificaciones
  }
}

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  event.waitUntil(buildNotification(data).then((n) => Promise.all([
    self.registration.showNotification(n.title, {
      body: n.body, tag: n.tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', lang: 'es', data: { url: self.registration.scope },
    }),
    // globito en el ícono (Badging API): se limpia al abrir la app
    self.navigator?.setAppBadge?.(1).catch(() => {}),
  ])));
});

// ===================== Bandeja de salida (Background Sync) =====================
// Lo que se compartió con la pareja sin internet (ya cifrado, ver src/lib/outbox.js) sale cuando vuelve
// la conexión, aunque la app esté cerrada. Solo el service worker vacía la bandeja: nunca sale dos veces.

const OUTBOX_DB = 'mydays-outbox';
const OUTBOX_STORE = 'requests';

function openOutbox() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OUTBOX_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(OUTBOX_STORE, { autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** El pedido más viejo de la bandeja ({ key, value }), o null si está vacía. */
function oldestRequest(db) {
  return new Promise((resolve, reject) => {
    const req = db.transaction(OUTBOX_STORE, 'readonly').objectStore(OUTBOX_STORE).openCursor();
    req.onsuccess = () => resolve(req.result ? { key: req.result.key, value: req.result.value } : null);
    req.onerror = () => reject(req.error);
  });
}

function removeRequest(db, key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    tx.objectStore(OUTBOX_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Vale la pena reintentar: sin conexión, servidor caído o "probá más tarde"
const retryLater = (status) => status >= 500 || status === 408 || status === 429;

/** Manda el pedido más viejo y sigue con el próximo: de a uno, para respetar el orden. */
async function sendNext(db) {
  const next = await oldestRequest(db);
  if (!next) return;
  const { url, method, headers, body } = next.value;
  // guía deprioritize-background-fetches: es trabajo de fondo, no compite con lo que la persona está mirando
  const res = await fetch(url, { method, headers, body, priority: 'low' }); // sin internet: tira error y se reintenta
  if (retryLater(res.status)) throw new Error(`outbox: ${res.status}`);
  await removeRequest(db, next.key); // enviado, o rechazado para siempre (ej. el vínculo ya no existe)
  await sendNext(db);
}

async function sendOutbox() {
  const db = await openOutbox();
  try {
    await sendNext(db);
  } finally {
    db.close();
  }
}

// Un solo envío a la vez (el evento sync y el mensaje de la app pueden llegar juntos)
let flushing = null;
function flushOutbox() {
  flushing ??= sendOutbox().finally(() => { flushing = null; });
  return flushing;
}

// Background Sync: si falla, el navegador lo vuelve a intentar más tarde
self.addEventListener('sync', (event) => {
  if (event.tag === 'mydays-outbox') event.waitUntil(flushOutbox());
});

// Navegadores sin Background Sync (iPhone, Firefox): la app pide el envío cuando sincroniza
self.addEventListener('message', (event) => {
  if (event.origin !== self.location.origin) return; // solo las páginas de My Days
  if (event.data?.type === 'flush-outbox') event.waitUntil(flushOutbox().catch(() => {}));
});

// ===================== Periodic Background Sync (una vez por día) =====================
// Chrome/Android, con la app instalada: despierta al service worker aunque la app no se abra.
// 1) baja la versión nueva de la app (al abrirla ya está actualizada y funciona sin internet);
// 2) reintenta la bandeja de salida (Background Sync se rinde después de unos pocos intentos).
// No lee ni manda nada nuevo de la persona: solo termina lo que ya estaba pendiente.
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'mydays-daily') event.waitUntil(dailyCheck());
});

function dailyCheck() {
  return Promise.allSettled([self.registration.update(), flushOutbox()]);
}
