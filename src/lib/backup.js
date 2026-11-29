// Copia de seguridad: exportar e importar los datos en un archivo, por si cambiás de teléfono.
// Privacidad: el archivo se arma en el teléfono y nunca pasa por el servidor. Por minimización de datos
// NO incluye las credenciales del servidor, la clave del modo pareja, el PIN ni el plan.
// Opcional: protegerla con contraseña (PBKDF2-SHA256 + AES-GCM 256, estándar de Web Crypto).

import { groupPeriods } from './cycle.js';

export const BACKUP_FORMAT = 'my-days-backup';
export const BACKUP_VERSION = 1;
const PBKDF2_ITERATIONS = 600_000; // recomendación OWASP para PBKDF2-SHA256

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FLOWS = new Set(['spotting', 'light', 'medium', 'heavy']);
const MOODS = new Set(['happy', 'calm', 'sensitive', 'sad', 'irritable', 'anxious']);
const SEX = new Set(['protected', 'unprotected']);
const THEMES = new Set(['light', 'dark', 'system']);
const byText = (a, b) => a.localeCompare(b);

const enc = new TextEncoder();
const dec = new TextDecoder();
const toB64 = (bytes) => btoa(String.fromCodePoint(...bytes));
const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.codePointAt(0));

/** Los datos que van en la copia (lista blanca: lo que no está acá, no sale del teléfono). */
export function buildBackup(state, now = new Date()) {
  const { pin, ...settings } = state.settings ?? {}; // eslint-disable-line no-unused-vars
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    data: {
      role: state.role,
      periodDays: state.periodDays ?? [],
      logs: state.logs ?? {},
      settings,
      sharing: {
        name: state.sharing?.name ?? '', shares: state.sharing?.shares, moments: state.sharing?.moments ?? [],
        dayNotes: state.sharing?.dayNotes ?? {},
      },
      partner: { myName: state.partner?.myName ?? '', prefs: state.partner?.prefs, dayNotes: state.partner?.dayNotes ?? {} },
      quiz: state.quiz ?? { days: {} },
      profile: state.profile ?? { photo: null },
    },
  };
}

async function passwordKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Cifra la copia con una contraseña. Sal e IV nuevos en cada copia. */
export async function encryptBackup(backup, password, iterations = PBKDF2_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await passwordKey(password, salt, iterations);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(backup.data)));
  return {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: backup.exportedAt, encrypted: true,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toB64(salt) },
    iv: toB64(iv), ciphertext: toB64(new Uint8Array(cipher)),
  };
}

export class BackupError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export const BACKUP_ERRORS = {
  NOT_A_BACKUP: 'Ese archivo no es una copia de My Days.',
  NEWER_VERSION: 'Esta copia es de una versión más nueva de My Days. Actualizá la app y probá de nuevo.',
  NEEDS_PASSWORD: 'Esta copia está protegida: escribí la contraseña.',
  WRONG_PASSWORD: 'La contraseña no es correcta (o el archivo está dañado).',
};

/**
 * Lee el contenido de un archivo de copia. Si está cifrada hace falta la contraseña.
 * Devuelve los datos ya validados y limpios (ver sanitize).
 */
export async function readBackup(text, password = '') {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new BackupError('NOT_A_BACKUP');
  }
  if (file?.format !== BACKUP_FORMAT) throw new BackupError('NOT_A_BACKUP');
  if (file.version > BACKUP_VERSION) throw new BackupError('NEWER_VERSION');
  let data = file.data;
  if (file.encrypted) {
    if (!password) throw new BackupError('NEEDS_PASSWORD');
    try {
      const key = await passwordKey(password, fromB64(file.kdf.salt), file.kdf.iterations);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(file.iv) }, key, fromB64(file.ciphertext));
      data = JSON.parse(dec.decode(plain));
    } catch {
      throw new BackupError('WRONG_PASSWORD');
    }
  }
  return { exportedAt: file.exportedAt, encrypted: Boolean(file.encrypted), data: sanitize(data) };
}

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, min, max) => (typeof v === 'number' && v >= min && v <= max ? v : null);

/** Un registro diario con solo los campos y valores conocidos. */
function cleanLog(l) {
  if (!l || typeof l !== 'object') return null;
  const log = {
    flow: FLOWS.has(l.flow) ? l.flow : null,
    symptoms: Array.isArray(l.symptoms) ? l.symptoms.filter((s) => typeof s === 'string').map((s) => s.slice(0, 40)).slice(0, 30) : [],
    mood: MOODS.has(l.mood) ? l.mood : null,
    note: str(l.note, 2000),
    sex: SEX.has(l.sex) ? l.sex : null,
    orgasm: l.orgasm === true,
    weight: num(l.weight, 20, 400),
    temp: num(l.temp, 30, 45),
    pill: l.pill === true,
    partnerNote: str(l.partnerNote, 500),
  };
  return log;
}

const cleanNotes = (notes) => Object.fromEntries(Object.entries(notes && typeof notes === 'object' ? notes : {})
  .filter(([d, n]) => DATE.test(d) && typeof n?.text === 'string')
  .map(([d, n]) => [d, { ...n, text: n.text.slice(0, 200), name: str(n.name, 40) }]));

const obj = (v) => (v && typeof v === 'object' ? v : {});

function cleanPeriodDays(days) {
  return [...new Set((Array.isArray(days) ? days : []).filter((x) => typeof x === 'string' && DATE.test(x)))].sort(byText);
}

function cleanLogs(logs) {
  const out = {};
  for (const [date, l] of Object.entries(obj(logs))) {
    const log = DATE.test(date) && cleanLog(l);
    if (log) out[date] = log;
  }
  return out;
}

function cleanSettings(s) {
  const out = {};
  if (num(s.cycleLength, 15, 60)) out.cycleLength = s.cycleLength;
  if (num(s.periodLength, 1, 15)) out.periodLength = s.periodLength;
  if (THEMES.has(s.theme)) out.theme = s.theme;
  if (s.reminders && typeof s.reminders === 'object') out.reminders = s.reminders; // se normaliza al cargar
  return out;
}

function cleanPhoto(photo) {
  return typeof photo === 'string' && photo.startsWith('data:image/') ? photo.slice(0, 400_000) : null;
}

/**
 * No confiamos en el archivo: puede venir editado o de otra app. Dejamos solo lo que conocemos,
 * con los tipos y rangos esperados (si no, una copia rota podría dejar la app en un estado raro).
 */
export function sanitize(d = {}) {
  const sharing = obj(d.sharing);
  const partner = obj(d.partner);
  return {
    role: d.role === 'partner' ? 'partner' : 'self',
    periodDays: cleanPeriodDays(d.periodDays),
    logs: cleanLogs(d.logs),
    settings: cleanSettings(obj(d.settings)),
    sharing: {
      name: str(sharing.name, 40),
      shares: sharing.shares && typeof sharing.shares === 'object' ? sharing.shares : undefined,
      moments: Array.isArray(sharing.moments) ? sharing.moments.slice(-30) : [],
      dayNotes: cleanNotes(sharing.dayNotes),
    },
    partner: { myName: str(partner.myName, 40), prefs: partner.prefs, dayNotes: cleanNotes(partner.dayNotes) },
    quiz: { days: obj(d.quiz?.days) },
    profile: { photo: cleanPhoto(d.profile?.photo) },
  };
}

/** Resumen para mostrar antes de restaurar. */
export function summarize(data) {
  const dates = [...data.periodDays, ...Object.keys(data.logs)].sort(byText);
  return {
    periods: groupPeriods(data.periodDays).length,
    loggedDays: Object.keys(data.logs).length,
    from: dates[0] ?? null,
    to: dates.at(-1) ?? null,
  };
}

export const backupFileName = (today) => `my-days-copia-${today}.json`;
