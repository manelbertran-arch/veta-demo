// Qué versión de la app es esta y qué puede hacer. Lo decide la página que la abre; las pantallas solo preguntan `puede('id')`.
import { capacidad } from './capacidades.js';

const raiz = document.documentElement;
const consulta = new URLSearchParams(location.search);

/** Habla con el servidor de verdad: servida desde /v/, o con ?api. */
export const CONECTADA = !consulta.has('demo') && (location.pathname.startsWith('/v/') || consulta.has('api'));
/** La funcional enseña solo lo que el servidor ya hace. Con el servidor de verdad, siempre es esta. */
export const FUNCIONAL = CONECTADA || raiz.dataset.version === 'funcional';
/** Con ?todo se prueban también las puertas que están a punto de abrirse. */
const TODO = consulta.has('todo');
/** Veta ya lo hace, pero su ruta aún no está escrita: ni con ?todo se abre. Cuando la tenga, se quita de aquí. */
const SIN_RUTA = ['voz', 'historia', 'informe'];
/** Dónde está la otra versión (`data-otra` en la página). Sin ella, no hay enlace. */
export const OTRA = raiz.dataset.otra || null;
/** La carpeta de la app: las dos páginas comparten imágenes. */
export const RAIZ = new URL('../../', import.meta.url).href;

/** ¿Lo hace hoy? En la completa, todo. En la funcional, lo que diga la lista de capacidades. */
export function puede(id) {
  const x = capacidad(id);
  if (!x) throw new Error(`No conozco la capacidad «${id}»`);
  return !FUNCIONAL || x.estado === 'funciona' || (TODO && x.estado === 'conectar' && !SIN_RUTA.includes(id));
}
