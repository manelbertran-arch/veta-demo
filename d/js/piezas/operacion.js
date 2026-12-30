// Una operación: su camino se toca. Nada la mueve solo: ella dice a qué paso pasa y qué día fue.
import { html, useState } from '../vendor/preact-htm.js';
import { t, claveEn, elDia } from '../nucleo/texto.js';
import { pide, gesto, repinta, usaDatos } from '../nucleo/datos.js';
import { abreHoja, cierraHoja, ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Boton } from './comunes.js';
import { Foto, TRAMOS } from './pisos.js';
import { Tira } from './elige.js';

// Lo movido se ve movido mientras se puede deshacer. En cuanto el servidor la da con otra versión, manda la suya.
const movidas = new Map();
export const alDia = (o) => {
  const m = o && movidas.get(o.id);
  if (!m || m.version !== o.version) return o;
  return m.cierre ? null : { ...o, ...m };
};
const ruta = (o, que) => `operaciones/${encodeURIComponent(o.id)}/${que}`;

const mueve = (o, a, dia, sigue) => gesto({
  texto: t('mueve.hecho', { paso: t(`camino.${a}`) }),
  manda: () => pide('POST', ruta(o, 'paso'), { de: o.paso, a, dia, sigue, version: o.version }),
  alHacer: () => { movidas.set(o.id, { version: o.version, paso: a, sigue }); repinta(); },
  alDeshacer: () => { movidas.delete(o.id); repinta(); },
});

const cierra = (o, cierre, dia) => gesto({
  texto: t(`cierra.hecho.${cierre}`),
  manda: () => pide('POST', ruta(o, 'cerrar'), { cierre, dia, version: o.version }),
  alHacer: () => { movidas.set(o.id, { version: o.version, cierre }); repinta(); },
  alDeshacer: () => { movidas.delete(o.id); repinta(); },
});

/** Los cinco pasos, para tocar: el que viene va marcado; a los de antes también se puede volver. */
export const CaminoToca = ({ o, alTocar }) => html`<div class="camino-toca-paso" role="group" aria-label=${t('camino.va', { paso: t(`camino.${o.paso}`), n: o.paso })}>${TRAMOS.map((n) => html`<button type="button" key=${n} class=${n < o.paso ? 'hecho' : n === o.paso ? 'ahora' : n === o.paso + 1 ? 'sigue' : ''} aria-current=${n === o.paso ? 'step' : null} onClick=${() => (alTocar || ((x) => abreMueve(o, x)))(n)}><i>${n < o.paso ? html`<${Icono} de="hecho" tam="18" grueso="2.4" />` : n === o.paso + 1 ? html`<${Icono} de="sigue" tam="18" grueso="2.4" />` : n}</i><em>${t(`camino.${n}`)}</em></button>`)}</div>`;

const FALTA = { 1: ['valorar', 'fotos'], 2: ['dia', 'volver'], 3: ['respuesta', 'nota'], 4: ['banco', 'cedula'], 5: ['notario', 'tasacion'] };
function Mueve({ o, a }) {
  const [n, ponN] = useState(0);
  const [sigue, ponSigue] = useState('');
  const sugiere = FALTA[a].map((x) => t(`falta_para.${x}`));
  return html`<div class="mueve"><h3>${t('mueve.dia')}</h3><${Tira} desde=${-13} dias=${14} elegido=${n} suelta=${false} alElegir=${ponN} />
    <h3>${t('mueve.falta')}</h3><div class="mueve-falta">${sugiere.map((x) => html`<button type="button" key=${x} aria-pressed=${sigue === x} onClick=${() => ponSigue(sigue === x ? '' : x)}>${x}</button>`)}</div>
    <label><span class="solo-lector">${t('mueve.falta')}</span><input type="text" maxlength="120" autocomplete="off" placeholder=${t('mueve.otra')} value=${sugiere.includes(sigue) ? '' : sigue} onInput=${(e) => ponSigue(e.target.value)} /></label>
    <${Boton} tipo="principal" ancho onClick=${() => { cierraHoja(); mueve(o, a, claveEn(n), sigue.trim() || null); }}>${t(a > o.paso ? 'mueve.pasa' : 'mueve.vuelve', { paso: t(`camino.${a}`) })}<//></div>`;
}
// Tocar el paso donde está abre la operación entera: ahí se cierra.
const abreMueve = (o, a) => {
  if (a === o.paso) abreOperacion(o);
  else abreHoja({ titulo: t(a > o.paso ? 'mueve.pasa' : 'mueve.vuelve', { paso: t(`camino.${a}`) }), nota: [o.nombre, o.piso.nombre].filter(Boolean).join(' · '), clase: 'hoja-visita', cuerpo: html`<${Mueve} o=${o} a=${a} />` });
};

function Cierra({ o, cierre }) {
  const [n, ponN] = useState(0);
  return html`<div class="mueve"><h3>${t('mueve.dia')}</h3><${Tira} desde=${-13} dias=${14} elegido=${n} suelta=${false} alElegir=${ponN} />
    <p class="cierra-nota">${t('cierra.se_queda')}</p>
    <${Boton} tipo="principal" ancho onClick=${() => { cierraHoja(); cierra(o, cierre, claveEn(n)); }}>${t(`cierra.si.${cierre}`)}<//></div>`;
}
const abreCierra = (o, cierre) => abreHoja({ titulo: t(`cierra.${cierre}`), nota: [o.nombre, o.piso.nombre].filter(Boolean).join(' · '), clase: 'hoja-visita', cuerpo: html`<${Cierra} o=${o} cierre=${cierre} />` });

/** Si ya hubo una visita y sigue en el primer paso, se pregunta. Quien la mueve es ella. */
function Propone({ o }) {
  const { datos } = usaDatos(ruta(o, 'propuesta'));
  return !!datos && html`<button type="button" class="operacion-propone" onClick=${() => abreMueve(o, datos.a)}><span>${t('propone.visita', { dia: elDia(datos.fecha) })}<strong>${t('mueve.pasa', { paso: t(`camino.${datos.a}`) })}</strong></span><${Icono} de="sigue" tam="18" /></button>`;
}

const va = (donde, id) => { cierraHoja(); ve(donde, id); };
/** Desde Operaciones: quién es, qué piso y su camino para moverla. */
export function abreOperacion(o) { abreHoja({
  titulo: t(o.tipo === 'venta' ? 'operaciones.una_venta' : 'operaciones.una_compra'), clase: 'hoja-visita',
  cuerpo: html`<div class="visita-hoja"><button type="button" class="visita-de" onClick=${() => va('cliente', o.cliente)}><${Avatar} nombre=${o.nombre} tam="56" /><span><strong>${o.nombre || t('sin_nombre')}</strong>${o.sigue && html`<em>${o.sigue}</em>`}</span><${Icono} de="sigue" tam="18" /></button>
    <button type="button" class="visita-de" onClick=${() => va('piso', o.piso.id)}><${Foto} de=${o.piso.foto} pronto /><span><strong>${o.piso.nombre}</strong>${o.piso.zona && !o.piso.nombre.includes(o.piso.zona) && html`<em>${o.piso.zona}</em>`}</span><${Icono} de="sigue" tam="18" /></button>
    ${o.paso === 1 && html`<${Propone} o=${o} />`}
    <h3>${t('mueve.toca')}</h3><${CaminoToca} o=${o} alTocar=${(n) => n !== o.paso && abreMueve(o, n)} />
    ${o.paso === 5 && html`<${Boton} tipo="principal" icono="llave" ancho onClick=${() => abreCierra(o, 'firmada')}>${t('cierra.firmada')}<//>`}
    <button type="button" class="enlace alta-aparte" onClick=${() => abreCierra(o, 'caida')}>${t('cierra.caida')}</button></div>`,
}); }
