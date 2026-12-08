import { describe, it, expect, vi } from 'vitest';
import { playService, formatPlayPrice, playPrices, buyOnPlay, playPurchaseTokens, PLAY_BILLING } from './playBilling.js';

describe('cobro con Google Play', () => {
  it('solo existe dentro de la app de Google Play', async () => {
    expect(await playService({})).toBeNull();
    const service = { getDetails: vi.fn() };
    const win = { getDigitalGoodsService: vi.fn(async () => service), PaymentRequest: function PR() {} };
    expect(await playService(win)).toBe(service);
    expect(win.getDigitalGoodsService).toHaveBeenCalledWith(PLAY_BILLING);
    expect(await playService({ ...win, getDigitalGoodsService: async () => { throw new Error('no es TWA'); } })).toBeNull();
  });

  it('muestra los precios de Google en la moneda del país', async () => {
    expect(formatPlayPrice({ currency: 'ARS', value: '4919.00' })).toBe('$ 4.919');
    expect(formatPlayPrice({ currency: 'USD', value: '2.99' })).toBe('US$ 2,99');
    expect(formatPlayPrice(null)).toBeNull();
    const service = { getDetails: vi.fn(async () => [{ itemId: 'premium_mensual', price: { currency: 'ARS', value: '4919' } }]) };
    expect(await playPrices(service, ['premium_mensual'])).toEqual({ premium_mensual: '$ 4.919' });
  });

  it('compra con Payment Request y devuelve el comprobante', async () => {
    const complete = vi.fn(async () => {});
    const show = vi.fn(async () => ({ details: { purchaseToken: 'tok-1' }, complete }));
    const PR = vi.fn(function PaymentRequestMock() { this.show = show; });
    const { purchaseToken, done } = await buyOnPlay('premium_anual', PR);
    expect(purchaseToken).toBe('tok-1');
    expect(PR.mock.calls[0][0]).toEqual([{ supportedMethods: PLAY_BILLING, data: { sku: 'premium_anual' } }]);
    await done(true);
    expect(complete).toHaveBeenCalledWith('success');
  });

  it('lista lo ya comprado para restaurar', async () => {
    const service = { listPurchases: async () => [{ itemId: 'premium_mensual', purchaseToken: 'a' }, { itemId: 'x' }] };
    expect(await playPurchaseTokens(service)).toEqual(['a']);
  });
});
