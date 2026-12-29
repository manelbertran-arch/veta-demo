// El mundo de la demostración: una oficina inventada de Barcelona. Ningún nombre ni teléfono es real.
// Lo que dice Veta va en tres idiomas (L). Lo que dice un cliente va una vez, tal como lo escribió.
import { el, laborable, domingo, nombreDia, semanaCerrada } from '../tiempo.js';

export const L = (es, ca, en) => ({ __l: { es, ca, en } });

export function creaMundo() {
  const v1 = laborable(1);
  const v2 = laborable(2);
  const dl = (n) => nombreDia(n, 'ca');
  const di = (n) => nombreDia(n, 'es');

  // ── Las conversaciones ────────────────────────────────────────────────────────────────────
  // [días, hora, quién ('c' cliente · 'a' agente), texto, tipo]
  const chats = {
    marta: [
      [-34, '11:05', 'c', 'Bon dia! Soc la Marta, la veïna de l’Anna del carrer Verdi. M’ha dit que vau vendre el seu pis.'],
      [-34, '11:20', 'a', 'Bon dia Marta! Sí, amb l’Anna va anar molt bé. Com et puc ajudar?'],
      [-34, '11:26', 'c', 'De moment només ho estem pensant. El pis era dels meus pares.'],
      [-34, '11:31', 'a', 'Cap pressa. Quan ho tingueu clar m’ho dius i ho mirem amb calma.'],
      [-2, '19:42', 'c', 'Hola Laura! Al final sí que volem vendre el pis de Verdi. Ens el podríeu valorar aviat?'],
      [-2, '19:43', 'c', 'Som tres germans i voldríem tenir un preu clar abans de parlar-ne.'],
    ],
    elena: [
      [-9, '18:10', 'c', 'Hola Laura, buscamos algo de tres habitaciones por Gràcia. Con terraza, aunque sea pequeña.'],
      [-9, '18:12', 'c', 'Lo que no quiero es un cuarto sin ascensor, que voy con carrito.'],
      [-9, '18:30', 'a', 'Perfecto, Elena. Tengo un ático en Sant Gervasi con terraza y ascensor. ¿Lo vemos?'],
      [-4, '12:02', 'c', 'Nos gustó mucho el ático. ¿Tienes fotos de la terraza para enseñárselas a mi madre?'],
      [-4, '12:15', 'a', 'Sí, esta tarde te mando las fotos de la terraza.'],
      [-1, '20:05', 'c', 'Si me llamas, mejor después de las seis, que antes estoy en el cole.'],
    ],
    pere: [
      [-58, '16:20', 'c', 'Me gustaría saber qué precio tendría hoy mi piso de Torrent de l’Olla.'],
      [-20, '10:00', 'a', 'Pere, ya está publicado el piso de Torrent de l’Olla.'],
      [-20, '10:12', 'c', 'Gracias, Laura. ¿Me irás contando?'],
      [-20, '10:13', 'a', 'Claro. Cada semana te digo quién ha ido y qué han dicho.'],
      [-1, '09:12', 'c', 'Buenos días Laura, ¿cómo va lo del piso? ¿Ha ido alguien esta semana?'],
    ],
    jordi: [
      [-8, '13:40', 'c', 'Hola, hem vist el pis de Torrent de l’Olla al vostre web. El podríem visitar?'],
      [-8, '13:52', 'a', 'I tant! Us va bé a les 18 h?'],
      [-3, '19:20', 'c', `Ens ha agradat molt la llum. Ho parlo amb la Clara i ${dl(2)} et dic alguna cosa.`],
      [-3, '19:31', 'a', 'Perfecte Jordi, sense pressa.'],
    ],
    laia: [
      [-15, '09:48', 'c', 'Seria el nostre primer pis. Encara no sabem fins on ens arriba la hipoteca.'],
      [-5, '17:05', 'c', 'El banc ens contesta la setmana que ve. Quan sàpiga alguna cosa t’escric.'],
      [-5, '17:22', 'a', 'Molt bé, Laia. Si baixa de preu el de Sants, t’aviso el primer dia.'],
    ],
    albert: [
      [-7, '11:15', 'a', 'Albert, per publicar el pis em falta la cèdula d’habitabilitat.'],
      [-1, '21:10', 'c', 'La cèdula la tinc a casa dels pares. Aquest cap de setmana la busco i te l’envio.'],
    ],
    nuria: [
      [-19, '12:30', 'c', 'Nos encajaría algo así, pero con una habitación más.'],
      [-12, '17:30', 'c', 'Lo estoy pensando, ya te digo algo.'],
      [-12, '17:41', 'a', 'Claro, Núria. Aquí estoy.'],
      [-6, '19:05', 'c', '¿Tenéis algo más grande por la misma zona?'],
    ],
    sergi: [
      [-6, '10:10', 'c', 'Hola, llamo por el piso de Sants. ¿Sigue disponible?'],
      [0, '08:35', 'c', '¿A qué hora era la visita?'],
      [0, '08:52', 'a', 'A las 17:30, en el portal. Te paso la ubicación.'],
    ],
    carme: [
      [-27, '09:30', 'c', 'Ens podríeu fer una valoració del local?'],
      [-26, '10:00', 'a', 'Bon dia Carme! T’envio el dossier i ho parlem.'],
      [-3, '18:05', 'c', 'M’han ofert feina a València i hi anem a viure al setembre.'],
      [-3, '18:22', 'a', 'Enhorabona, Carme! Ho tenim en compte.'],
      [0, '08:58', 'c', 'Ja tinc la nota simple, te la passo.'],
      [0, '09:06', 'a', 'Rebuda. Gràcies, Carme!'],
    ],
    emma: [
      [-16, '15:02', 'c', 'Hi Laura! We loved the place in Poblenou. Is the terrace shared?'],
      [-16, '15:20', 'a', 'Hi Emma! It’s private, all yours.'],
      [-2, '18:40', 'c', 'Great. We are flying in next week, could we see it again?'],
      [-2, '18:55', 'a', 'Of course! Tell me the day and I’ll be there.'],
    ],
    joan: [
      [-41, '19:15', 'c', 'De momento lo dejamos, que hemos tenido lío en el trabajo.'],
      [-41, '19:20', 'a', 'Tranquilo, Joan. Cuando queráis lo retomamos.'],
    ],
    ramon: [
      [-44, '12:00', 'c', '¿Cuánto creéis que puede valer un piso en la calle Escorial?'],
      [-43, '09:40', 'a', 'Buenos días, Ramon. Te he mandado el dossier. ¿Lo miramos juntos?'],
      [-5, '13:20', 'c', 'Al final nos vamos a vivir a Girona en verano, así que el piso se quedará vacío.'],
      [-5, '13:41', 'a', '¡Qué cambio, Ramon! Cuando quieras lo hablamos con calma.'],
    ],
    // Los que no lleva nadie todavía: solo dirección puede dárselos a alguien.
    toni: [[-1, '18:22', 'c', 'Hola, ¿el local de Sants sigue libre? Me gustaría verlo esta semana.']],
    carmen: [[-2, '12:10', 'c', 'Buenas, tenía una visita en Sant Gervasi y no sé con quién hablar ahora.']],
    pau: [[-3, '20:31', 'c', 'Bona tarda, busco un pis pel Poblenou de dues habitacions. Teniu alguna cosa?']],
    lucia: [
      [-10, '10:05', 'c', 'Hola Montse, al final nos quedamos en el piso de siempre. ¡Gracias por todo!'],
      [-10, '10:20', 'a', 'Gracias a ti, Lucía. Aquí me tienes para lo que haga falta.'],
      [-4, '17:10', 'c', 'Montse, lo hemos vuelto a hablar y sí: queremos vender el piso.'],
      [-4, '17:32', 'a', 'Me alegro, Lucía. Lo vemos juntas esta semana.'],
    ],
  };
  const mensajes = {};
  for (const [chat, filas] of Object.entries(chats))
    mensajes[chat] = filas.map(([n, h, de, texto], i) => ({
      id: `${chat}${i + 1}`, de: de === 'c' ? 'contacto' : 'agente', fecha: el(n, h), tipo: 'texto', texto,
      transcrito: false, omitido: false, borrado: false, marcado: false,
    }));
  const cita = (chat, i) => {
    const m = mensajes[chat][i - 1];
    return { texto: `«${m.texto}»`, fecha: m.fecha, mensaje: m.id, chat };
  };

  // ── Los clientes: quién lleva a cada uno (`null`, nadie) ──────────────────────────────────
  const persona = (id, nombre, lleva = 'laura') => [id, { id, nombre, lleva }];
  const clientes = Object.fromEntries([
    persona('marta', 'Marta Puig'), persona('elena', 'Elena Vives'), persona('pere', 'Pere Soler'),
    persona('jordi', 'Jordi Ferrer'), persona('laia', 'Laia Casas'), persona('albert', 'Albert Roca'),
    persona('nuria', 'Núria Camps'), persona('sergi', 'Sergi Mas'), persona('carme', 'Carme Font'),
    persona('emma', 'Emma Clarke'), persona('joan', 'Joan Serra'), persona('ramon', 'Ramon Vila'),
    persona('toni', 'Toni Ribas', null), persona('carmen', 'Carmen López', null), persona('pau', 'Pau Ríos', null),
    persona('lucia', 'Lucía Gómez', 'montse'),
  ]);

  // ── Hoy: lo que ya está preparado. `motivo` es una de las seis frases cerradas del servidor ─
  const tarjeta = (id, motivo, de, borrador) => ({
    id, orden: 0, tipo: 'seller', nombre: clientes[id].nombre, motivo, estado: 'pendiente', cita: de,
    borrador, borrador_integro: true, borrador_sello: `sello-${id}-1`, audio_revisado: null,
  });
  const hoy = [
    tarjeta('marta', 'Señal fresca (últimos 7 días)', cita('marta', 5),
      `Hola Marta! Que bé que m’ho diguis. Et va bé que passi ${dl(v1)} a les 17 h o ${dl(v2)} a les 11 h? Amb mitja hora en tinc prou per dir-vos un preu clar, i així ho parleu els tres amb una xifra a la mà. Una abraçada, Laura`),
    tarjeta('elena', 'Promesa vencida sin cumplir', cita('elena', 5),
      `Elena, perdona el retraso. Te paso ahora las fotos de la terraza para que las vea tu madre. Si os sigue encajando, ¿lo volvemos a ver el ${di(v2)} a las 18:30? Un abrazo, Laura`),
    tarjeta('pere', 'Seguimiento', cita('pere', 5),
      `Buenos días, Pere. Esta semana lo han visto dos familias. A las dos les ha gustado la luz; a una le frena que no haya trastero. La otra me dice algo el ${di(2)}. ¿Te llamo el ${di(v1)} a las 10 y te lo cuento bien? Un abrazo, Laura`),
  ];

  // ── Lo que vigila: lo que prometió la agente, quien espera respuesta y las fechas que le dieron ─
  const cosa = (clase, chat, i, x = {}) => ({
    id: null, clase, cliente: chat, nombre: clientes[chat].nombre, dias: null, cuando: null, vencida: false, cita: cita(chat, i), puede: [], ...x,
  });
  const cerrable = (id) => ({ id, puede: ['cumplida', 'ya_no_aplica'] });
  const vigilo = [
    cosa('promesa', 'elena', 5, { ...cerrable('p1'), cuando: el(-4, '20:00'), vencida: true }),
    cosa('espera', 'nuria', 4, { dias: 6 }),
    cosa('plazo', 'jordi', 3, { cuando: el(2, '20:00') }),
    cosa('plazo', 'albert', 2, { cuando: el(domingo(-1), '20:00') }),
    cosa('promesa', 'laia', 3, cerrable('p2')),
  ];

  // ── Las reglas. `clase` y `duena` son de la demostración: el servidor no las sirve ────────
  const regla = (x) => ({ version: 1, familia: x.regla, prohibe: false, veces: null, oficina: false, duena: 'laura', estado: 'activa', prueba: 'probada', excepto: [], ...x });
  const reglas = [
    regla({
      regla: 'dossier', clase: 'pidio_valoracion', frase: 'A los que pidan valoración, mándales el dossier al día siguiente.', dictada: el(-102, '18:05'), paso: 2, veces: 23,
      cuando: L('Alguien te pide una valoración', 'Algú et demana una valoració', 'Someone asks you for a valuation'),
      hace: L('Te deja escrito el mensaje con el dossier', 'Et deixa escrit el missatge amb el dossier', 'Leaves the message with the dossier written'),
    }),
    regla({
      regla: 'promesas', clase: 'promesa', frase: 'Cuando prometa algo y no llegue en dos días, déjame escrito un mensaje.', dictada: el(-74, '09:12'), paso: 3, veces: 31,
      cuando: L('Prometes algo y pasan dos días sin que llegue', 'Promets una cosa i passen dos dies sense que arribi', 'You promise something and two days go by without it'),
      hace: L('Te lo pone en Hoy con el mensaje escrito', 'T’ho posa a Avui amb el missatge escrit', 'Puts it in Today with the message written'),
      excepto: ['Joan Serra'],
    }),
    regla({
      regla: 'hipoteca', clase: 'menciona_hipoteca_carestia', frase: 'Cuando alguien hable de la hipoteca, déjame escrito un mensaje.', dictada: el(-41, '20:14'), paso: 2, veces: 18, oficina: true, duena: 'montse',
      cuando: L('Alguien habla de la hipoteca', 'Algú parla de la hipoteca', 'Someone brings up the mortgage'),
      hace: L('Deja escrito el mensaje a quien lleva al cliente', 'Deixa escrit el missatge a qui porta el client', 'Leaves the message written for whoever handles the client'),
    }),
    regla({
      regla: 'venta', clase: 'intencion_venta_directa', frase: 'Cuando alguien quiera vender, déjame escrito un mensaje.', dictada: el(-20, '09:30'), paso: 2, veces: 1, duena: 'montse', esperado: { denominador_previsto: 10, disparos_esperados: 2, aciertos_minimos: 1, falsos_positivos_max: 1 },
      cuando: L('Alguien quiere vender', 'Algú vol vendre', 'Someone wants to sell'),
      hace: L('Te deja escrito el mensaje', 'Et deixa escrit el missatge', 'Leaves the message written'),
    }),
    regla({
      regla: 'herencia', clase: 'herencia_divorcio_cambio_vital', frase: 'A quien acaba de heredar, no le mandes el dossier.', dictada: el(-96, '20:40'), paso: null, prohibe: true, oficina: true, duena: 'montse',
      cuando: L('Alguien acaba de heredar', 'Algú acaba d’heretar', 'Someone has just inherited'),
      hace: L('No le manda el dossier a nadie en esa situación', 'No envia el dossier a ningú en aquesta situació', 'Never sends the dossier to anyone in that situation'),
    }),
  ];
  for (const r of reglas) r.comprueba = r.prohibe ? null : r.clase === 'promesa' ? L('Que no lo hayas cumplido ya', 'Que no ho hagis complert ja', 'That you haven’t already done it') : L('Que siga siendo cliente vuestro', 'Que segueixi sent client vostre', 'That they’re still your client');

  // ── Lo que ha aprendido: de las veces que le corrigieron ──────────────────────────────────
  const aprendido = [
    { id: 'c0', clase: 'correccion', tipo: 'seller', sube: null, texto: '«Hola Carme! Ja la tinc. Dilluns et truco i ho tanquem. Una abraçada, Laura»', desde: el(-2) },
  ];
  // Lo que le contaron dos personas esta semana y nadie le ha dicho qué hacer con ello.
  const ensename = [{ clase: 'mudanza_traslado', clientes: 2, casos: [{ cliente: 'carme', nombre: 'Carme Font', cita: cita('carme', 3) }, { cliente: 'ramon', nombre: 'Ramon Vila', cita: cita('ramon', 3) }] }];
  const [desde, hasta] = semanaCerrada();
  const semana = { desde, hasta, avisos: 14, motivo: null };

  const visitas = [
    { id: 'vis1', inmueble: 'Torrent de l’Olla', fecha: el(-3, '18:20').slice(0, 10), guardada: el(-3, '18:20'), propietario: 'pere', cliente: 'jordi', nombre: 'Jordi Ferrer', ocurrida: 'si', resumen: { valorado: ['La llum del menjador'], fricciones: ['Troba a faltar un traster'], interes: null }, promesas: [] },
    { id: 'vis2', inmueble: 'Sant Gervasi', fecha: el(-5, '11:00').slice(0, 10), guardada: el(-5, '11:00'), propietario: null, cliente: 'elena', nombre: 'Elena Vives', ocurrida: 'si', resumen: { valorado: ['La terraza, para cenar fuera'], fricciones: ['Quiere que la vea su madre'], interes: null }, promesas: [] },
  ];

  const equipo = [
    { persona: 'anna', nombre: 'Anna Costa' }, { persona: 'david', nombre: 'David Mas' }, { persona: 'laura', nombre: 'Laura Martí' },
    { persona: 'marc', nombre: 'Marc Vidal' }, { persona: 'montse', nombre: 'Montse Ribas' },
  ];

  return { clientes, mensajes, hoy, cerradas: 2, vigilo, reglas, aprendido, ensename, sinEntender: [], semana, visitas, equipo, sinNombre: 1, dictadas: {},
    // La cartera, como el primer día de una oficina: vacía. `parados: null` es «esto aún no lo sé», no «no hay ninguno».
    cartera: { pisos: [], agenda: [], operaciones: [], oficina: { camino: [0, 0, 0, 0, 0], sin_operacion: 0, parados: null }, n: 0 } };
}
/** Las fotos son de la demostración, no del contrato: el servidor real no las tiene. */
export const FOTOS = Object.fromEntries('Marta Puig,Elena Vives,Pere Soler,Jordi Ferrer,Laia Casas,Albert Roca,Núria Camps,Sergi Mas,Carme Font,Joan Serra,Ramon Vila,Laura Martí'.split(',').map((n) => [n, n.split(' ')[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')]));
