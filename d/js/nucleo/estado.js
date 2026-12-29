// El estado que comparte toda la app: preferencias, sesión, ruta, avisos y hojas.
import { useState, useEffect } from '../vendor/preact-htm.js';
import { CONECTADA } from './version.js';

const CLAVE_PREF = 'veta_d_pref';
const CLAVE_SESION = CONECTADA ? 'veta_v_sesion' : 'veta_d_sesion'; // solo sessionStorage: el token nunca queda en el teléfono

const lee = (caja, clave) => {
  try {
    return JSON.parse(caja.getItem(clave) || 'null');
  } catch {
    return null;
  }
};
const guarda = (caja, clave, valor) => {
  try {
    if (valor == null) caja.removeItem(clave);
    else caja.setItem(clave, JSON.stringify(valor));
  } catch {
    /* sin almacenamiento, la app funciona igual: solo no recuerda */
  }
};
const cajas = () => {
  try {
    return { local: window.localStorage, sesion: window.sessionStorage };
  } catch {
    return { local: null, sesion: null };
  }
};

const { local, sesion } = cajas();
const pref = (local && lee(local, CLAVE_PREF)) || {};
const guardada = (sesion && lee(sesion, CLAVE_SESION)) || null;
const IDIOMAS = ['es', 'ca', 'en'];
const delNavegador = (navigator.language || 'es').slice(0, 2);

export const estado = {
  idioma: IDIOMAS.includes(pref.idioma) ? pref.idioma : IDIOMAS.includes(delNavegador) ? delNavegador : 'es',
  tema: ['noche', 'papel'].includes(pref.tema) ? pref.tema : 'papel',
  sesion: guardada, // { token, yo } — en la demostración, token = 'demo'
  aviso: null,
  hoja: null,
};

// ── Haber salido a WhatsApp ────────────────────────────────────────────────────────────
// Por tarjeta: hasta dónde había leído al pulsar (`visto`, que solo entiende el servidor) y si cambió el mensaje.
// Va en el teléfono y no en la sesión: mientras se escribe en WhatsApp, el sistema puede cerrar la app.
const CLAVE_SALIDAS = 'veta_v_salidas';
let salidas = (local && lee(local, CLAVE_SALIDAS)) || {};
const conSalidas = (xs) => {
  salidas = Object.fromEntries(xs.slice(-20)); // las que se quedaron sin contestar no se amontonan
  if (local) guarda(local, CLAVE_SALIDAS, xs.length ? salidas : null);
};
const otras = (id) => Object.entries(salidas).filter(([x]) => x !== id);
export const salida = {
  de: (id) => salidas[id] || null,
  ultima: () => Object.keys(salidas).pop() || null,
  pon: (id, x) => conSalidas([...otras(id), [id, x]]),
  quita: (id) => conSalidas(otras(id)),
  olvida: () => conSalidas([]),
};

const oyentes = new Set();
let version = 0;
export function cambia(trozo) {
  Object.assign(estado, trozo);
  version++;
  if ('idioma' in trozo || 'tema' in trozo) {
    if (local) guarda(local, CLAVE_PREF, { idioma: estado.idioma, tema: estado.tema });
    pintaTema();
    document.documentElement.lang = estado.idioma;
  }
  if ('sesion' in trozo && sesion) guarda(sesion, CLAVE_SESION, estado.sesion);
  oyentes.forEach((f) => f());
}

/** Vuelve a pintar quien lo usa cuando cambia el estado común. */
export function usaEstado() {
  const [, pinta] = useState(0);
  const pintada = version;
  useEffect(() => {
    const f = () => pinta((n) => n + 1);
    oyentes.add(f);
    // Se suscribe después de pintar: lo que haya cambiado entretanto no ha avisado a nadie, así que se repinta.
    if (version !== pintada) f();
    return () => oyentes.delete(f);
  }, []);
  return estado;
}

// ── Tema ────────────────────────────────────────────────────────────────────────────────────
// Claro siempre, tenga el teléfono lo que tenga: el oscuro solo sale si la persona lo elige en su cuenta.
export function pintaTema() {
  document.documentElement.setAttribute('data-tema', estado.tema);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', estado.tema === 'noche' ? '#1C2333' : '#FFFFFF');
}

// ── Rutas: `#nombre` o `#nombre-id` ─────────────────────────────────────────────────────────
// Quien aloja la página solo deja pasar letras, cifras y guiones, y el guion separa las partes.
// Todo lo demás viaja como Z y dos cifras por octeto, así que un identificador puede llevar `_`, `/` o lo que quiera.
const cifra = (s) => String(s).replace(/[^A-Za-z0-9]|Z/gu, (c) => [...new TextEncoder().encode(c)].map((o) => `Z${o.toString(16).padStart(2, '0')}`).join(''));
const descifra = (s) => {
  try {
    return s && decodeURIComponent(s.replace(/Z([0-9a-f]{2})/g, '%$1'));
  } catch {
    return null;
  }
};
/** La dirección de una pantalla: `ancla('cliente', id)` → `#cliente-…`. */
export const ancla = (nombre, id, extra) => `#${[nombre, ...[id, extra].filter(Boolean).map(cifra)].join('-')}`;
export function ruta() {
  const [nombre, id, extra] = location.hash.slice(1).split('-');
  return { nombre: nombre || 'hoy', id: descifra(id) || null, extra: descifra(extra) || null };
}
let pasos = 0;
export function ve(nombre, id, extra) {
  const nueva = ancla(nombre, id, extra);
  if (nueva === (location.hash || '#hoy')) return;
  pasos += 1;
  location.hash = nueva;
}
/** Lo mismo, sin dejar atrás la pantalla que deja de valer: volver no lleva a ella. */
export const sustituye = (nombre, id) => new Promise((ya) => {
  addEventListener('hashchange', () => setTimeout(ya), { once: true });
  location.replace(ancla(nombre, id));
});
/** Atrás de verdad si venimos de dentro; si no, al sitio del que cuelga la pantalla. */
export function vuelve(padre = 'hoy', id) {
  if (pasos > 0) {
    pasos -= 1;
    history.back();
  } else location.replace(ancla(padre, id));
}
export function usaRuta() {
  const [r, pon] = useState(ruta);
  useEffect(() => {
    const f = () => { if (estado.hoja) cambia({ hoja: null }); pon(ruta()); }; // «Atrás» no deja una hoja encima de otra pantalla
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r;
}

// ── Hojas y avisos ──────────────────────────────────────────────────────────────────────────
export const abreHoja = (hoja) => { recogeAviso(); cambia({ hoja }); }; // un aviso de antes taparía sus botones
export const cierraHoja = () => cambia({ hoja: null });

let pendiente = null; // lo último hecho, que todavía se puede deshacer
const SEGUNDOS = 6;

/** Confirma ya lo que esté esperando su «Deshacer». */
export function confirmaPendiente() {
  if (!pendiente) return;
  const p = pendiente;
  pendiente = null;
  clearTimeout(p.reloj);
  p.hacer?.();
}
export function avisa(texto, { tono, segundos = 3.4 } = {}) {
  confirmaPendiente();
  const aviso = { texto, tono, id: Math.random(), desde: Date.now() };
  cambia({ aviso });
  setTimeout(() => estado.aviso === aviso && cambia({ aviso: null }), segundos * 1000);
}
/** Todo gesto se puede deshacer: se ve hecho al momento y se manda cuando pasa el margen. */
export function hazConMargen({ texto, hacer, deshacer }) {
  confirmaPendiente();
  const aviso = { texto, id: Math.random(), deshacer: true, desde: Date.now() };
  const p = { hacer, deshacer };
  p.reloj = setTimeout(() => {
    if (pendiente === p) {
      pendiente = null;
      if (estado.aviso === aviso) cambia({ aviso: null });
      hacer?.();
    }
  }, SEGUNDOS * 1000);
  pendiente = p;
  cambia({ aviso });
}
/** Al cambiar de pantalla el aviso se va. El recién puesto se queda: quien avisa y navega quiere que se lea. */
export function recogeAviso() {
  if (estado.aviso && Date.now() - estado.aviso.desde > 300) cambia({ aviso: null });
}
export function deshaz() {
  const p = pendiente;
  pendiente = null;
  if (p) clearTimeout(p.reloj);
  cambia({ aviso: null });
  p?.deshacer?.();
}
addEventListener('pagehide', confirmaPendiente);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && confirmaPendiente());

/** Una vibración mínima al cerrar algo, donde el teléfono la tenga. */
export const toque = (ms = 8) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* no pasa nada */
  }
};
export const quieto = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
