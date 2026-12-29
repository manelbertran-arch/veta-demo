// Una operación: su camino se toca. Nada la mueve solo: ella dice a qué paso pasa y qué día fue.
import { html, useState } from '../vendor/preact-htm.js';
import { t, claveEn } from '../nucleo/texto.js';
import { pide, gesto, repinta } from '../nucleo/datos.js';
import { abreHoja, cierraHoja, ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Boton } from './comunes.js';
import { Foto, TRAMOS } from './pisos.js';
import { Tira } from './elige.js';

// Lo movido se ve movido mientras se puede deshacer. En cuanto el servidor la da con otra versión, manda la suya.
const movidas = new Map();
export const alDia = (o) => (o && movidas.get(o.id)?.version === o.version ? { ...o, ...movidas.get(o.id) } : o);

const mueve = (o, a, dia, sigue) => gesto({
  texto: t('mueve.hecho', { paso: t(`camino.${a}`) }),
  manda: () => pide('POST', `operaciones/${encodeURIComponent(o.id)}/paso`, { de: o.paso, a, dia, sigue, version: o.version }).catch((e) => {
    if (e.codigo === 'conflicto' && !e.motivo) e.motivo = 'operacion_cambiada';
    throw e;
  }),
  alHacer: () => { movidas.set(o.id, { version: o.version, paso: a, sigue }); repinta(); },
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
const abreMueve = (o, a) => {
  if (a !== o.paso) abreHoja({ titulo: t(a > o.paso ? 'mueve.pasa' : 'mueve.vuelve', { paso: t(`camino.${a}`) }), nota: [o.nombre, o.piso.nombre].filter(Boolean).join(' · '), clase: 'hoja-visita', cuerpo: html`<${Mueve} o=${o} a=${a} />` });
};

const va = (donde, id) => { cierraHoja(); ve(donde, id); };
/** Desde Operaciones: quién es, qué piso y su camino para moverla. */
export const abreOperacion = (o) => abreHoja({
  titulo: t(o.tipo === 'venta' ? 'operaciones.una_venta' : 'operaciones.una_compra'), clase: 'hoja-visita',
  cuerpo: html`<div class="visita-hoja"><button type="button" class="visita-de" onClick=${() => va('cliente', o.cliente)}><${Avatar} nombre=${o.nombre} tam="56" /><span><strong>${o.nombre || t('sin_nombre')}</strong>${o.sigue && html`<em>${o.sigue}</em>`}</span><${Icono} de="sigue" tam="18" /></button>
    <button type="button" class="visita-de" onClick=${() => va('piso', o.piso.id)}><${Foto} de=${o.piso.foto} pronto /><span><strong>${o.piso.nombre}</strong>${o.piso.zona && !o.piso.nombre.includes(o.piso.zona) && html`<em>${o.piso.zona}</em>`}</span><${Icono} de="sigue" tam="18" /></button>
    <h3>${t('mueve.toca')}</h3><${CaminoToca} o=${o} /></div>`,
});
