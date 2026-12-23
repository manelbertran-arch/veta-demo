// Lo que todavía no hace, en el sitio donde irá: una veta de puntos y su frase. Se toca y lleva a su línea en «Lo que todavía no hago».
// En cuanto la capacidad funciona, la marca desaparece sola.
import { html, useState, useMemo } from '../vendor/preact-htm.js';
import { t, tn } from '../nucleo/texto.js';
import { puede } from '../nucleo/version.js';
import { CAPACIDADES, capacidad } from '../nucleo/capacidades.js';
import { estado, cierraHoja, ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { veta } from '../nucleo/trazo.js';
import { Hilo, Mineral, Oro, usaMedida } from './veta.js';

const POS = { es: 0, ca: 1, en: 2 };
/** Lo que dice la lista de capacidades, en el idioma de la persona. */
export const dice = (trio) => trio?.[POS[estado.idioma]] ?? null;
const lleva = (id) => { if (estado.hoja) cierraHoja(); ve('falta', id); };

/** Unas cuantas cosas por venir. Con más de dos se ve la primera y el resto se abre. */
export function Vendra({ ids, titulo, clase = '' }) {
  const [todas, pon] = useState(false);
  const faltan = ids.filter((id) => !puede(id));
  if (!faltan.length) return null;
  const ve2 = faltan.length <= 2 || todas ? faltan : faltan.slice(0, 1);
  return html`<aside class=${`vendra ${clase}`} aria-label=${titulo ? `${titulo}. ${t('vendra.rotulo')}` : t('vendra.rotulo')}><${Hilo} semilla=${ids[0]} modo="punteada" eje=${clase.includes('hondo') ? 23 : 10} />
    ${titulo && html`<h2>${titulo}</h2>`}<small>${t('vendra.rotulo')}</small>
    <ul>${ve2.map((id) => html`<li key=${id}><button type="button" data-falta=${id} onClick=${() => lleva(id)}><span>${dice(capacidad(id).que)}</span><${Icono} de="sigue" tam="16" /></button></li>`)}</ul>
    ${ve2.length < faltan.length && html`<button type="button" class="enlace" aria-expanded="false" onClick=${() => pon(true)}>${tn('vendra.mas', faltan.length - 1)}<${Icono} de="baja" tam="16" /></button>`}</aside>`;
}

/** Una sola cosa, dentro de otra pieza: tres puntos de oro y lo que irá ahí. */
export const VendraAqui = ({ id }) => (puede(id) ? null : html`<button type="button" class="vendra-aqui" data-falta=${id} onClick=${() => lleva(id)}>
  <svg width="30" height="12" viewBox="0 0 30 12" aria-hidden="true"><path class="veta-puntos" d="M2,7L9,3.500L15.500,8L22,4L28,7" /></svg><span>${t(`vendra.${id}`)}</span></button>`);

/** Una veta que empieza llena y sigue en puntos: lo que hay y lo que vendrá, en su proporción. */
export function VetaPorVenir({ semilla, parte, grosor = 6, alto = 60, clase = '' }) {
  const [ref, { ancho }] = usaMedida();
  const id = useMemo(() => `vv${Math.random().toString(36).slice(2)}`, []);
  const corte = Math.round(ancho * parte);
  const llena = useMemo(() => corte > 12 && veta({ semilla, largo: corte, grosor, vuelo: Math.min(12, alto / 5), paso: 24, ramas: alto > 40 ? 0.5 : 0.15, punta: 0.9, cola: parte < 1 ? 0.25 : 0.8 }), [semilla, corte, grosor, alto]);
  const puntos = useMemo(() => {
    if (!ancho || ancho - corte < 12) return null;
    const fin = llena ? llena.eje[llena.eje.length - 1][1] : 0;
    return veta({ semilla: `${semilla}p`, largo: ancho - corte - 10, grosor: 1, vuelo: Math.min(8, alto / 7), paso: 26, desde: fin, ramas: 0 }).linea;
  }, [semilla, ancho, corte, alto]);
  return html`<div class=${`por-venir ${clase}`} ref=${ref} style=${{ height: `${alto}px` }} aria-hidden="true">${!!ancho && html`<svg width=${ancho} height=${alto}><defs><${Oro} id=${id} x2=${Math.max(corte, 40)} y2="14" /></defs>
    <g transform=${`translate(0 ${alto / 2})`}>${llena && html`<${Mineral} v=${llena} relleno=${`url(#${id})`} brillo=${alto > 40} sombra=${alto > 40} />`}
    ${puntos && html`<path class="veta-puntos" d=${puntos} transform=${`translate(${corte + 8} 0)`} />`}</g></svg>`}</div>`;
}

/** Cuánto hace y cuánto le falta, contando lo que de verdad se puede usar en esta versión. */
export const cuentas = (zona) => {
  const suyas = CAPACIDADES.filter((x) => !zona || x.zona === zona);
  const hechas = suyas.filter((x) => puede(x.id));
  return { hechas, faltan: suyas.filter((x) => !puede(x.id)), parte: hechas.length / suyas.length };
};
