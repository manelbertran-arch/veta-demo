// Lo que mide de verdad un hueco de la pantalla.
import { useState, useRef, useLayoutEffect } from '../vendor/preact-htm.js';

/** Ancho y alto reales de un elemento, y su aviso cuando cambian. */
export function usaMedida() {
  const ref = useRef(null);
  const [m, pon] = useState({ ancho: 0, alto: 0 });
  useLayoutEffect(() => {
    if (!ref.current) return undefined;
    const mide = () => ref.current && pon({ ancho: Math.round(ref.current.clientWidth), alto: Math.round(ref.current.clientHeight) });
    mide();
    const ojo = new ResizeObserver(mide);
    ojo.observe(ref.current);
    return () => ojo.disconnect();
  }, []);
  return [ref, m];
}
