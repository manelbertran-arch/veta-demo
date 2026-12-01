/* Veta demo · revisión de Gintare (1-dic) · js/pantallas/inicio-agente.js · carril B
   VETA.inicioDe.agente: el Inicio de la agente en UNA página vertical, sin carrusel ni puntos (la nota de Gintare, «Home Page»). De arriba abajo:
     1 · «Necesita tu atención ya»  (section.ag-urg; solo si tiene filas: sin ellas no se pinta ni la cabecera ni el hueco y «Hoy» sube)
         · «Petición de visita»  una visita `pendiente` (VETA.agenda.visitas): «Aprobar» (data-ag-aprueba: lo atiende el oyente de agenda-piezas.js) y «Proponer otra hora» (hoja ag-otra-hora)
         · «Sin contestar · N h»  VETA.agenda.sinContestar(): todas, sin filtrar por «caliente» (fr. 10) → «Contestar» a toca/<cosa>
         · «Visita acabada a las 9:30»  una visita de hoy ya hecha y sin contar (la misma que Visitas llama «Falta tu nota») → «Grabar la nota» a salida/<id>
     2 · «Hoy»        las visitas de hoy por hora (VETA.ag.filaHora: hora, piso, cliente, WhatsApp y Maps en la misma fila) y, debajo, «Durante el día»:
                      lo demás que sigue pendiente (VETA.A.dia.pendientes menos lo que ya está arriba o ya es una fila de visita, lo que Veta cerró y has
                      vuelto a abrir, y lo vigilado que vence hoy o ya venció). Nada de lo que se podía hacer en el Inicio de antes se pierde: sigue teniendo su entrada
     3 · «Esta semana» (section.ag-semana) VETA.agenda.semana(): 3 y «Ver todas (N)» / «Ver menos» (estado ag.semanaToda)
     4 · «Este mes»   (section.ag-mes) VETA.agenda.mes(): visitas puestas · ofertas esperando · firmas, de los próximos 30 días (y lo dice)
     5 · al final, como antes: «Veta ha hecho hoy» y lo que solo sale cuando ocurre (lo hecho hoy, Montse te pregunta, el dictado a medias, día cerrado).
   Se sustituye, y se dice: el carrusel (#hy-car), sus puntos y la animación con que lo resuelto se iba de la pila (hoy.js conserva su código sin llamarlo).
   La cáscara (fecha, saludo, frase, cara) es de inicio.js; la frase, el pie («Cerrar el día») y las acciones del día vienen de VETA.A.dia (hoy.js).
   Todo es simulado: WhatsApp y Maps solo avisan; ningún euro se calcula; ninguna fecha sale del reloj real (VETA.fecha y VETA.agenda.cubo). */
(function () {
  'use strict';
  if (!VETA.inicioDe || !VETA.A || !VETA.A.dia || !VETA.agenda || !VETA.ag) return;   // sin la base del carril 0, Inicio se queda como estaba
  const esc = VETA.esc, UI = VETA.UI, R7 = VETA.r7, M = VETA.modelo;
  const DIA = VETA.A.dia, AG = VETA.agenda, AGP = VETA.ag;
  const TOPE = 3;   // «Esta semana»: tres filas y «Ver todas (N)»
  const nombreDe = id => (M.quien(id) || (VETA.datos.clientes || {})[id] || {}).nombre || id;
  const esVisita = r => /^visita\/(.+)$/.exec(String(r || ''));

  // ---------------------------------------------------------------- 1 · lo que necesita tu atención ya
  const quien = (cliente, ir, l1, l2, claseL2) => `<button type="button" class="agi-quien"${UI.attrs({ir})}>${VETA.av(cliente, 40)}` +
    `<span class="agi-q-t"><span class="agi-l1">${l1}</span>${l2 ? `<span class="agi-l2${claseL2 ? ' ' + claseL2 : ''}">${l2}</span>` : ''}</span></button>`;
  const boton = (texto, atrs, aria, claro) => `<button type="button" class="r7-boton agi-bt${claro ? ' r7-boton-claro' : ''}"${atrs}${aria ? ` aria-label="${esc(aria)}"` : ''}><span>${esc(texto)}</span></button>`;

  function itPeticion(v) {
    return `<div class="agi-it" data-vid="${esc(v.id)}"><p class="agi-k">Petición de visita</p>` +
      quien(v.cliente, 'visita/' + v.id, `<b>${esc(v.nombre)}</b> · ${esc(VETA.fecha.corta(v.iso))}`, esc(AG.pisoCorto(v.piso))) +
      `<div class="agi-btns">${boton('Aprobar', ` data-ag-aprueba="${esc(v.id)}"`, 'Aprobar la visita de ' + v.corto)}` +
      `${boton('Proponer otra hora', UI.attrs({hoja: 'ag-otra-hora', datos: {id: v.id}}), 'Proponer otra hora a ' + v.corto, true)}</div></div>`;
  }
  function itSin(s) {
    const c = M.cosa(s.cosa) || {}, cita = c.cita && c.cita.texto && VETA.verLiteral(s.cliente) ? c.cita.texto : '';
    return `<div class="agi-it" data-cosa="${esc(s.cosa)}"><p class="agi-k">Sin contestar · ${s.horas} h</p>` +
      quien(s.cliente, 'toca/' + s.cosa, `<b>${esc(c.titulo || nombreDe(s.cliente))}</b>`, cita ? `«${esc(cita)}»` : '', 'agi-cita') +
      `<div class="agi-btns">${boton('Contestar', UI.attrs({ir: 'toca/' + s.cosa}), 'Contestar a ' + AG.corto(s.cliente))}</div></div>`;
  }
  function itAcabada(v) {
    return `<div class="agi-it" data-vid="${esc(v.id)}"><p class="agi-k">Visita acabada a las ${esc(VETA.fecha.hora(v.fin))}</p>` +
      quien(v.cliente, 'visita/' + v.id, `<b>${esc(v.nombre)}</b>`, esc(AG.pisoCorto(v.piso))) +
      `<div class="agi-btns">${boton('Grabar la nota', UI.attrs({ir: 'salida/' + v.id}), 'Grabar la nota de la visita con ' + v.corto)}</div></div>`;
  }

  // ---------------------------------------------------------------- 2 · Hoy
  // las filas de «Durante el día»: lo pendiente que no está ya arriba ni como fila de visita; lo que Veta cerró y has vuelto a abrir; lo vigilado que vence hoy o ya venció
  function duranteElDia(q, arriba, visitasHoy) {
    const enHoy = {}; visitasHoy.forEach(v => { enHoy[v.id] = true; });
    const filas = [];
    DIA.pendientes(q).forEach(c => {
      if (arriba[c.id]) return;
      const f = DIA.filaCosa(c), m = esVisita(f.ir);
      if (m && enHoy[m[1]]) return;   // su visita ya es una fila de «Hoy» y lleva a lo mismo
      filas.push({cara: f.cara, nombre: f.nombre, pasa: f.pasa, pastilla: f.pastilla, ir: f.ir});
    });
    DIA.reabiertas(q).forEach(x => filas.push({cara: x.cliente || null, nombre: x.cliente ? nombreDe(x.cliente) : x.tuya, pasa: 'Lo vuelves a llevar tú', ir: 'toca/' + x.id}));
    ((VETA.A.esperaPend && VETA.A.esperaPend(q)) || []).forEach(e => {
      const cubo = AG.cubo(e.fechaISO);
      if (cubo !== 'hoy' && cubo !== 'antes') return;
      filas.push({cara: e.cliente || null, nombre: e.titulo, pasa: (cubo === 'antes' ? VETA.fecha.corta(e.fechaISO) + ' · ' : '') + (e.texto || ''), ir: 'espera'});
    });
    return filas;
  }

  // ---------------------------------------------------------------- 3 · Esta semana
  function filaSemana(x) {
    const dia = VETA.fecha.corta(String(x.iso).slice(0, 10));
    if (x.tipo === 'visita') {
      const v = x.visita;
      return `<div class="ag-fila" data-vid="${esc(v.id)}"><button type="button" class="ag-fila-c"${UI.attrs({ir: 'visita/' + v.id})}>` +
        `<span class="agi-cuando"><b>${esc(dia)}</b><i>${esc(VETA.fecha.hora(v.iso))}</i></span><span class="ag-fila-t"><b>${esc(AG.pisoCorto(v.piso))}</b><i>${esc(v.nombre)}</i></span></button>` +
        `${AGP.iconos({wa: v.cliente, mapa: v.piso})}</div>`;
    }
    const e = x.espera;
    return `<div class="ag-fila"><button type="button" class="ag-fila-c"${UI.attrs({ir: 'espera'})}><span class="agi-cuando"><b>${esc(dia)}</b></span>` +
      `<span class="ag-fila-t"><b>${esc(e.titulo)}</b>${e.texto ? `<i>${esc(e.texto)}</i>` : ''}</span></button></div>`;
  }

  // ---------------------------------------------------------------- 4 · Este mes
  const celda = (n, uno, varios, ir) => `<button type="button" class="agi-cifra"${UI.attrs({ir})}><b class="agi-num">${n}</b><span>${esc(n === 1 ? uno : varios)}</span></button>`;

  // ---------------------------------------------------------------- la página
  let refoco = false;
  // lo que va arriba, «Necesita tu atención ya»: lo usan el cuerpo, la frase y el pie, que tienen que decir lo mismo (auditoría B2)
  function arribaDe() {
    const sin = AG.sinContestar(), vis = AG.visitas();
    const peticiones = vis.filter(v => v.estado === 'pendiente' && !v.pasada);
    // «Visita acabada»: la de hoy a la que le falta tu nota Y cuya cosa sigue pendiente (si se resolvió por otro camino, el atajo de fin de día, ya no hay nada que grabar)
    const acabadas = vis.filter(v => v.pasada && v.r7a2 && AG.cubo(v.iso) === 'hoy' && AGP.estadoDe(v).tono === 'urg' && cosaPendiente(v));
    return {sin, vis, peticiones, acabadas, n: peticiones.length + sin.length + acabadas.length};
  }
  const cosaPendiente = v => { const x = VETA.a2 && VETA.a2.visita(v.id), c = x && x.cosa ? M.cosa(x.cosa) : null; return !c || ['por-hacer', 'pregunta-envio'].indexOf(c.estado) >= 0; };
  // la frase de arriba: con algo esperando en «Necesita tu atención ya» y nada en la pila del día, DIA.lineaHoy diría «Todo hecho por hoy.» (solo cuenta las cosas del modelo).
  // Con algo arriba tampoco dice «Día cerrado» aunque el día se cerrara antes (auditoría N1): entra una petición nueva y el Inicio no puede darlo todo por hecho
  function frase(q) {
    const u = arribaDe();
    if (!u.n || DIA.pendientes(q).length + DIA.reabiertas(q).length) return DIA.lineaHoy(q);
    const h = VETA.A.hechas(q).length;
    return esc(u.n === 1 ? 'Te queda 1 cosa' : `Te quedan ${u.n} cosas`) + (h ? ' · ' + `<button type="button" class="hy-hechas"${UI.attrs({hoja: 'h05'})}>${esc(h === 1 ? '1 hecha' : `${h} hechas`)}</button>` : '');
  }
  function cuerpo(q) {
    const u = arribaDe(), sin = u.sin, vis = u.vis, peticiones = u.peticiones, acabadas = u.acabadas;
    const arriba = {}; sin.forEach(s => { arriba[s.cosa] = true; });
    const visitasHoy = vis.filter(v => AG.cubo(v.iso) === 'hoy');
    let i = 0;
    let h = '';

    // 1 · arriba, solo si hay algo
    const urg = peticiones.map(itPeticion).concat(sin.map(itSin), acabadas.map(itAcabada));
    if (urg.length) h += `<section class="r7-grupo ag-urg" data-i="${++i}"><h2 class="r7-rotulo">Necesita tu atención ya</h2><div class="r7-lista agi-urgentes">${urg.join('')}</div></section>`;

    // 2 · Hoy
    const dur = duranteElDia(q, arriba, visitasHoy);
    h += `<section class="r7-grupo ag-hoy" data-i="${++i}"><h2 class="r7-rotulo">Hoy</h2>` +
      (visitasHoy.length ? R7.lista(visitasHoy.map(AGP.filaHora)) : '<p class="agi-vacio">Hoy no tienes visitas.</p>') +
      (dur.length ? `<h3 class="agi-sub">Durante el día</h3>${R7.lista(dur)}` : '') + '</section>';

    // 3 · Esta semana
    const sem = AG.semana(), toda = VETA.est.lee('ag.semanaToda', false) === true, ver = toda ? sem : sem.slice(0, TOPE);
    if (sem.length) h += `<section class="r7-grupo ag-semana" data-i="${++i}"><h2 class="r7-rotulo">Esta semana</h2>${R7.lista(ver.map(filaSemana))}` +
      (sem.length > TOPE ? `<button type="button" class="r7-enlace agi-mas"${UI.attrs({accion: 'semana-toda'})} aria-expanded="${toda}">${esc(toda ? 'Ver menos' : `Ver todas (${sem.length})`)}</button>` : '') + '</section>';

    // 4 · Este mes
    const m = AG.mes();
    h += `<section class="r7-grupo ag-mes" data-i="${++i}"><h2 class="r7-rotulo">Este mes<span class="agi-aclara">próximos 30 días</span></h2>` +
      `<div class="r7-lista agi-cifras">${celda(m.visitas, 'visita puesta', 'visitas puestas', 'visitas')}${celda(m.ofertas, 'oferta esperando', 'ofertas esperando', 'operaciones')}${celda(m.firmas, 'firma este mes', 'firmas este mes', 'operaciones')}</div></section>`;

    // 5 · lo de Veta y lo que solo sale cuando ocurre (con una cosa en la pila, «N hechas» ya está en la frase de arriba: no se repite)
    const hay = DIA.pendientes(q).length + DIA.reabiertas(q).length > 0;
    const oc = DIA.ocasionales(q).filter(f => !(hay && f.hoja === 'h05'));
    h += `<div class="agi-fin" data-i="${++i}">${DIA.filaVeta(q)}${oc.length ? R7.lista(oc) : ''}</div>`;
    return h;
  }

  const ACCIONES = Object.assign({}, DIA.accionesDia, {
    'semana-toda'() { VETA.est.pon('ag.semanaToda', !(VETA.est.lee('ag.semanaToda', false) === true)); refoco = true; VETA.repinta(); }
  });

  VETA.inicioDe.agente = yo => ({
    html: cuerpo(yo.id),
    fraseHtml: frase(yo.id),
    pie: arribaDe().n ? '' : DIA.pieDia(yo.id),   // con algo arriba no se ofrece «Cerrar el día»
    acciones: ACCIONES,
    alMontar: el => {
      if (DIA.alDia()) { VETA.repinta(); return; }
      if (refoco) { refoco = false; const b = (el && el.querySelector ? el : document).querySelector('[data-accion="semana-toda"]'); if (b) b.focus({preventScroll: true}); }   // «Ver todas» se repinta: el foco vuelve al mismo botón
    }
  });
})();
