// Lo que todavía no hace, en el sitio donde irá: una veta de puntos y su frase. Se toca y lleva a su línea en «Lo que todavía no hago».
// En cuanto la capacidad funciona, la marca desaparece sola.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn } from '../nucleo/texto.js';
import { puede } from '../nucleo/version.js';
import { CAPACIDADES, capacidad } from '../nucleo/capacidades.js';
import { estado, cierraHoja, ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Hilo } from './veta.js';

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
  return html`<aside class=${`vendra ${clase}`} aria-label=${titulo ? `${titulo}. ${t('vendra.rotulo')}` : t('vendra.rotulo')}><${Hilo} modo="punteada" eje=${clase.includes('hondo') ? 23 : 10} />
    ${titulo && html`<h2>${titulo}</h2>`}<small>${t('vendra.rotulo')}</small>
    <ul>${ve2.map((id) => html`<li key=${id}><button type="button" data-falta=${id} onClick=${() => lleva(id)}><span>${dice(capacidad(id).que)}</span><${Icono} de="sigue" tam="16" /></button></li>`)}</ul>
    ${ve2.length < faltan.length && html`<button type="button" class="enlace" aria-expanded="false" onClick=${() => pon(true)}>${tn('vendra.mas', faltan.length - 1)}<${Icono} de="baja" tam="16" /></button>`}</aside>`;
}

/** Una sola cosa, dentro de otra pieza: tres puntos de oro y lo que irá ahí. */
export const VendraAqui = ({ id }) => (puede(id) ? null : html`<button type="button" class="vendra-aqui" data-falta=${id} onClick=${() => lleva(id)}>
  <svg width="26" height="6" viewBox="0 0 26 6" aria-hidden="true"><path class="veta-puntos" d="M3,3H24" /></svg><span>${t(`vendra.${id}`)}</span></button>`);

/** Una línea llena que sigue en puntos: lo que hay y lo que vendrá, en su proporción. */
export const VetaPorVenir = ({ parte, clase = '' }) => html`<div class=${`por-venir ${clase}`} aria-hidden="true">${parte > 0 && html`<i style=${{ flexGrow: parte }} />`}${parte < 1 && html`<u style=${{ flexGrow: 1 - parte }} />`}</div>`;

/** Cuánto hace y cuánto le falta, contando lo que de verdad se puede usar en esta versión. */
export const cuentas = (zona) => {
  const suyas = CAPACIDADES.filter((x) => !zona || x.zona === zona);
  const hechas = suyas.filter((x) => puede(x.id));
  return { hechas, faltan: suyas.filter((x) => !puede(x.id)), parte: hechas.length / suyas.length };
};
