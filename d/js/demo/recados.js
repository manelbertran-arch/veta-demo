// Los recordatorios de las dos demostraciones: la misma forma que `tareas` del servidor. El día no se inventa:
// si no se entiende o hay dos posibles, se pregunta.
import { el } from './tiempo.js';

const llano = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
const DIAS = [
  /\b(domingo|diumenge|sunday)\b/, /\b(lunes|dilluns|monday)\b/, /\b(martes|dimarts|tuesday)\b/, /\b(miercoles|dimecres|wednesday)\b/,
  /\b(jueves|dijous|thursday)\b/, /\b(viernes|divendres|friday)\b/, /\b(sabado|dissabte|saturday)\b/,
];
// Lo que esta demostración no sabe leer (fechas de calendario, semanas, meses): lo pregunta.
const NO_LEO = /\b(semana|setmana|week|finde|cap de setmana|weekend|mes|month|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|gener|febrer|marc|maig|juny|juliol|agost|setembre|desembre|january|february|march|april|may|june|july|august|september|october|november|december)\b|\d+\s*\/\s*\d+|\b(dia|day) \d/;
const unDia = (n) => el(n, '12:00').slice(0, 10);
const semanaDe = (n) => new Date(el(n, '12:00')).getUTCDay();
const nada = (pregunta, opciones = []) => ({ dia: null, pregunta, opciones });
const leido = (n) => ({ dia: unDia(n), pregunta: null, opciones: [] });

// Un día dicho para descartarlo («el jueves no puede», «cualquiera menos el jueves», «antes del jueves») no es el día.
const DIA = '(?:hoy|manana|avui|dema|today|tomorrow|domingo|diumenge|sunday|lunes|dilluns|monday|martes|dimarts|tuesday|miercoles|dimecres|wednesday|jueves|dijous|thursday|viernes|divendres|friday|sabado|dissabte|saturday)';
const DESCARTA = new RegExp(`\\b${DIA}(?: \\w+){0,5} (?:no|not|isn t|can t|cannot|doesn t|won t|imposible|impossible)\\b|\\b(?:no|ni|not|menos|menys|excepto|excepte|salvo|except|antes|abans|before|despues|despres|after|hasta|fins|until|partir)(?: (?:el|en|de|del|d|a|al|on|this|the|que sea|sea|pasado))* ${DIA}\\b`);

export function leeDia(texto) {
  let s = llano(texto).replace(/por la manana|al mati|in the morning/g, ' ');
  if (/\bayer\b|\bahir\b|\byesterday\b/.test(s)) return nada('pasada');
  if (NO_LEO.test(s) || DESCARTA.test(s.replace(/[.,;:]/g, ' ').replace(/ +/g, ' '))) return nada('que_dia');
  const n = new Set();
  const toma = (re, dias) => { if (re.test(s)) { n.add(dias); s = s.replace(re, ' '); } };
  toma(/pasado manana|dema passat|day after tomorrow/, 2);
  toma(/\bmanana\b|\bdema\b|\btomorrow\b/, 1);
  toma(/\bhoy\b|\bavui\b|\btoday\b/, 0);
  const enDias = s.match(/\b(?:en|d aqui a|in) (\d{1,3}) (?:dias|dies|days)\b/);
  if (enDias) n.add(Number(enDias[1]));
  const hoy = semanaDe(0);
  DIAS.forEach((re, d) => {
    if (!re.test(s)) return;
    const faltan = (d - hoy + 7) % 7 || 7;
    n.add(faltan);
    // El mismo día que hoy puede ser hoy; y «next Thursday» vale por dos.
    if (faltan === 7 && !/que viene|vinent/.test(s)) n.add(0);
    if (new RegExp(`next ${re.source}`).test(s)) n.add(faltan + 7);
  });
  const dias = [...n].filter((x) => x <= 365).sort((a, b) => a - b);
  if (!dias.length) return nada(n.size ? 'lejos' : 'que_dia');
  return dias.length > 1 ? nada('cual', dias.map(unDia)) : leido(dias[0]);
}

/** Los clientes cuyo nombre de pila sale en la frase, como palabra entera. */
const casan = (texto, suyos) => {
  const palabras = new Set(llano(texto).split(/[^a-z0-9]+/));
  return suyos.filter((c) => c.nombre && palabras.has(llano(c.nombre.split(' ')[0]))).map((c) => ({ id: c.id, nombre: c.nombre }));
};

/** El único cliente cuyo nombre entero (dos palabras o más) está en la frase; si no, ninguno: se pregunta. */
const elegido = (texto, suyos) => {
  const palabras = (x) => llano(x).split(/[^a-z0-9]+/).filter(Boolean);
  const dicho = ` ${palabras(texto).join(' ')} `;
  const enteros = suyos.filter((c) => { const p = palabras(c.nombre || ''); return p.length > 1 && dicho.includes(` ${p.join(' ')} `); });
  return enteros.length === 1 ? enteros[0].id : null;
};

/** Las cuatro rutas. `lista()` es donde se guardan; `suyos(s)`, los clientes que ve quien pregunta. */
export function rutasRecados({ lista, pon, suyos, falla }) {
  const quien = (s) => s.sesion?.yo.papel;
  const mios = (s) => lista().filter((x) => x.de === quien(s));
  const fila = (x, s) => {
    const c = suyos(s).find((y) => y.id === x.cliente);
    return { id: x.id, texto: x.texto, dia: x.dia, cliente: c?.id ?? null, nombre: c?.nombre ?? null };
  };
  return [
    ['POST', 'tareas/leer', (_, c, s) => ({ texto: c.texto, ...leeDia(c.texto), clientes: casan(c.texto, suyos(s)), elegido: elegido(c.texto, suyos(s)) })],
    ['POST', 'tareas', (_, c, s) => {
      if (!c.dia || c.dia < unDia(0)) throw falla('datos_mal', 'Elige un día.');
      const x = { id: `r${lista().length + 1}-${Date.now().toString(36)}`, texto: c.texto, dia: c.dia, cliente: c.cliente || null, de: quien(s) };
      pon([...lista(), x]);
      return fila(x, s);
    }],
    ['GET', 'tareas', (_, __, s) => {
      const todos = mios(s).sort((a, b) => a.dia.localeCompare(b.dia)).map((x) => fila(x, s));
      return { hoy: todos.filter((x) => x.dia <= unDia(0)), proximas: todos.filter((x) => x.dia > unDia(0)) };
    }],
    ['POST', 'tareas/:id/cerrar', ({ id }, c, s) => {
      if (!mios(s).some((x) => x.id === id)) throw falla('no_existe', 'No existe o no es tuyo.');
      pon(lista().filter((x) => x.id !== id));
      return { id, estado: c.como };
    }],
  ];
}
