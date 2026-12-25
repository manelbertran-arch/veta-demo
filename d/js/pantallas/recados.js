// Lo que me pediste recordar: lo de hoy, y lo atrasado, va lo primero; lo de otro día, abajo.
import { html, useState } from '../vendor/preact-htm.js';
import { t, elDia, mayus } from '../nucleo/texto.js';
import { usaDatos, pide, gesto } from '../nucleo/datos.js';
import { puede } from '../nucleo/version.js';
import { ve } from '../nucleo/estado.js';

/** Un día suelto (`AAAA-MM-DD`) a mediodía, para que ningún huso lo pase al de al lado. */
export const alDia = (d) => `${d}T12:00:00Z`;
export const hoyEnMadrid = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

const ocultos = new Set(); // lo recién cerrado que aún espera su «Deshacer»

export function usaRecados() {
  const [, pinta] = useState(0);
  const x = usaDatos(puede('recordatorio') ? 'tareas' : null);
  const todos = [...(x.datos?.hoy || []), ...(x.datos?.proximas || [])];
  if (x.datos) for (const id of ocultos) if (!todos.some((y) => y.id === id)) ocultos.delete(id);
  const vivos = (xs) => (xs || []).filter((y) => !ocultos.has(y.id));
  const marca = (id, oculto) => { ocultos[oculto ? 'add' : 'delete'](id); pinta((n) => n + 1); };
  const cierra = (y, como) => gesto({
    texto: t(como === 'hecho' ? 'recado.hecho' : 'recado.quitado'),
    alHacer: () => marca(y.id, true),
    manda: () => pide('POST', `tareas/${encodeURIComponent(y.id)}/cerrar`, { como }),
    alDeshacer: () => marca(y.id, false),
  });
  return { ...x, hoy: vivos(x.datos?.hoy), proximas: vivos(x.datos?.proximas), cierra };
}

export function Recados({ filas, titulo, cierra }) {
  if (!filas.length) return null;
  const hoy = hoyEnMadrid();
  return html`<section class="tramo recados"><h2>${titulo}</h2><ul>${filas.map((x) => html`<li key=${x.id} class="recado">
    <div class="recado-texto"><strong>${x.texto}</strong>
      ${x.nombre && html`<button type="button" class="recado-quien" onClick=${() => ve('cliente', x.cliente)}>${x.nombre}</button>`}
      ${x.dia !== hoy && html`<time class=${x.dia < hoy ? 'tono-mal' : ''} datetime=${x.dia}>${x.dia < hoy ? t('recado.era', { dia: elDia(alDia(x.dia)) }) : mayus(elDia(alDia(x.dia)))}</time>`}</div>
    <div class="recado-acciones">${[['hecho', 'recado.ya'], ['quitado', 'recado.quita']].map(([como, clave]) => html`<button type="button" key=${como} class="fila-deshacer" aria-label=${`${t(clave)}: ${x.texto}`} onClick=${() => cierra(x, como)}>${t(clave)}</button>`)}</div></li>`)}</ul></section>`;
}
