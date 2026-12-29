// Entender una frase, versión de demostración: reglas pequeñas y honestas.
// En la app conectada esto lo hace el servidor (`POST habla`, `reglas/dictar`, `preguntas`, `visitas`).
import { L } from './mundo.js';
import { el } from './tiempo.js';

export const llano = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');

// ── Lo que se niega ─────────────────────────────────────────────────────────────────────────
// Una prohibición leída como orden hace lo contrario de lo que han pedido. Solo cuenta el «no» que cae sobre lo que haría
// Veta: en «si no me contestan, avísame» se niega otra cosa. Todo va sobre el texto ya llano.
const PRON = '(?:(?:me|te|se|le|les|lo|la|los|las|li|els|el|em|et|es|ho|hi|en|n|l|m|ya|mas|mes) )*';
const HAGAS = '(?:mand(?:es|eis|ar\\w*)|envi(?:es|eis|is|eu|ar\\w*)|escrib(?:as|ais|ir\\w*)|escrig(?:uis|ueu)|escriure\\w*|prepar(?:es|eis|is|eu|ar\\w*)|recuerdes|record(?:eis|is|eu|ar\\w*)|avis(?:es|eis|is|eu|ar\\w*)|propon(?:gas|gais|er\\w*)|propos(?:is|eu|ar\\w*)|pas(?:es|eis|sis|seu|ar\\w*|sar\\w*)|dej(?:es|eis|ar\\w*)|deix(?:is|eu|ar\\w*)|pong(?:as|ais)|posis|llam(?:es|eis|ar\\w*)|truquis|trucar\\w*|resum(?:as|ais|ir\\w*)|hagas|facis)';
const ENVIO = '(?:dossier|mensajes?|missatges?|resumen|resum|informe|recordatorios?|recordatoris?|avisos?|envios?|enviaments?|nada|res|messages?|summary|report|reminders?)';
const WRITE = '(?:send|write|text|message|remind|prepare|offer|get|leave|give|tell)';
const NIEGAN = [
  `\\b(?:no|nunca|jamas|mai|ni|tampoco|tampoc) ${PRON}${HAGAS}\\b`,
  `\\b(?:nadie|ningun[oa]?|ningu|cap)\\b[^,.]*\\b${HAGAS}\\b`,
  `\\b${ENVIO} a (?:nadie|ningu|ningun|ninguno|cap)\\b`,
  `\\b(?:nada|res) (?:de|d) ${HAGAS}\\b`,
  `\\bque (?:nadie|ningu|no) ${PRON}(?:mande|envie|envii|escriba|escrigui|prepare|prepari)\\b`,
  `\\b(?:olvida\\w*|oblid\\w*|se acabo|s ha acabat|deja|dejad|deixa|deixeu|para|parad|atura|basta|prou|evita\\w*|cancela\\w*|cancel la\\w*|anula\\w*|suspende\\w*|suspen|frena\\w*)(?: (?:ya|lo|la|el|los|las|de|del|d|l|t|te|os|us|que|aixo|eso)){0,3} (?:${HAGAS}|${ENVIO})\\b`,
  `(?<!\\b(?:they|we|you|i|people|clients|who) )\\b(?:never|don t|do not) (?:ever )?${WRITE}\\b`,
  `(?<!\\b(?:if|when) )\\bnobody ${WRITE}s?\\b`,
  `\\b(?:stop|quit|avoid) (?:sending|writing|texting|messaging|reminding|preparing|offering|getting|leaving|giving|telling)\\b`,
  `\\b(?:forget|cancel|skip|hold) (?:about )?(?:the )?${ENVIO}\\b`,
].map((x) => new RegExp(x));
/** «No olvides mandarlo» y «no dejes de mandarlo» mandan: la doble negación se quita antes de mirar. Y «al cap de dos dies» es un plazo. */
const sinDobles = (s) => s.replace(/\b(que )?no (se )?(me |te |os |t |us )?(olvid|oblid)\w* (de |d )?|\bno (dej|deix)\w* (de|d) |\bal cap (de|d) |\b(don t|do not|never) forget (to )?/g, ' ');
const niega = (s) => NIEGAN.some((r) => r.test(sinDobles(s)));
/** Lo que se niega de la situación, no de lo que haría Veta: «no me contestan», «cancela una visita», «sin respuesta». */
const DEL_CASO = new RegExp([
  '(no|ni|nadie|ningu|ningun\\w* \\w+|dej\\w+ de|deix\\w+ de|sin|sense) (me |em |ni |no |han? |hayan? |hagin? )*(contest|respon|respuesta|resposta|dig|escribe|escriu)\\w*',
  '(they|people|clients|someone|nobody|no one|who|doesn t|don t|didn t|hasn t|haven t|not) (don t |doesn t |not )?(\\w+ )?(answer|repl|respond)\\w*', '(they|clients|people|someone) (don t|doesn t|haven t|hasn t) \\w+', 'no reply',
  '(cancel|anul)\\w* (o anul\\w* |or \\w+ )?((una|la|las|su|el|els|les|l|the|a|an|seva) )*(visit\\w*|cita|cites|citas|viewing|appointment)',
  '(aun|todavia|encara) no', 'no (se |les?|li|els|l|lo|la)? ?(ha|han|he|haya\\w*|hagi\\w*) \\w+', 'nada mas', 'no se nada', 'no se res', 'no (estoy|este|hi soc|hi sigui)', 'no esper\\w*( mas| mes)?',
].map((x) => `\\b(?:${x})\\b`).join('|'), 'g');
/** Queda un «no» que no se sabe a qué toca: no se da por orden. Ninguna lista de prohibiciones está completa. */
const DUDA = /\b(no|ni|nunca|jamas|mai|nada|res|sin|sense|cap|ningun\w*|ningu|nadie|tampoco|tampoc|fuera|fora|quita\w*|treu|salta\w*|basta|prou|(se|s ha|ha) (ha )?(termin|acab)\w*|pas\w* del|guarda(te|t|os)|cero|zero|hold off|prohib\w*|olvid\w*|oblid\w*|para(lo|la|los)|para ya|deja(lo|la|d)?|deixa(ho)?|cancel\w*|anul\w*|suspen\w*|fren\w*|evita\w*|never|not|don t|nobody|none|without|stop|skip|forget|avoid|instead|except\w*|salvo|menos|menys|excepto)\b/;
const dudosa = (s) => DUDA.test(sinDobles(s).replace(DEL_CASO, ' '));
/** «En vez de eso, esto otro»: son dos cosas a la vez y aquí no se sabe leer cuál manda. Se dice. */
const CAMBIA = /\b(en vez de|en lugar de|en lloc d|instead of|rather than|sin (mandar|enviar|escribir)|sense (enviar|escriure)|without (sending|writing))/;
/** De quién habla: de cualquiera que haga algo, no de una persona con su nombre. */
const DE_CUALQUIERA = /\b(a (los|las|quien|quienes|nadie|ningun\w*|cualquiera)|al que|als? qu|a qui|a ningu|(los|las|els|les) que|cuando|quan|si|siempre|sempre|cada|when(ever)?|if|any(one|body)|someone|people|after (a|every|each))\b/;

export function intencion(texto) {
  const s = llano(texto).trim();
  if (/^(recuerda(me)?|recorda|remind|apunta|que no se me olvide)/.test(s)) return 'recordatorio';
  if (/(vengo de|acabo de|vinc de|acabo d|hemos visto|hem vist|just (came|showed|saw|visited)|acabamos de)/.test(s)) return 'visita';
  if (/^(a (los|las|quien|quienes)|als? qu|a qui|cuando|quan |si |siempre|sempre|cada|despues de|despres de|no escribas|no escriguis|que nadie|que ningu|nadie |nobody |when(ever)? (someone|a |any|they|clients|people)|if |always|after every|never|don t)/.test(s) && !/\?/.test(s)) return 'orden';
  if (!/\?/.test(s) && (niega(s) || dudosa(s) || sinDobles(s) !== s) && DE_CUALQUIERA.test(s) && DISPARA.some(([r]) => r.test(s))) return 'orden';
  if (/\?|^(quien|qui |cuant|quant|cuando|quan|que |donde|on |who|how|when|what|which|cual)/.test(s)) return 'pregunta';
  return 'nota';
}

// ── Órdenes: qué la dispara, qué comprueba y qué hace ───────────────────────────────────────
const DISPARA = [
  [/valor|tasaci|cuanto vale|cuanto puede valer|quant val|preu del|worth|valuation/, 'valora', L('Alguien te pide una valoración', 'Algú et demana una valoració', 'Someone asks you for a valuation'), L('Que no se lo hayas mandado ya', 'Que no li hagis enviat ja', 'That you haven’t sent it already')],
  [/no (me |em )?(contest|respon|dig)|no (escribe|escriu)\b|(nadie|ningu|ningun\w* \w+) (me |em |no )*(contest|respon)|(dej|deix)\w+ de (contest|respon)|(sin|sense) (contest|respon|respuesta|resposta)|no se (nada|res) d|silen|(doesn|don) t (answer|reply)|no reply/, 'calla', L('Pasan días sin respuesta', 'Passen dies sense resposta', 'Days go by without a reply'), L('Que no hayáis hablado por otro lado', 'Que no hàgiu parlat per una altra banda', 'That you haven’t talked elsewhere')],
  [/volver a ver|verlo otra vez|repetir (la )?visita|tornar.{0,4}a veure|segunda visita|segona visita|see (it|a flat|the flat) again|second visit/, 'repite', L('Alguien quiere volver a ver un piso', 'Algú vol tornar a veure un pis', 'Someone wants to see a flat again'), L('Que el piso siga disponible', 'Que el pis segueixi disponible', 'That the flat is still available')],
  [/visita|visit|viewing/, 'visita', L('Cuentas cómo ha ido una visita', 'Expliques com ha anat una visita', 'You tell me how a visit went'), L('Que el piso tenga propietario', 'Que el pis tingui propietari', 'That the flat has an owner on file')],
];
/** Dos horas para proponer, no «al cabo de dos horas». */
const DOS_HORAS = /(?<!\b(?:al cap de|al cabo de|dins de|dentro de|pasadas|despues de|a las|en|after|in|within) )(dos hora|dues hores|two times)/;
const HACE = [
  [/dossier/, L('Te deja escrito el mensaje con el dossier', 'Et deixa escrit el missatge amb el dossier', 'Leaves the message with the dossier written')],
  [DOS_HORAS, L('Te prepara dos horarios para proponer', 'Et prepara dos horaris per proposar', 'Gets two times ready to offer')],
  [/resum|informe|summary|report/, L('Te escribe el resumen para el propietario', 'T’escriu el resum per al propietari', 'Writes the summary for the owner')],
  [/recuerd|recorda|avis|remind|tell me/, L('Te lo pone en Hoy con un mensaje escrito', 'T’ho posa a Avui amb un missatge escrit', 'Puts it in Today with a message ready')],
  [/manda|envi|escrib|escri|prepar|send|write/, L('Te deja escrito el mensaje', 'Et deixa escrit el missatge', 'Leaves the message written')],
];
const NO_TOCA = L('No preparo nada: lo llevas tú', 'No preparo res: ho portes tu', 'I won’t prepare anything: it’s yours');
const SIN_DOSSIER = L('No preparo el dossier ni lo envío', 'No preparo el dossier ni l’envio', 'I won’t prepare the dossier or send it');
const ESCRIBIR = /\b(escrib|escrig|escriu|write|text|message)/;

// ── La pregunta de antes de guardar: dice entero lo que va a hacer, y nada más ──────────────
export const SI = L('Sí, prepáralo', 'Sí, prepara-ho', 'Yes, prepare it');
export const NO = L('No, no es eso', 'No, no és això', 'No, that’s not it');
const PREGUNTA = [
  [/dossier/, L('te deje escrito el mensaje con el dossier', 'et deixi escrit el missatge amb el dossier', 'write the message with the dossier for you')],
  [DOS_HORAS, L('te prepare dos horarios para proponer', 'et prepari dos horaris per proposar', 'get two times ready to offer')],
  [/resum|informe|summary|report/, L('escriba el resumen para el propietario', 'escrigui el resum per al propietari', 'write the summary for the owner')],
  [/recuerd|recorda|avis|remind|tell me/, L('te lo ponga en Hoy con un mensaje escrito', 't’ho posi a Avui amb un missatge escrit', 'put it in Today with a message ready')],
  [/./, L('te deje escrito el mensaje', 'et deixi escrit el missatge', 'write the message for you')],
];
const CUANDO = {
  valora: L('cuando alguien pida una valoración', 'quan algú demani una valoració', 'When someone asks for a valuation'),
  calla: L('cuando alguien deje de contestar', 'quan algú deixi de contestar', 'When someone stops replying'),
  repite: L('cuando alguien quiera volver a ver un piso', 'quan algú vulgui tornar a veure un pis', 'When someone wants to see a flat again'),
  visita: L('después de cada visita', 'després de cada visita', 'After every viewing'),
};
const CIFRA = { un: 1, una: 1, uno: 1, one: 1, a: 1, dos: 2, dues: 2, two: 2, tres: 3, three: 3, cuatro: 4, quatre: 4, four: 4, cinco: 5, cinc: 5, five: 5, seis: 6, sis: 6, six: 6, siete: 7, set: 7, seven: 7, ocho: 8, vuit: 8, eight: 8, nueve: 9, nou: 9, nine: 9, diez: 10, deu: 10, ten: 10, quince: 15, quinze: 15, fifteen: 15 };
// En cada idioma: uno solo («una semana», «a la semana») y varios («días», «a los»).
const MEDIDA = [
  [/^(hor|hour)/, ['una hora', 'a la hora', 'horas', 'a las'], ['una hora', 'hores'], ['an hour', 'hours']],
  [/^(dia|die|day)/, ['un día', 'al día siguiente', 'días', 'a los'], ['un dia', 'dies'], ['a day', 'days']],
  [/^(seman|setman|week)/, ['una semana', 'a la semana', 'semanas', 'a las'], ['una setmana', 'setmanes'], ['a week', 'weeks']],
  [/^(mes|month)/, ['un mes', 'al mes', 'meses', 'a los'], ['un mes', 'mesos'], ['a month', 'months']],
];
/** El plazo que ha dicho, para que lo lea antes de decir que sí: `dura` («3 días») y `pasa` («a los 3 días»). */
const plazo = (texto) => {
  const s = texto.replace(DOS_HORAS, ' ');
  if (/al dia siguiente|al dia seguent|l endema|next day|day after/.test(s)) return { pasa: L('al día siguiente', 'l’endemà', 'the next day') };
  if (/mismo dia|mateix dia|same day/.test(s)) return { pasa: L('el mismo día', 'el mateix dia', 'the same day') };
  const x = s.match(/\b(\d{1,3}|[a-z]+) (horas?|hores|hours?|dias?|dies|days?|semanas?|setman(?:a|es)|weeks?|mes(?:es|os)?|months?)\b/);
  const n = x && (Number(x[1]) || CIFRA[x[1]]);
  if (!n) return null;
  const [, es, ca, en] = MEDIDA.find(([r]) => r.test(x[2]));
  return n === 1 ? { dura: L(es[0], ca[0], en[0]), pasa: L(es[1], `al cap d’${ca[0]}`, `after ${en[0]}`) }
    : { dura: L(`${n} ${es[2]}`, `${n} ${ca[1]}`, `${n} ${en[1]}`), pasa: L(`${es[3]} ${n} ${es[2]}`, `al cap de ${n} ${ca[1]}`, `after ${n} ${en[1]}`) };
};
const pregunta = (s, familia) => {
  const hace = PREGUNTA.find(([r]) => r.test(s))[1].__l;
  const p = plazo(s);
  const calla = familia === 'calla' && p?.dura?.__l;
  const cuando = calla ? L(`cuando alguien lleve ${calla.es} sin contestar`, `quan algú porti ${calla.ca} sense contestar`, `When someone hasn’t replied for ${calla.en}`).__l : CUANDO[familia].__l;
  const [es, ca, en] = ['es', 'ca', 'en'].map((i) => (p && !calla ? ` ${p.pasa.__l[i]}` : ''));
  return L(`¿Quieres que, ${cuando.es}, ${hace.es}${es}?`, `Vols que, ${cuando.ca}, ${hace.ca}${ca}?`, `${cuando.en}, do you want me to ${hace.en}${en}?`);
};
/** `clase`: la pregunta que se está contestando ya dice qué la dispara. */
export function interpreta(texto, clase) {
  const s = llano(texto);
  if (CAMBIA.test(s)) return null;
  const no = niega(s);
  const d = DISPARA.find(([r]) => r.test(s)) || DISPARA.find(([, familia]) => clase === 'visita_repetida' && familia === 'repite');
  if (no && d) return { familia: d[1], prohibe: true, cuando: d[2], comprueba: null, hace: /dossier/.test(s) ? SIN_DOSSIER : NO_TOCA, excepto: [] };
  if (!no && dudosa(s)) return null;
  if (no && ESCRIBIR.test(s))
    return { familia: 'limite', prohibe: true, cuando: L('Cuando toque escribir a un cliente', 'Quan toqui escriure a un client', 'When it’s time to write to a client'), comprueba: L('El día y la hora', 'El dia i l’hora', 'The day and the time'), hace: L('Nada sale en ese rato: espera al siguiente momento bueno', 'No surt res en aquesta estona: espera el següent moment bo', 'Nothing goes out then: it waits for the next good moment'), excepto: [] };
  const h = HACE.find(([r]) => r.test(s));
  if (!d || !h) return null;
  return { familia: d[1], cuando: d[2], comprueba: d[3], hace: h[1], excepto: [], pregunta: pregunta(s, d[1]) };
}
export const FAMILIAS = {
  valora: /valor|precio tendr|valer|val hoy|preu/,
  calla: /ya te digo|et dic alguna|t.?escric/,
  repite: /again|volver a ver|verlo otra vez|tornar.{0,4}a veure|segunda visita|segona visita/,
  visita: /agradat|gusto mucho|loved/,
};

// ── Preguntas: se contestan enseñando lo que hay escrito ────────────────────────────────────
const VACIAS = new Set('pregunta preguntado preguntat hablado parlat dicho quiere quieren alguno alguna que quien quienes cual cuales cuando cuanto cuantos donde como para por con sin los las una uno unos unas del este esta estos estas mes semana hoy ayer dijo dije dice sobre tengo tiene hay algo alguien amb qui quan quant quants sense dels les una aquest aquesta avui ahir who what when which where how many has have did the for and with about this that from month week today anyone asked pedido demanat pide'.split(' '));
const GENERICAS = new Set(['piso', 'pisos', 'flat', 'flats']); // en una inmobiliaria no distinguen a nadie
const SINONIMOS = { valoracion: 'valora', valoracio: 'valora', valuation: 'valora', precio: 'preci', terrace: 'terra', terraza: 'terra', terrassa: 'terra', papeles: 'cedula', documentos: 'cedula', bank: 'banc', banco: 'banc', hipoteca: 'hipotec', lift: 'ascensor', visitas: 'visit', visita: 'visit' };

const LETRA = [['', '', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis'], ['', '', 'Dues', 'Tres', 'Quatre', 'Cinc', 'Sis'], ['', '', 'Two', 'Three', 'Four', 'Five', 'Six']];
export function responde(texto, mundo) {
  const s = llano(texto);
  const nombrado = Object.values(mundo.clientes).find((c) => s.includes(llano(c.nombre.split(' ')[0])));
  const palabras = s.split(/[^a-z0-9]+/).filter((p) => p.length > 3 && !VACIAS.has(p)).map((p) => SINONIMOS[p] || p.slice(0, 7));
  const nombrePropio = nombrado && llano(nombrado.nombre.split(' ')[0]).slice(0, 7);
  const todas = palabras.filter((p) => p !== nombrePropio && !/^(promet|quede|dije|promis)/.test(p));
  const propias = todas.filter((p) => !GENERICAS.has(p));
  const claves = propias.length ? propias : todas;
  const cuantas = (m) => claves.filter((k) => llano(m.texto).includes(k)).length;
  const prometi = /promet|quede|vaig quedar|promise|dije|vaig dir/.test(s);
  const halladas = [];
  for (const c of Object.values(mundo.clientes)) {
    if (nombrado && c !== nombrado) continue;
    const filas = mundo.mensajes[c.id];
    const buenas = filas.filter((m) => m.de === (prometi ? 'agente' : 'contacto') && (claves.length ? cuantas(m) : !!nombrado));
    const mejor = Math.max(0, ...buenas.map(cuantas));
    const m = buenas.filter((x) => cuantas(x) === mejor).pop();
    if (m) halladas.push({ tiene: mejor, cliente: c.id, nombre: c.nombre, texto: null, cita: { texto: m.texto, fecha: m.fecha, mensaje: m.id, chat: c.id, de: m.de } });
  }
  // Solo «lo han escrito» si está todo lo preguntado; si no, es lo más parecido y se dice.
  const maximo = Math.max(0, ...halladas.map((x) => x.tiene));
  const exactas = maximo === claves.length;
  halladas.splice(0, halladas.length, ...halladas.filter((x) => x.tiene === maximo).map(({ tiene, ...x }) => x));
  halladas.sort((a, b) => b.cita.fecha.localeCompare(a.cita.fecha));
  const n = halladas.length;
  return {
    intencion: 'buscar',
    titular: n === 0
      ? L('No he encontrado nada escrito sobre eso.', 'No he trobat res escrit sobre això.', 'I found nothing written about that.')
      : !exactas ? L('Esto es lo más parecido.', 'Això és el que més s’hi assembla.', 'This is the closest I found.')
      : n === 1
        ? L('Una persona lo ha escrito.', 'Una persona ho ha escrit.', 'One person wrote about it.')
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
export const quienEs = (texto, mundo) => Object.values(mundo.clientes).find((c) => llano(texto).includes(llano(c.nombre.split(' ')[0]))) || null;

/** Lo que le frena, sin el «pero» con que venía enganchado. */
export const sinPero = (s) => { const x = s.replace(/^(pero|però|but)\s+/i, '').replace(/[.\s]+$/, ''); return x.charAt(0).toUpperCase() + x.slice(1); };

export function acta(texto, mundo) {
  const frases = texto.split(/(?<=[.!?])\s+|,\s+(?=pero|però|but)/i).map((x) => x.trim()).filter(Boolean);
  const valorado = [];
  const frena = [];
  const promesas = [];
  for (const f of frases) {
    const s = llano(f);
    if (/(le mando|le enviar|le mandar|he quedado|le llamo|li envio|li enviar|he quedat|li truc|i ll send|i will send|i ll call|promised)/.test(s)) {
      const n = queDia(f);
      promesas.push({ texto: f, cuando: n == null ? null : el(n, '19:00') });
    } else if (/(no le|le frena|le preocupa|falta|pero|no li|el frena|li preocupa|pero|but|worried|missing|echa de menos|troba a faltar)/.test(s)) frena.push(sinPero(f));
    else if (/(gusta|gustado|encanta|agrada|agradat|encanten|loved|liked|likes)/.test(s)) valorado.push(f);
  }
  const c = quienEs(texto, mundo);
  const piso = /verdi/i.test(texto) ? 'Verdi' : /sants/i.test(texto) ? 'Sants' : /poblenou/i.test(texto) ? 'Poblenou' : /gervasi|ático|àtic/i.test(texto) ? 'Sant Gervasi' : /olla|torrent/i.test(texto) ? 'Torrent de l’Olla' : null;
  return { inmueble: piso, cliente: c?.id ?? null, nombre: c?.nombre ?? null, valorado, frena, promesas, dictado: texto };
}
