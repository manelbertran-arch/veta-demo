/* Veta demo · núcleo · adaptador.js
   De lo que sirve GET hoy (once claves por tarjeta, PIDE §5 ter) a lo que pinta la pantalla. Lo que el servidor no da NO se pinta:
   ni piso, ni chapa, ni cara, ni «encaja». Una clave desconocida se ignora; una cita a medias es null (frontera 9: texto + fecha + mensaje + chat o nada).
   Con cita null no hay cita, ni fecha, ni se afirma el motivo. Ningún identificador sale a la vista (id, mensaje y chat son solo para el código). */
(function () {
  'use strict';
  const VETA = window.VETA = window.VETA || {};
  const MES3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const texto = v => typeof v === 'string' && v.trim() !== '';
  // «2026-11-02T11:01:00+01:00» → «2 nov, 11:01», tomado de la cadena tal como viene (hora de Madrid del servidor), sin convertir a la zona del aparato
  function fechaCita(iso) {
    // sin desplazamiento de Madrid (+01:00 o +02:00: «Z», sin zona, otro desplazamiento) o con una fecha imposible (31 de febrero) no hay fecha fiable: no se pinta nada
    const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?\+0[12]:00$/.exec(typeof iso === 'string' ? iso : '');
    if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate() || +m[4] > 23 || +m[5] > 59) return null;
    return +m[3] + ' ' + MES3[+m[2] - 1] + ', ' + m[4] + ':' + m[5];
  }
  function cita(c) {
    if (!c || typeof c !== 'object' || !texto(c.texto) || !texto(c.mensaje) || !texto(c.chat)) return null;
    const f = fechaCita(c.fecha);
    return f ? {texto: c.texto, cuando: f} : null;
  }
  function tarjeta(t) {
    if (!t || typeof t !== 'object' || !texto(t.id)) return null;
    const c = cita(t.cita);
    return {id: t.id, orden: typeof t.orden === 'number' ? t.orden : Infinity, nombre: typeof t.nombre === 'string' ? t.nombre : '',
      motivo: c && texto(t.motivo) ? t.motivo : null, cita: c, abre: /^[a-z2-7]{26}$/.test(t.id)};
  }
  // {tarjetas, hayMas} o null si la respuesta no tiene la forma del contrato
  function lista(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.tarjetas)) return null;
    const l = d.tarjetas.map(tarjeta).filter(Boolean).map((t, i) => Object.assign(t, {_i: i}));
    l.sort((a, b) => (a.orden === b.orden ? a._i - b._i : a.orden - b.orden));
    return {tarjetas: l, hayMas: d.hay_mas === true};
  }
  // la frase de arriba: n solo como total si no hay más (hay_mas); vacío no dice «0 cosas»
  function frase(n, hayMas) {
    if (hayMas) return 'You have more than 50 things today.';
    return n === 0 ? 'You have nothing pending right now.' : n === 1 ? 'You have 1 thing today.' : `You have ${n} things today.`;
  }
  // ---- el detalle de una tarjeta (GET hoy/{id}: las mismas once claves) y lo que la app ofrece con ella (PIDE §5 ter, «Decisiones de la app») ----
  const ID_OK = /^[a-z2-7]{26}$/;                                     // el localizador de 26; lo demás da 404 y no se ofrece abrirlo
  const ENVIABLES = ['seller', 'preparar_envio_dossier', 'referral'];  // un tipo desconocido, o recordatorio / revisar_audio, no se envía
  function detalle(d) {
    if (!d || typeof d !== 'object' || !texto(d.id)) return null;
    const c = cita(d.cita);
    return {id: d.id, tipo: typeof d.tipo === 'string' ? d.tipo : '', nombre: typeof d.nombre === 'string' ? d.nombre : '', cita: c,
      motivo: c && texto(d.motivo) ? d.motivo : null, pendiente: d.estado === undefined || d.estado === 'pendiente',
      borrador: typeof d.borrador === 'string' ? d.borrador : '', integro: d.borrador_integro === true,
      sello: typeof d.borrador_sello === 'string' && d.borrador_sello !== '' ? d.borrador_sello : null, audio: d.audio_revisado === false ? false : d.audio_revisado === true ? true : null};
  }
  // cambiar el mensaje: solo con sello (el servidor lo da solo si es pendiente, de peldaño editable e íntegro) y el borrador íntegro
  const puedeEditar = t => !!t && t.pendiente && t.sello !== null && t.integro;
  // enviar: {ok} o la línea fija que toca en su sitio ('' = ninguna). Sin sello, sin cita, borrador vacío o tipo desconocido: ni botón ni línea
  function envio(t) {
    if (!t || !t.pendiente) return {ok: false, linea: ''};
    if (t.tipo === 'recordatorio') return {ok: false, linea: 'A note for you. It is not sent.'};
    if (t.tipo === 'revisar_audio' || t.audio === false) return {ok: false, linea: 'Audio still to review. It is reviewed and sent from the web.'};
    if (!t.integro) return {ok: false, linea: 'It has details that are not shown here. Send it from the web.'};
    if (ENVIABLES.indexOf(t.tipo) < 0 || !t.cita || t.sello === null || !t.borrador.trim()) return {ok: false, linea: ''};
    return {ok: true, linea: ''};
  }
  // ---- las frases de error: la app decide por codigo, ruta y motivo; nunca pinta el `mensaje` del servidor (PIDE §6 y §5 ter) ----
  const FALLO = 'Something went wrong on our side. Try again in a little while.';
  const CAMBIADO = 'This has changed. Look at it again before you go on.';
  const MOTIVOS = {
    guardar: {no_editable: 'This message cannot be changed from here right now.', borrador_con_datos: 'This message can only be seen and sent from the web.',
      borrador_cambiado: 'Someone has changed this message. Read it again before you save it.', borrador_con_marca: 'The message has a blank in square brackets that is not filled in. Complete it or delete it.',
      borrador_vacio: 'Write something in the message.', borrador_largo: 'The message is too long for WhatsApp. Shorten it.'},
    'wa-link': {ya_resuelta: 'This is no longer pending.', recordatorio_propio: 'A note for you. It is not sent.', no_enviable: 'This is not sent from here.',
      borrador_cambiado: 'The message has changed. Read it again before you send it.', borrador_con_datos: 'This message can only be seen and sent from the web.',
      borrador_con_marca: 'The message has a blank in square brackets that is not filled in. Complete it or delete it.', prohibido: 'Sending this is not allowed.',
      comprobacion_no_superada: 'This is not ready to send.', audio_sin_revisar: 'Audio still to review. It is reviewed and sent from the web.',
      sin_telefono: 'This contact has no phone number to write to.'}, // frase por decidir: PIDE no da una para este motivo (diagnóstico del backend, 1-dic-2026)
    enviado: {ya_resuelta: 'This is no longer pending.', recordatorio_propio: 'A note for you. It is not sent.',
      borrador_con_marca: 'The message has a blank in square brackets that is not filled in. Complete it or delete it.', audio_sin_revisar: 'Audio still to review. It is reviewed and sent from the web.'},
    estado: {ya_resuelta: 'This is no longer pending.', audio_sin_revisar: 'Before you close it, review the audio on the web.'},
    resultado: {no_enviada: 'This is not yet recorded as sent.', ya_resuelta: 'This is no longer pending.', resultado_ya_registrado: 'There is already another result noted.'},
    aprender: {},
    leer: {}
  };
  // ruta: 'leer' | 'guardar' | 'wa-link' | 'enviado' | 'estado' | 'resultado' | 'aprender'. Con 409 sin motivo en `leer`: «This is no longer pending here.»
  // `aprender` no tiene 409 (hoy_aprender.md): si llegara, es un fallo y la tarjeta no se quita (PIDE §5 ter, regla 5)
  function fraseError(e, ruta) {
    const cod = e && e.codigo, m = (MOTIVOS[ruta] || {})[e && e.motivo];
    if (cod === 'sin_red') return 'No connection. Try again when you have a signal.';
    if (cod === 'no_existe') return 'This is not on your list.';
    if (cod === 'sin_permiso') return 'You do not have permission for this.';
    if (cod === 'demasiadas') return 'Too many attempts. Wait a moment.';
    if (cod === 'datos_mal') return m && ruta === 'guardar' ? m : 'Some details are not valid.';
    if (cod === 'conflicto') return ruta === 'leer' ? 'This is no longer pending here.' : ruta === 'aprender' ? FALLO : m || (ruta === 'wa-link' ? 'This cannot be sent from here.' : CAMBIADO);
    return FALLO;
  }
  // ---- cerrar, anotar el resultado y «¿Lo escribo siempre así?» (PIDE §5 ter; frases de la maqueta, sin «para mañana» ni «deshacer»: el contrato no los tiene) ----
  const ESTADOS = [{texto: 'I already handled it by phone', estado: 'hecha'}, {texto: 'It is already resolved', estado: 'resuelto'}, {texto: 'Not needed', estado: 'no-hace-falta'}, {texto: 'Veta got it wrong', estado: 'mal'}];
  // la línea cuando el servidor confirma el cierre; «Veta got it wrong» no afirma que Veta vaya a hacer nada con ello
  const LINEA_ESTADO = {hecha: 'Resolved · you handled it by phone', resuelto: 'Removed · it was already resolved', 'no-hace-falta': 'Removed · it was not needed', mal: 'Noted.'};
  // «Firmó la exclusiva» solo a un vendedor; `valor: null` = «Nada todavía»: no se llama al servidor (`none` queda fijo y no se puede corregir)
  const resultados = tipo => [{texto: 'Replied', valor: 'reply'}, {texto: 'We arranged a viewing', valor: 'visit'}, tipo === 'seller' ? {texto: 'Signed the exclusive', valor: 'exclusive'} : null, {texto: 'Nothing yet', valor: null}].filter(Boolean);
  const lineaResultado = (valor, nombre) => {
    const n = texto(nombre) ? nombre.trim() : '', f = {reply: n + ' replied', visit: 'viewing with ' + n, exclusive: n + ' signed the exclusive'}[valor];
    return n && f ? 'Noted · ' + f : 'Noted.';
  };
  const ALCANCES = ['siempre', 'solo_este_cliente', 'vez'];
  const opcionesAprender = nombre => [{id: 'siempre', texto: 'Yes, always'}, texto(nombre) ? {id: 'solo_este_cliente', texto: 'Only with ' + nombre.trim()} : null, {id: 'vez', texto: 'Only this time'}].filter(Boolean);
  // ---- «Veta ha hecho hoy»: una cifra que no llega (o no es un entero ≥ 0) no se pinta; un 0 que llega, sí ----
  const cifra = n => (typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : null);
  function lineasVeta(vh, le) {
    const l = [], v = vh && typeof vh === 'object' ? vh : {}, h = le && typeof le === 'object' && le.hoy && typeof le.hoy === 'object' ? le.hoy : {};
    if (cifra(v.cerradas) !== null) l.push({nombre: 'I already closed these', dato: v.cerradas});
    if (cifra(v.vigiladas) !== null) l.push({nombre: "What I am watching for you", dato: v.vigiladas});
    if (cifra(h.chats) !== null) l.push({nombre: h.chats === 1 ? 'I read 1 chat today' : `I read ${h.chats} chats today`});
    return l;
  }
  VETA.adaptador = {lista, tarjeta, cita, fechaCita, frase, detalle, puedeEditar, envio, fraseError, ID_OK, FALLO, ESTADOS, LINEA_ESTADO, resultados, lineaResultado, ALCANCES, opcionesAprender, lineasVeta};
})();
