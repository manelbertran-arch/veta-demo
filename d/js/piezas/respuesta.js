// Lo que contesta Veta a una pregunta: un titular y las frases donde lo ha leído. Sin frase, no hay respuesta.
import { html } from '../vendor/preact-htm.js';
import { t, tn } from '../nucleo/texto.js';
import { ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Cita } from './comunes.js';

// `anonimo`: la frase y su fecha, sin decir de quién es ni abrir su chat.
export const Casos = ({ casos, accion, anonimo }) => html`<ul class="casos">${casos.map((c, i) => html`<li key=${i}>
  ${!anonimo && (c.cliente || c.nombre) && html`<button type="button" class="caso-quien" disabled=${!c.cliente} onClick=${() => ve('cliente', c.cliente)}><${Avatar} nombre=${c.nombre} tam="34" /><strong>${c.nombre || t('sin_nombre')}</strong>${c.cliente && html`<${Icono} de="sigue" tam="16" />`}</button>`}
  ${c.texto && html`<p>${c.texto}</p>`}<${Cita} cita=${c.cita} sinIr=${anonimo} />${c.cita === null && html`<p class="nota-pie izquierda">${t('respuesta.sin_frase')}</p>`}${accion?.(c)}</li>`)}</ul>`;

/** Lo que queda fuera de los casos de una prueba, en una frase cada cosa: nunca un hueco. */
export const FaltanCasos = ({ de }) => [['ocultos', de.ocultos], ['sin_mirar', de.sin_poder_mirar]].filter(([, n]) => n > 0).map(([k, n]) => html`<p class="nota-pie izquierda" key=${k}>${tn(`casos.${k}`, n)}</p>`);

export const Respuesta = ({ datos }) => html`<section class="respuesta"><h2>${datos.titular}</h2><${Casos} casos=${datos.respuestas} />${datos.nota && html`<p class="nota-pie">${datos.nota}</p>`}</section>`;
