// Una sola puerta para los datos. Vengan de donde vengan, las pantallas los reciben con la misma forma:
// la completa la da su propia demostración; la funcional pasa siempre por `real.js`, con servidor de mentira o de verdad.
import { useState, useEffect } from '../vendor/preact-htm.js';
import { estado, cambia, hazConMargen, avisa, toque } from './estado.js';
import { porQue } from './texto.js';
import { CONECTADA, FUNCIONAL } from './version.js';
import { puerta } from './real.js';

export { CONECTADA };
const BASE = '/api/v1/';

export class Fallo extends Error {
  constructor({ codigo = 'fallo', mensaje = '', motivo, campos } = {}, status = 0) {
    super(mensaje);
    Object.assign(this, { codigo, motivo, campos, status });
  }
}

let demo = null;
export async function prepara() {
  if (!CONECTADA) demo = await import(FUNCIONAL ? '../demo/real/servidor.js' : '../demo/servidor.js');
}
export const demostracion = () => demo;

/** Lo que se le ha pedido al servidor: lo miran las pruebas. */
export const pedidas = new Set();
const apunta = (metodo, ruta) => pedidas.add(`${metodo} ${ruta.split('?')[0]}`);
const abierta = (metodo, ruta) => {
  const p = puerta(metodo, ruta);
  if (!p) throw new Fallo({ codigo: 'todavia_no', mensaje: `${metodo} ${ruta}` });
  return p;
};

/** Pide algo y lo devuelve como lo esperan las pantallas. */
export async function pide(metodo, ruta, cuerpo) {
  if (!FUNCIONAL) return alServidor(metodo, ruta, cuerpo);
  const p = abierta(metodo, ruta);
  if (p.hace) return p.hace(cuerpo, alServidor);
  return p.lee(await alServidor(metodo, ruta, p.envia ? p.envia(cuerpo || {}) : cuerpo));
}

async function alServidor(metodo, ruta, cuerpo) {
  apunta(metodo, ruta);
  const audio = cuerpo instanceof FormData; // una grabación, una foto o un fichero van tal cual: el navegador le pone su cabecera
  if (demo) return demo.atiende(metodo, ruta, audio && demo.abre ? await demo.abre(cuerpo) : cuerpo, estado);
  let r;
  try {
    r = await fetch(BASE + ruta, {
      method: metodo,
      headers: {
        'Accept-Language': estado.idioma, // el que se ha elegido en la app, no el del navegador
        ...(cuerpo && !audio ? { 'Content-Type': 'application/json' } : {}),
        ...(estado.sesion ? { Authorization: `Bearer ${estado.sesion.token}` } : {}),
      },
      body: audio ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined,
      keepalive: metodo !== 'GET' && !audio, // una grabación no cabe en lo que se manda al cerrar
      cache: 'no-store',
    });
  } catch {
    throw new Fallo({ codigo: 'sin_red' });
  }
  const datos = await r.json().catch(() => null);
  if (r.ok) return datos;
  const f = new Fallo(datos?.error, r.status);
  if (f.codigo === 'sin_sesion' && estado.sesion) {
    olvidaTodo();
    cambia({ sesion: null });
  }
  throw f;
}

// ── Lectura con memoria: se enseña lo último que se sabe y se refresca por detrás ───────────
const memoria = new Map(); // ruta → { datos, error, pidiendo, cuando }
const FRESCO = 10e3; // lo que pasa de aquí se vuelve a pedir al abrir una pantalla o volver a la app
const oyentes = new Set();
const suena = () => oyentes.forEach((f) => f());
/** Lo que se lee no ha cambiado, pero sí cómo se enseña. */
export const repinta = suena;

// Lo que ya no está o ahora lleva otra persona: ni se sigue enseñando lo que se guardó, ni se vuelve a pedir si nadie lo tiene delante.
const perdida = (error) => [403, 404].includes(error?.status);
// El ensayo solo existe con su orden en marcha: no se repide por detrás; se marca viejo y lo pide la pantalla con la orden al día.
const repide = (ruta) => {
  const m = memoria.get(ruta);
  if (perdida(m?.error)) return memoria.delete(ruta);
  if (ruta.endsWith('/ensayo')) return memoria.set(ruta, { ...m, error: undefined, cuando: 0 });
  return carga(ruta);
};

function carga(ruta) {
  const antes = memoria.get(ruta) || {};
  if (antes.pidiendo) return;
  if (demo) {
    // La demostración contesta en el acto: ninguna pantalla parpadea.
    try {
      const lee = FUNCIONAL ? abierta('GET', ruta).lee : (x) => x;
      apunta('GET', ruta);
      memoria.set(ruta, { datos: lee(demo.atiende('GET', ruta, null, estado)) });
    } catch (error) {
      memoria.set(ruta, { error });
    }
    return;
  }
  const ficha = { ...antes, pidiendo: true };
  memoria.set(ruta, ficha);
  pide('GET', ruta)
    .then((datos) => memoria.set(ruta, { datos, cuando: Date.now() }))
    .catch((error) => memoria.set(ruta, { datos: perdida(error) ? undefined : antes.datos, error, cuando: Date.now() }))
    .finally(suena);
}

const vieja = (ruta) => !demo && Date.now() - memoria.get(ruta)?.cuando > FRESCO;
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && [...memoria.keys()].filter(vieja).forEach(repide));

// Con la app delante puede empezar un día nuevo en Madrid: se vuelve a pedir lo que se ve. Se mira el reloj del
// aparato, no el servidor. Lo que se está escribiendo no se toca: se espera a que se guarde o se deje.
const enMadrid = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const escribiendo = () => [...document.querySelectorAll('textarea, input')].some((c) => c.value !== c.defaultValue || c === document.activeElement);
let dia = enMadrid();
setInterval(() => {
  if (demo || document.visibilityState !== 'visible' || dia === enMadrid() || escribiendo()) return;
  dia = enMadrid();
  refresca();
}, 20e3);

/** Lo que dice una ruta GET. `ruta` a null = todavía no hace falta; con `espera`, se enseña lo que haya y no se pide aún. */
export function usaDatos(ruta, espera) {
  const [, pinta] = useState(0);
  useEffect(() => {
    const f = () => pinta((n) => n + 1);
    oyentes.add(f);
    // Se suscribe después de pintar: lo que haya llegado entretanto no ha avisado a nadie, así que se relee.
    if (ruta && memoria.get(ruta) !== pintado) f();
    return () => oyentes.delete(f);
  }, []);
  useEffect(() => { if (ruta && !espera && vieja(ruta)) carga(ruta); }, [ruta, espera, memoria.get(ruta)?.cuando]);
  if (ruta && !espera && !memoria.has(ruta)) carga(ruta);
  const pintado = ruta ? memoria.get(ruta) : undefined;
  const m = pintado || {};
  return { datos: m.datos, error: m.error, cargando: !!ruta && !m.datos && !m.error, pidiendo: !!m.pidiendo, recarga: () => refresca(ruta) };
}

/** Vuelve a pedir todo lo que empiece por esos prefijos (sin nada, todo). */
export function refresca(...prefijos) {
  for (const ruta of [...memoria.keys()])
    if (!prefijos.length || prefijos.some((p) => ruta.startsWith(p))) {
      if (demo) memoria.delete(ruta);
      else repide(ruta);
    }
  suena();
}
/** Lo que guardan otras piezas de esta sesión (un borrador, una foto a medio subir) se va con ella. */
export const alOlvidar = new Set();
export function olvidaTodo() {
  alOlvidar.forEach((f) => f());
  memoria.clear();
  for (const ruta of [...fotos.keys()]) sueltaFoto(ruta);
}
/** Lo que ya se ha leído de esa ruta, sin pedir nada. */
export const guardado = (ruta) => memoria.get(ruta)?.datos;

// ── Las fotos de los pisos son de un cliente: se piden con la sesión, viven en la memoria y se van al salir ──
const fotos = new Map(); // ruta → { url } cuando ha llegado, { pide } mientras llega
const CABEN = 90;
function sueltaFoto(ruta) {
  const url = fotos.get(ruta)?.url;
  if (url) URL.revokeObjectURL(url);
  fotos.delete(ruta);
}
export const fotoGuardada = (ruta) => fotos.get(ruta)?.url;
/** La que se acaba de subir ya está en este aparato: no se vuelve a bajar. */
export const guardaFoto = (ruta, url) => fotos.set(ruta, { url });
/** La dirección de esa foto en este aparato, o `null` si no se puede ver. La que falla se vuelve a pedir la próxima vez. */
export function traeFoto(ruta) {
  const hay = fotos.get(ruta);
  if (hay) return hay.url ? Promise.resolve(hay.url) : hay.pide;
  const token = estado.sesion?.token;
  const ficha = {};
  ficha.pide = fetch(BASE + ruta, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: 'no-store' })
    .then((r) => (r.ok ? r.blob() : null))
    .catch(() => null)
    .then((blob) => {
      if (fotos.get(ruta) !== ficha) return null; // ha salido de su cuenta mientras llegaba
      if (!blob) { fotos.delete(ruta); return null; }
      ficha.url = URL.createObjectURL(blob);
      // Las más antiguas se sueltan: un móvil no puede tener delante cien fotos a la vez.
      for (const vieja of [...fotos.keys()].slice(0, Math.max(0, fotos.size - CABEN))) if (fotos.get(vieja).url) sueltaFoto(vieja);
      return ficha.url;
    });
  fotos.set(ruta, ficha);
  return ficha.pide;
}
/** Lo que ya no se puede ver (un cliente que pasa a llevar otra persona) no se vuelve a pedir. */
export function olvida(...prefijos) {
  for (const ruta of [...memoria.keys()]) if (prefijos.some((p) => ruta.startsWith(p))) memoria.delete(ruta);
}

/** Algo que se añade. Se manda en el acto, para que si no se puede se vea con lo elegido aún delante: quien llama
 *  recoge el fallo. «Deshacer» pide lo contrario con lo que contestó el servidor. */
export async function anade({ texto, manda, deshace, alDeshacer }) {
  const r = await manda();
  toque();
  refresca();
  hazConMargen({
    texto: typeof texto === 'function' ? texto(r) : texto,
    deshacer: () => {
      alDeshacer?.(r);
      deshace(r).catch((e) => avisa(porQue(e), { tono: 'mal' })).finally(() => refresca());
    },
  });
  return r;
}
/** Lo que se quita con margen no se ve mientras se decide, ni vuelve a asomar si llega una lectura por medio. */
const fuera = new Set();
export const quedan = (xs, id = (x) => x.id) => (xs || []).filter((x) => !fuera.has(id(x)));
export const quita = ({ id, texto, manda, alDeshacer, de }) => gesto({ texto, manda, de, alHacer: () => { fuera.add(id); suena(); }, alDeshacer: () => { fuera.delete(id); suena(); alDeshacer?.(); } });

/** Un gesto que cierra algo. Se ve hecho al momento y siempre se puede deshacer.
 *  En la demostración se aplica ya y deshacer vuelve a la foto de antes; con el servidor real se manda
 *  cuando pasa el margen, porque una orden enviada no se puede recoger. `de` elige la frase si el servidor dice que no. */
export function gesto({ texto, manda, alHacer, alDeshacer, de }) {
  toque();
  alHacer?.();
  if (demo) {
    const foto = demo.foto();
    const vuelta = () => {
      demo.restaura(foto);
      refresca();
      alDeshacer?.();
    };
    hazConMargen({ texto, deshacer: vuelta });
    manda().then(() => refresca()).catch((e) => {
      vuelta();
      avisa(porQue(e, de), { tono: 'mal' });
    });
    refresca();
    return;
  }
  hazConMargen({
    texto,
    hacer: () => manda().then(() => refresca()).catch((e) => {
      alDeshacer?.();
      refresca();
      avisa(porQue(e, de), { tono: 'mal' });
    }),
    deshacer: alDeshacer,
  });
}
