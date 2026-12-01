/* Veta demo · revisión de Gintare (1-dic) · js/datos/agenda.js · carril 0
   Los datos de la agenda de Laura (VETA.datos.agenda) y la API que los une con lo que ya hay (VETA.agenda). Se carga después de r7.js.
   Todo se calcula al llamar, nada al cargar; lo que cambia durante la demo vive en VETA.est con prefijo “ag.” (Deshacer lo devuelve).
   Reglas de precisión (CLAUDE.md §5): ningún euro calculado (el presupuesto sale solo de una cita del cliente con fecha, `presupuestos`);
   ninguna fecha con el reloj real (VETA.ahora() y D.fecha.hoyISO); dirección (papel ≠ agente) recibe listas vacías: nada por persona.

   Datos de apoyo que ya existían: D.pisos, D.clientes, VETA.a2.visitas() (las 4 de Verdi con su acta), VETA.modelo (M.cola/pendientes/marca) y VETA.A.espera.
   Estado (VETA.est): ag.v.<id> {estado, iso, propietario:{modo, ok}, prev:[…]} · ag.nuevas (visitas pedidas por enlace) · ag.seq · ag.margen ·
   ag.enlaces {cliente:{piso, hora, cosa}} · ag.color {cliente:'rojo'|'ambar'|'verde'} · ag.altas [cliente] · ag.semanaToda · ag.filtroVisitas · ag.calendario (null = desconectado).
   Estados de visita: pendiente · esperando-propietario · confirmada · propuesta (otra hora) · anulada (sale de las listas y no ocupa hueco; su detalle sigue abriéndose) ·
   “pasada” no es un estado: se deriva (fin ≤ ahora).

   VETA.agenda (la API de los carriles A-D; solo Laura, papel agente):
     ahora() · cubo(iso) · visitas() · visita(id) · pisoInfo(piso) · pisoCorto(piso) · presupuesto(c) · encaje(c, piso) · huecos(dia, {piso, margen, sinId, soloVisitas}) ·
     huecosEnlace(c, piso) · margen() / ponMargen(m) · calendario() / ponCalendario(x|null) · puedeEnlace(c) · mensajeEnlace(c, piso) · enviaEnlace(c, piso) ·
     deshazEnlace(c) · cosaSinVuelta(cosa) · pide(c, piso, iso) · aprueba(id) · propietarioDice(id) · proponer(id, iso) · clienteDice(id) · puedeAnular(id) · anula(id) · puedeRecuperar(id) · recupera(id) · ponPropietario(id, modo) · deshaz(id) · mensajes(id) ·
     citaPresupuesto(c) · sinContestar() · semana() · mes() · ops() · colorAuto(op) · colorDe(op) · ponColor(c, color|null) · alta(c) · quitaAlta(c) · candidatos() · corto(id).
   Formas de lo que devuelve (las usan los carriles; no cambian sin avisar):
     visita:   {id, cliente, nombre, corto, piso, iso, fin, estado, pasada, propietario:{modo, ok}, via, pedidaISO, pidioISO, r7a2}
     op:       {cliente, nombre, corto, tipo, fase, texto, piso, motivo, siguiente, venceISO, desdeISO, cerrada, auto, alta, visita, manual, color, colorAuto}
               motivo: sin-contestar · seguimiento · papeles · firma · contrato · oferta · reserva · visita · tras-visita · alta. `color` = el que se ve (manual manda);
               `colorAuto` = el automático; `manual` = el que ha puesto ella o null. Una operación cerrada no tiene color (null).
     semana(): [{tipo:'visita'|'espera', id, iso, visita|espera}] de los días 1 a 7 desde hoy, por fecha (hoy no entra: está en “Hoy”).
     candidatos(): [{cliente, nombre}] · sinContestar(): [{cosa, cliente, desdeISO, horas}] (horas: enteras, hacia abajo)
     colorAuto lee `motivo`, `venceISO` y, para sin-contestar, `desdeISO` (la hora de su mensaje): nada más.
     cubo(iso): 'antes' | 'hoy' | 'semana' (1-7 días) | 'mes' (8-30) | 'despues' (más de 30): el mismo reparto para Inicio y Visitas. */
(function () {
  'use strict';
  const D = VETA.datos, M = () => VETA.modelo;

  // ---------------------------------------------------------------- los datos (claves exactas del plan, §2)
  D.agenda = {
    durMin: 30, paso: 30, jornada: {de: '9:00', a: '20:00'}, diasEnlace: 6, margenes: [15, 30, 45], margenMin: 30,
    calendario: {conectado: 'Google Calendar', opciones: ['Google Calendar', 'Outlook', 'iCloud Calendar'],
      ocupado: [{dia: '2026-11-24', de: '13:00', a: '15:00'}, {dia: '2026-11-26', de: '9:00', a: '11:00'}, {dia: '2026-11-29', de: '0:00', a: '23:59'}]},
    pisos: {
      verdi: {calle: 'Carrer de Verdi 42, 3.º 2.ª', mapa: 'Carrer de Verdi 42, Barcelona', codigos: 'Street door 4821 · keys at the office, hook 7',
        notas: 'Third floor, no lift. Pere prefers afternoon viewings.', propietario: 'pere', modo: 'preguntar'},
      olzinelles: {calle: 'Carrer d’Olzinelles 18, 2.º 1.ª', mapa: 'Carrer d’Olzinelles 18, Barcelona', codigos: 'Concierge until 14:00; after that, key safe 3390',
        notas: 'Renovated in 2019. Land registry extract requested.', propietario: {nombre: 'Isabel Roura', tel: '622 41 08 75'}, modo: 'avisar'},
      santantoni: {calle: 'Carrer del Comte Borrell 61, 4.º 1.ª', mapa: 'Carrer del Comte Borrell 61, Barcelona', codigos: 'Keys at the office, hook 12',
        notas: 'Came in yesterday; Anna brought it in.', propietario: null, modo: 'no'}
    },
    presupuestos: {
      marta: {hasta: 420000, texto: '€420,000', cita: {texto: 'We can go up to €420,000, no more.', iso: '2026-11-22T18:44'}, chat: 'marta'},
      toni: {hasta: 380000, texto: '€380,000', cita: {texto: 'My limit is €380,000.', iso: '2026-11-19T18:10'}, chat: 'toni'},
      nuria: {hasta: 300000, texto: '€300,000', cita: {texto: 'I have up to €300,000.', iso: '2026-11-03T20:16'}, chat: 'nuria'}
    },
    compradores: ['toni', 'casals', 'sergi-font'],   // además de los que tienen operacion.tipo === 'compra'
    desde: {'c-marta': '2026-11-22T18:42', 'c-carmen': '2026-11-22T19:10'},   // desde cuándo espera respuesta (la hora de su cita)
    visitas: [
      {id: 'ag-jordi', cliente: 'jordi', piso: 'olzinelles', iso: '2026-11-23T18:30', estado: 'confirmada', propietario: {modo: 'avisar'}},
      {id: 'ag-toni', cliente: 'toni', piso: 'verdi', iso: '2026-11-25T18:00', estado: 'pendiente', via: 'enlace', pedidaISO: '2026-11-23T08:52'},
      {id: 'ag-casals', cliente: 'casals', piso: 'verdi', iso: '2026-12-03T12:00', estado: 'confirmada', propietario: {modo: 'preguntar', ok: true}}
    ],
    ops: {
      marta: {motivo: 'sin-contestar', siguiente: 'Reply to Marta', piso: 'verdi'},
      elena: {motivo: 'seguimiento', siguiente: 'Call her about the second viewing', venceISO: '2026-11-26T10:00', piso: 'verdi'},
      jordi: {motivo: 'papeles', siguiente: 'Send him the flat report', venceISO: '2026-11-26', piso: 'olzinelles'},
      nuria: {motivo: 'seguimiento', siguiente: 'Tell her about the Sant Antoni flat', venceISO: '2026-11-24', piso: 'santantoni'},
      pere: {motivo: 'papeles', siguiente: 'Get the energy certificate', venceISO: '2026-11-27', piso: 'verdi'},
      laia: {motivo: 'firma', siguiente: 'Notary signing', venceISO: '2026-12-01T12:00', piso: null}
    },
    ofertas: []   // {cliente, piso, iso}: oferta esperando respuesta (Laura no tiene; los tests la inyectan)
  };
  const AG = D.agenda;

  // ---------------------------------------------------------------- tiempo: minutos desde 1970 en “hora de pared” (sin zonas: la demo no tiene reloj real)
  const pad = n => String(n).padStart(2, '0');
  const pm = s => { const m = /^(\d{4})-(\d\d?)-(\d\d?)(?:[T ](\d\d?):(\d\d))?/.exec(String(s || '')); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0) / 60000 : null; };
  const aISO = min => { const d = new Date(min * 60000); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
  const hm = s => { const p = String(s).split(':'); return (+p[0]) * 60 + (+p[1]); };   // '9:00' → minutos del día
  const hmTxt = min => Math.floor(min / 60) + ':' + pad(min % 60);
  const diaDe = s => String(s || '').slice(0, 10);
  const hoyISO = () => D.fecha.hoyISO;
  const ahoraISO = () => { const p = VETA.ahora().split(':'); return hoyISO() + 'T' + pad(+p[0]) + ':' + p[1]; };
  const sumaDias = (dia, n) => aISO(pm(dia) + n * 1440).slice(0, 10);
  const horasHasta = s => { const t = pm(s); return t == null ? null : (t - pm(ahoraISO())) / 60; };

  const lee = (k, d) => VETA.est.lee(k, d), pon = (k, v) => VETA.est.pon(k, v);
  const PEND = ['por-hacer', 'pregunta-envio'];
  const activo = () => { const y = VETA.yo && VETA.yo(); return !!y && y.papel === 'agente' && y.id === 'laura'; };
  const yoId = () => VETA.yo().id;

  const A = VETA.agenda = {};
  A.ahora = ahoraISO;
  A.cubo = s => {
    const t = pm(diaDe(s)), n = t == null ? null : Math.round((t - pm(hoyISO())) / 1440);
    return n == null ? null : n < 0 ? 'antes' : n === 0 ? 'hoy' : n <= 7 ? 'semana' : n <= 30 ? 'mes' : 'despues';
  };

  // ---------------------------------------------------------------- nombres
  // “Família Casals” → “los Casals”; “Toni Ribas” → “Toni”
  A.corto = id => {
    const c = (D.clientes || {})[id] || {};
    if (c.corto) return c.corto;
    const v = VETA.a2 && VETA.a2.visita ? VETA.a2.visita(id) : null; if (v && v.corto) return v.corto;
    const n = String(c.nombre || id || '');
    return /^Família\s/.test(n) ? n.replace(/^Família\s+/, 'the ') : n.split(/\s+/)[0];
  };

  // ---------------------------------------------------------------- pisos
  A.pisoInfo = id => {
    const p = (D.pisos || {})[id], a = AG.pisos[id]; if (!p && !a) return null;
    const prop = a ? a.propietario : null;
    let propietario = null;
    if (typeof prop === 'string') { const c = (D.clientes || {})[prop] || (D.personas || {})[prop] || {}; propietario = {nombre: c.nombre || prop, corto: c.corto || String(c.nombre || prop).split(/\s+/)[0], tel: c.tel || ''}; }
    else if (prop && prop.nombre) propietario = {nombre: prop.nombre, corto: prop.corto || prop.nombre.split(/\s+/)[0], tel: prop.tel || ''};
    return Object.assign({id}, p || {}, a || {}, {propietario, modo: (a && a.modo) || 'no'});
  };
  // “Verdi 42, 3.º 2.ª” → “Verdi 42”
  A.pisoCorto = id => { const p = (D.pisos || {})[id]; return p ? String(p.nombre).split(',')[0] : ''; };

  // ---------------------------------------------------------------- presupuesto y encaje: solo lo que el cliente dijo, con fecha (fr. 8: ningún euro calculado)
  A.presupuesto = c => (activo() && AG.presupuestos[c]) || null;
  // I6 · de dónde sale ese importe: la frase literal del cliente, cuándo la dijo (“ayer”, “el jue 19”) y el chat donde está (se abre con la hoja h01)
  const elDia = iso => { const t = VETA.fecha.corta(iso, {frase: true}), m = /^(yesterday|today|tomorrow), (.+)$/i.exec(t); return m ? m[1].replace(/^./, c => c.toUpperCase()) + ' at ' + m[2] : 'On ' + t; };
  A.citaPresupuesto = c => { const p = A.presupuesto(c); return p && p.cita ? {texto: p.cita.texto, iso: p.cita.iso, cuando: elDia(p.cita.iso), chat: p.chat || null} : null; };
  // 'dentro' | 'encima' | null: la etiqueta solo sale si hay presupuesto Y precio del piso; si falta uno, se calla
  A.encaje = (c, piso) => {
    const p = A.presupuesto(c), pi = (D.pisos || {})[piso];
    if (!p || !pi || typeof pi.precio !== 'number') return null;
    return p.hasta >= pi.precio ? 'dentro' : 'encima';
  };

  // ---------------------------------------------------------------- calendario y margen
  A.calendario = () => (activo() ? lee('ag.calendario', AG.calendario.conectado) : null);
  A.ponCalendario = x => { pon('ag.calendario', x == null ? null : String(x)); };
  A.margen = () => lee('ag.margen', AG.margenMin);
  A.ponMargen = m => { if (AG.margenes.indexOf(Number(m)) >= 0) pon('ag.margen', Number(m)); };

  // ---------------------------------------------------------------- visitas: lo del dato, las 4 de Verdi (r7a2) y las pedidas por enlace, con lo cambiado encima
  function crudas() {
    const out = [];
    ((VETA.a2 && VETA.a2.visitas && VETA.a2.visitas()) || []).forEach(v => out.push({id: v.id, cliente: v.cliente, piso: v.piso, iso: v.iso, estado: 'confirmada', r7a2: true, propietario: {ok: true}}));
    AG.visitas.forEach(v => out.push(Object.assign({}, v)));
    lee('ag.nuevas', []).forEach(v => out.push(Object.assign({}, v)));
    return out;
  }
  function viste(b) {
    const ov = lee('ag.v.' + b.id, null), info = A.pisoInfo(b.piso) || {}, c = (D.clientes || {})[b.cliente] || {};
    const prop = Object.assign({modo: info.modo || 'no', ok: false}, b.propietario || {}, (ov && ov.propietario) || {});
    const iso = (ov && ov.iso) || b.iso, fin = aISO(pm(iso) + AG.durMin);
    return {id: b.id, cliente: b.cliente, nombre: c.nombre || b.cliente, corto: A.corto(b.cliente), piso: b.piso, iso, fin,
      estado: (ov && ov.estado) || b.estado, pasada: pm(fin) <= pm(ahoraISO()), propietario: prop, via: b.via || null, pedidaISO: b.pedidaISO || null,
      pidioISO: b.iso, r7a2: !!b.r7a2};
  }
  const todas = () => crudas().map(viste).sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0));
  // una visita anulada sale de todas las listas, no ocupa hueco y no cuenta (I3); su detalle sigue abriéndose y A.deshaz la devuelve
  A.visitas = () => (activo() ? todas().filter(v => v.estado !== 'anulada') : []);
  A.visita = id => (activo() ? todas().find(v => v.id === id) || null : null);

  // cambia una visita guardando cómo estaba (Deshacer vuelve a ello)
  function cambia(id, f) {
    const v = A.visita(id); if (!v) return null;
    const ov = lee('ag.v.' + id, {}) || {}, prev = (ov.prev || []).concat([{estado: v.estado, iso: v.iso, propietario: {modo: v.propietario.modo, ok: v.propietario.ok}}]);
    const n = f(v);
    pon('ag.v.' + id, Object.assign({}, ov, n, {prev}));
    return A.visita(id);
  }
  A.deshaz = id => {
    const ov = lee('ag.v.' + id, null); if (!ov || !(ov.prev || []).length) return A.visita(id);
    const prev = ov.prev.slice(), p = prev.pop();
    pon('ag.v.' + id, {estado: p.estado, iso: p.iso, propietario: p.propietario, prev});
    return A.visita(id);
  };
  const tienePropietario = v => !!(A.pisoInfo(v.piso) || {}).propietario;
  // Aprobar: con “Preguntar antes” (y sin respuesta) la confirmación al cliente se retiene; si no, queda confirmada. null = no se puede (no está pendiente)
  A.aprueba = id => {
    const v = A.visita(id); if (!v || v.estado !== 'pendiente') return null;
    const espera = v.propietario.modo === 'preguntar' && !v.propietario.ok && tienePropietario(v);
    return cambia(id, () => ({estado: espera ? 'esperando-propietario' : 'confirmada'})).estado;
  };
  A.propietarioDice = id => {
    const v = A.visita(id); if (!v || v.estado !== 'esperando-propietario') return null;
    return cambia(id, x => ({estado: 'confirmada', propietario: {modo: x.propietario.modo, ok: true}})).estado;
  };
  // I3 · Proponer otra hora también mueve una visita ya puesta (confirmada o esperando al propietario) mientras no haya pasado; y se puede volver a proponer sobre una propuesta.
  // Si la hora cambia, lo que dijo el propietario ya no vale: se le volvería a preguntar
  A.proponer = (id, iso) => {
    const v = A.visita(id); if (!v || v.pasada || v.estado === 'anulada' || !pm(iso)) return null;
    return cambia(id, x => ({estado: 'propuesta', iso, propietario: {modo: x.propietario.modo, ok: iso === x.iso ? x.propietario.ok : false}})).estado;
  };
  // “{Toni} ha dicho que sí” a la otra hora (simulado, como el del propietario): queda como si la aprobaras, respetando el modo del propietario (con “Preguntar antes”, primero él)
  A.clienteDice = id => {
    const v = A.visita(id); if (!v || v.pasada || v.estado !== 'propuesta') return null;
    const espera = v.propietario.modo === 'preguntar' && !v.propietario.ok && tienePropietario(v);
    return cambia(id, () => ({estado: espera ? 'esperando-propietario' : 'confirmada'})).estado;
  };
  // anular una visita que aún no ha pasado (puesta, esperando al propietario o con otra hora propuesta): deja de ocupar hueco y sale de las listas. “Deshacer”: deshaz
  const ANULABLE = ['confirmada', 'esperando-propietario', 'propuesta'];
  A.puedeAnular = id => { const v = A.visita(id); return !!v && !v.pasada && ANULABLE.indexOf(v.estado) >= 0; };
  A.anula = id => (A.puedeAnular(id) ? cambia(id, () => ({estado: 'anulada'})).estado : null);
  // N4 · “Recuperar la visita”: una anulada vuelve al estado que tenía antes de anularla (la hora y el propietario también) y vuelve a salir en las listas
  // N5 · y solo si su hora sigue libre: la misma función de huecos que usa la reserva, sin margen (tocar el borde vale) y sin mirar el calendario (la hora ya la tenía). Si otra visita viva
  // (pendiente o puesta) la ocupa, no se recupera: quedarían dos a la vez
  const horaLibre = v => { const dia = String(v.iso).slice(0, 10), hh = String(v.iso).slice(11, 16).replace(/^0/, ''); return A.huecos(dia, {piso: v.piso, margen: 0, sinId: v.id, soloVisitas: true}).indexOf(hh) >= 0; };
  A.puedeRecuperar = id => { const v = A.visita(id), ov = lee('ag.v.' + id, null); return !!v && !v.pasada && v.estado === 'anulada' && !!ov && (ov.prev || []).length > 0 && horaLibre(v); };
  A.recupera = id => (A.puedeRecuperar(id) ? A.deshaz(id).estado : null);
  // el selector de “Avisar al propietario”: es un ajuste de la visita, no una acción que se deshaga
  A.ponPropietario = (id, modo) => {
    if (['no', 'avisar', 'preguntar'].indexOf(modo) < 0) return null;
    const v = A.visita(id); if (!v) return null;
    const ov = lee('ag.v.' + id, {}) || {};
    pon('ag.v.' + id, Object.assign({}, ov, {propietario: {modo, ok: false}}));
    return A.visita(id);
  };
  // una visita pedida por el enlace: nace “pendiente” (la agente decide siempre)
  // I2 (auditoría) · UNA petición viva por cliente y piso: si vuelve a abrir el enlace y elige otra hora, la que tenía sin confirmar se mueve a la nueva; no se apila otra
  A.pide = (c, piso, iso) => {
    const l = lee('ag.nuevas', []), viva = l.find(x => { if (x.cliente !== c || x.piso !== piso) return false; const v = A.visita(x.id); return !!v && !v.pasada && (v.estado === 'pendiente' || v.estado === 'propuesta'); });
    if (viva) {
      pon('ag.nuevas', l.map(x => (x.id === viva.id ? Object.assign({}, x, {iso, pedidaISO: ahoraISO()}) : x)));
      const ov = lee('ag.v.' + viva.id, null); if (ov) pon('ag.v.' + viva.id, Object.assign({}, ov, {estado: 'pendiente', iso}));
      return viva.id;
    }
    const seq = lee('ag.seq', 0) + 1; pon('ag.seq', seq);
    const id = 'ag-n' + seq;
    pon('ag.nuevas', lee('ag.nuevas', []).concat([{id, cliente: c, piso, iso, estado: 'pendiente', via: 'enlace', pedidaISO: ahoraISO()}]));
    return id;
  };

  // ---------------------------------------------------------------- huecos
  // Un hueco [t, t+dur] vale si no pisa ninguna visita no pasada, ampliada en `margen` a cada lado cuando es de OTRO piso (del mismo, sin margen),
  // ni un `ocupado` del calendario (si está conectado). Tocar el borde vale. Hoy no ofrece horas que ya han empezado.
  A.huecos = (dia, o) => {
    o = o || {}; if (!activo() || !pm(dia)) return [];
    const m = o.margen != null ? Number(o.margen) : A.margen(), dur = AG.durMin, base = pm(dia), ahora = pm(ahoraISO());
    const vs = A.visitas().filter(v => !v.pasada && v.id !== o.sinId);
    const cal = A.calendario() && !o.soloVisitas ? AG.calendario.ocupado.filter(x => x.dia === dia) : [];
    const out = [];
    for (let t = hm(AG.jornada.de); t + dur <= hm(AG.jornada.a); t += AG.paso) {
      const s = base + t, e = s + dur;
      if (s < ahora) continue;
      if (vs.some(v => { const a = pm(v.iso), b = a + dur, g = v.piso === o.piso ? 0 : m; return s < b + g && e > a - g; })) continue;
      if (cal.some(x => s < base + hm(x.a) && e > base + hm(x.de))) continue;
      out.push(hmTxt(t));
    }
    return out;
  };
  // lo que ve quien abre el enlace: los 6 días desde mañana con sus horas libres (un día sin horas no sale)
  A.huecosEnlace = (c, piso) => {
    const out = [];
    for (let k = 1; k <= AG.diasEnlace; k++) { const dia = sumaDias(hoyISO(), k), horas = A.huecos(dia, {piso}); if (horas.length) out.push({dia, horas}); }
    return out;
  };

  // ---------------------------------------------------------------- el enlace para reservar
  A.puedeEnlace = c => {
    if (!activo()) return false;
    const cl = M().cliente(c); if (!cl || cl.fuera || cl.lleva !== yoId() || cl.cartera === false) return false;
    return !!((cl.operacion && cl.operacion.tipo === 'compra') || AG.compradores.indexOf(c) >= 0);
  };
  A.mensajeEnlace = (c, piso) => `Hi ${A.corto(c)}, it's ${VETA.yo().corto}. Here you can pick a time to see the ${A.pisoCorto(piso)} flat: [link]`;
  // I1 (auditoría) · un enlace enviado solo sigue en pie mientras su cosa siga “enviada” POR ESE ENVÍO: `orden` es el sello de aquella marca. Si el “Deshacer” del núcleo
  // (la tarjeta de Marta) devuelve la cosa a “por hacer”, el enlace deja de contar en todas partes y no resucita si después se manda el mensaje de siempre.
  // Se lee el estado crudo de las cosas y no VETA.modelo.cosa(): el getter de alResolver (abajo) pasa por aquí y modelo.cosa() lo vuelve a leer.
  const enlaceVivo = e => {
    if (!e) return false; if (!e.cosa) return true;
    const k = lee('cosas', {})[e.cosa];
    return !!k && k.estado === 'enviada' && (e.orden == null || k.orden === e.orden);
  };
  const enlaces = () => { const e = lee('ag.enlaces', {}), out = {}; Object.keys(e).forEach(c => { if (enlaceVivo(e[c])) out[c] = e[c]; }); return out; };
  // el enlace enviado que sigue en pie para ese cliente (o null)
  A.enlace = c => (activo() && enlaces()[c]) || null;
  // enviar el enlace a quien tiene una cosa “sin responder” la resuelve (como enviar el mensaje); Deshacer: deshazEnlace
  A.enviaEnlace = (c, piso) => {
    const s = A.sinContestar().find(x => x.cliente === c);
    const k = s ? M().marca(s.cosa, 'enviada', {linea: 'Link sent to ' + A.corto(c), borrador: A.mensajeEnlace(c, piso)}) : null;
    const e = lee('ag.enlaces', {}); e[c] = {piso, hora: ahoraISO(), cosa: s ? s.cosa : null, orden: k ? k.orden : null}; pon('ag.enlaces', e);
    return e[c];
  };
  // I2 · con una hora ya pedida por ese enlace no se deshace el envío (quedarían peticiones huérfanas y Marta “sin contestar” a la vez): la pantalla no ofrece “Deshacer”
  A.puedeDeshacerEnlace = c => !!A.enlace(c) && !lee('ag.nuevas', []).some(x => { const v = x.cliente === c && A.visita(x.id); return !!v && v.estado !== 'anulada'; });
  // N2 (auditoría) · lo mismo visto desde la cosa: la tarjeta de Marta (y “Lo que has hecho hoy”) no ofrecen el “Deshacer” del núcleo de un enlace que ya tiene hora pedida;
  // si lo ofrecieran, Marta quedaría “sin contestar” y con una petición viva a la vez. Si la petición se anula, el enlace vuelve a poder deshacerse (en las dos pantallas a la vez)
  A.cosaSinVuelta = cosa => {
    if (!activo() || !cosa) return false;
    const e = lee('ag.enlaces', {});
    return Object.keys(e).some(c => e[c] && e[c].cosa === cosa && !!A.enlace(c) && !A.puedeDeshacerEnlace(c));
  };
  A.deshazEnlace = c => {
    const e = lee('ag.enlaces', {}), x = e[c]; if (!x) return;
    if (x.cosa && enlaceVivo(x)) M().deshaz(x.cosa);   // un enlace que el núcleo ya deshizo no vuelve a tocar la cosa
    delete e[c]; pon('ag.enlaces', e);
  };
  // la historia de Marta (dia.js:25) no puede decir “propuesta… el sábado a las 11:00” si salió el enlace: el getter devuelve la misma variante con otra historia
  [(D.cola.laura || []).find(x => x.id === 'c-marta'), (D.colaExtra || {})['c-carmen']].filter(x => x && x.alResolver).forEach(cosa => {
    const orig = cosa.alResolver;
    Object.defineProperty(cosa, 'alResolver', {configurable: true, enumerable: true, get() {
      const e = enlaces()[cosa.cliente]; if (!e) return orig;
      return Object.assign({}, orig, {historia: (orig.historia || []).map(h => Object.assign({}, h, {texto: 'Booking link sent'}))});
    }});
  });

  // ---------------------------------------------------------------- lo que ha salido (mensajes simulados: en la demo no sale nada)
  // El propietario no sabe nunca quién es el comprador.
  A.mensajes = id => {
    const v = A.visita(id); if (!v) return [];
    const yo = VETA.yo().corto, cuando = VETA.fecha.larga(v.iso, {frase: true}), info = A.pisoInfo(v.piso) || {}, prop = info.propietario;
    const alCliente = {a: 'cliente', texto: `Hi ${v.corto}, it's ${yo}. I'm confirming your viewing: ${cuando}. ${info.calle || ''}, Barcelona. Directions: Google Maps link. I've attached the calendar invite.`};
    const alPropietario = !prop ? null : v.propietario.modo === 'avisar' ? {a: 'propietario', texto: `Hi ${prop.corto}, it's ${yo}. Just letting you know I'm showing your flat on ${cuando}.`}
      : v.propietario.modo === 'preguntar' ? {a: 'propietario', texto: `Hi ${prop.corto}, it's ${yo}. Is it all right if I show your flat on ${cuando}?`} : null;
    if (v.estado === 'esperando-propietario') return alPropietario ? [alPropietario] : [];
    if (v.estado === 'confirmada') return [alCliente].concat(alPropietario ? [alPropietario] : []);
    return [];
  };

  // ---------------------------------------------------------------- sin contestar, semana y mes
  // todas las cosas pendientes con una hora de “desde”, sin filtrar por “caliente” (fr. 10: la ausencia de etiqueta no quita un lead sin responder)
  A.sinContestar = () => {
    if (!activo()) return [];
    const pend = M().pendientes(yoId()), ahora = pm(ahoraISO()), out = [];
    Object.keys(AG.desde).forEach(cosa => {
      const c = pend.find(x => x.id === cosa); if (!c) return;
      out.push({cosa, cliente: c.cliente, desdeISO: AG.desde[cosa], horas: Math.max(0, Math.floor((ahora - pm(AG.desde[cosa])) / 60))});
    });
    return out;
  };
  A.semana = () => {
    if (!activo()) return [];
    const out = A.visitas().filter(v => v.estado === 'confirmada' && !v.pasada && A.cubo(v.iso) === 'semana').map(v => ({tipo: 'visita', id: v.id, iso: v.iso, visita: v}));
    const esp = (VETA.A && VETA.A.esperaPend) ? VETA.A.esperaPend(yoId()) : [];
    esp.filter(e => A.cubo(e.fechaISO) === 'semana').forEach(e => out.push({tipo: 'espera', id: e.id, iso: e.fechaISO, espera: e}));
    return out.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0));
  };
  // este mes = los próximos 30 días (el mismo reparto de A.cubo): visitas puestas · ofertas esperando · firmas
  A.mes = () => {
    if (!activo()) return {visitas: 0, ofertas: 0, firmas: 0};
    const dentro = s => ['hoy', 'semana', 'mes'].indexOf(A.cubo(s)) >= 0;
    return {
      visitas: A.visitas().filter(v => v.estado === 'confirmada' && !v.pasada && dentro(v.iso)).length,
      ofertas: AG.ofertas.filter(o => (D.clientes[o.cliente] || {}).lleva === yoId()).length,
      firmas: A.ops().filter(o => (o.motivo === 'firma' || o.motivo === 'contrato') && o.venceISO && !o.cerrada && dentro(o.venceISO)).length
    };
  };

  // ---------------------------------------------------------------- operaciones y semáforo
  // rojo / ámbar / verde (umbrales exactos del plan; h = horas de ahora a venceISO)
  A.colorAuto = op => {
    if (!op || op.cerrada) return null;
    const m = op.motivo, h = op.venceISO ? horasHasta(op.venceISO) : null;
    if (m === 'oferta' || m === 'reserva') return 'rojo';
    if (m === 'tras-visita') return 'ambar';   // I9 · acaba de ver un piso y toca llamarle: “puede esperar, esta semana” (la nota de Gintare); no tiene fecha de vencimiento (no se inventa)
    if (m === 'sin-contestar') { const d = op.desdeISO ? horasHasta(op.desdeISO) : null; return d != null && -d > 4 ? 'rojo' : 'ambar'; }
    if (m === 'contrato' || m === 'firma') return h == null ? 'verde' : h <= 48 ? 'rojo' : h <= 168 ? 'ambar' : 'verde';
    return h == null ? 'verde' : h < 0 ? 'rojo' : h <= 168 ? 'ambar' : 'verde';
  };
  A.colorDe = op => { if (!op || op.cerrada) return null; const m = op.cliente ? lee('ag.color', {})[op.cliente] : null; return m || A.colorAuto(op); };
  A.ponColor = (c, color) => {
    const m = lee('ag.color', {});
    if (color === 'rojo' || color === 'ambar' || color === 'verde') m[c] = color; else delete m[c];
    pon('ag.color', m);
  };
  A.alta = c => { const l = lee('ag.altas', []); if (l.indexOf(c) < 0) { l.push(c); pon('ag.altas', l); } };
  A.quitaAlta = c => pon('ag.altas', lee('ag.altas', []).filter(x => x !== c));

  const VIVA = ['pendiente', 'esperando-propietario', 'propuesta', 'confirmada'];
  const TRAS_DIAS = 7;   // I9: cuántos días atrás cuenta una visita hecha para entrar sola en Operaciones
  A.ops = () => {
    if (!activo()) return [];
    const yo = yoId(), vis = A.visitas().filter(v => !v.pasada && VIVA.indexOf(v.estado) >= 0), out = [], ya = {};
    const manual = lee('ag.color', {}), sin = A.sinContestar(), enl = enlaces();
    const esp = (VETA.A && VETA.A.esperaPend) ? VETA.A.esperaPend(yo) : [];
    const nueva = (id, o) => {
      const c = M().cliente(id) || {};
      const op = Object.assign({cliente: id, nombre: c.nombre || id, corto: A.corto(id), tipo: null, fase: null, texto: '', piso: null, motivo: 'seguimiento', siguiente: '', venceISO: null,
        desdeISO: null, cerrada: false, auto: null, alta: false, visita: null}, o);
      op.manual = manual[id] || null; op.colorAuto = A.colorAuto(op); op.color = op.cerrada ? null : (op.manual || op.colorAuto);
      ya[id] = true; out.push(op); return op;
    };
    // 1 · quien ya tiene operación en su ficha (de las suyas)
    Object.keys(D.clientes).forEach(id => {
      const c = M().cliente(id);
      if (!c || c.fuera || c.lleva !== yo || c.cartera === false || !(c.operacion && c.operacion.tipo && c.operacion.fase)) return;
      let o = Object.assign({}, AG.ops[id] || {motivo: 'seguimiento', siguiente: (c.siguiente && c.siguiente.texto) || ''});
      if (o.motivo === 'sin-contestar') {
        const s = sin.find(x => x.cliente === id);
        if (s) o.desdeISO = s.desdeISO;
        else { const e = esp.find(x => x.cliente === id); o = {motivo: 'seguimiento', siguiente: enl[id] ? 'Wait for them to pick a time' : 'Wait for their reply', venceISO: enl[id] || !e ? null : e.fechaISO, piso: o.piso}; }
      }
      const v = vis.find(x => x.cliente === id && x.estado !== 'confirmada');
      if (v) Object.assign(o, v.estado === 'pendiente' ? {motivo: 'reserva', siguiente: 'Confirm their viewing'} : {motivo: 'visita', siguiente: v.estado === 'propuesta' ? 'Wait for their reply to the new time' : 'Wait for the owner'}, {venceISO: v.iso, piso: v.piso, visita: v.id});
      const of = AG.ofertas.find(x => x.cliente === id);
      if (of) Object.assign(o, {motivo: 'oferta', siguiente: 'Reply to their offer', piso: of.piso || o.piso, venceISO: null});
      nueva(id, Object.assign({tipo: c.operacion.tipo, fase: c.operacion.fase, texto: c.operacion.texto || '', cerrada: c.estado === 'cerrado'}, o));
    });
    // 2 · las que entran solas: una visita futura (pendiente o puesta) y una oferta
    vis.forEach(v => {
      if (ya[v.cliente]) return;
      const mejor = vis.filter(x => x.cliente === v.cliente).sort((a, b) => (a.estado === 'pendiente' ? 0 : 1) - (b.estado === 'pendiente' ? 0 : 1) || (a.iso < b.iso ? -1 : 1))[0];
      const sig = mejor.estado === 'pendiente' ? 'Confirm their viewing' : mejor.estado === 'esperando-propietario' ? 'Wait for the owner' : mejor.estado === 'propuesta' ? 'Wait for their reply to the new time' : 'Viewing';
      nueva(v.cliente, {motivo: mejor.estado === 'pendiente' ? 'reserva' : 'visita', siguiente: sig, venceISO: mejor.iso, piso: mejor.piso, auto: 'visita', visita: mejor.id});
    });
    AG.ofertas.forEach(of => {
      if (ya[of.cliente] || (D.clientes[of.cliente] || {}).lleva !== yo) return;
      nueva(of.cliente, {motivo: 'oferta', siguiente: 'Reply to their offer', piso: of.piso || null, auto: 'oferta'});
    });
    // 2b · I9 · quien ya hizo su visita en los últimos 7 días (de calendario: hoy, y los 7 anteriores) y aún no tiene operación entra sola: toca llamarle. Va a la visita que ya hizo
    const hoy = pm(hoyISO());
    A.visitas().filter(v => v.pasada && v.estado === 'confirmada' && hoy - pm(diaDe(v.iso)) <= TRAS_DIAS * 1440).sort((a, b) => (a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : 0)).forEach(v => {
      const c = M().cliente(v.cliente); if (ya[v.cliente] || !c || c.fuera || c.lleva !== yo || c.cartera === false) return;
      nueva(v.cliente, {motivo: 'tras-visita', siguiente: 'Call them after the viewing', piso: v.piso, auto: 'tras-visita', visita: v.id});
    });
    // 3 · las que ha añadido ella a mano
    lee('ag.altas', []).forEach(id => {
      const c = M().cliente(id); if (!c || c.fuera || ya[id]) return;
      nueva(id, {motivo: 'alta', siguiente: (c.siguiente && c.siguiente.texto) || '', piso: c.piso || null, alta: true});
    });
    return out;
  };
  // a quién se puede añadir a mano: sus clientes sin operación todavía
  A.candidatos = () => {
    if (!activo()) return [];
    const yo = yoId(), tienen = A.ops().map(o => o.cliente);
    return Object.keys(D.clientes).map(id => M().cliente(id)).filter(c => c && !c.fuera && c.lleva === yo && c.cartera !== false && tienen.indexOf(c.id) < 0).map(c => ({cliente: c.id, nombre: c.nombre}));
  };
})();
