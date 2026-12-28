// Lo que se mira en vez de leerse: la foto del piso, las caras y el camino hasta la firma.
import { html } from '../vendor/preact-htm.js';
import { t, dia, hora } from '../nucleo/texto.js';
import { demostracion } from '../nucleo/datos.js';
import { puede, RAIZ } from '../nucleo/version.js';
import { ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar } from './comunes.js';

export const TRAMOS = [1, 2, 3, 4, 5];
/** El piso del que se habla con ese cliente, si se sabe. */
export const pisoDe = (cliente) => (puede('pisos') && cliente && demostracion()?.pisoDe?.(cliente)) || null;

/** Una foto con lo que se escriba encima. Sin foto, el hueco lo dice con una casa. */
export const Foto = ({ de, clase = '', pronto, children }) => html`<span class=${`foto ${clase}${de ? '' : ' foto-sin'}`}>
  ${de ? html`<img src=${`${RAIZ}assets/pisos/${de}.webp`} alt="" loading=${pronto ? 'eager' : 'lazy'} width="720" height="480" />` : html`<${Icono} de="casa" tam="38" />`}${children}</span>`;

export const Caras = ({ de, tam = 34 }) => html`<span class="caras">${de.slice(0, 3).map((x) => html`<${Avatar} key=${x.cliente} nombre=${x.nombre} tam=${tam} />`)}
  ${de.length > 3 && html`<b>+${de.length - 3}</b>`}</span>`;

/** Los cinco pasos, dibujados: los hechos llenos, el de ahora con su nombre y los que faltan vacíos. */
export const Pasos = ({ paso, nombres }) => html`<span class=${`pasos${nombres ? ' pasos-nombres' : ''}`} role="img" aria-label=${t('camino.va', { paso: t(`camino.${paso}`), n: paso })}>
  ${TRAMOS.map((n) => html`<i key=${n} class=${n < paso ? 'hecho' : n === paso ? 'ahora' : ''}>${nombres && html`<em>${t(`camino.${n}`)}</em>`}</i>`)}</span>`;

const alta = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const cuando = (iso) => `${alta(dia(iso))}, ${hora(iso)}`;
export const chapaDe = (p) => (p.visita ? cuando(p.visita) : p.estado === 'sin_fotos' ? t('piso.sin_fotos') : p.estado);
/** Lo que nadie ha escrito no se pinta, ni deja su punto suelto. */
const junto = (...xs) => xs.filter(Boolean).join(' · ');

/** Un piso del mosaico: la foto lo dice casi todo. */
export const PisoFoto = ({ p, clase = '', pronto }) => html`<button type="button" class=${`piso ${clase}`} onClick=${() => ve('piso', p.id)}>
  <${Foto} de=${p.foto} pronto=${pronto}><span class="foto-pie"><span><strong>${p.nombre}</strong>${p.zona && !p.nombre.includes(p.zona) && html`<em>${p.zona}</em>`}</span>
    ${!!p.interesa.length && html`<${Caras} de=${p.interesa} />`}</span><//>
  ${chapaDe(p) && html`<span class=${`chapa${p.visita ? ' chapa-visita' : ''}`}>${p.visita && html`<${Icono} de="calendario" tam="15" />`}${chapaDe(p)}</span>`}</button>`;

/** Una visita: la hora en grande sobre el sitio donde es. */
export const VisitaFoto = ({ v, clase = '', a = 'cliente' }) => html`<button type="button" class=${`visita-foto ${clase}`} onClick=${() => (a === 'agenda' ? ve('visitas') : ve(a, v.cliente))}>
  <${Foto} de=${v.piso.foto}><span class="foto-pie">
    <span>${v.fecha ? html`<b class="visita-hora">${hora(v.fecha)}</b>` : html`<b class="visita-hora visita-sin">${t('visitas.sin_dia')}</b>`}<strong>${v.piso.nombre}</strong><em>${junto(v.nombre, v.con)}</em></span>
    <${Avatar} nombre=${v.nombre} tam="54" /></span><//>
  ${v.fecha && html`<span class="chapa chapa-visita"><${Icono} de="calendario" tam="15" />${alta(dia(v.fecha))}</span>`}</button>`;

/** Una operación en su estante: la foto, quién es y lo único que falta. */
export const OperacionFoto = ({ o, clase = '' }) => html`<button type="button" class=${`operacion ${clase}`} onClick=${() => ve('cliente', o.cliente)}>
  <${Foto} de=${o.piso.foto}><span class="foto-pie"><${Avatar} nombre=${o.nombre} tam="44" /></span><//>
  <span class="chapa">${t(o.tipo === 'venta' ? 'operaciones.vende' : 'operaciones.compra')}</span>
  <span class="operacion-pie"><strong>${o.nombre}</strong>${o.sigue && html`<em>${o.sigue}</em>`}</span></button>`;

/** La que está más cerca de la firma, con su camino entero. */
export const CercaDeFirma = ({ o, a = 'operaciones' }) => html`<button type="button" class="firma" onClick=${() => (a === 'operaciones' ? ve('operaciones') : ve('cliente', o.cliente))}>
  <${Foto} de=${o.piso.foto}><span class="foto-pie"><span><strong>${o.piso.nombre}</strong><em>${junto(o.nombre, o.sigue)}</em></span><${Avatar} nombre=${o.nombre} tam="48" /></span><//>
  <${Pasos} paso=${o.paso} nombres /></button>`;

/** Cuántas van por cada paso, de un vistazo: la altura es la cantidad. */
export function Camino({ cuentas }) {
  const mas = Math.max(...cuentas, 1);
  return html`<span class="camino">${cuentas.map((n, i) => html`<span key=${i} class=${`camino-paso${n ? '' : ' nada'}`}><span class="camino-tubo"><i style=${{ height: `${n ? 16 + (84 * n) / mas : 0}%` }} /></span><b>${n}</b><em>${t(`camino.${i + 1}`)}</em></span>`)}</span>`;
}
