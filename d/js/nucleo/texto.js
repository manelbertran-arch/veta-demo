// Las palabras de Veta, en tres idiomas, y las fechas tal como las dice una persona.
// Lo que escribe un cliente no pasa por aquí: es la prueba y se enseña como lo escribió.
import textos from '../idiomas/textos.js';
import mientras from '../idiomas/mientras.js';
import { estado } from './estado.js';
import { puede } from './version.js';

export const IDIOMAS = [
  ['es', 'Castellano'],
  ['ca', 'Català'],
  ['en', 'English'],
];
const pos = { es: 0, ca: 1, en: 2 };
const local = { es: 'es-ES', ca: 'ca-ES', en: 'en-GB' };
const ZONA = 'Europe/Madrid';

/** Las claves que alguien ha pedido y no existen: lo miran las pruebas. */
export const faltan = new Set();
const rellena = (frase, datos) => frase.replace(/\{(\w+)\}/g, (_, k) => datos?.[k] ?? '');

/** Una frase por su clave. Si falta, se ve la clave: mejor feo que callado (y un test lo caza). */
export function t(clave, datos) {
  const [sin, ...antes] = mientras[clave] || [];
  const f = sin && !puede(sin) ? antes : textos[clave];
  if (!f) faltan.add(clave);
  return f ? rellena(f[pos[estado.idioma]], datos) : clave;
}
export const hay = (clave) => !!textos[clave];
/** Con cantidad: busca `clave_0`, `clave_1` o `clave_n`. {n} cifra · {N} «Tres» · {m} «tres» · {M} en masculino. */
export function tn(clave, n, datos) {
  const sufijo = n === 0 && textos[`${clave}_0`] ? '0' : n === 1 ? '1' : 'n';
  return t(`${clave}_${sufijo}`, { n, N: enLetra(n), m: enLetra(n).toLowerCase(), M: mayus(enMasculino(n)), ...datos });
}
/** Por qué ha fallado, en el idioma de la persona. El mensaje del servidor es castellano: solo vale como último recurso. */
export function porQue(e, de) {
  for (const k of [de && e?.motivo && `${de}.${e.motivo}`, e?.motivo, e?.codigo]) if (k && hay(`error.${k}`)) return t(k === 'sin_red' ? 'error.sin_red.nota' : `error.${k}`);
  return (estado.idioma === 'es' && e?.message) || t('error.nota');
}
/** Lo que alguien escribió llega entre « » para que no se confunda; la burbuja ya lo dice. */
export const sinComillas = (s) => (s || '').replace(/^«\s*|\s*»$/g, '');
const LETRA = {
  es: ['ninguna', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
    'veinte', 'veintiuna', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'],
  ca: ['cap', 'una', 'dues', 'tres', 'quatre', 'cinc', 'sis', 'set', 'vuit', 'nou', 'deu', 'onze', 'dotze', 'tretze', 'catorze', 'quinze', 'setze', 'disset', 'divuit', 'dinou'],
  en: ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'],
};
const DECENA = {
  es: ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'],
  ca: ['', '', 'vint', 'trenta', 'quaranta', 'cinquanta', 'seixanta', 'setanta', 'vuitanta', 'noranta'],
  en: ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'],
};
/** Hasta noventa y nueve, en letra y en femenino («cosas»). De ahí en adelante, la cifra. */
export function enLetra(n) {
  const i = estado.idioma;
  if (LETRA[i][n]) return mayus(LETRA[i][n]);
  if (!(n > 0 && n < 100)) return String(n);
  const [d, u] = [DECENA[i][Math.floor(n / 10)], LETRA[i][n % 10]];
  return mayus(n % 10 ? d + { es: ' y ', ca: n < 30 ? '-i-' : '-', en: '-' }[i] + u : d);
}
/** «dos dies», «dos clients»: en catalán el dos cambia; el uno siempre va por su cuenta (`_1`). */
export const enMasculino = (n) => (n === 2 && estado.idioma === 'ca' ? 'dos' : enLetra(n).toLowerCase());
export const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ── Fechas, siempre en hora de Madrid ───────────────────────────────────────────────────────
const fmt = (op, lengua = local[estado.idioma]) => new Intl.DateTimeFormat(lengua, { timeZone: ZONA, ...op });
const diaClave = (d) => fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA').format(d);
const aUTC = (clave) => Date.parse(`${clave}T00:00:00Z`);

/** Días de calendario de Madrid entre hoy y esa fecha: negativo, pasado. */
export function diasHasta(iso, ahora = new Date()) {
  return Math.round((aUTC(diaClave(new Date(iso))) - aUTC(diaClave(ahora))) / 86400000);
}
export const hora = (iso) => fmt({ hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));

/** «hoy», «ayer», «mañana», «lunes» si es de esta semana, o «12 sept». */
export function dia(iso) {
  const d = new Date(iso);
  const n = diasHasta(iso);
  if (n === 0) return t('fecha.hoy');
  if (n === -1) return t('fecha.ayer');
  if (n === 1) return t('fecha.manana');
  if (n > 1 && n < 7) return fmt({ weekday: 'long' }).format(d);
  if (n < 0 && n > -7) return t('fecha.pasado', { dia: fmt({ weekday: 'long' }).format(d) });
  return fechaCorta(iso);
}
/** El día que se lee en el calendario de Madrid, «2026-12-31»: el de una fecha o el que cae a n días de hoy. */
export const claveDe = (iso) => diaClave(new Date(iso));
export const claveEn = (n) => new Date(aUTC(diaClave(new Date())) + n * 86400000).toISOString().slice(0, 10);
/** El día n desde hoy para la tira de la agenda: [«sáb», «26», «sábado, 26 de diciembre»]. */
export function diaDeTira(n) {
  const d = new Date(aUTC(diaClave(new Date())) + n * 86400000 + 43200000);
  return [fmt({ weekday: 'short' }).format(d).replace(/\./g, ''), fmt({ day: 'numeric' }).format(d), fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(d)];
}
export const fechaCorta = (iso) => fmt({ day: 'numeric', month: 'short' }).format(new Date(iso)).replace(/\./g, '');
export const fechaLarga = (iso) => fmt({ day: 'numeric', month: 'long' }).format(new Date(iso));
/** El día dentro de una frase: «el jueves», «mañana», «el 12 sept». */
export function elDia(iso) {
  const n = diasHasta(iso);
  return n > 1 && n < 7 ? t('fecha.el_semana', { dia: dia(iso) }) : n >= -1 && n <= 1 ? dia(iso) : n < 0 && n > -7 ? dia(iso) : t('fecha.el', { dia: dia(iso) });
}
/** Para la burbuja de una cita: siempre la fecha entera, que es lo que se busca en el chat. */
export const fechaDeCita = (iso) =>
  `${fmt({ weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso)).replace(/\./g, '')}, ${hora(iso)}`;
/** Corto, para una lista: «19:42», «ayer», «lun», «3 nov». */
export function breve(iso) {
  const n = diasHasta(iso);
  if (n === 0) return hora(iso);
  if (n === -1) return t('fecha.ayer');
  if (n < 0 && n > -7) return fmt({ weekday: 'short' }).format(new Date(iso)).replace(/\./g, '');
  return fechaCorta(iso);
}
/** Cuánto hace: «ahora mismo», «hace 4 min», «hace 3 h», «ayer». */
export function hace(iso, ahora = Date.now()) {
  const min = Math.max(0, Math.round((ahora - Date.parse(iso)) / 60000));
  if (min < 1) return t('hace.ahora');
  if (min < 60) return t('hace.min', { n: min });
  if (diasHasta(iso) === 0) return t('hace.horas', { n: Math.round(min / 60) });
  return dia(iso);
}
export const saludo = (nombre) => (nombre ? t('saludo', { nombre }) : t('saludo.solo'));
