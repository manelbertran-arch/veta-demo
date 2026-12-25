// La veta dibujada: un hilo de oro, fino. Continuo: lo ha hecho Veta. En puntos: lo está vigilando.
import { html, useState, useRef, useLayoutEffect, useMemo } from '../vendor/preact-htm.js';
import { hebra } from '../nucleo/trazo.js';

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

/** El hilo que cruza la tarjeta, entre lo que dijo el cliente y lo que Veta ha escrito. */
export function Grieta({ semilla, alto = 36 }) {
  const [ref, { ancho }] = usaMedida();
  const d = useMemo(() => ancho > 0 && hebra({ semilla, largo: ancho }), [semilla, ancho]);
  return html`<div class="grieta" ref=${ref} style=${{ height: `${alto}px` }} aria-hidden="true">
    ${d && html`<svg width=${ancho} height=${alto} key=${semilla}><path class="veta-hebra" d=${d} transform=${`translate(0 ${alto / 2})`} /></svg>`}
  </div>`;
}

/** El hilo que baja por detrás de las caras y une los asuntos. `eje`: a qué distancia del borde pasa. */
export const Hilo = ({ modo = 'llena', eje = 23 }) => html`<div class=${`hilo hilo-${modo}`} style=${{ left: `${eje}px` }} aria-hidden="true" />`;
