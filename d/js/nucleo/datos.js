// Una sola puerta para los datos. La demostración y el servidor real contestan con la MISMA forma
// (el contrato `/api/v1`), así que ninguna pantalla sabe de dónde vienen.
import { useState, useEffect } from '../vendor/preact-htm.js';
import { estado, cambia, hazConMargen, avisa, toque } from './estado.js';
import { t } from './texto.js';

const consulta = new URLSearchParams(location.search);
export const CONECTADA = !consulta.has('demo') && (location.pathname.startsWith('/v/') || consulta.has('api'));
const BASE = '/api/v1/';

export class Fallo extends Error {
  constructor({ codigo = 'fallo', mensaje = '', motivo, campos } = {}, status = 0) {
    super(mensaje);
    Object.assign(this, { codigo, motivo, campos, status });
  }
}

let demo = null;
export async function prepara() {
  if (!CONECTADA) demo = await import('../demo/servidor.js');
}
export const demostracion = () => demo;

export async function pide(metodo, ruta, cuerpo) {
  if (demo) return demo.atiende(metodo, ruta, cuerpo, estado);
  let r;
  try {
    r = await fetch(BASE + ruta, {
      method: metodo,
      headers: {
        ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
        ...(estado.sesion ? { Authorization: `Bearer ${estado.sesion.token}` } : {}),
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      keepalive: metodo !== 'GET',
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
const memoria = new Map(); // ruta → { datos, error, pidiendo }
const oyentes = new Set();
const suena = () => oyentes.forEach((f) => f());

function carga(ruta) {
  const antes = memoria.get(ruta) || {};
  if (antes.pidiendo) return;
  if (demo) {
    // La demostración contesta en el acto: ninguna pantalla parpadea.
    try {
      memoria.set(ruta, { datos: demo.atiende('GET', ruta, null, estado) });
    } catch (error) {
      memoria.set(ruta, { error });
    }
    return;
  }
  const ficha = { ...antes, pidiendo: true };
  memoria.set(ruta, ficha);
  pide('GET', ruta)
    .then((datos) => memoria.set(ruta, { datos }))
    .catch((error) => memoria.set(ruta, { datos: antes.datos, error }))
    .finally(suena);
}

/** Lo que dice una ruta GET. `ruta` a null = todavía no hace falta. */
export function usaDatos(ruta) {
  const [, pinta] = useState(0);
  useEffect(() => {
    const f = () => pinta((n) => n + 1);
    oyentes.add(f);
    return () => oyentes.delete(f);
  }, []);
  if (ruta && !memoria.has(ruta)) carga(ruta);
  const m = (ruta && memoria.get(ruta)) || {};
  return { datos: m.datos, error: m.error, cargando: !!ruta && !m.datos && !m.error, recarga: () => refresca(ruta) };
}

/** Vuelve a pedir todo lo que empiece por esos prefijos (sin nada, todo). */
export function refresca(...prefijos) {
  for (const ruta of [...memoria.keys()])
    if (!prefijos.length || prefijos.some((p) => ruta.startsWith(p))) {
      if (demo) memoria.delete(ruta);
      else carga(ruta);
    }
  suena();
}
export function olvidaTodo() {
  memoria.clear();
}

/** Un gesto que cierra algo. Se ve hecho al momento y siempre se puede deshacer.
 *  En la demostración se aplica ya y deshacer vuelve a la foto de antes; con el servidor real se manda
 *  cuando pasa el margen, porque una orden enviada no se puede recoger. */
export function gesto({ texto, manda, alHacer, alDeshacer }) {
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
      avisa(e.message || t('error.titulo'), { tono: 'mal' });
    });
    refresca();
    return;
  }
  hazConMargen({
    texto,
    hacer: () => manda().then(() => refresca()).catch((e) => {
      alDeshacer?.();
      refresca();
      avisa(e.message || t('error.titulo'), { tono: 'mal' });
    }),
    deshacer: alDeshacer,
  });
}
