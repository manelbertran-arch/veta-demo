// La veta dibujada. Continua: lo ha hecho Veta. Punteada: lo está vigilando.
import { html, useState, useRef, useLayoutEffect, useMemo } from '../vendor/preact-htm.js';
import { veta, vetaDePie } from '../nucleo/trazo.js';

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

let serie = 0;
/** El oro: siete paradas para que parezca metal y no un degradado. */
export const Oro = ({ id, x2 = 0, y2 = 0 }) => html`<linearGradient id=${id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2=${x2} y2=${y2}>
  ${[0, 0.16, 0.34, 0.5, 0.7, 0.86, 1].map((o, i) => html`<stop offset=${o} class=${`oro-${i}`} />`)}</linearGradient>`;

export const Mineral = ({ v, relleno, brillo = true, sombra = true }) => html`
  ${brillo && html`<path class="veta-halo" d=${v.cuerpo} />`}
  ${sombra && html`<path class="veta-sombra" d=${v.cuerpo} transform="translate(0 2)" />`}
  <path d=${v.hilos} fill=${relleno} opacity=".85" />
  <path d=${v.cuerpo} fill=${relleno} />
  <path class="veta-canto" d=${v.canto} />
  <path class="veta-luz" d=${v.luz} />
  <path d=${v.motas} fill=${relleno} opacity=".8" />`;

/** La grieta de la piedra: cruza de lado a lado, entre lo que dijo el cliente y lo que Veta ha escrito. */
export function Grieta({ semilla, grosor = 6.5, alto = 66 }) {
  const [ref, { ancho }] = usaMedida();
  const id = useMemo(() => `oro${(serie += 1)}`, []);
  const v = useMemo(
    () => ancho && veta({ semilla, largo: ancho + 36, grosor, vuelo: Math.min(17, alto / 4), paso: 34 + ancho / 60, desde: 11, hasta: -9, ramas: 0.6, punta: 0.8, cola: 0.8 }),
    [semilla, ancho, grosor, alto],
  );
  return html`<div class="grieta" ref=${ref} style=${{ height: `${alto}px` }} aria-hidden="true">
    ${v && html`<svg width=${ancho} height=${alto} key=${semilla}><defs><${Oro} id=${id} x2=${ancho} y2="18" /></defs>
      <g transform=${`translate(-18 ${alto / 2})`}><${Mineral} v=${v} relleno=${`url(#${id})`} /></g></svg>`}
  </div>`;
}

/** La veta que baja por detrás de las caras: une los asuntos del día. */
export function Hilo({ semilla, modo = 'llena', grosor = 2.6, eje = 23 }) {
  const [ref, { alto }] = usaMedida();
  const id = useMemo(() => `oro${(serie += 1)}`, []);
  const v = useMemo(
    () => alto > 30 && vetaDePie({ semilla, alto, grosor, vuelo: modo === 'llena' ? 6 : 4, paso: 30, ramas: modo === 'llena' ? 0.22 : 0, punta: 0.8, cola: modo === 'llena' ? 0.5 : 0.8 }),
    [semilla, alto, grosor, modo],
  );
  return html`<div class=${`hilo hilo-${modo}`} ref=${ref} aria-hidden="true">
    ${v && html`<svg width=${eje * 2} height=${alto}><defs><${Oro} id=${id} x2="8" y2=${alto} /></defs><g transform=${`translate(${eje} 0)`}>
      ${modo === 'llena' ? html`<${Mineral} v=${v} relleno=${`url(#${id})`} brillo=${false} sombra=${false} />` : html`<path class="veta-puntos" d=${v.linea} />`}
    </g></svg>`}
  </div>`;
}
