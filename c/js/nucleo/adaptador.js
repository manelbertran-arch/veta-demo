/* Veta demo · núcleo · adaptador.js
   De lo que sirve GET hoy (once claves por tarjeta, PIDE §5 ter) a lo que pinta la pantalla. Lo que el servidor no da NO se pinta:
   ni piso, ni chapa, ni cara, ni «encaja». Una clave desconocida se ignora; una cita a medias es null (frontera 9: texto + fecha + mensaje + chat o nada).
   Con cita null no hay cita, ni fecha, ni se afirma el motivo. Ningún identificador sale a la vista (id, mensaje y chat son solo para el código). */
(function () {
  'use strict';
  const VETA = window.VETA = window.VETA || {};
  const MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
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
    if (hayMas) return 'Hoy te tocan más de 50 cosas.';
    return n === 0 ? 'No tienes nada pendiente ahora.' : n === 1 ? 'Hoy te toca 1 cosa.' : `Hoy te tocan ${n} cosas.`;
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
    if (t.tipo === 'recordatorio') return {ok: false, linea: 'Nota para ti. No se envía.'};
    if (t.tipo === 'revisar_audio' || t.audio === false) return {ok: false, linea: 'Audio por revisar. Se revisa y se envía desde la web.'};
    if (!t.integro) return {ok: false, linea: 'Lleva datos que aquí no se enseñan. Envíalo desde la web.'};
    if (ENVIABLES.indexOf(t.tipo) < 0 || !t.cita || t.sello === null || !t.borrador.trim()) return {ok: false, linea: ''};
    return {ok: true, linea: ''};
  }
  // ---- las frases de error: la app decide por codigo, ruta y motivo; nunca pinta el `mensaje` del servidor (PIDE §6 y §5 ter) ----
  const FALLO = 'Algo ha fallado de nuestro lado. Prueba otra vez en un rato.';
  const CAMBIADO = 'Esto ha cambiado. Míralo otra vez antes de seguir.';
  const MOTIVOS = {
    guardar: {no_editable: 'Ahora no se puede cambiar este mensaje desde aquí.', borrador_con_datos: 'Este mensaje solo se ve y se envía desde la web.',
      borrador_cambiado: 'Alguien ha cambiado este mensaje. Léelo otra vez antes de guardarlo.', borrador_con_marca: 'El mensaje tiene un hueco entre corchetes sin rellenar. Complétalo o bórralo.',
      borrador_vacio: 'Escribe algo en el mensaje.', borrador_largo: 'El mensaje es demasiado largo para WhatsApp. Acórtalo.'},
    'wa-link': {ya_resuelta: 'Esto ya no está pendiente.', recordatorio_propio: 'Nota para ti. No se envía.', no_enviable: 'Esto no se envía desde aquí.',
      borrador_cambiado: 'El mensaje ha cambiado. Léelo otra vez antes de enviarlo.', borrador_con_datos: 'Este mensaje solo se ve y se envía desde la web.',
      borrador_con_marca: 'El mensaje tiene un hueco entre corchetes sin rellenar. Complétalo o bórralo.', prohibido: 'Este envío no está permitido.',
      comprobacion_no_superada: 'Esto no está listo para enviar.', audio_sin_revisar: 'Audio por revisar. Se revisa y se envía desde la web.',
      sin_telefono: 'Este contacto no tiene un teléfono al que escribir.'}, // frase por decidir: PIDE no da una para este motivo (diagnóstico del backend, 1-dic-2026)
    enviado: {ya_resuelta: 'Esto ya no está pendiente.', recordatorio_propio: 'Nota para ti. No se envía.',
      borrador_con_marca: 'El mensaje tiene un hueco entre corchetes sin rellenar. Complétalo o bórralo.', audio_sin_revisar: 'Audio por revisar. Se revisa y se envía desde la web.'},
    estado: {ya_resuelta: 'Esto ya no está pendiente.', audio_sin_revisar: 'Antes de cerrarlo, revisa el audio en la web.'},
    resultado: {no_enviada: 'Esto todavía no consta como enviado.', ya_resuelta: 'Esto ya no está pendiente.', resultado_ya_registrado: 'Ya hay otro resultado anotado.'},
    aprender: {},
    leer: {}
  };
  // ruta: 'leer' | 'guardar' | 'wa-link' | 'enviado' | 'estado' | 'resultado' | 'aprender'. Con 409 sin motivo en `leer`: «Esto ya no está pendiente aquí.»
  // `aprender` no tiene 409 (hoy_aprender.md): si llegara, es un fallo y la tarjeta no se quita (PIDE §5 ter, regla 5)
  function fraseError(e, ruta) {
    const cod = e && e.codigo, m = (MOTIVOS[ruta] || {})[e && e.motivo];
    if (cod === 'sin_red') return 'Sin conexión. Prueba otra vez cuando tengas red.';
    if (cod === 'no_existe') return 'Esto no está en tu lista.';
    if (cod === 'sin_permiso') return 'No tienes permiso para esto.';
    if (cod === 'demasiadas') return 'Demasiados intentos. Espera un momento.';
    if (cod === 'datos_mal') return m && ruta === 'guardar' ? m : 'Hay datos que no son válidos.';
    if (cod === 'conflicto') return ruta === 'leer' ? 'Esto ya no está pendiente aquí.' : ruta === 'aprender' ? FALLO : m || (ruta === 'wa-link' ? 'Esto no se puede enviar desde aquí.' : CAMBIADO);
    return FALLO;
  }
  // ---- cerrar, anotar el resultado y «¿Lo escribo siempre así?» (PIDE §5 ter; frases de la maqueta, sin «para mañana» ni «deshacer»: el contrato no los tiene) ----
  const ESTADOS = [{texto: 'Ya lo llevé por teléfono', estado: 'hecha'}, {texto: 'Ya está resuelto', estado: 'resuelto'}, {texto: 'No hace falta', estado: 'no-hace-falta'}, {texto: 'Veta se equivoca', estado: 'mal'}];
  // la línea cuando el servidor confirma el cierre; «Veta se equivoca» no afirma que Veta vaya a hacer nada con ello
  const LINEA_ESTADO = {hecha: 'Resuelto · lo llevaste por teléfono', resuelto: 'Quitada · ya estaba resuelto', 'no-hace-falta': 'Quitada · no hacía falta', mal: 'Anotado.'};
  // «Firmó la exclusiva» solo a un vendedor; `valor: null` = «Nada todavía»: no se llama al servidor (`none` queda fijo y no se puede corregir)
  const resultados = tipo => [{texto: 'Respondió', valor: 'reply'}, {texto: 'Quedamos para una visita', valor: 'visit'}, tipo === 'seller' ? {texto: 'Firmó la exclusiva', valor: 'exclusive'} : null, {texto: 'Nada todavía', valor: null}].filter(Boolean);
  const lineaResultado = (valor, nombre) => {
    const n = texto(nombre) ? nombre.trim() : '', f = {reply: n + ' respondió', visit: 'visita con ' + n, exclusive: n + ' firmó la exclusiva'}[valor];
    return n && f ? 'Anotado · ' + f : 'Anotado.';
  };
  const ALCANCES = ['siempre', 'solo_este_cliente', 'vez'];
  const opcionesAprender = nombre => [{id: 'siempre', texto: 'Sí, siempre'}, texto(nombre) ? {id: 'solo_este_cliente', texto: 'Solo con ' + nombre.trim()} : null, {id: 'vez', texto: 'Solo esta vez'}].filter(Boolean);
  // ---- «Veta ha hecho hoy»: una cifra que no llega (o no es un entero ≥ 0) no se pinta; un 0 que llega, sí ----
  const cifra = n => (typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : null);
  function lineasVeta(vh, le) {
    const l = [], v = vh && typeof vh === 'object' ? vh : {}, h = le && typeof le === 'object' && le.hoy && typeof le.hoy === 'object' ? le.hoy : {};
    if (cifra(v.cerradas) !== null) l.push({nombre: 'Ya lo he cerrado yo', dato: v.cerradas});
    if (cifra(v.vigiladas) !== null) l.push({nombre: 'Lo que vigilo por ti', dato: v.vigiladas});
    if (cifra(h.chats) !== null) l.push({nombre: h.chats === 1 ? 'He leído 1 chat hoy' : `He leído ${h.chats} chats hoy`});
    return l;
  }
  VETA.adaptador = {lista, tarjeta, cita, fechaCita, frase, detalle, puedeEditar, envio, fraseError, ID_OK, FALLO, ESTADOS, LINEA_ESTADO, resultados, lineaResultado, ALCANCES, opcionesAprender, lineasVeta};
})();
