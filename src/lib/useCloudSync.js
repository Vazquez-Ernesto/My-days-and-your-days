// Motor de sincronización con el servidor. Corre al abrir la app, cada 20 s y al volver a la app.
// - Ella: espera a que él acepte, sube su snapshot cifrado (solo si cambió) y baja las respuestas de él.
// - Él: baja el snapshot de ella, envía sus respuestas pendientes y detecta si lo desvincularon.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store.jsx';
import { api as defaultApi } from './api.js';
import { encryptJSON, decryptJSON, fingerprint } from './crypto.js';
import { buildSnapshot } from './partner.js';
import { storeKeys, syncSchedule } from './push.js';
import { SYNC_INTERVAL_MS } from './config.js';
import { questionIds, parseQuizMessage, roundOf } from './quiz.js';
import { parseDayNote } from './dayNotes.js';
import { lastActivity } from './reminders.js';

const GONE = ['PAIR_NOT_FOUND', 'NOT_A_MEMBER', 'NO_PAIR'];

/** Envía las respuestas del cuestionario que todavía no se mandaron (las dos personas). */
async function sendQuizAnswers(api, { state, markQuizSent }, myName) {
  const c = state.cloud;
  const pending = Object.entries(state.quiz.days).filter(([, d]) => d.mine && !d.sent);
  for (const [key, d] of pending) {
    const round = roundOf(key);
    await api.postMessage(c.token, c.pairId, await encryptJSON(c.key, {
      type: 'quiz', ...(round === null ? { date: key } : { round }), answers: d.mine, name: myName, complete: Boolean(d.theirs),
      questions: questionIds(c.pairId, key), // para comprobar que los dos respondieron las mismas preguntas
    }));
  }
  if (pending.length) markQuizSent(pending.map(([date]) => date));
}

/** Sube mi foto + nombre si cambiaron, y baja los de mi pareja (solo si cambiaron). */
async function syncProfiles(api, { state, updateCloud, setPartnerProfile }, myName) {
  const c = state.cloud;
  const mine = { photo: state.profile.photo, name: myName || '' };
  const hash = await fingerprint(JSON.stringify(mine));
  if (hash !== c.profileHash) {
    await api.putProfile(c.token, c.pairId, await encryptJSON(c.key, mine));
    updateCloud({ profileHash: hash });
  }
  const list = await api.getProfiles(c.token, c.pairId, c.profilesSince);
  if (!list.length) return;
  const theirs = list.find((p) => !p.mine);
  let profile = null;
  if (theirs) {
    try { profile = await decryptJSON(c.key, theirs); } catch { /* ilegible */ }
  }
  setPartnerProfile(profile && { photo: profile.photo ?? null, name: profile.name ?? '' }, list.map((p) => p.updatedAt).sort().at(-1));
}

/** Las fotos son secundarias: si fallan, seguimos con lo importante (salvo que el vínculo ya no exista). */
async function syncProfilesSafely(api, store, myName) {
  try {
    await syncProfiles(api, store, myName);
  } catch (e) {
    if (GONE.includes(e.code)) throw e;
  }
}

/** Procesa mensajes del otro: respuestas de él (para ella) y cuestionarios (para los dos). */
async function readMessages(api, { state, receiveQuiz, receiveDayNotes }, since) {
  const c = state.cloud;
  const msgs = await api.getMessages(c.token, c.pairId, since);
  const replies = [];
  const dayNotes = [];
  for (const m of msgs.filter((x) => !x.fromMe)) {
    try {
      const p = await decryptJSON(c.key, m);
      if (p.type === 'reply') replies.push({ text: p.text, name: p.name || '', at: m.createdAt });
      const quiz = p.type === 'quiz' ? parseQuizMessage(p) : null; // validado: no guardamos cualquier cosa
      if (quiz) receiveQuiz(quiz.key, quiz.answers, quiz.name, quiz.questions);
      const note = p.type === 'dayNote' ? parseDayNote(p) : null; // validada antes de guardar
      if (note) dayNotes.push({ ...note, at: m.createdAt });
    } catch { /* mensaje ilegible: lo ignoramos */ }
  }
  if (dayNotes.length) receiveDayNotes(dayNotes);
  return { replies, last: msgs.at(-1)?.createdAt ?? null };
}

export function useCloudSync(api = defaultApi) {
  const store = useStore();
  const ref = useRef(store);
  ref.current = store; // siempre la última versión del estado, sin reiniciar el intervalo
  const busy = useRef(false);
  const again = useRef(false); // llegó un pedido mientras sincronizábamos: repetir al terminar
  const [error, setError] = useState(null);

  const syncOwner = useCallback(async () => {
    const { state, updateCloud, resetPairing, receiveReplies } = ref.current;
    const c = state.cloud;
    let status = c.status;
    if (status === 'pending') {
      try {
        const pair = await api.myPair(c.token);
        status = pair.status === 'ACTIVE' ? 'active' : 'pending';
        if (status === 'active') updateCloud({ status, inviteCode: null, inviteExpiresAt: null });
      } catch (e) {
        if (GONE.includes(e.code)) return resetPairing();
        throw e;
      }
    }
    if (status !== 'active') return;

    // Subir el snapshot solo si cambió (comparamos una huella, sin la fecha de actualización)
    const { updatedAt, ...content } = buildSnapshot(state);
    const hash = await fingerprint(JSON.stringify(content));
    try {
      if (hash !== c.lastUploadHash) {
        await api.putSnapshot(c.token, c.pairId, await encryptJSON(c.key, { ...content, updatedAt }));
        updateCloud({ lastUploadHash: hash });
      }
      // Momento nuevo → mensaje cifrado, así a él le llega una notificación al instante
      const moment = state.sharing.shares.moments ? state.sharing.moments.at(-1) : null;
      if (moment && moment.at > (c.lastMomentSentAt ?? '') && Date.now() - new Date(moment.at) < 6 * 3.6e6) {
        await api.postMessage(c.token, c.pairId, await encryptJSON(c.key, { type: 'moment', id: moment.id, name: state.sharing.name }));
        updateCloud({ lastMomentSentAt: moment.at });
      }
      // Nota nueva para él → mensaje cifrado (notificación al instante; el contenido igual viaja en el snapshot)
      const today = ref.current.today;
      const note = state.sharing.shares.notes ? state.logs[today]?.partnerNote?.trim() : '';
      if (note && `${today}|${note}` !== c.lastNoteSent) {
        await api.postMessage(c.token, c.pairId, await encryptJSON(c.key, { type: 'note', text: note, name: state.sharing.name, date: today }));
        updateCloud({ lastNoteSent: `${today}|${note}` });
      }
      await sendQuizAnswers(api, ref.current, state.sharing.name);
      const { replies, last } = await readMessages(api, ref.current, c.messagesSince);
      if (last) receiveReplies(replies, last);
      await syncProfilesSafely(api, ref.current, state.sharing.name); // al final: una foto nunca frena lo demás
    } catch (e) {
      if (GONE.includes(e.code)) return resetPairing(); // él la desvinculó
      throw e;
    }
  }, [api]);

  const syncPartner = useCallback(async () => {
    const { state, setPartnerSnapshot, setPartnerUnlinked, markRepliesSent, updatePartner, markDayNotesSent } = ref.current;
    const c = state.cloud;
    try {
      // Primero lo que él manda (sin internet queda en la bandeja de salida), después lo que baja
      await sendQuizAnswers(api, ref.current, state.partner.myName);
      const pending = state.partner.replies.filter((r) => !r.sent);
      for (const r of pending) {
        await api.postMessage(c.token, c.pairId, await encryptJSON(c.key, { type: 'reply', text: r.text, name: state.partner.myName }));
      }
      if (pending.length) markRepliesSent(pending.map((r) => r.at));
      // Notas para un día de su calendario (cifradas; le llegan al instante como notificación)
      const notes = Object.entries(state.partner.dayNotes ?? {}).filter(([, n]) => !n.sent);
      await Promise.all(notes.map(async ([date, n]) => api.postMessage(c.token, c.pairId,
        await encryptJSON(c.key, { type: 'dayNote', date, text: n.text, name: state.partner.myName }))));
      if (notes.length) markDayNotesSent(notes.map(([date]) => date));
      const { last } = await readMessages(api, ref.current, state.partner.messagesSince);
      if (last) updatePartner({ messagesSince: last });
      try {
        const remote = await api.getSnapshot(c.token, c.pairId);
        if (remote.updatedAt !== state.partner.snapshot?.syncedAt) {
          const snap = await decryptJSON(c.key, remote);
          setPartnerSnapshot({ ...snap, syncedAt: remote.updatedAt });
        }
      } catch (e) {
        if (e.code !== 'NO_SNAPSHOT') throw e; // todavía no compartió nada: seguimos esperando
      }
      await syncProfilesSafely(api, ref.current, state.partner.myName); // al final: una foto nunca frena lo demás
    } catch (e) {
      if (GONE.includes(e.code)) return setPartnerUnlinked();
      throw e;
    }
  }, [api]);

  const syncNow = useCallback(async () => {
    const { state } = ref.current;
    const c = state.cloud;
    if (!c.token || !c.pairId || !c.key) return;
    if (busy.current) { again.current = true; return; } // no lo perdemos: se repite al terminar
    if (state.role === 'partner' && state.partner.unlinked) return;
    busy.current = true;
    try {
      api.flushQueued?.(); // lo que quedó en la bandeja de salida sale primero (iPhone y Firefox no tienen Background Sync)
      if (state.role === 'partner') await syncPartner();
      else await syncOwner();
      ref.current.updateCloud({ lastSyncAt: new Date().toISOString() });
      setError(null);
    } catch (e) {
      // cuántos envíos a la pareja esperan conexión (para el aviso)
      e.queued = (await api.queuedCount?.()) ?? 0;
      setError(e);
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        setTimeout(() => syncNowRef.current(), 0);
      }
    }
  }, [api, syncOwner, syncPartner]);
  const syncNowRef = useRef(syncNow);
  syncNowRef.current = syncNow;

  const { cloud, role } = store.state;
  const linked = Boolean(cloud.pairId && cloud.key);
  useEffect(() => {
    if (!linked) return undefined;
    syncNow();
    const id = setInterval(syncNow, SYNC_INTERVAL_MS);
    const onVisible = () => document.visibilityState === 'visible' && syncNow();
    document.addEventListener('visibilitychange', onVisible);
    // volvió internet: sale enseguida lo que esperaba en la bandeja y se baja lo nuevo
    window.addEventListener('online', syncNow);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', syncNow);
    };
  }, [linked, role, syncNow]);

  // Ella: cuando cambia lo que comparte (o envía un momento), sincronizamos enseguida
  const shareKey = role === 'self' && cloud.status === 'active'
    ? JSON.stringify([store.state.sharing.moments.at(-1), store.state.sharing.shares, store.state.sharing.name, store.state.periodDays.length])
    : null;
  useEffect(() => {
    if (!shareKey) return undefined;
    const t = setTimeout(syncNow, 1500);
    return () => clearTimeout(t);
  }, [shareKey, syncNow]);

  // Cuestionario respondido o nota nueva → enviar enseguida
  const quizPending = Object.values(store.state.quiz.days).filter((d) => d.mine && !d.sent).length
    + (store.state.profile.photo?.length ?? 0) + (role === 'partner' ? store.state.partner.myName : store.state.sharing.name).length;
  const noteToday = role === 'self' ? store.state.logs[store.today]?.partnerNote ?? '' : '';
  useEffect(() => {
    if (!linked) return undefined;
    const t = setTimeout(syncNow, 800);
    return () => clearTimeout(t);
  }, [quizPending, noteToday, linked, syncNow]);

  // Él: mandar una respuesta enseguida
  const pendingReplies = role === 'partner'
    ? store.state.partner.replies.filter((r) => !r.sent).length + Object.values(store.state.partner.dayNotes ?? {}).filter((n) => !n.sent).length
    : 0;
  useEffect(() => {
    if (pendingReplies) syncNow();
  }, [pendingReplies, syncNow]);

  // Notificaciones push: claves para el service worker + calendario de recordatorios cifrado
  const { pushEnabled, key, selfKey } = cloud;
  useEffect(() => {
    if (pushEnabled) storeKeys({ pair: key, self: selfKey });
  }, [pushEnabled, key, selfKey]);
  const scheduleKey = pushEnabled
    ? JSON.stringify([store.today, store.state.periodDays, store.state.settings.reminders, store.state.settings.cycleLength,
      store.state.settings.periodLength, store.state.logs[store.today]?.pill, role, store.state.partner.snapshot?.syncedAt,
      lastActivity(store.state.periodDays, store.state.logs, store.today), // registrar algo corre el aviso de "sin registrar"
      store.state.partner.prefs, JSON.stringify(Object.entries(store.state.quiz.days).map(([k, d]) => [k, Boolean(d.mine), Boolean(d.theirs)])),
      cloud.status, cloud.pairId])
    : null;
  useEffect(() => {
    if (!scheduleKey) return undefined;
    const t = setTimeout(() => {
      syncSchedule(ref.current, ref.current.today).catch((e) => setError(e));
    }, 2000);
    return () => clearTimeout(t);
  }, [scheduleKey]);

  return { syncNow, error };
}
