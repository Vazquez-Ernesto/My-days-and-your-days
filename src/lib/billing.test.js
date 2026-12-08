import { describe, it, expect } from 'vitest';
import { formatArs, formatUsd, yearlySaving, isReturnFromCheckout, planFromServer, billingSummary, safeCheckoutUrl, billingOf, canWithdraw, rateText, providerName } from './billing.js';

const prices = { enabled: true, trialDays: 7, monthly: { usd: 2.99, ars: 4485 }, yearly: { usd: 19.99, ars: 29985 } };

describe('suscripción Premium', () => {
  it('formatea precios en pesos y dólares', () => {
    expect(formatArs(4485)).toBe('$ 4.485');
    expect(formatArs(29985)).toBe('$ 29.985');
    expect(formatUsd(2.99)).toBe('USD 2,99');
  });

  it('calcula el ahorro del plan anual', () => {
    expect(yearlySaving(prices)).toBe(44);
  });

  it('detecta la vuelta desde Mercado Pago', () => {
    expect(isReturnFromCheckout({ hash: '#premium', search: '' })).toBe(true);
    expect(isReturnFromCheckout({ hash: '#premium?preapproval_id=1', search: '' })).toBe(true);
    expect(isReturnFromCheckout({ hash: '', search: '?preapproval_id=2c93' })).toBe(true);
    expect(isReturnFromCheckout({ hash: '#invitacion-AB', search: '' })).toBe(false);
  });

  it('con pagos apagados no cambia el plan (demo); con pagos prendidos manda el servidor', () => {
    expect(planFromServer({ enabled: false }, null)).toBeNull();
    expect(planFromServer(prices, null)).toEqual({ plan: 'free', billing: null });
    expect(planFromServer(prices, { plan: 'premium', status: 'authorized', period: 'MONTHLY', nextPaymentAt: '2026-12-22T12:00:00Z', amountArs: 4485 }))
      .toEqual({ plan: 'premium', billing: { status: 'authorized', period: 'MONTHLY', nextPaymentAt: '2026-12-22T12:00:00Z', amountArs: 4485,
        withdrawUntil: null, withdrawn: false, provider: 'mercadopago' } });
  });

  it('con Google Play: el plan lo manda el servidor aunque Mercado Pago esté apagado, y los textos nombran a Google Play', () => {
    const play = { enabled: false, play: { enabled: true, monthly: 'premium_mensual', yearly: 'premium_anual' } };
    const me = { plan: 'premium', status: 'authorized', period: 'YEARLY', nextPaymentAt: '2027-11-20T12:00:00Z', amountArs: null, provider: 'play' };
    expect(planFromServer(play, me)).toEqual({ plan: 'premium', billing: expect.objectContaining({ provider: 'play', amountArs: null }) });
    expect(providerName(billingOf(me))).toBe('Google Play');
    expect(providerName(billingOf({ status: 'pending' }))).toBe('Mercado Pago');
    expect(billingSummary({ ...billingOf(me), status: 'pending' }, String)).toBe('Esperando la confirmación de Google Play');
  });

  it('botón de arrepentimiento: solo dentro de los 10 días y si no se arrepintió ya', () => {
    const now = Date.parse('2026-12-08T12:00:00Z');
    const billing = billingOf({ status: 'authorized', withdrawUntil: '2026-12-10T12:00:00Z', withdrawn: false });
    expect(canWithdraw(billing, now)).toBe(true);
    expect(canWithdraw(billing, Date.parse('2026-12-10T12:00:00Z'))).toBe(false); // vencido
    expect(canWithdraw({ ...billing, withdrawn: true }, now)).toBe(false);
    expect(canWithdraw(billingOf({ status: 'authorized' }), now)).toBe(false);    // el servidor no lo ofrece
    expect(canWithdraw(null, now)).toBe(false);
  });

  it('solo redirige a links https de Mercado Pago', () => {
    const ok = 'https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=2c93';
    expect(safeCheckoutUrl(ok)).toBe(ok);
    expect(safeCheckoutUrl('https://mercadopago.com/x')).toBe('https://mercadopago.com/x');
    expect(safeCheckoutUrl('http://www.mercadopago.com.ar/x')).toBeNull();          // sin https
    expect(safeCheckoutUrl('https://mercadopago.com.ar.evil.com/x')).toBeNull();    // dominio parecido
    expect(safeCheckoutUrl('https://evilmercadopago.com.ar/x')).toBeNull();
    expect(safeCheckoutUrl('javascript:alert(1)')).toBeNull();
    expect(safeCheckoutUrl('no es un link')).toBeNull();
  });

  it('dice con qué dólar se calculó el precio en pesos', () => {
    expect(rateText({ arsPerUsd: 1455.5, source: 'oficial' })).toBe('Al dólar oficial de hoy ($ 1.456).');
    expect(rateText({ arsPerUsd: 1450, source: 'manual' })).toBe('Con un dólar a $ 1.450.');
    expect(rateText(null)).toBeNull();
  });

  it('resume el estado en castellano', () => {
    const fmt = () => '22 de diciembre';
    expect(billingSummary({ status: 'authorized', period: 'YEARLY', nextPaymentAt: 'x' }, fmt)).toBe('Plan anual · se renueva el 22 de diciembre');
    expect(billingSummary({ status: 'cancelled', period: 'MONTHLY', nextPaymentAt: 'x' }, fmt)).toBe('Cancelada · tenés Premium hasta el 22 de diciembre');
    expect(billingSummary(null, fmt)).toBeNull();
    expect(billingSummary({ status: 'cancelled', withdrawn: true, nextPaymentAt: 'x' }, fmt)).toBe('Te arrepentiste de la compra: no se cobra más');
  });
});
