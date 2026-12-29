// De quién es un piso y a quién le interesa. Se proponen caras con la frase en que lo dicen; unir lo hace ella.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn } from '../nucleo/texto.js';
import { usaDatos, pide, anade, quita, quedan } from '../nucleo/datos.js';
import { abreHoja, cierraHoja, ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Boton, Cargando, Cita, Grupo, Tropiezo, primero } from './comunes.js';
import { EligeCara } from './elige.js';
import { noHaPodido } from './visita.js';

const ruta = (p) => `pisos/${encodeURIComponent(p.id)}/uniones`;
export const suNombre = (c) => primero(c.nombre) || t('sin_nombre');
const une = (p, papel, c, mensaje) => anade({
  texto: t(papel === 'vende' ? 'une.es_de' : 'une.le_interesa', { quien: suNombre(c) }),
  manda: () => pide('POST', ruta(p), { cliente: c.cliente, mensaje, papel }),
  deshace: (u) => pide('DELETE', `${ruta(p)}/${encodeURIComponent(u.union)}`),
}).catch(noHaPodido);
const separa = (p, u) => quita({ id: u.union, texto: t('une.separado', { quien: suNombre(u) }), manda: () => pide('DELETE', `${ruta(p)}/${encodeURIComponent(u.union)}`) });

/** Lo que ha escrito esa persona, para tocar la frase en que lo dice. Con `elegida`, se ve cuál está puesta. */
export function Frases({ c, elegida, alElegir }) {
  const chat = usaDatos(`clientes/${encodeURIComponent(c.cliente)}`).datos?.chats?.[0] || c.cliente;
  const x = usaDatos(`chats/${encodeURIComponent(chat)}/mensajes?limite=100`);
  if (!x.datos) return x.cargando ? html`<${Cargando} filas="2" />` : html`<${Tropiezo} ...${x} />`;
  const frases = x.datos.mensajes.filter((m) => m.de === 'contacto' && m.texto).reverse();
  return frases.length ? frases.map((m) => html`<button type="button" class="une-frase" key=${m.id} aria-pressed=${elegida === undefined ? null : m.id === elegida} onClick=${() => alElegir(m.id)}><${Cita} sinIr cita=${{ texto: m.texto, fecha: m.fecha, de: 'contacto' }} /></button>`) : html`<p class="elige-nada">${t('une.sin_frases', { quien: suNombre(c) })}</p>`;
}

/** A quien no se propone también se le une, pero con una frase suya: sin ella no hay de dónde sacarlo. */
function Otra({ p, papel }) {
  const [c, pon] = useState(null);
  const ya = papel === 'vende' ? [] : [p.de?.cliente, ...p.interesa.map((y) => y.cliente)].filter(Boolean);
  if (!c) return html`<${EligeCara} quita=${ya} alElegir=${pon} />`;
  return html`<div class="une-frases"><p class="hoja-nota">${t('une.cual', { quien: suNombre(c) })}</p>
    <${Frases} c=${c} alElegir=${(m) => { cierraHoja(); une(p, papel, c, m); }} />
    <${Boton} tipo="suave" ancho onClick=${() => pon(null)}>${t('une.otra')}<//></div>`;
}
const abreOtra = (p, papel) => abreHoja({ titulo: t(papel === 'vende' ? 'une.de_quien' : 'une.a_quien'), clase: 'hoja-visita', cuerpo: html`<${Otra} p=${p} papel=${papel} />` });

/** Una cara que podría ser, con lo que escribió: tocarla la une. */
const Propuesta = ({ c, alTocar, espera }) => html`<li><button type="button" class="une-propuesta" disabled=${espera} onClick=${alTocar}><${Avatar} nombre=${c.nombre} tam="60" /><span class="une-dice"><strong>${c.nombre || t('sin_nombre')}</strong><${Cita} cita=${c.cita} sinIr /></span><i class="redondo"><${Icono} de="anade" tam="22" grueso="2.2" /></i></button></li>`;
const Unida = ({ p, c, frase }) => html`<li class=${`une-ya${frase && c.cita ? '' : ' une-sola'}`}><button type="button" class="une-cara" aria-label=${c.nombre || t('sin_nombre')} onClick=${() => ve('cliente', c.cliente)}><${Avatar} nombre=${c.nombre} tam="60" /></button>
  <div class="une-dice"><strong>${c.nombre || t('sin_nombre')}</strong>${frase && c.cita && html`<${Cita} cita=${c.cita} />`}</div>
  ${c.union && html`<button type="button" class="redondo une-separa" aria-label=${t('une.separar', { quien: suNombre(c) })} onClick=${() => separa(p, c)}><${Icono} de="cierra" tam="18" /></button>`}</li>`;

export function Gente({ p }) {
  const [espera, ponEspera] = useState(false);
  const propuestas = usaDatos(`pisos/${encodeURIComponent(p.id)}/propuestas`).datos || [];
  const [de] = quedan(p.de ? [p.de] : [], (x) => x.union);
  const interesa = quedan(p.interesa, (x) => x.union);
  // Una pregunta cada vez: mientras no se sabe de quién es, las caras se proponen ahí.
  const papel = de ? 'pregunta' : 'vende';
  const caras = propuestas.map((c) => html`<${Propuesta} key=${c.cliente} c=${c} espera=${espera} alTocar=${async () => { ponEspera(true); await une(p, papel, c, c.cita.mensaje); ponEspera(false); }} />`);
  const otra = (cual) => html`<button type="button" class="redondo une-otra" aria-label=${t(cual === 'vende' ? 'une.de_quien' : 'une.a_quien')} onClick=${() => abreOtra(p, cual)}><${Icono} de=${caras.length && cual === papel ? 'busca' : 'anade'} tam="22" /></button>`;
  return html`<${Grupo} titulo=${t(de ? 'piso.de' : 'une.de_quien')} accion=${!de && otra('vende')} clase="une"><ul>${de ? html`<${Unida} p=${p} c=${de} />` : caras}</ul>
      ${!de && !caras.length && html`<p class="une-nadie">${t('une.nadie')}</p>`}<//>
    <${Grupo} titulo=${t(interesa.length ? 'piso.interesa' : 'une.a_quien')} accion=${otra('pregunta')} clase="une"><ul>${interesa.map((c) => html`<${Unida} key=${c.cliente} p=${p} c=${c} frase />`)}${de && caras}</ul>
      ${p.uniones_sin_frase > 0 && html`<p class="une-nadie">${tn('une.sin_mensaje', p.uniones_sin_frase)}</p>`}<//>`;
}
