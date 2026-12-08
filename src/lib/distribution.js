// ¿Desde dónde se abrió la app? 'play' (la app de Google Play, una TWA) o 'web'.
// Importa por los cobros: dentro de una app de Google Play, las suscripciones digitales se tienen que cobrar
// con el sistema de Google; por eso ahí NO ofrecemos Mercado Pago (la web sigue igual).
//
// Se guarda en sessionStorage y no en localStorage: en Android la TWA comparte los datos del sitio con Chrome,
// y si quedara guardado para siempre, la web en Chrome también dejaría de ofrecer la compra.

const KEY = 'mydays:origen';

export function detectDistribution({ search = window.location.search, referrer = document.referrer, storage = sessionStorage } = {}) {
  const fromPlay = new URLSearchParams(search).get('origen') === 'play' || referrer.startsWith('android-app://');
  try {
    if (fromPlay) storage.setItem(KEY, 'play');
    return storage.getItem(KEY) === 'play' ? 'play' : 'web';
  } catch {
    return fromPlay ? 'play' : 'web'; // sin almacenamiento (modo privado estricto): solo lo que dice esta carga
  }
}

export const isPlayBuild = () => detectDistribution() === 'play';
