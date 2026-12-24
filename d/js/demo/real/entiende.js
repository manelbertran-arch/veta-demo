// Entender una frase, versión de demostración: acepta lo mismo que el servidor real y rechaza lo mismo.
// En la app conectada esto lo hace el servidor (`reglas/dictar`, `preguntas`, `visitas/leer`).
import { L } from './mundo.js';
import { el } from '../tiempo.js';

export const llano = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');

// ── Órdenes: dos familias, como el servidor. Alguien cuenta algo, o una promesa no llega ─────
const CUANDO = {
  pidio_valoracion: L('Alguien te pide una valoración', 'Algú et demana una valoració', 'Someone asks you for a valuation'),
  intencion_venta_directa: L('Alguien quiere vender', 'Algú vol vendre', 'Someone wants to sell'),
  mudanza_traslado: L('Alguien se muda', 'Algú es muda', 'Someone is moving'),
  herencia_divorcio_cambio_vital: L('Alguien hereda o se separa', 'Algú hereta o se separa', 'Someone inherits or separates'),
  propietario_confirmado: L('Alguien tiene un piso en propiedad', 'Algú té un pis en propietat', 'Someone owns their flat'),
  compro_hace_mas_3_anos: L('Alguien compró hace más de tres años', 'Algú va comprar fa més de tres anys', 'Someone bought over three years ago'),
  menciona_hipoteca_carestia: L('Alguien habla de la hipoteca', 'Algú parla de la hipoteca', 'Someone brings up the mortgage'),
  inversor_multi_activo: L('Alguien tiene varios pisos', 'Algú té uns quants pisos', 'Someone owns several flats'),
};
const DOSSIER = L('Te deja escrito el mensaje con el dossier', 'Et deixa escrit el missatge amb el dossier', 'Leaves the message with the dossier written');
const MENSAJE = L('Te deja escrito el mensaje', 'Et deixa escrit el missatge', 'Leaves the message written');

export function interpreta(texto, clase) {
  const s = llano(texto);
  const escribe = /(mand|envi|escrib|escri|prepar|dejame|deixa|recorda|recuerda|write|send|leave|remind)/.test(s);
  // Lo que no sé leer, no lo doy por entendido: una hora, una semana, una excepción.
  if (!escribe || /(\bhora|\bhour|las ocho|les vuit|after eight|semana|setmana|week|menos (los|las|a|con)|excepte|except )/.test(s)) return null;
  if (/(promet|promes|promis)/.test(s) && /(no (me |ha )?lleg|no (m )?arrib|not? arriv|hasn t arriv|doesn t arriv)/.test(s))
    return {
      clase: 'promesa', prohibe: false,
      cuando: L('Prometes algo y no llega a tiempo', 'Promets una cosa i no arriba a temps', 'You promise something and it doesn’t arrive in time'),
      comprueba: L('Que no lo hayas cumplido ya', 'Que no ho hagis complert ja', 'That you haven’t already done it'),
      hace: L('Te lo pone en Hoy con el mensaje escrito', 'T’ho posa a Avui amb el missatge escrit', 'Puts it in Today with the message written'), excepto: [],
    };
  const de = clase || (/valoraci|tasaci/.test(s) ? 'pidio_valoracion' : null);
  if (!de || !CUANDO[de]) return null;
  const prohibe = /(^| )(no|nunca|mai|never|don t) (les?|els?|li|se|me|send|mand|envi|write|escri)/.test(s);
  const dossier = /dossier/.test(s);
  return {
    clase: de, prohibe, cuando: CUANDO[de],
    comprueba: prohibe ? null : L('Que siga siendo cliente vuestro', 'Que segueixi sent client vostre', 'That they’re still your client'),
    hace: prohibe ? (dossier ? L('No le manda el dossier', 'No li envia el dossier', 'Never sends them the dossier') : L('No le escribe', 'No li escriu', 'Never writes to them')) : dossier ? DOSSIER : MENSAJE,
    excepto: [],
  };
}
/** En qué mensajes habría saltado cada clase. Es lo que enseña «probar». */
export const FAMILIAS = {
  pidio_valoracion: /valorar|valoracio|puede valer|que precio tendria/,
  intencion_venta_directa: /volem vendre|quiero vender|queremos vender/,
  mudanza_traslado: /nos vamos a vivir|hi anem a viure|nos mudamos|moving/,
  herencia_divorcio_cambio_vital: /dels meus pares|heredad|heretat/,
  propietario_confirmado: /mi piso de|el meu pis/,
  compro_hace_mas_3_anos: /hace (cuatro|cinco|diez) anos que/,
  menciona_hipoteca_carestia: /hipoteca/,
  inversor_multi_activo: /otro piso|tres pisos/,
  promesa: /te mando las fotos|cada semana te digo/,
};

// ── Preguntas: se contestan enseñando lo que hay escrito ────────────────────────────────────
const VACIAS = new Set('pregunta preguntado preguntat hablado parlat dicho quiere quieren alguno alguna que quien quienes cual cuales cuando cuanto cuantos donde como para por con sin los las una uno unos unas del este esta estos estas mes semana hoy ayer dijo dije dice sobre tengo tiene hay algo alguien amb qui quan quant quants sense dels les una aquest aquesta avui ahir who what when which where how many has have did the for and with about this that from month week today anyone asked preguntado preguntat pedido demanat pide'.split(' '));
const GENERICAS = new Set(['piso', 'pisos', 'flat', 'flats']); // en una inmobiliaria no distinguen a nadie
const SINONIMOS = { valoracion: 'valora', valoracio: 'valora', valuation: 'valora', precio: 'preci', terrace: 'terra', terraza: 'terra', terrassa: 'terra', papeles: 'cedula', documentos: 'cedula', bank: 'banc', banco: 'banc', hipoteca: 'hipotec', mortgage: 'hipotec', lift: 'ascensor', visitas: 'visit', visita: 'visit' };
const LETRA = [['', '', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis'], ['', '', 'Dues', 'Tres', 'Quatre', 'Cinc', 'Sis'], ['', '', 'Two', 'Three', 'Four', 'Five', 'Six']];

/** `suyos`: los clientes que ve quien pregunta. Nadie recibe una respuesta con clientes de otra persona. */
export function responde(texto, suyos, mensajes) {
  const s = llano(texto);
  const pila = (c) => llano(c.nombre.split(' ')[0]);
  const nombrado = suyos.find((c) => s.includes(pila(c)));
  const todas = s.split(/[^a-z0-9]+/).filter((p) => p.length > 3 && !VACIAS.has(p) && !/^(promet|quede|dije|promis)/.test(p) && !(nombrado && p === pila(nombrado))).map((p) => SINONIMOS[p] || p.slice(0, 7));
  const propias = todas.filter((p) => !GENERICAS.has(p));
  const claves = propias.length ? propias : todas;
  const prometi = /promet|quede|vaig quedar|promis|dije|vaig dir/.test(s);
  const halladas = [];
  for (const c of nombrado ? [nombrado] : suyos) {
    const cuantas = (x) => claves.filter((k) => llano(x.texto).includes(k)).length;
    const buenas = mensajes[c.id].filter((x) => x.de === (prometi ? 'agente' : 'contacto') && (claves.length ? cuantas(x) : !!nombrado));
    const mejor = Math.max(0, ...buenas.map(cuantas));
    const m = buenas.filter((x) => cuantas(x) === mejor).pop();
    if (m) halladas.push({ tiene: mejor, cliente: c.id, nombre: c.nombre, texto: null, cita: { texto: `«${m.texto}»`, fecha: m.fecha, mensaje: m.id, chat: c.id }, de: m.de });
  }
  // Solo «lo han escrito» si está todo lo preguntado; si no, es lo más parecido y se dice.
  const maximo = Math.max(0, ...halladas.map((x) => x.tiene));
  const exactas = maximo === claves.length;
  halladas.splice(0, halladas.length, ...halladas.filter((x) => x.tiene === maximo).map(({ tiene, ...x }) => x));
  halladas.sort((a, b) => b.cita.fecha.localeCompare(a.cita.fecha));
  const n = halladas.length;
  return {
    intencion: 'busqueda',
    titular: n === 0
      ? L('No he encontrado nada escrito sobre eso.', 'No he trobat res escrit sobre això.', 'I found nothing written about that.')
      : !exactas ? L('Esto es lo más parecido.', 'Això és el que més s’hi assembla.', 'This is the closest I found.')
      : prometi && n === 1 ? L('Esto es lo que escribiste.', 'Això és el que vas escriure.', 'This is what you wrote.')
      : n === 1 ? L('Una persona lo ha escrito.', 'Una persona ho ha escrit.', 'One person wrote about it.')
        : L(`${LETRA[0][n] ?? n} personas lo han escrito.`, `${LETRA[1][n] ?? n} persones ho han escrit.`, `${LETRA[2][n] ?? n} people wrote about it.`),
    respuestas: halladas.slice(0, 6),
    nota: n ? L('Solo lo que está escrito en tus chats.', 'Només el que hi ha escrit als teus xats.', 'Only what is written in your chats.') : null,
  };
}

// ── Una visita contada en voz alta ──────────────────────────────────────────────────────────
const DIAS = [
  /domingo|diumenge|sunday/, /lunes|dilluns|monday/, /martes|dimarts|tuesday/, /miercoles|dimecres|wednesday/,
  /jueves|dijous|thursday/, /viernes|divendres|friday/, /sabado|dissabte|saturday/,
];
export function queDia(texto) {
  const s = llano(texto);
  if (/pasado manana|dema passat|day after tomorrow/.test(s)) return 2;
  if (/\bmanana\b|\bdema\b|tomorrow/.test(s) && !/por la manana|al mati|in the morning/.test(s)) return 1;
  if (/\bhoy\b|\bavui\b|today/.test(s)) return 0;
  const i = DIAS.findIndex((r) => r.test(s));
  if (i < 0) return null;
  for (let n = 1; n < 8; n++) if (new Date(el(n, '12:00')).getUTCDay() === i) return n;
  return null;
}
/** Lo que le frena, sin el «pero» con que venía enganchado. */
const sinPero = (s) => { const x = s.replace(/^(pero|però|but)\s+/i, '').replace(/[.\s]+$/, ''); return x.charAt(0).toUpperCase() + x.slice(1); };

/** Lo que se lleva de lo que has dictado, sin guardar nada. */
export function lee(dictado) {
  const frases = dictado.split(/(?<=[.!?])\s+|,\s+(?=pero|però|but)/i).map((x) => x.trim()).filter(Boolean);
  const valorado = [];
  const fricciones = [];
  const promesas = [];
  for (const f of frases) {
    const s = llano(f);
    if (/(le mando|le enviar|le mandar|he quedado|le llamo|li envio|li enviar|he quedat|li truc|i ll send|i will send|i ll call|promised)/.test(s)) promesas.push({ texto: f, dias: queDia(f), fecha_ambigua: false });
    else if (/(no le|le frena|le preocupa|falta|pero|no li|el frena|la frena|li preocupa|\bbut\b|worrie|missing|echa de menos|troba a faltar)/.test(s)) fricciones.push(sinPero(f));
    else if (/(gusta|gustado|encanta|agrada|agradat|encanten|loved|liked|likes)/.test(s)) valorado.push(f);
  }
  return { resumen: { valorado, fricciones, interes: null }, promesas };
}
