// El mundo de la demostración: una oficina inventada de Barcelona. Ningún nombre ni teléfono es real.
// Lo que dice Veta va en tres idiomas (L). Lo que dice un cliente va una vez, tal como lo escribió.
import { el, laborable, domingo, nombreDia } from './tiempo.js';
import { creaCartera } from './cartera.js';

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
      [-1, '13:10', 'c', 'Laura, abans de decidir voldríem tornar-lo a veure amb la Clara. Pot ser dissabte?'],
      [-1, '13:24', 'a', 'I tant! Dissabte a les 11 al portal.'],
    ],
    laia: [
      [-15, '09:48', 'c', 'Seria el nostre primer pis. Encara no sabem fins on ens arriba la hipoteca.'],
      [-5, '17:05', 'c', 'El banc ens contesta la setmana que ve. Quan sàpiga alguna cosa t’escric.'],
      [-5, '17:22', 'a', 'Molt bé, Laia. Si baixa de preu el de Sants, t’aviso el primer dia.'],
      [-1, '18:05', 'c', 'Hola Laura, podríem tornar a veure el pis de Sants? La meva mare vol venir.'],
      [-1, '18:20', 'a', 'I tant, Laia. Et va bé dijous a les 18 h?'],
    ],
    albert: [
      [-7, '11:15', 'a', 'Albert, per publicar el pis em falta la cèdula d’habitabilitat.'],
      [-1, '21:10', 'c', 'La cèdula la tinc a casa dels pares. Aquest cap de setmana la busco i te l’envio.'],
    ],
    nuria: [
      [-19, '12:30', 'c', 'Nos encajaría algo así, pero con una habitación más.'],
      [-12, '17:30', 'c', 'Lo estoy pensando, ya te digo algo.'],
      [-12, '17:41', 'a', 'Claro, Núria. Aquí estoy.'],
      [-11, '10:20', 'c', 'Oye, ¿el de la calle Verdi se podrá ver? Esa zona nos encanta.'],
      [-11, '10:31', 'a', 'Aún no ha salido. En cuanto se pueda, os aviso los primeros.'],
    ],
    sergi: [
      [-6, '10:10', 'c', 'Hola, llamo por el piso de Sants. ¿Sigue disponible?'],
      [0, '08:35', 'c', '¿A qué hora era la visita?'],
      [0, '08:52', 'a', 'A las 17:30, en el portal. Te paso la ubicación.'],
    ],
    carme: [
      [-27, '09:30', 'c', 'Ens podríeu fer una valoració del local?'],
      [-26, '10:00', 'a', 'Bon dia Carme! T’envio el dossier i ho parlem.'],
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
    ],
    oriol: [
      [-38, '17:10', 'c', 'Bon dia Laura! La casa de Sant Cugat ens encaixa molt. Què hem de fer per reservar-la?'],
      [-38, '17:25', 'a', 'Quina alegria, Oriol! Us preparo l’oferta i us la passo demà.'],
      [-6, '12:40', 'c', 'Ja hem signat les arres! Quan anem al notari?'],
      [-6, '12:52', 'a', 'Enhorabona! Demano hora al notari i t’ho dic de seguida.'],
    ],
    toni: [
      [-1, '18:22', 'c', 'Hola, he visto el local de Sants. ¿Qué piden de alquiler? ¿Se puede ver esta semana?'],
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
    return { texto: m.texto, fecha: m.fecha, mensaje: m.id, chat, de: m.de };
  };

  // ── Los clientes ──────────────────────────────────────────────────────────────────────────
  const persona = (id, nombre, foto, quien_es, extra = {}) => ({ id, nombre, foto, quien_es, se: [], lleva: 'laura', ...extra });
  const clientes = {
    marta: persona('marta', 'Marta Puig', 'marta', L('Quiere vender un piso en la calle Verdi', 'Vol vendre un pis al carrer Verdi', 'Wants to sell a flat on Verdi street'), {
      necesita: L('Quiere vender y nadie le ha contestado', 'Vol vendre i ningú no li ha contestat', 'Wants to sell and no one has replied'),
      se: [
        { texto: L('El piso era de sus padres', 'El pis era dels seus pares', 'The flat belonged to her parents'), cita: cita('marta', 3) },
        { texto: L('Lo deciden tres hermanos', 'Ho decideixen tres germans', 'Three siblings decide together'), cita: cita('marta', 6) },
      ],
    }),
    elena: persona('elena', 'Elena Vives', 'elena', L('Busca tres habitaciones con terraza en Gràcia', 'Busca tres habitacions amb terrassa a Gràcia', 'Looking for three bedrooms with a terrace in Gràcia'), {
      necesita: L('Espera las fotos que le prometiste', 'Espera les fotos que li vas prometre', 'Waiting for the photos you promised'),
      se: [
        { texto: L('Quiere terraza, aunque sea pequeña', 'Vol terrassa, encara que sigui petita', 'Wants a terrace, even a small one'), cita: cita('elena', 1) },
        { texto: L('Nada de un cuarto sin ascensor', 'Res d’un quart sense ascensor', 'No fourth floor without a lift'), cita: cita('elena', 2) },
        { texto: L('Mejor llamarla después de las seis', 'Millor trucar-li després de les sis', 'Best to call her after six'), cita: cita('elena', 6) },
      ],
    }),
    pere: persona('pere', 'Pere Soler', 'pere', L('Vende con vosotros en Torrent de l’Olla', 'Ven amb vosaltres a Torrent de l’Olla', 'Selling with you on Torrent de l’Olla'), {
      necesita: L('Pregunta cómo va la venta', 'Pregunta com va la venda', 'Asking how the sale is going'),
      se: [{ texto: L('Quiere saber cada semana quién ha ido', 'Vol saber cada setmana qui hi ha anat', 'Wants a weekly update on visits'), cita: cita('pere', 3) }],
    }),
    jordi: persona('jordi', 'Jordi Ferrer', 'jordi', L('Ha visto el piso de Torrent de l’Olla', 'Ha vist el pis de Torrent de l’Olla', 'Has seen the flat on Torrent de l’Olla'), {
      se: [{ texto: L('Lo decide con Clara', 'Ho decideix amb la Clara', 'Decides together with Clara'), cita: cita('jordi', 3) }],
    }),
    laia: persona('laia', 'Laia Casas', 'laia', L('Busca su primer piso', 'Busca el seu primer pis', 'Looking for a first home'), {
      se: [{ texto: L('Depende de lo que diga el banco', 'Depèn del que digui el banc', 'Depends on what the bank says'), cita: cita('laia', 2) }],
    }),
    albert: persona('albert', 'Albert Roca', 'albert', L('Pone su piso en venta', 'Posa el seu pis en venda', 'Putting his flat on the market')),
    nuria: persona('nuria', 'Núria Camps', 'nuria', L('Busca una habitación más', 'Busca una habitació més', 'Needs one more bedroom'), {
      se: [{ texto: L('Necesita una habitación más', 'Necessita una habitació més', 'Needs one more bedroom'), cita: cita('nuria', 1) }],
    }),
    sergi: persona('sergi', 'Sergi Mas', 'sergi', L('Visita hoy el piso de Sants', 'Visita avui el pis de Sants', 'Visiting the flat in Sants today'), { piso: { nombre: 'Sants', foto: 'sants' } }),
    carme: persona('carme', 'Carme Font', 'carme', L('Vende un local', 'Ven un local', 'Selling a shop')),
    emma: persona('emma', 'Emma Clarke', null, L('Vuelve a ver el piso de Poblenou', 'Torna a veure el pis del Poblenou', 'Seeing the Poblenou flat again'), { piso: { nombre: 'Poblenou', foto: 'poblenou' } }),
    joan: persona('joan', 'Joan Serra', 'joan', L('Lo dejó por trabajo', 'Ho va deixar per feina', 'Paused because of work')),
    ramon: persona('ramon', 'Ramon Vila', 'ramon', L('Preguntó por un piso en Escorial', 'Va preguntar per un pis a Escorial', 'Asked about a flat on Escorial')),
    oriol: persona('oriol', 'Oriol Pons', null, L('Compra la casa de Sant Cugat', 'Compra la casa de Sant Cugat', 'Buying the Sant Cugat house'), {
      se: [{ texto: L('Ya ha firmado las arras', 'Ja ha signat les arres', 'Deposit already signed'), cita: cita('oriol', 3) }],
    }),
    toni: persona('toni', 'Toni Ribas', null, L('Preguntó por el local de Sants', 'Va preguntar pel local de Sants', 'Asked about the shop in Sants'), { lleva: null }),
  };

  // ── Hoy: lo que ya está preparado ─────────────────────────────────────────────────────────
  const tarjeta = (id, tipo, motivo, de, borrador) => ({
    id, orden: 0, tipo, nombre: clientes[id].nombre, motivo, estado: 'pendiente', cita: de,
    borrador, borrador_integro: true, borrador_sello: `sello-${id}-1`, audio_revisado: null,
  });
  const hoy = [
    tarjeta('marta', 'sin_contestar',
      L('Quiere vender y nadie le ha contestado.', 'Vol vendre i ningú no li ha contestat.', 'She wants to sell and no one has replied.'),
      cita('marta', 5),
      `Hola Marta! Que bé que m’ho diguis. Et va bé que passi ${dl(v1)} a les 17 h o ${dl(v2)} a les 11 h? Amb mitja hora en tinc prou per dir-vos un preu clar, i així ho parleu els tres amb una xifra a la mà. Una abraçada, Laura`),
    tarjeta('elena', 'promesa',
      L('Le prometiste las fotos de la terraza y no han salido.', 'Li vas prometre les fotos de la terrassa i no han sortit.', 'You promised the terrace photos and they never went out.'),
      cita('elena', 5),
      `Elena, perdona el retraso. Te paso ahora las fotos de la terraza para que las vea tu madre. Si os sigue encajando, ¿lo volvemos a ver el ${di(v2)} a las 18:30? Un abrazo, Laura`),
    tarjeta('pere', 'sin_contestar',
      L('Pregunta cómo va la venta. Lo han visto dos familias.', 'Pregunta com va la venda. L’han vist dues famílies.', 'He asks how the sale is going. Two families have seen it.'),
      cita('pere', 5),
      `Buenos días, Pere. Esta semana lo han visto dos familias. A las dos les ha gustado la luz; a una le frena que no haya trastero. La otra me dice algo el ${di(2)}. ¿Te llamo el ${di(v1)} a las 10 y te lo cuento bien? Un abrazo, Laura`),
  ];
  hoy[2].regla = 'informe'; // el resumen de las visitas para quien vende: lo prepara esa orden
  const hechas = [
    { id: 'sergi', nombre: 'Sergi Mas', texto: L('Le dijiste la hora y el sitio de la visita', 'Li vas dir l’hora i el lloc de la visita', 'You sent the time and place of the visit'), fecha: el(0, '08:52') },
    { id: 'carme', nombre: 'Carme Font', texto: L('Recibida la nota simple', 'Rebuda la nota simple', 'Land registry note received'), fecha: el(0, '09:06') },
  ];

  // ── Lo que vigila ─────────────────────────────────────────────────────────────────────────
  const cosa = (id, chat, i, clase, de, linea, cuando, puede = ['cumplida', 'ya_no_aplica']) => ({
    id, clase, de, cliente: chat, nombre: clientes[chat].nombre, linea, cuando, vencida: false, cita: cita(chat, i), puede,
  });
  const vigilo = [
    cosa('v1', 'jordi', 3, 'promesa', 'cliente', L('Quedó en decirte algo', 'Va quedar a dir-te alguna cosa', 'Said they would let you know'), el(2, '20:00')),
    cosa('v2', 'albert', 2, 'papel', 'cliente', L('Te tiene que mandar la cédula', 'T’ha d’enviar la cèdula', 'Owes you the occupancy certificate'), el(domingo(-1), '20:00')),
    cosa('v3', 'laia', 3, 'promesa', 'yo', L('Le avisarás si baja el piso de Sants', 'L’avisaràs si baixa el pis de Sants', 'You’ll tell her if the Sants flat drops'), null),
    cosa('v4', 'nuria', 2, 'silencio', 'cliente', L('Si sigue callada, te preparo un mensaje', 'Si segueix callada, et preparo un missatge', 'If she stays quiet, I’ll get a message ready'), el(v1, '10:00')),
  ];

  // ── Lo que hace y lo que ha aprendido ─────────────────────────────────────────────────────
  const caso = (chat, i) => ({ cliente: chat, nombre: clientes[chat].nombre, cita: cita(chat, i) });
  const reglas = [
    {
      regla: 'dossier', dibujo: 'valoracion', frase: 'A los que pidan valoración, mándales el dossier al día siguiente.', dictada: el(-102, '18:05'), por: 'Laura',
      paso: 2, estado: 'activa', prohibe: false, veces: 23, oficina: false,
      cuando: L('Alguien te pide una valoración', 'Algú et demana una valoració', 'Someone asks you for a valuation'),
      comprueba: L('Que no se lo hayas mandado ya', 'Que no li hagis enviat ja', 'That you haven’t sent it already'),
      hace: L('Te deja escrito el mensaje al día siguiente', 'Et deixa escrit el missatge l’endemà', 'Leaves the message written the next day'),
      excepto: [], casos: [caso('carme', 1), caso('ramon', 1), caso('marta', 5), caso('pere', 1)],
    },
    {
      regla: 'silencio', dibujo: 'silencio', frase: 'Si alguien no me contesta en una semana, recuérdamelo.', dictada: el(-74, '09:12'), por: 'Laura',
      paso: 3, estado: 'activa', prohibe: false, veces: 31, oficina: false,
      cuando: L('Pasan siete días sin respuesta', 'Passen set dies sense resposta', 'Seven days go by without a reply'),
      comprueba: L('Que no hayáis hablado por otro lado', 'Que no hàgiu parlat per una altra banda', 'That you haven’t talked elsewhere'),
      hace: L('Te lo pone en Hoy con un mensaje escrito', 'T’ho posa a Avui amb un missatge escrit', 'Puts it in Today with a message ready'),
      excepto: [{ nombre: 'Joan Serra', cliente: 'joan' }], casos: [caso('nuria', 2), caso('laia', 2)],
    },
    {
      regla: 'informe', dibujo: 'visita', frase: 'Después de cada visita, prepárame el resumen para el propietario.', dictada: el(-41, '20:14'), por: 'Laura',
      paso: 2, estado: 'activa', prohibe: false, veces: 14, oficina: false,
      cuando: L('Cuentas cómo ha ido una visita', 'Expliques com ha anat una visita', 'You tell me how a visit went'),
      comprueba: L('Que el piso tenga propietario', 'Que el pis tingui propietari', 'That the flat has an owner on file'),
      hace: L('Te escribe el resumen, sin nombres de compradores', 'T’escriu el resum, sense noms de compradors', 'Writes the summary, with no buyers’ names'),
      excepto: [], casos: [caso('jordi', 3)],
    },
    {
      // Recién dictada: todavía no hace nada, solo apunta con quién lo habría hecho.
      regla: 'volver', dibujo: 'volver', frase: 'Si alguien quiere volver a ver un piso, proponle dos horas.', dictada: el(-4, '19:10'), por: 'Laura',
      paso: 2, estado: 'activa', prohibe: false, veces: 0, oficina: false,
      cuando: L('Alguien pide ver otra vez un piso', 'Algú demana tornar a veure un pis', 'Someone asks to see a flat again'),
      comprueba: L('Que ya lo haya visitado', 'Que ja l’hagi visitat', 'That they have been there before'),
      hace: L('Te deja escrito el mensaje con dos horas libres', 'Et deixa escrit el missatge amb dues hores lliures', 'Leaves the message written with two free slots'),
      excepto: [], casos: [], ensayados: [caso('jordi', 5), caso('laia', 4), caso('emma', 3)],
    },
    {
      regla: 'noche', dibujo: 'noche', frase: 'No escribas a nadie después de las ocho.', dictada: el(-96, '20:40'), por: 'Laura',
      paso: null, estado: 'activa', prohibe: true, veces: null, oficina: true,
      cuando: L('Son más de las ocho', 'Són més de les vuit', 'It’s past eight'),
      comprueba: null, hace: L('Lo deja para la mañana siguiente', 'Ho deixa per a l’endemà al matí', 'Leaves it for the next morning'),
      excepto: [], casos: [],
    },
  ];
  const aprendido = [
    { id: 'a1', clase: 'tono', texto: L('En catalán te despides con «Una abraçada»', 'En català t’acomiades amb «Una abraçada»', 'In Catalan you sign off with “Una abraçada”'), veces: 9, desde: el(-61) },
    { id: 'a2', clase: 'tono', texto: L('Siempre das dos horarios para elegir', 'Sempre dones dos horaris per triar', 'You always offer two times to choose from'), veces: 12, desde: el(-48) },
    { id: 'a3', clase: 'persona', texto: L('A Elena, mejor después de las seis', 'A l’Elena, millor després de les sis', 'With Elena, better after six'), veces: 1, desde: el(-1), cita: cita('elena', 6) },
  ];
  const ensename = [
    {
      clase: 'visita_repetida', clientes: 3,
      texto: L('Tres personas te han pedido volver a ver un piso. ¿Qué hago cuando pase?', 'Tres persones t’han demanat tornar a veure un pis. Què faig quan passi?', 'Three people have asked to see a flat again. What should I do when that happens?'),
      casos: [caso('emma', 3), caso('jordi', 5), caso('laia', 4)],
      ideas: [
        L('Prepárame dos horarios para proponerle', 'Prepara’m dos horaris per proposar-li', 'Get two times ready to offer'),
        L('Avísame el mismo día', 'Avisa’m el mateix dia', 'Tell me the same day'),
      ],
    },
  ];
  // [contigo, sin ti]: ocho semanas cerradas, de la más antigua a la última
  const semanas = [[31, 3], [28, 5], [26, 6], [22, 9], [19, 12], [15, 15], [12, 19], [9, 23]];
  const semanasOficina = [[118, 9], [112, 14], [104, 22], [93, 31], [84, 39], [71, 48], [60, 57], [49, 64]];

  const visitas = [
    { id: 'vis1', inmueble: 'Torrent de l’Olla', foto: 'gracia', fecha: el(-3, '18:20'), cliente: 'jordi', nombre: 'Jordi Ferrer', valorado: ['La llum del menjador'], frena: ['Troba a faltar un traster'], promesas: [] },
    { id: 'vis2', inmueble: 'Sant Gervasi', foto: 'santgervasi', fecha: el(-5, '11:00'), cliente: 'elena', nombre: 'Elena Vives', valorado: ['La terraza, para cenar fuera'], frena: ['Quiere que la vea su madre'], promesas: [] },
  ];

  // ── Dirección ─────────────────────────────────────────────────────────────────────────────
  const equipo = [
    { persona: 'laura', nombre: 'Laura Martí', foto: 'laura', zona: 'Gràcia' },
    { persona: 'marc', nombre: 'Marc Vidal', foto: null, zona: 'Sants' },
    { persona: 'anna', nombre: 'Anna Costa', foto: null, zona: 'Poblenou' },
    { persona: 'david', nombre: 'David Mas', foto: null, zona: 'Sant Gervasi' },
  ];
  const decisiones = [
    {
      asunto: 'toni', tipo: 'contacto_sin_dueno', nombre: 'Toni Ribas', nadie_la_lleva: true, lleva: null, desde: el(-1, '18:22'), cita: null,
      propuesta: { persona: 'marc', nombre: 'Marc Vidal', porque: L('Es de su zona', 'És de la seva zona', 'It’s in his area') },
    },
    {
      asunto: 'paso', tipo: 'regla_sube', regla: 'dossier', nombre: 'A los que pidan valoración, mándales el dossier al día siguiente.', desde: el(-1, '09:00'), paso: 3, veces: 23,
      linea: L('Ha salido bien 23 veces y nadie ha tenido que corregirla', 'Ha sortit bé 23 vegades i ningú no l’ha hagut de corregir', 'It has gone right 23 times and no one had to fix it'),
      casos: 4,
    },
    {
      asunto: 'baja', tipo: 'baja', nombre: 'Teresa Gil', desde: el(-1, '13:00'),
      linea: L('Se va de baja y tres clientes se quedan sin nadie', 'Marxa de baixa i tres clients es queden sense ningú', 'She goes on leave and three clients are left with no one'),
      reparto: [
        { cliente: 'pau', nombre: 'Pau Ríos', a: 'anna', porque: L('Busca en Poblenou, su zona', 'Busca al Poblenou, la seva zona', 'Looking in Poblenou, her area') },
        { cliente: 'carmen', nombre: 'Carmen López', a: 'david', porque: L('Tiene la visita en Sant Gervasi', 'Té la visita a Sant Gervasi', 'Her visit is in Sant Gervasi') },
        { cliente: 'lucia', nombre: 'Lucía Gómez', a: 'laura', porque: L('Ya se conocen de otra compra', 'Ja es coneixen d’una altra compra', 'They know each other from another purchase') },
      ],
    },
  ];
  const oficina = {
    absorbido: L('64 cosas salieron adelante sin que nadie las tocara', '64 coses van tirar endavant sense que ningú les toqués', '64 things got done without anyone touching them'),
    bloqueado: L('Tres pisos no pueden salir: faltan dos cédulas y un certificado', 'Tres pisos no poden sortir: falten dues cèdules i un certificat', 'Three flats can’t go live: two permits and a certificate missing'),
    aprendido: L('Dos reglas nuevas. Una la ha pedido más de una persona', 'Dues regles noves. Una l’ha demanada més d’una persona', 'Two new rules. More than one person asked for one of them'),
  };

  const cartera = creaCartera({ L, clientes, cita });
  return { cartera, clientes, mensajes, hoy, hechas, vigilo, reglas, aprendido, ensename, semanas, semanasOficina, visitas, equipo, decisiones, oficina, dictadas: {}, avisos: 0 };
}
