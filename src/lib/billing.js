// Suscripción a Premium con Mercado Pago (web) o Google Play (app de Google Play). El servidor le pregunta
// el estado a quien cobra; la app solo muestra lo que dice el servidor.

const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const usd = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 4485 → "$ 4.485" */
export const formatArs = (n) => ars.format(Number(n)).replaceAll('\u00a0', ' '); // espacio duro → espacio común
/** 2.99 → "USD 2,99" */
export const formatUsd = (n) => `USD ${usd.format(Number(n))}`;

const CHECKOUT_HOSTS = ['mercadopago.com.ar', 'mercadopago.com'];

/**
 * Solo dejamos salir de la app hacia Mercado Pago (https). Si el link de pago no es de
 * Mercado Pago (respuesta alterada, error del servidor), no redirigimos: evita un "open redirect".
 */
export function safeCheckoutUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const trusted = CHECKOUT_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  return url.protocol === 'https:' && trusted ? url.href : null;
}

/** Con qué cotización se pasó el precio a pesos (la manda el servidor). */
export function rateText(rate) {
  if (!rate?.arsPerUsd) return null;
  const value = formatArs(rate.arsPerUsd);
  return rate.source === 'oficial' ? `Al dólar oficial de hoy (${value}).` : `Con un dólar a ${value}.`;
}

/** Precio mensual equivalente del plan anual, para mostrar el ahorro. */
export function yearlySaving(prices) {
  const monthly = Number(prices.monthly.usd);
  const yearly = Number(prices.yearly.usd);
  if (!monthly || !yearly) return 0;
  return Math.round((1 - yearly / (monthly * 12)) * 100);
}

/** ¿Volvemos de pagar en Mercado Pago? (back_url = ...#premium; Mercado Pago puede sumar ?preapproval_id=...) */
export function isReturnFromCheckout(loc = window.location) {
  return loc.hash.startsWith('#premium') || new URLSearchParams(loc.search).has('preapproval_id');
}

/** Lo que guardamos de la suscripción (respuesta de /api/billing/me). */
export const billingOf = (me) => ({
  status: me.status, period: me.period, nextPaymentAt: me.nextPaymentAt, amountArs: me.amountArs,
  withdrawUntil: me.withdrawUntil ?? null, withdrawn: Boolean(me.withdrawn), provider: me.provider ?? 'mercadopago',
});

/** Quién cobra la suscripción, para los textos. */
export const providerName = (billing) => (billing?.provider === 'play' ? 'Google Play' : 'Mercado Pago');

/** ¿Todavía puede usar el botón de arrepentimiento? (10 días corridos desde que contrató) */
export function canWithdraw(billing, now = Date.now()) {
  return Boolean(billing?.withdrawUntil) && !billing.withdrawn && new Date(billing.withdrawUntil).getTime() > now;
}

/**
 * Traduce la respuesta del servidor al estado que guarda la app.
 * Si no hay ningún cobro habilitado (ni Mercado Pago ni Google Play), no tocamos el plan (modo demo).
 */
export function planFromServer(prices, me) {
  if (!prices?.enabled && !prices?.play?.enabled) return null;
  return {
    plan: me?.plan === 'premium' ? 'premium' : 'free',
    billing: me?.status ? billingOf(me) : null,
  };
}

/** Texto del estado de la suscripción para Ajustes y la pantalla de planes. */
export function billingSummary(billing, formatDate) {
  if (!billing) return null;
  if (billing.withdrawn) return 'Te arrepentiste de la compra: no se cobra más';
  const when = billing.nextPaymentAt ? formatDate(billing.nextPaymentAt) : null;
  const period = billing.period === 'YEARLY' ? 'anual' : 'mensual';
  switch (billing.status) {
    case 'authorized': return when ? `Plan ${period} · se renueva el ${when}` : `Plan ${period} activo`;
    case 'cancelled': return when ? `Cancelada · tenés Premium hasta el ${when}` : 'Suscripción cancelada';
    case 'paused': return `Suscripción pausada en ${providerName(billing)}`;
    case 'pending': return `Esperando la confirmación de ${providerName(billing)}`;
    default: return null;
  }
}
