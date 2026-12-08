// Cobro dentro de la app de Google Play (TWA): Digital Goods API para leer precios y compras,
// y Payment Request API para comprar. La app manda el comprobante (purchaseToken) al servidor,
// que lo verifica con Google y lo confirma: la app nunca decide sola si hay Premium.
export const PLAY_BILLING = 'https://play.google.com/billing';

/** El servicio de Google Play, o null si la app no se abrió desde Google Play (o el teléfono no lo soporta). */
export async function playService(win = window) {
  if (typeof win.getDigitalGoodsService !== 'function' || typeof win.PaymentRequest !== 'function') return null;
  try {
    return await win.getDigitalGoodsService(PLAY_BILLING);
  } catch {
    return null;
  }
}

/** "ARS 4919.00" de Google → "$ 4.919" (en la moneda de cada país). */
export function formatPlayPrice(price) {
  if (!price?.currency) return null;
  const value = Number(price.value);
  const decimals = Number.isInteger(value) ? 0 : 2;
  try {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency', currency: price.currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals,
    }).format(value).replaceAll('\u00a0', ' ');
  } catch {
    return `${price.currency} ${price.value}`;
  }
}

/** Precios de los productos: { [itemId]: "$ 4.919" }. */
export async function playPrices(service, ids) {
  const details = await service.getDetails(ids);
  return Object.fromEntries(details.map((d) => [d.itemId, formatPlayPrice(d.price)]));
}

/**
 * Abre la hoja de pago de Google Play. Devuelve { purchaseToken, done(ok) }: hay que llamar a done
 * cuando el servidor respondió (cierra la hoja con éxito o con error).
 */
export async function buyOnPlay(productId, PaymentRequestImpl = window.PaymentRequest) {
  const request = new PaymentRequestImpl(
    [{ supportedMethods: PLAY_BILLING, data: { sku: productId } }],
    { total: { label: 'Total', amount: { currency: 'USD', value: '0' } } }, // el precio real lo muestra Google
  );
  const response = await request.show();
  return {
    purchaseToken: response.details?.purchaseToken,
    done: (ok) => response.complete(ok ? 'success' : 'fail').catch(() => {}),
  };
}

/** Comprobantes de lo que esta cuenta de Google ya compró (para restaurar en un teléfono nuevo). */
export async function playPurchaseTokens(service) {
  return (await service.listPurchases()).map((p) => p.purchaseToken).filter(Boolean);
}
