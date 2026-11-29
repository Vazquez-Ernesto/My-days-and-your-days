import { useEffect, useRef } from 'react';

/**
 * <dialog> modal nativo (guía `dialog`): lo abre con showModal(), avisa al cerrarse
 * (botón Cerrar, Escape o gesto de volver) y lo cierra si se toca afuera
 * (closedby="any" todavía no anda en Safari, así que lo hacemos a mano).
 */
export function useModalDialog(onClose) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d.open) d.showModal();
    const outside = (e) => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close();
    };
    d.addEventListener('close', onClose);
    d.addEventListener('click', outside);
    return () => {
      d.removeEventListener('close', onClose);
      d.removeEventListener('click', outside);
    };
  }, [onClose]);
  return ref;
}
