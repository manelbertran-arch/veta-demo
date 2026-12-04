/* Veta demo · ronda 8 · pantallas · hoy.js · carril A (El día)
   · El Inicio de la agente (gancho VETA.inicioDe.agente): “lo primero” con su botón, la lista del resto y la fila “Veta ha hecho hoy”.
     Lo que se resuelve se va de la lista a la vista (VETA.mov.seVa) y, cuando no queda nada, la frase sola (r7.vacio).
   · A1 · Te toca a ti · #/hoy: para dirección, su día como detalle (lo mismo, más “Tu semana”). La agente va a Inicio.
   · A23 · #/toca/:id: una cosa de hoy (el mensaje de la persona, el que deja escrito Veta y un botón).
   Además, VETA.A: lo que comparten las pantallas y hojas del carril (tareas y notas guardadas desde lo dictado, el dictado a medias,
   lo que Veta aprende de un mensaje cambiado y el “principal” con el 409 de Jordi). */
(function () {
  'use strict';
  const UI = VETA.UI, M = VETA.modelo, esc = VETA.esc;
  const PEND = ['por-hacer', 'pregunta-envio'];

  // ---- VETA.A: estado propio del paquete (prefijo “a.”) ----
  const A = VETA.A = {};
  A.q = () => VETA.yo().id;
  A.seq = () => VETA.est.lee('seq', 0);
  // cuenta como “acción siguiente” para la línea en el sitio (comparte el contador del modelo)
  A.sube = () => { const s = A.seq() + 1; VETA.est.pon('seq', s); return s; };
  // tareas, notas y recordatorios guardados en esta demo por el paquete A
  A.locales = () => VETA.est.lee('a.locales', []);
  A.ponLocal = t => { const l = A.locales().filter(x => x.id !== t.id); t.seq = A.sube(); t.hora = t.hora || VETA.ahora(); t.quien = t.quien || A.q(); l.push(t); VETA.est.pon('a.locales', l); return t; };
  A.quitaLocal = id => { VETA.est.pon('a.locales', A.locales().filter(x => x.id !== id)); };
  A.local = id => A.locales().find(x => x.id === id) || null;
  // la tarea de llamar a Elena (nace del acta, en modelo.js) se puede quitar sola
  A.sinTareaElena = () => VETA.est.lee('a.sinTareaElena', false);

  // En espera: lo del modelo más lo guardado aquí (tareas con fecha y recordatorios)
  A.espera = q => {
    const sinElena = A.sinTareaElena();
    const l = M.espera(q).filter(x => !(sinElena && x.id === 'e-llamar-elena'));
    A.locales().filter(t => t.quien === q && t.fechaISO && !t.cumplida).forEach(t => l.push({id: t.id, local: true, quien: q, tipo: 'espera', fechaISO: t.fechaISO, fecha: t.fecha,
      cliente: t.cliente, titulo: t.titulo, texto: t.texto, etiqueta: 'tuya', estado: 'por-hacer', extra: {}}));
    return l.sort((a, b) => (a.fechaISO < b.fechaISO ? -1 : a.fechaISO > b.fechaISO ? 1 : 0));
  };
  A.esperaPend = q => A.espera(q).filter(x => PEND.includes(x.estado));

  // texto de lo hecho, con el nombre entero (H05 y “Hecho hoy”)
  A.textoHecho = c => {
    const x = c.extra || {};
    if (x.linea) return x.linea;
    if (c.estado === 'enviada') return c.tipo === 'informe' && (c.lineas || {}).enviada ? c.lineas.enviada : 'Sent to ' + c.titulo;   // el de Pere dice cuál: “Informe de la semana enviado a Pere”
    if (c.tipo === 'visita' && c.estado === 'hecha') return 'Viewing notes for ' + c.titulo;
    return (c.lineas && c.lineas[c.estado]) || (c.estado === 'quitada' ? 'Removed · ' + c.titulo : 'Done · ' + c.titulo);
  };
  // todo lo hecho hoy por orden: lo del modelo y lo guardado aquí
  A.hechas = q => {
    const m = M.hechas(q).map(c => ({id: c.id, hora: c.hora, orden: c.orden, texto: A.textoHecho(c), sale: c.estado === 'enviada', cosa: c}));
    const l = A.locales().filter(t => t.quien === q && t.hecha).map(t => ({id: t.id, hora: t.hora, orden: t.seq, texto: t.linea, local: true}));
    return m.concat(l).sort((a, b) => a.orden - b.orden);
  };

  // “principal” de una tarjeta: Jordi trae el 409 (el mensaje cambia una vez); lo demás, como el núcleo
  A.principal = (el, id) => {
    const c = M.cosa(id || el.dataset.de); if (!c) return;
    if (c.cambio && !(c.extra || {}).cambiado) {
      M.marca(c.id, 'por-hacer', {cambiado: true, aviso: c.cambio.aviso, borradorHtml: c.cambio.borradorHtml});
      VETA.repinta({hecho: c.id}); return;
    }
    M.marca(c.id, c.sale ? 'pregunta-envio' : 'hecha'); VETA.repinta({hecho: c.id});
  };

  // dictado a medias
  A.dictado = () => VETA.est.mio('a.dictado');
  A.mmss = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // ---- ronda 6 · lo que Veta aprende y hace sola (datos en VETA.datos.r6.dia; claves propias “a.r6.”) ----
  const R6 = () => (VETA.datos.r6 || {}).dia || {};
  const vivo = VETA.vivo, r6 = VETA.r6;
  const E = (k, d) => VETA.est.lee('a.r6.' + k, d === undefined ? null : d), P = (k, v) => VETA.est.pon('a.r6.' + k, v);
  A.r6 = {lee: E, pon: P};

  // diferencia palabra a palabra entre el mensaje de Veta y el que sale: lo quitado, tachado; lo nuevo, en oro
  A.dif = (antes, ahora) => {
    const a = String(antes).trim().split(/\s+/), b = String(ahora).trim().split(/\s+/);
    let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    const ma = a.slice(i, a.length - j), mb = b.slice(i, b.length - j), n = ma.length, m = mb.length, T = [];
    for (let x = 0; x <= n; x++) T.push(new Array(m + 1).fill(0));
    for (let x = n - 1; x >= 0; x--) for (let y = m - 1; y >= 0; y--) T[x][y] = ma[x] === mb[y] ? T[x + 1][y + 1] + 1 : Math.max(T[x + 1][y], T[x][y + 1]);
    const ops = []; let x = 0, y = 0;
    while (x < n && y < m) { if (ma[x] === mb[y]) { ops.push(['=', ma[x]]); x++; y++; } else if (T[x + 1][y] >= T[x][y + 1]) ops.push(['-', ma[x++]]); else ops.push(['+', mb[y++]]); }
    while (x < n) ops.push(['-', ma[x++]]); while (y < m) ops.push(['+', mb[y++]]);
    // contexto: lo que queda de la misma frase a cada lado (seis palabras como mucho)
    const fin = w => /[.!?]$/.test(w);
    let pi = i; while (pi > 0 && i - pi < 6 && !fin(a[pi - 1])) pi--;
    let pf = a.length - j; while (pf < a.length && pf - (a.length - j) < 6 && !(pf > a.length - j && fin(a[pf - 1]))) pf++;
    const pre = a.slice(pi, i), post = a.slice(a.length - j, pf);
    const lado = (sig, env) => {
      const out = []; let run = [];
      const cierra = () => { if (run.length) { out.push(env(run.join(' '))); run = []; } };
      ops.forEach(([o, w]) => { if (o === sig) run.push(w); else if (o === '=') { cierra(); out.push(esc(w)); } });
      cierra();
      return pre.map(esc).concat(out, post.map(esc)).join(' ');
    };
    return {cambia: n + m > 0, quita: n > 0,
      antes: lado('-', t => `<s class="a-r6-quita">${esc(t)}</s>`), ahora: lado('+', t => vivo.oro(t)),
      antesTxt: pre.concat(ma, post).join(' '), ahoraTxt: pre.concat(mb, post).join(' ')};
  };
  // qué ha enseñado: si ahora hay dos horas donde había una (o ninguna), es “dar dos horas”; si no, “escribir así”
  A.tipoCambio = (antes, ahora) => {
    const horas = t => (String(t).match(/\b\d{1,2}[:.]\d{2}\b/g) || []).length;
    if (horas(ahora) >= 2 && horas(antes) < 2) return {tipo: 'dos-horas', regla: R6().reglaDosHoras, si: 'Yes, whenever I suggest a viewing'};
    return {tipo: 'libre', regla: 'I write messages like this one this way', si: 'Yes, always'};
  };
  // quita de la cosa siguiente lo aplicado (al deshacer, o si en la pestaña Veta se olvidó lo aprendido)
  A.r6.limpia = () => {
    const ap = R6().aplica, c = ap && M.cosa(ap.cosa);
    if (c && (c.extra || {}).r6 && c.estado === 'por-hacer') { M.marca(ap.cosa, 'por-hacer', {r6: false, aviso: null, borradorHtml: null}); return true; }
    return false;
  };

  // ---- el día: lo que te toca (Inicio de la agente y A1 de dirección) y una cosa de hoy (A23, #/toca/:id) ----
  const R7 = VETA.r7;
  const P7 = () => (VETA.datos.r7a1 || {}), pal = c => ((P7().cosas || {})[c.id]) || {};
  const pendientes = q => M.cola(q).filter(c => PEND.includes(c.estado));
  const abiertas = () => E('abiertas', []);
  const cerradas = () => (R6().cerradas || []).filter(x => !abiertas().includes(x.id));
  const reabiertas = q => q === 'laura' ? (R6().cerradas || []).filter(x => abiertas().includes(x.id)) : [];
  const cerrado = () => VETA.est.lee('a.cerrado', null);
  A.cerradas = q => (q === 'laura' ? cerradas() : []);
  A.reabre = id => { const ab = abiertas(); if (!ab.includes(id)) ab.push(id); P('abiertas', ab); };

  // lo que dirección le pregunta: cuenta en la lista hasta que dices “Ya le he contestado” (clave a.r6.contestadas)
  const idPreg = x => x.op + '|' + x.hora + '|' + x.texto;
  A.idPreg = idPreg;
  A.preguntas = q => (r6.preguntas ? r6.preguntas(q) : []).filter(x => !E('contestadas', []).includes(idPreg(x)));
  A.contesta = k => P('contestadas', E('contestadas', []).concat([k]));

  // la cosa de una tarjeta: una de la lista, lo que Veta cerró y has vuelto a abrir (x-…), o la que toca de un cliente (toca/marta)
  function cosaDe(id) {
    const c = M.cosa(id); if (c) return c;
    const x = (R6().cerradas || []).find(y => y.id === id);
    if (x) return {id: x.id, reabierta: true, cliente: x.cliente, titulo: x.cliente ? ((M.quien(x.cliente) || {}).nombre || x.tuya) : x.tuya, corto: x.corto, x, estado: abiertas().includes(x.id) ? 'por-hacer' : 'hecha'};
    const q = A.q(), l = M.cola(q).filter(y => y.cliente === id);
    return l.find(y => PEND.includes(y.estado)) || l[0] || null;
  }
  const nombreCorto = c => c.corto && !/\s/.test(c.corto) ? c.corto : String(c.titulo || '').split(' ')[0];
  const rutaDe = c => pal(c).ir || 'toca/' + c.id;
  const borradorDe = c => { const x = c.extra || {}; return x.borradorHtml ? {html: x.borradorHtml} : (x.borrador || c.borrador) ? {texto: String(x.borrador || c.borrador).replace(/<[^>]+>/g, '')} : null; };

  // la siguiente que te toca, por el orden de la lista (si Veta acaba de cambiar un mensaje con lo aprendido, esa)
  function siguiente(c) {
    const q = A.q(), cola = M.cola(q), l = pendientes(q).filter(y => y.id !== c.id);
    const k = E('cambio'), ap = R6().aplica, sig = ap && k && k.id === c.id && k.resuelto === 'siempre' && M.cosa(ap.cosa);
    if (sig && PEND.includes(sig.estado) && (sig.extra || {}).r6) return sig;
    const i = cola.findIndex(y => y.id === c.id);
    return l.find(y => cola.indexOf(y) > i) || l[0] || null;
  }

  // “¿Lo escribo siempre así?”: toca preguntarlo cuando el mensaje que salió no era el mío
  const porAprender = c => { const k = E('cambio'); return k && k.id === c.id && c.estado === 'enviada' && !k.resuelto ? k : null; };
  const aprendido = c => { const k = E('cambio'); return k && k.id === c.id && k.resuelto && k.seq === A.seq() ? k : null; };

  // ---- el día: “lo primero” con su botón, la lista del resto y lo de Veta ----
  // una fila por cosa. La pastilla, solo roja y solo si nadie ha contestado; lo demás lo dice la segunda línea
  function filaCosa(c) {
    const d = pal(c), x = c.extra || {}, preg = c.estado === 'pregunta-envio';
    const pasa = preg ? 'Did you send it? Tell me here' : x.r6 ? 'Already changed with what you taught me' : x.cambiado ? 'They wrote to you again' : (d.pasa || c.filaSub || '');
    const boton = preg ? 'Open' : c.tipo === 'visita' || d.ir ? 'Open the viewing' : borradorDe(c) ? 'See my reply' : 'Open';
    return {cara: c.av || c.cliente || null, nombre: c.titulo, pasa, pastilla: !preg && !x.r6 && d.tono === 'rojo' ? d.pastilla : null, ir: rutaDe(c), boton};
  }
  const cuantas = (n, uno, varias) => (n === 1 ? uno : varias);
  // “Veta ha hecho hoy”: lo que Veta cerró sola, lo que vigila y lo que ha leído, en una fila que abre su hoja
  function deVeta(q) {
    const nc = A.cerradas(q).length, nv = A.esperaPend(q).length, nl = ((M.lectura() || {}).hoy || {}).chats || 0;
    const t = [];
    if (nc) t.push(cuantas(nc, '1 closed', `${nc} closed`));
    if (nv) t.push(cuantas(nv, '1 watched', `${nv} watched`));
    if (nl) t.push(cuantas(nl, '1 chat read', `${nl} chats read`));
    if (!t.length) return null;   // (tanda G, G4) vacía no se pinta: nada que decir
    return {nombre: 'Veta did today', pasa: t.join(' · '), hoja: 'r8-hoy'};
  }
  // las filas que solo salen cuando ocurren, de una línea: cada una abre su hoja
  function ocasionales(q) {
    const l = [], dic = A.dictado(), hechas = A.hechas(q);
    if (dic) l.push({nombre: 'What you were telling me', dato: A.mmss(dic.seg), hoja: 'r8-dictado'});
    A.preguntas(q).forEach(x => l.push({cara: 'montse', nombre: (((VETA.datos.personas || {}).montse || {}).corto || 'Montse') + ' asks you', hoja: 'r8-pregunta', datos: {k: idPreg(x)}}));
    if (hechas.length) l.push({nombre: 'What you did today', dato: hechas.length, hoja: 'h05'});
    if (cerrado()) l.push({nombre: 'Day closed', hoja: 'r8-dia'});
    return l;
  }
  // lo que el día enseñaba la última vez, por persona. Lo que ya no esté pendiente se pinta una vez más en su sitio y se va a la vista
  // (VETA.mov.seVa, desde montaDia): se ve qué ha pasado sin leer nada. Con “Reducir movimiento”, o si son más de tres, no se pinta.
  const vistas = {};
  const idasDe = (q, ids) => { const l = VETA.reducido() ? [] : (vistas[q] || []).filter(id => !ids.includes(id) && M.cosa(id)); return l.length <= 3 ? l : []; };
  const nadaQueda = q => !pendientes(q).length && !reabiertas(q).length && !R7.cuentas().hoy && (!!cerrado() || A.hechas(q).length > 0);
  // semana: la fila “Tu semana” del día de dirección (A1)
  function cuerpoDia(q, semana) {
    const pend = pendientes(q), ids = pend.map(c => c.id), antes = vistas[q] || [], idas = idasDe(q, ids);
    const l = pend.map(filaCosa);
    reabiertas(q).forEach(x => l.push({cara: x.cliente || null, nombre: x.cliente ? ((M.quien(x.cliente) || {}).nombre || x.tuya) : x.tuya, pasa: 'You take it again', ir: 'toca/' + x.id, boton: 'Open'}));
    const uno = l[0], resto = l.slice(1).map(f => Object.assign({}, f, {boton: null}));
    // lo que se va: lo que era “lo primero”, como tarjeta encima; lo demás, como fila en el sitio que tenía
    let ida1 = '';
    idas.forEach(id => {
      const f = Object.assign(filaCosa(M.cosa(id)), {pastilla: null});
      if (id === antes[0]) { ida1 = R7.primero({clase: 'a1-ida', cara: f.cara, nombre: f.nombre, pasa: f.pasa, boton: {texto: f.boton}}); return; }
      const delante = antes.slice(0, antes.indexOf(id)).filter(x => ids.includes(x)).length;
      resto.splice(Math.max(0, Math.min(resto.length, delante - 1)), 0, {cara: f.cara, nombre: f.nombre, pasa: f.pasa, clase: 'a1-ida'});
    });
    // “lo primero” se abre con su botón o tocando la tarjeta entera (data-ir en la tarjeta, como una fila)
    return ida1 + (uno ? R7.primero({i: 0, cara: uno.cara, nombre: uno.nombre, pasa: uno.pasa, pastilla: uno.pastilla, boton: {texto: uno.boton, ir: uno.ir}, datos: {ir: uno.ir}}) : '') +
      (resto.length ? R7.lista(resto, {i: 1}) : '') +
      // el final del día: la frase sola, en mitad de lo que queda de pantalla (arriba se dice otra cosa, para no repetirla)
      (nadaQueda(q) ? R7.vacio({i: 1, texto: 'Nothing is left for you today.'}) : '') +
      R7.lista([deVeta(q)].concat(semana && !VETA.vedada('semana') ? [{nombre: 'Your week', ir: 'semana'}] : [], ocasionales(q)), {i: 2});
  }
  const fraseDia = () => {
    if (cerrado()) return 'Day closed. New list tomorrow at 8:00.';
    const n = R7.cuentas().hoy;
    return n > 1 ? `You have ${n} things today.` : n === 1 ? 'You have 1 thing today.' : nadaQueda(A.q()) ? 'You can close the day.' : 'Nothing is left for you today.';
  };
  // con 0 cosas (y el día sin cerrar), el pie ofrece cerrarlo
  const pieDia = q => (R7.cuentas().hoy || cerrado() || !M.cola(q).length ? '' : R7.botones({texto: 'Close the day', accion: 'cerrar-dia'}));

  // si en Veta se olvidó lo aprendido, el mensaje que Veta cambió vuelve a ser el de antes
  function alDia() {
    if (A.q() !== 'laura' || r6.siempre()) return false;
    const k = E('cambio'); let toca = A.r6.limpia();
    if (k && k.resuelto === 'siempre') { P('cambio', null); toca = true; }
    return toca;
  }
  const accionesDia = {
    'cerrar-dia'() { VETA.est.pon('a.cerrado', VETA.ahora()); VETA.repinta(); VETA.hoja('h06'); }
  };
  // al montar: lo resuelto se va (la tarjeta o la fila se encoge y las demás suben) y se apunta lo que queda a la vista
  function montaDia(el) {
    if (alDia()) { VETA.repinta(); return; }
    const q = A.q(), ids = pendientes(q).map(c => c.id), raiz = el && el.querySelectorAll ? el : document;
    const idas = Array.prototype.slice.call(raiz.querySelectorAll('.a1-ida'));
    if (!idas.length) { vistas[q] = ids; return; }
    // un momento para que se vea lo que había, y fuera
    setTimeout(() => {
      vistas[q] = pendientes(q).map(c => c.id);
      idas.forEach(x => {
        const sola = x.parentNode && x.parentNode.classList.contains('r7-lista') && x.parentNode.children.length === 1 ? x.parentNode : x;
        VETA.mov.seVa(x, () => { if (sola.parentNode) sola.parentNode.removeChild(sola); });
      });
    }, 420);
  }

  // ---- Hoy (Inicio de la agente): “tu día”, una pila de tarjetas que se recorre deslizando, una cosa cada vez ----
  // Cada tarjeta lleva el botón que ya tenía esa cosa (su ruta). Completar es lo de siempre: se resuelve en su pantalla (M.marca) y, al volver,
  // la tarjeta se marca, sube y se va (hy-ida + hy-sale) y la cosa pasa a lo hecho (hoja h05, con su “Deshacer”). El único indicador son los puntos de
  // debajo de la tarjeta; el número de lo que queda y el enlace a lo hecho viven en una sola línea de la cabecera. No hay estado nuevo salvo el índice (de sesión).
  const HY = {indice: 0};
  const V = () => VETA.v, UA = VETA.UI.attrs;
  const personaDe = x => (x.cliente ? x.cliente : {id: x.id, nombre: x.nombre});
  // la única línea de la tarjeta; la visita dice la hora y la calle (“Visita hoy, 9:00 · Verdi 42”), que es lo que se mira yendo a ella
  function pasaTarjeta(c, pasa) {
    const calle = String(c.pisoTexto || '').split(' · ').pop().split(',')[0].replace(/^c\/\s*/, '').trim();
    return c.tipo === 'visita' && c.horaVisita && calle ? `Today, ${c.horaVisita} · ${calle}` : pasa;
  }
  // lo que se pinta de una cosa: de la lista (c) o de lo que Veta cerró y has vuelto a abrir (x-…)
  function datosTarjeta(c, ida) {
    if (c.reabierta) {
      const nom = c.cliente ? ((M.quien(c.cliente) || {}).nombre || c.titulo) : c.titulo;
      return {id: c.id, rotulo: 'Veta', persona: personaDe({cliente: c.cliente, id: c.id, nombre: nom}), nombre: nom, pasa: 'You take it again', ir: 'toca/' + c.id, boton: 'Open', ida};
    }
    const f = filaCosa(c), t = V().tipo(c.tipo);
    return {id: c.id, rotulo: t.rotulo, persona: personaDe({cliente: c.cliente, id: c.id, nombre: c.titulo}), nombre: c.titulo, pasa: pasaTarjeta(c, f.pasa), urgente: f.pastilla, ir: f.ir, boton: f.boton, ida};
  }
  // la tarjeta: el verbo en pequeño (y, si urge, su punto rojo), la persona con lo que quiere y el botón. Nada más
  function tarjetaHoy(d) {
    const ic = VETA.ic;
    return `<article class="hy-tj${d.ida ? ' hy-ida' : ''}" data-hy-id="${esc(d.id)}"${d.ida ? '' : UA({ir: d.ir})}>` +
      `<div class="hy-tj-arr"><span class="hy-tj-tipo">${esc(d.rotulo)}</span>${d.urgente ? `<span class="hy-tj-urg"><i aria-hidden="true"></i>${esc(d.urgente)}</span>` : ''}</div>` +
      `<div class="hy-tj-quien">${V().cara(d.persona, {tam: 56, aro: false})}<div class="hy-tj-tx"><h2 class="hy-tj-nom">${esc(d.nombre)}</h2><p class="hy-tj-pasa">${esc(d.pasa)}</p></div></div>` +
      `<button type="button" class="v-btn v-btn-oro hy-tj-btn"${d.ida ? ' tabindex="-1" aria-hidden="true"' : UA({ir: d.ir})}><span>${esc(d.boton)}</span>${ic('flecha', 22)}</button>` +
      (d.ida ? `<span class="hy-tj-ok" aria-hidden="true">${ic('check', 28)}</span>` : '') + '</article>';
  }
  // el único indicador: puntos juntos, como el control de páginas de iOS (el actual, una píldora; con más de 7, solo hay 7 y los de los extremos se hacen pequeños).
  // Los puntos no se tocan uno a uno: debajo van dos zonas invisibles de 44 × 44 como mínimo, la mitad izquierda = anterior y la derecha = siguiente
  function puntosDentro(l, idAct) {
    const n = l.length, a = Math.max(0, l.findIndex(x => x.id === idAct));
    const ini = n > 7 ? Math.max(0, Math.min(a - 3, n - 7)) : 0, fin = n > 7 ? ini + 7 : n;
    return l.slice(ini, fin).map((x, k) => { const j = ini + k, peq = (j === ini && ini > 0) || (j === fin - 1 && fin < n);
      return `<i class="hy-pt${peq ? ' hy-pt-peq' : ''}" role="img" aria-label="${esc(x.nombre)}"${j === a ? ' aria-current="true"' : ''}></i>`; }).join('');
  }
  function controlPuntos(l, idAct) {
    const a = Math.max(0, l.findIndex(x => x.id === idAct));
    // la zona que no tiene adónde ir no se ofrece (hidden: ni se pinta ni recibe toques); si tenía el foco, antes pasa a la otra (montaAgente)
    return `<div class="hy-pts-d">${puntosDentro(l, idAct)}</div><span class="hy-pos solo-lector" aria-live="polite" aria-atomic="true"></span>` +
      `<button type="button" class="hy-ir hy-ir-ant" data-hy-ir="-1" aria-label="${esc('Previous')}"${a < 1 ? ' hidden' : ''}></button>` +
      `<button type="button" class="hy-ir hy-ir-sig" data-hy-ir="1" aria-label="${esc('Next')}"${a >= l.length - 1 ? ' hidden' : ''}></button>`;
  }
  // lo que hay en la pila: las pendientes y lo que Veta cerró y has vuelto a abrir (las mismas tarjetas que cuentan los puntos)
  const enPila = q => pendientes(q).length + reabiertas(q).length;
  // la línea de la cabecera: lo que queda (tantas cosas como tarjetas) y, a un toque, lo hecho (con su “Deshacer”). Es la única que dice cuántas quedan
  // (tanda F, F6-3a) hoy no hubo nada para quien mira: ni en su lista (en cualquier estado) ni cerrado por Veta
  const nadaHubo = q => !(VETA.modelo.cola(q) || []).length && !A.cerradas(q).length;
  function lineaHoy(q) {
    const n = enPila(q), h = A.hechas(q).length;
    if (!n) return esc(cerrado() ? 'Day closed. New list tomorrow at 8:00.' : h ? 'All done for today.' : nadaHubo(q) ? 'Nothing pending for you today.' : 'Nothing is left for you today.');
    const quedan = n === 1 ? '1 thing left' : `${n} things left`;
    const hechas = h ? ' · ' + `<button type="button" class="hy-hechas"${UA({hoja: 'h05'})}>${esc(h === 1 ? '1 done' : `${h} done`)}</button>` : '';
    return esc(quedan) + hechas;
  }
  // “Veta ha hecho hoy”: una fila tranquila, de una línea, con lo que cerró y lo que vigila; sigue abriendo su hoja (de ahí: lo cerrado con “Deshacer”, lo que vigila y los chats leídos)
  function filaVeta(q) {
    const nc = A.cerradas(q).length, nv = A.esperaPend(q).length, t = [];
    if (!nc && !nv && !(((M.lectura() || {}).hoy || {}).chats || 0)) return '';   // (tanda G, G4) sin nada cerrado, vigilado ni leído, la fila no sale
    if (nc) t.push(`closed ${nc}`);
    if (nv) t.push(`is watching ${nv}`);
    const dice = !t.length ? 'Veta did today' : t.length === 1 ? `Veta ${t[0]}` : `Veta ${t[0]} and ${t[1]}`;
    return `<button type="button" class="hy-veta"${UA({hoja: 'r8-hoy'})}><span class="hy-veta-ic" aria-hidden="true">${VETA.ic('aprende', 20)}</span><span class="hy-veta-tx">${esc(dice)}</span><span class="hy-veta-ir" aria-hidden="true">${VETA.ic('flecha', 20)}</span></button>`;
  }
  function cuerpoAgente(q) {
    const cola = M.cola(q), pend = pendientes(q), ids = pend.map(c => c.id), idas = idasDe(q, ids), reab = reabiertas(q);
    // tarjetas pendientes en el orden de la lista (las que se van, en el sitio que tenían), y al final lo que Veta cerró y has vuelto a abrir
    const tarjetas = cola.filter(c => ids.includes(c.id) || idas.includes(c.id)).map(c => datosTarjeta(c, !ids.includes(c.id)))
      .concat(reab.map(x => datosTarjeta(cosaDe(x.id), false)));
    const reales = tarjetas.filter(t => !t.ida);
    const actual = Math.min(HY.indice, Math.max(0, tarjetas.length - 1)), idAct = (reales.find((t, i) => tarjetas.indexOf(t) >= actual) || reales[reales.length - 1] || {}).id;
    const fin = `<article class="hy-fin"><span class="hy-fin-ok" aria-hidden="true">${VETA.ic('check', 34)}</span>` + (cerrado() ? '' : `<p>${esc('If something comes in, it\'ll show up here.')}</p>`) +
      (A.hechas(q).length ? `<button type="button" class="hy-hechas hy-hechas-fin"${UA({hoja: 'h05'})}>See what's done</button>` : '') + '</article>';
    const car = tarjetas.length ? V().carrusel({id: 'hy-car', tarjetas: tarjetas.map(tarjetaHoy), indice: actual, etiqueta: 'Your day', indicador: false}) +
      `<div class="hy-pts" role="group" aria-label="${esc('Position')}"${reales.length < 2 ? ' hidden' : ''}>${controlPuntos(reales.map(t => ({id: t.id, nombre: t.nombre})), idAct)}</div>` : fin;
    // lo que haya debajo: solo lo que ocurre. “Lo que has hecho hoy” ya no repite fila: es el enlace “N hechas” de la cabecera
    const oc = ocasionales(q).filter(f => f.hoja !== 'h05');
    return `<section class="hy-pila">${car}</section>` + filaVeta(q) + (oc.length ? R7.lista(oc, {i: 2}) : '');
  }
  function montaAgente(el) {
    if (alDia()) { VETA.repinta(); return; }
    const q = A.q(), ids = pendientes(q).map(c => c.id), raiz = el && el.querySelector ? el : document;
    const cajaCar = raiz.querySelector('#hy-car'), pts = raiz.querySelector('.hy-pts');
    const items = () => (cajaCar ? Array.from(cajaCar.querySelectorAll('.v-car-it:not(.v-cierra)')) : []);
    const idDe = it => { const a = it && it.querySelector('[data-hy-id]'); return a ? a.dataset.hyId : null; };
    const esIda = it => !!(it && it.querySelector('.hy-ida'));
    const reales = () => items().filter(it => !esIda(it)).map(it => ({id: idDe(it), nombre: (it.querySelector('.hy-tj-nom') || {}).textContent || ''}));
    // la tarjeta marcada: la actual o, si esa se está yendo, la que ocupará su sitio. Solo la marcada se abre al tocarla; las demás, al tocarlas, se acercan
    let viva = null, destino = null, marcada = null;
    const sigReal = i => { const l = items(); return l.slice(i).find(it => !esIda(it)) || l.slice(0, i).reverse().find(it => !esIda(it)); };
    const marca = (i, anuncia) => {
      const sig = sigReal(i); items().forEach(it => it.classList.toggle('hy-act', it === sig));
      if (!pts) return; const r = reales(); if (!r.length) { pts.hidden = true; return; }
      marcada = idDe(sig); pts.hidden = r.length < 2;
      const k = r.findIndex(x => x.id === marcada), ant = pts.querySelector('[data-hy-ir="-1"]'), sg = pts.querySelector('[data-hy-ir="1"]'), pos = pts.querySelector('.hy-pos');
      pts.querySelector('.hy-pts-d').innerHTML = puntosDentro(r, marcada);
      // primero se ofrece la que toca y después se retira la que no tiene destino; si esa tenía el foco, el foco pasa a la otra (nunca cae a <body>)
      const offA = k < 1, offS = k >= r.length - 1;
      if (ant && !offA) ant.hidden = false; if (sg && !offS) sg.hidden = false;
      if (ant && offA) { if (document.activeElement === ant && sg && !sg.hidden) sg.focus(); ant.hidden = true; }
      if (sg && offS) { if (document.activeElement === sg && ant && !ant.hidden) ant.focus(); sg.hidden = true; }
      if (anuncia && pos && k >= 0) pos.textContent = `${k + 1} of ${r.length}`;   // para el lector de pantalla: no se pinta
    };
    if (cajaCar) viva = V().carruselVivo(cajaCar, {indicador: false, alCambiar: i => {
      const it = items()[i]; if (!it) return;
      if (destino) { if (idDe(it) !== destino) return; destino = null; }   // yendo a donde se ha tocado: no se enseñan las tarjetas de por medio
      if (!esIda(it)) HY.indice = i;
      marca(i, !esIda(it));
    }});
    if (viva) marca(viva.indice(), false);
    const ve = i => { HY.indice = i; destino = idDe(items()[i]); setTimeout(() => { destino = null; }, 900); marca(i, true); viva.irA(i); };
    // las dos zonas de debajo de los puntos: anterior y siguiente (entre las tarjetas que no se van)
    if (pts && viva) pts.addEventListener('click', ev => {
      const b = ev.target.closest('[data-hy-ir]'); if (!b) return;
      const r = reales(), meta = r[r.findIndex(x => x.id === marcada) + (+b.dataset.hyIr)]; if (!meta) return;
      const i = items().findIndex(it => idDe(it) === meta.id); if (i >= 0) ve(i);
    });
    // tocar lo que asoma de la tarjeta siguiente la acerca, no abre una cosa que no se ha visto
    if (cajaCar && viva) cajaCar.addEventListener('click', ev => {
      const it = ev.target.closest('.v-car-it'); if (!it || it.classList.contains('hy-act') || esIda(it)) return;
      const i = items().indexOf(it); if (i >= 0) ve(i);
    });
    const idas = Array.prototype.slice.call(raiz.querySelectorAll('.hy-ida'));
    if (!idas.length) { vistas[q] = ids; return; }
    // lo hecho se marca, sube y se va (< 300 ms, en CSS: .hy-sale); las demás ocupan su sitio, el punto desaparece y la línea de la cabecera ya dice lo que queda.
    // Sin movimiento no hay tarjetas que se vayan (idasDe), así que aquí siempre hay animación.
    vistas[q] = pendientes(q).map(c => c.id);
    if (!viva) return;
    const sale = () => {
      const it = idas[0] && idas[0].closest('.v-car-it'); if (!it) { VETA.repinta(); return; }
      cajaCar.querySelector('.v-car').classList.add('v-car-quitando'); it.classList.add('hy-sale');
      setTimeout(() => {
        if (!cajaCar.isConnected) return;
        const i = items().indexOf(it); it.remove(); cajaCar.querySelector('.v-car').classList.remove('v-car-quitando');
        const n = items().length; idas.shift();
        if (!n) { VETA.repinta(); return; }
        const j = Math.min(Math.max(i, 0), n - 1); viva.irA(j, {rapido: true}); HY.indice = j; marca(j, true);
        if (idas.length) sale();
      }, 255);   // lo que dura .hy-sale (260 ms) menos un fotograma: el conjunto queda dentro de 300 ms aun con la máquina cargada
    };
    requestAnimationFrame(sale);
  }

  // ---- Hoy con servidor (VETA.conectado()): la lista que sirve GET hoy, y nada de la maqueta ----
  // La tarjeta lleva solo lo que el servidor da: nombre, motivo y cita con su fecha. Sin cita no hay cita, ni fecha, ni motivo: «No verifiable quote».
  const SRV = {fase: 'nuevo', tarjetas: [], hayMas: false, viejo: null, error: null, t: 0};
  const VH = {vh: null, le: null}; // lo último que sirvieron veta-hoy y leido (null = no se sabe: no se pinta)
  const DET = {}, BORR = {}; // DET[id]: lo leído de GET hoy/{id} y lo que va pasando con esa tarjeta · BORR[id]: lo que la agente ha tecleado en el mensaje (un error no se lo quita)
  let gen = 0, vuelo = false;
  const FALLO_SRV = VETA.adaptador.FALLO, fraseError = VETA.adaptador.fraseError;
  // al entrar, salir o caducar la sesión no queda nada de la persona anterior
  VETA.hoyReinicia = () => {
    gen++; vuelo = false; Object.assign(SRV, {fase: 'nuevo', tarjetas: [], hayMas: false, viejo: null, error: null, t: 0}); VH.vh = VH.le = null;
    [DET, BORR].forEach(o => Object.keys(o).forEach(k => { delete o[k]; }));
  };
  function cargaSrv() {
    if (vuelo || !VETA.api.haySesion()) return;
    vuelo = true; const mia = gen;
    if (SRV.fase !== 'ok') { SRV.fase = 'cargando'; SRV.error = null; }
    SRV.t = Date.now(); // mientras vuela no se vuelve a pedir
    VETA.api.hoy().then(d => {
      if (mia !== gen) return; vuelo = false;
      const l = VETA.adaptador.lista(d);
      if (!l) return fallaSrv({codigo: 'fallo'});
      Object.assign(SRV, {fase: 'ok', tarjetas: l.tarjetas, hayMas: l.hayMas, viejo: null, error: null, t: Date.now()}); VETA.repinta(); cargaVeta();
    }, e => { if (mia !== gen) return; vuelo = false; fallaSrv(e); });
  }
  // «Veta ha hecho hoy»: dos lecturas aparte. Si una falla o no llega, su cifra desaparece (nada que afirmar, ni un dato viejo): solo un 401 se dice
  function cargaVeta() {
    const mia = gen;
    const pon = (k, d) => { const cambia = JSON.stringify(VH[k]) !== JSON.stringify(d); VH[k] = d; if (cambia) VETA.repinta(); }; // solo se repinta si cambia: repintar relanza alMontar y, con él, la relectura de Hoy
    [['vh', VETA.api.vetaHoy], ['le', VETA.api.leido]].forEach(([k, f]) => f().then(d => { if (mia !== gen) return; pon(k, d); },
      e => { if (mia !== gen) return; if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada(); pon(k, null); }));
  }
  function fallaSrv(e) {
    if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada();
    const red = !!e && e.codigo === 'sin_red';
    if (SRV.fase === 'ok') SRV.viejo = red ? 'red' : 'fallo'; // se conserva lo ya leído, dicho
    else { SRV.fase = 'error'; SRV.error = red ? 'red' : 'fallo'; }
    SRV.t = Date.now(); VETA.repinta();
  }
  function tarjetaSrv(t) {
    // el nombre abre la tarjeta (el botón se extiende a toda ella por CSS); un localizador que no es de 26 no se ofrece abrir: daría 404
    const nom = t.abre ? `<button type="button" class="cn-abre" data-ir="${esc('tarjeta/' + t.id)}">${esc(t.nombre || 'Something for today')}</button>` : esc(t.nombre);
    const cita = t.cita
      ? `<blockquote class="cn-cita"><p class="cn-cita-t">${esc(t.cita.texto)}</p><footer class="cn-cita-f">${esc(t.cita.cuando)}</footer></blockquote>`
      : `<p class="cn-sin">No verifiable quote</p>`;
    return `<article class="hy-tj cn-tj"><div class="hy-tj-tx"><h2 class="hy-tj-nom">${nom}</h2>${t.motivo ? `<p class="hy-tj-pasa">${esc(t.motivo)}</p>` : ''}</div>${cita}</article>`;
  }
  function cuerpoSrv() {
    if (SRV.fase === 'error') {
      return `<div class="cn-estado" role="alert"><p>${esc(SRV.error === 'red' ? 'No connection. Try again when you have a signal.' : FALLO_SRV)}</p>` +
        UI.boton({tipo: 'secundario', texto: 'Try again', accion: 'cn-reintenta', ancho: false}) + '</div>';
    }
    if (SRV.fase !== 'ok') return `<div class="cn-estado" role="status" aria-busy="true"><p>Loading…</p></div>`;
    const aviso = SRV.viejo ? `<p class="cn-aviso" role="status">${esc(SRV.viejo === 'red' ? 'No connection. What you see may be out of date.' : FALLO_SRV)}</p>` : '';
    const veta = VETA.adaptador.lineasVeta(VH.vh, VH.le); // filas quietas: el contrato da la cifra, no el caso con su cita
    return aviso + (SRV.tarjetas.length ? `<section class="cn-lista" aria-label="Your day">${SRV.tarjetas.map(tarjetaSrv).join('')}</section>` : '') +
      (veta.length ? R7.lista(veta, {rotulo: 'Veta did today'}) : '');
  }
  // ---- una tarjeta con servidor: #/tarjeta/<id> (GET hoy/{id}). Lo que el servidor no da no se pinta; ningún identificador a la vista ----
  const detDe = id => DET[id] || (DET[id] = {fase: 'nuevo', t: null, error: '', aviso: '', t0: 0, cargando: false, cambiado: false, guardando: false});
  const enRuta = ruta => ((VETA.actual && VETA.actual()) || {}).ruta === ruta;
  // la tarjeta ya no es de esta lista (404: no es tuya; 409: ya no está pendiente): se quita de Hoy, se dice y se vuelve. Si se estaba escribiendo
  // el mensaje no se tira lo tecleado: el editor se queda con su frase y su texto
  function quita(id, frase) {
    const st = detDe(id); Object.assign(st, {fase: 'quitada', aviso: frase, cargando: false, guardando: false});
    SRV.tarjetas = SRV.tarjetas.filter(x => x.id !== id); SRV.t = 0; // Hoy se relee al volver
    if (enRuta('tarjeta/' + id)) { VETA.aviso(frase); VETA.ir('inicio'); } else VETA.repinta();
  }
  function cargaDet(id) {
    const st = detDe(id); if (st.cargando || !VETA.api.haySesion()) return;
    st.cargando = true; const mia = gen;
    if (st.fase !== 'ok') { st.fase = 'cargando'; st.error = ''; }
    VETA.api.tarjeta(id).then(d => {
      if (mia !== gen) return; st.cargando = false;
      const t = VETA.adaptador.detalle(d);
      if (!t || t.id !== id) return falloDet(id, {codigo: 'fallo'});
      if (!t.pendiente) return quita(id, fraseError({codigo: 'conflicto'}, 'leer'));
      if (st.t && st.t.sello !== t.sello) { st.vale = false; st.bloqueo = false; st.aprende = null; } // otro mensaje: el vale de WhatsApp de antes ya no vale, ni «lo que cambiaste»
      Object.assign(st, {fase: 'ok', t, t0: Date.now(), error: ''}); VETA.repinta();
    }, e => { if (mia !== gen) return; st.cargando = false; falloDet(id, e); });
  }
  function falloDet(id, e) {
    if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada();
    if (e && (e.codigo === 'no_existe' || e.codigo === 'conflicto')) return quita(id, fraseError(e, 'leer'));
    const st = detDe(id), red = !!e && e.codigo === 'sin_red';
    if (st.t) { st.fase = 'ok'; st.aviso = red ? 'No connection. What you see may be out of date.' : FALLO_SRV; } // se conserva lo ya leído, dicho
    else { st.fase = 'error'; st.error = fraseError(e, 'leer'); }
    VETA.repinta();
  }
  VETA.cn = {DET, BORR, detDe, carga: cargaDet, quita, enRuta, gen: () => gen};
  const REFRESCA_DET = 30000; // un detalle ya leído se relee al abrirlo si tiene más de esto (ms)
  function cuerpoDet(p) {
    const st = DET[p.id], A = VETA.adaptador;
    if (!st || st.fase === 'nuevo' || st.fase === 'cargando') return `<div class="cn-estado" role="status" aria-busy="true"><p>Loading…</p></div>`;
    if (st.fase === 'error') return `<div class="cn-estado" role="alert"><p>${esc(st.error)}</p>` + UI.boton({tipo: 'secundario', texto: 'Try again', accion: 'cn-det-reintenta', ancho: false}) + '</div>';
    if (st.fase === 'quitada') return `<div class="cn-estado" role="alert"><p>${esc(st.aviso)}</p></div>`;
    if (st.fase === 'cerrada') return `<p class="cn-ok" role="status">${esc(st.linea)}</p>`;
    if (st.fase === 'enviada') {
      return (st.resAviso ? `<p class="cn-aviso cn-error" role="alert">${esc(st.resAviso)}</p>` : '') + `<p class="cn-ok" role="status">${esc(st.hora ? 'Sent at ' + st.hora + '.' : 'Sent.')}</p>` +
        (st.enviado ? R7.tarjeta({de: 'What you sent', texto: st.enviado, clase: 'cn-msg'}) : '') +
        (st.resultado ? `<p class="cn-ok" role="status">${esc(A.lineaResultado(st.resultado, st.t && st.t.nombre))}</p>` : st.resultadoCerrado ? '' : R7.enlace({texto: 'What happened?', accion: 'cn-resultado', deshabilitado: !!st.resEnv}));
    }
    const t = st.t, lin = A.envio(t).linea;
    const cita = t.cita
      ? `<blockquote class="cn-cita"><p class="cn-cita-t">${esc(t.cita.texto)}</p><footer class="cn-cita-f">${esc(t.cita.cuando)}</footer></blockquote>`
      : `<p class="cn-sin">No verifiable quote</p>`;
    return (st.aviso ? `<p class="cn-aviso cn-error" role="alert">${esc(st.aviso)}</p>` : '') + cita +
      (t.borrador.trim() ? R7.tarjeta({veta: true, de: 'The message', texto: t.borrador, clase: 'cn-msg'}) : '') +
      (lin ? `<p class="cn-linea">${esc(lin)}</p>` : '') +
      (st.aprende === 'pregunta' ? R7.elegir(A.opcionesAprender(t.nombre), {rotulo: 'Should I always write it like this?', accion: 'cn-aprende'}) : st.aprende === 'anotado' ? `<p class="cn-ok" role="status">Noted.</p>` : '') +
      (st.vale ? `<p class="cn-pregunta" role="status">Did you send it?</p>` + R7.enlace({texto: 'Open WhatsApp with the message', accion: 'cn-abre-wa'}) : '') +
      (A.puedeEditar(t) && !st.vale ? R7.enlace({texto: 'Change the message', ir: 'tarjeta/' + p.id + '/mensaje'}) : '');
  }
  // ---- enviar (PIDE §5 ter): wa-link → formulario a abrir en una ventana abierta en el MISMO toque → «Did you send it?» → enviado. VETA no envía nada sola ----
  const VENTANA = 'veta_wa', NO_WA = 'WhatsApp cannot be opened from here right now.';
  const sinBloqueo = ['ya_resuelta', 'borrador_cambiado', 'borrador_con_datos']; // estos se resuelven releyendo la tarjeta; los demás cierran la vía: no se ofrece reintentar
  const puedeEnviar = st => !!st && st.fase === 'ok' && !st.bloqueo && VETA.adaptador.envio(st.t).ok;
  function abreWa(p) {
    const st = DET[p.id]; if (!puedeEnviar(st) || st.enviando || st.marcando) return;
    st.aviso = '';
    // la ventana se abre AQUÍ, en el mismo toque y antes de esperar nada: tras el fetch el navegador la bloquearía
    let w = null; try { w = window.open('', VENTANA); if (w) w.opener = null; } catch (e) { w = null; }
    if (!w) { st.aviso = NO_WA; VETA.repinta(); return; } // un WhatsApp ya abierto sigue pudiendo confirmarse
    const tenia = st.vale; // un fallo al pedir un vale NUEVO no retira el «Lo he enviado» del WhatsApp ya abierto
    st.enviando = true; st.vale = false; VETA.repinta();
    const mia = gen, cierra = () => { try { w.close(); } catch (e) { /* ya cerrada */ } };
    VETA.api.waLink(p.id, st.t.sello).then(d => {
      if (mia !== gen) return cierra(); st.enviando = false;
      if (!d || typeof d.abrir !== 'string' || typeof d.vale !== 'string' || !d.vale) { cierra(); st.vale = tenia; st.aviso = FALLO_SRV; return VETA.repinta(); }
      if (!VETA.api.abrirWa(d.abrir, d.vale, VENTANA)) { cierra(); st.vale = tenia; st.aviso = NO_WA; return VETA.repinta(); } // no se abrió: no se pregunta «Did you send it?»
      st.vale = true; VETA.repinta();
    }, e => {
      cierra(); if (mia !== gen) return; st.enviando = false;
      if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada();
      if (e && e.codigo === 'no_existe') return quita(p.id, fraseError(e, 'wa-link'));
      st.aviso = fraseError(e, 'wa-link'); st.vale = tenia;
      if (e && e.codigo === 'conflicto') { if (!e.motivo || sinBloqueo.indexOf(e.motivo) >= 0) cargaDet(p.id); else st.bloqueo = true; } // otro sello = se relee y se puede volver a tocar
      VETA.repinta();
    });
  }
  function marcaEnviado(p) {
    const st = DET[p.id]; if (!st || st.fase !== 'ok' || !st.vale || st.marcando) return; // solo tras un 200 de wa-link en esta vista
    st.aviso = ''; st.marcando = true; VETA.repinta(); const mia = gen;
    VETA.api.enviado(p.id).then(d => {
      if (mia !== gen) return; st.marcando = false;
      if (!d || d.id !== p.id || d.estado !== 'enviada') { st.aviso = FALLO_SRV; return VETA.repinta(); } // lo que el servidor no confirma no se da por enviado
      const h = /^\d{4}-\d\d-\d\dT(\d\d:\d\d)/.exec(typeof d.enviado_en === 'string' ? d.enviado_en : '');
      Object.assign(st, {fase: 'enviada', vale: false, hora: h ? h[1] : null, enviado: typeof d.texto_enviado === 'string' ? d.texto_enviado : ''});
      SRV.tarjetas = SRV.tarjetas.filter(x => x.id !== p.id); SRV.t = 0; delete BORR[p.id];
      VETA.repinta();
    }, e => {
      if (mia !== gen) return; st.marcando = false;
      if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada();
      if (e && e.codigo === 'no_existe') return quita(p.id, fraseError(e, 'enviado'));
      st.aviso = fraseError(e, 'enviado');
      if (e && e.codigo === 'conflicto') { st.vale = false; if (['recordatorio_propio', 'audio_sin_revisar', 'borrador_con_marca'].indexOf(e.motivo) >= 0) st.bloqueo = true; else cargaDet(p.id); }
      VETA.repinta(); // con fallo o sin red se deja volver a tocar «Lo he enviado»: no se marca nada que el servidor no haya aceptado
    });
  }
  // ---- cerrar una tarjeta (POST estado), anotar lo que pasó con lo enviado (POST resultado) y «¿Lo escribo siempre así?» (POST aprender). Solo lo que el servidor confirma consta ----
  const lleno = (st, id) => !!st && st.fase === 'ok' && st.t.pendiente && st.t.id === id && !st.cerrando && !st.enviando && !st.marcando && !st.vale;
  function cierraCon(id, estado) {
    const st = DET[id], A = VETA.adaptador; if (!lleno(st, id) || !A.ESTADOS.some(o => o.estado === estado)) return;
    st.aviso = ''; st.cerrando = true; VETA.repinta(); const mia = gen;
    VETA.api.estado(id, estado).then(d => {
      if (mia !== gen) return; st.cerrando = false;
      if (!d || d.id !== id || d.estado !== estado) { st.aviso = FALLO_SRV; return VETA.repinta(); } // lo que el servidor no confirma no se da por cerrado
      Object.assign(st, {fase: 'cerrada', linea: A.LINEA_ESTADO[estado], vale: false, aprende: null});
      SRV.tarjetas = SRV.tarjetas.filter(x => x.id !== id); SRV.t = 0; delete BORR[id];
      VETA.repinta();
    }, e => {
      if (mia !== gen) return; st.cerrando = false;
      if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada();
      if (e && e.codigo === 'no_existe') return quita(id, fraseError(e, 'estado'));
      st.aviso = fraseError(e, 'estado');
      if (e && e.codigo === 'conflicto' && e.motivo !== 'audio_sin_revisar') cargaDet(id); // ha cambiado: se relee (y, si ya no está pendiente, se quita)
      VETA.repinta(); // lo tecleado en el mensaje (BORR) no se toca
    });
  }
  function anotaResultado(id, valor) {
    const st = DET[id], A = VETA.adaptador; if (!st || st.fase !== 'enviada' || st.resultado || st.resEnv || !A.resultados(st.t && st.t.tipo).some(o => o.valor === valor)) return;
    st.resAviso = ''; st.resEnv = true; VETA.repinta(); const mia = gen;
    VETA.api.resultado(id, valor).then(d => {
      if (mia !== gen) return; st.resEnv = false;
      if (!d || d.id !== id || d.resultado !== valor || d.estado !== 'enviada') { st.resAviso = FALLO_SRV; return VETA.repinta(); }
      st.resultado = valor; VETA.repinta();
    }, e => {
      if (mia !== gen) return; st.resEnv = false;
      if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada();
      st.resAviso = fraseError(e, 'resultado');
      if (e && e.codigo === 'conflicto') st.resultadoCerrado = true; // ya hay otro resultado, o esto ya no es lo que se creía: no se insiste
      VETA.repinta(); // con fallo o sin red se deja volver a intentar: nada consta sin el 200
    });
  }
  function aprende(id, alcance) {
    const st = DET[id], A = VETA.adaptador; if (!lleno(st, id) || st.aprende !== 'pregunta' || st.aprendiendo || A.ALCANCES.indexOf(alcance) < 0) return;
    if (alcance === 'vez') { st.aprende = null; VETA.repinta(); return; } // «solo esta vez» no escribe nada: no se llama al servidor ni se confirma
    st.aviso = ''; st.aprendiendo = true; VETA.repinta(); const mia = gen;
    VETA.api.aprender(id, alcance).then(d => {
      if (mia !== gen) return; st.aprendiendo = false;
      if (!d || d.id !== id || d.alcance !== alcance || d.registrado !== true) { st.aviso = FALLO_SRV; return VETA.repinta(); } // solo `registrado: true` es «anotado»; nunca «Veta ya lo hace»
      st.aprende = 'anotado'; VETA.repinta();
    }, e => {
      if (mia !== gen) return; st.aprendiendo = false;
      if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada();
      if (e && e.codigo === 'no_existe') return quita(id, fraseError(e, 'aprender'));
      st.aviso = fraseError(e, 'aprender'); VETA.repinta(); // la pregunta sigue para reintentar; el mensaje y la tarjeta no se tocan
    });
  }
  if (VETA.conectado()) {
    VETA.hojaAcciones('cn-mas', {
      titulo: d => { const st = DET[d.de]; return (st && st.t && st.t.nombre) || 'Something for today'; },
      opciones: d => VETA.adaptador.ESTADOS.map(o => ({texto: o.texto, hace: () => cierraCon(d.de, o.estado)}))
    });
    VETA.hojaAcciones('cn-res', {
      titulo: d => { const st = DET[d.de], n = st && st.t && texto0(st.t.nombre); return n ? `What happened with ${n}?` : 'What happened?'; },
      opciones: d => { const st = DET[d.de]; return VETA.adaptador.resultados(st && st.t && st.t.tipo).map(o => ({texto: o.texto, hace: () => { if (o.valor) anotaResultado(d.de, o.valor); }})); }
    });
  }
  const texto0 = v => (typeof v === 'string' && v.trim() ? v.trim() : '');
  if (VETA.conectado()) VETA.pantalla('CN1', { // sin servidor esta pantalla no existe: la maqueta no cambia
    ruta: 'tarjeta/:id', destino: 'hoy', centra: false,
    titulo: p => { const st = DET[p.id], l = SRV.tarjetas.find(x => x.id === p.id); return (st && st.t && st.t.nombre) || (l && l.nombre) || 'Something for today'; },
    sub: p => { const st = DET[p.id]; return st && st.t && st.t.motivo ? st.t.motivo : ''; },
    pinta: p => cuerpoDet(p),
    mas: p => (lleno(DET[p.id], p.id) ? {hoja: 'cn-mas', de: p.id} : null), // las cuatro salidas; «Para mañana» y «Deshacer» no existen en el servidor
    nota: p => { const st = DET[p.id]; return puedeEnviar(st) && !st.vale ? 'envio' : ''; },
    botonFijo: p => {
      const st = DET[p.id]; if (!st) return '';
      if (st.fase === 'enviada' || st.fase === 'cerrada') return R7.sigue();
      if (st.fase !== 'ok') return '';
      if (st.vale) return R7.botones({texto: 'I have sent it', accion: 'cn-enviado', deshabilitado: !!st.marcando});
      return puedeEnviar(st) ? R7.botones({texto: 'Open WhatsApp with the message', accion: 'cn-abre-wa', deshabilitado: !!st.enviando}) : '';
    },
    alMontar: (el, p) => {
      const st = detDe(p.id);
      if (st.fase === 'nuevo' || (st.fase === 'ok' && Date.now() - st.t0 > REFRESCA_DET)) cargaDet(p.id);
    },
    acciones: {'cn-det-reintenta'(ev, el, p) { detDe(p.id).fase = 'nuevo'; VETA.repinta(); }, 'cn-abre-wa'(ev, el, p) { abreWa(p); }, 'cn-enviado'(ev, el, p) { marcaEnviado(p); },
      'cn-resultado'(ev, el, p) { VETA.hoja('cn-res', {de: p.id}); }, 'cn-aprende'(ev, el, p) { aprende(p.id, el.dataset.valor); }}
  });

  const gancho = () => ({
    html: cuerpoSrv(), frase: SRV.fase === 'ok' ? VETA.adaptador.frase(SRV.tarjetas.length, SRV.hayMas) : '',
    acciones: {'cn-reintenta'() { SRV.fase = 'nuevo'; VETA.repinta(); }},
    alMontar: () => { if (VETA.api.haySesion() && (SRV.fase === 'nuevo' || (SRV.fase === 'ok' && Date.now() - SRV.t > (typeof VETA.hoyRefresca === 'number' ? VETA.hoyRefresca : 60000)))) cargaSrv(); }
  });

  // el Inicio de la agente (la cáscara, la fecha y el saludo son de js/pantallas/inicio.js)
  VETA.inicioDe.agente = yo => VETA.conectado() ? gancho() : ({
    html: cuerpoAgente(yo.id),
    fraseHtml: lineaHoy(yo.id),
    pie: pieDia(yo.id),
    acciones: accionesDia,
    alMontar: montaAgente
  });

  // A1 · para dirección, su día: lo mismo que el Inicio de la agente, más “Tu semana”
  VETA.pantalla('A1', {
    titulo: 'Your turn',
    sub: fraseDia,
    pinta: () => cuerpoDia(A.q(), VETA.yo().papel === 'direccion'),
    botonFijo: () => pieDia(A.q()),
    alMontar: montaDia,
    acciones: accionesDia
  });

  // ---- A23 · una cosa de hoy ----
  function estadoDe(c) {
    if (!c) return 'nada';
    if (c.reabierta) return c.estado === 'por-hacer' ? 'reabierta' : 'cerrada';
    if (porAprender(c)) return 'aprender';
    if (c.estado === 'pregunta-envio') return 'preguntar';
    return PEND.includes(c.estado) ? 'toca' : 'hecha';
  }
  const tieneOtra = c => (c.secundarios || []).some(s => s.hoja === 'h02');
  const editar = c => (c.secundarios || []).find(s => s.ir && /^mensaje\//.test(s.ir));
  // el botón negro de la cosa y, si la cosa trae otra cosa que hacer (copiar otra vez, ver de dónde sale), su enlace
  function botonDe(c) {
    const d = pal(c), x = c.extra || {};
    if (d.ir) return {negro: VETA.vedada(d.ir) ? null : {texto: 'Open the viewing', ir: d.ir}, enlace: null};   // (fl9, T-1) un botón que lleva a un flujo vedado no se ofrece: la tarjeta se resuelve por «Más»
    const b = Object.assign({}, c.boton || {}, x.boton || {}); if (!b.ir && !b.hoja && !b.accion) b.accion = 'principal';
    if (d.boton && !x.boton) b.texto = d.boton;
    const ed = editar(c);
    const otros = (x.secundarios || c.secundarios || []).filter(s => s.hoja !== 'h02' && s !== ed && !(s.ir && /^(cliente|mensaje)\//.test(s.ir)));
    // todo mensaje que deja escrito Veta se puede cambiar
    const enlace = otros[0] ? Object.assign({de: c.id}, otros[0]) : borradorDe(c) && b.accion === 'principal' ? {texto: 'Change the message', ir: 'mensaje/' + c.id} : null;
    return {negro: Object.assign({de: c.id}, b), enlace};
  }

  function cuerpoToca(c) {
    const d = pal(c), x = c.extra || {}, b = borradorDe(c);
    let h = c.cita ? R7.tarjeta({i: 0, de: c.cita.origen || c.titulo, texto: c.cita.texto}) : '';
    if (c.bloqueo) h += R7.tarjeta({i: 1, veta: true, de: 'I looked at it myself', texto: c.bloqueo});
    else if (b || c.resumen || c.encaja || c.momento) {
      const v = (x.aviso ? `<p class="a1-aviso">${esc(x.aviso)}</p>` : '') + (c.momento ? `<p>${esc(c.momento)}</p>` : '') + (c.encaja ? `<p>${esc(c.encaja.texto)}</p>` : '') +
        (c.resumen ? `<p>${esc(c.resumen)}</p>` : '') + (b ? `<p class="a1-msg">${b.html ? b.html : esc(b.texto)}</p>` : '');
      h += R7.tarjeta({i: 1, veta: true, de: d.hecho || (b ? 'I write it for you' : 'What I know'), html: v});
    }
    const e = botonDe(c).enlace;
    return h + (e ? R7.enlace(Object.assign({i: 2}, e)) : '');
  }

  function cuerpoHecha(c) {
    const sale = c.estado === 'enviada', k = aprendido(c);
    // el final (regla del núcleo): ✓ + qué + hora + “Deshacer” (si salió un mensaje, deshacer es “no lo envié”)
    let h = R7.hecho({texto: (c.extra || {}).linea || (c.lineas || {})[c.estado] || (sale ? 'Sent to ' + nombreCorto(c) : 'Done'), hora: c.estado !== 'para-manana' ? c.hora : null,
      deshacer: {accion: sale ? 'no-lo-envie' : 'deshacer', de: c.id}});
    if (k) {
      const t = A.tipoCambio(k.antes, k.ahora), d = A.dif(k.antes, k.ahora), ap = R6().aplica, sig = k.resuelto === 'siempre' && ap && M.cosa(ap.cosa);
      const que = k.resuelto !== 'siempre' ? vivo.oro('With ' + nombreCorto(c) + ' I do it like this') + '.'
        : t.tipo === 'dos-horas' ? vivo.oro(R6().aprendidoDosHoras) + '.'
        : d.ahora && /v-oro/.test(d.ahora) ? 'From now on, in messages like this one I write: “' + d.ahora + '”' : 'From now on, in messages like this one I take out: “' + d.antes + '”';
      const aplicado = sig && (sig.extra || {}).r6 && sig.estado === 'por-hacer';
      h += R7.tarjeta({i: 1, veta: true, vt: 'a-r6-apr', de: 'Learned', html: `<p>${que}</p>` +
        `<p>${aplicado ? 'I already changed the message for ' + esc(ap.corto) + '.' : k.resuelto === 'siempre' ? 'You will see it in the next message like this one.' : 'You will see it in their next message.'}</p>`});
    }
    if (sale) h += R7.lista([{nombre: 'What you sent', hoja: 'h03', de: c.id}], {i: 2});
    if (k) h += R7.enlace({i: 3, texto: 'Undo what I learned', accion: 'r6-desaprende'});
    return h;
  }

  // “¿Lo escribo siempre así?”: lo que cambiaste y tres respuestas (tres filas de elegir, sin pie)
  function cuerpoAprender(c, k) {
    const d = A.dif(k.antes, k.ahora), t = A.tipoCambio(k.antes, k.ahora);
    return R7.tarjeta({i: 0, veta: true, vt: 'a-r6-apr', clase: 'a1-dif', html: (d.quita ? `<span class="r7-ficha-de">I wrote</span><p>${d.antes}</p>` : '') + `<span class="r7-ficha-de">You wrote</span><p>${d.ahora}</p>`}) +
      R7.elegir([{id: 'siempre', texto: t.si}, {id: 'cliente', texto: 'Only with ' + nombreCorto(c)}, {id: 'vez', texto: 'Only this time'}], {i: 1, accion: 'r6-aprende', etiqueta: 'Should I always write it like this?'});
  }

  VETA.pantalla('A23', {
    // el título dice lo que se hace (“Contestar a Marta”, “Informe de la semana”), no el nombre: así el volver nunca repite el título
    titulo: p => { const c = cosaDe(p.id); if (!c) return 'Your turn'; return pal(c).titulo || (c.reabierta ? c.titulo : c.tipo === 'visita' ? 'Viewing with ' + nombreCorto(c) : borradorDe(c) ? 'Reply to ' + nombreCorto(c) : c.titulo); },
    sub: p => {
      const c = cosaDe(p.id), st = estadoDe(c), n = R7.cuentas().hoy;
      const resto = n === 0 ? 'Nothing is left for you today.' : n === 1 ? '1 thing left.' : `${n} things left.`;
      if (st === 'reabierta') return 'It\'s yours now, or hand it back to me.';
      if (st === 'cerrada') return 'I already closed this. ' + resto;
      if (st === 'aprender') return 'You changed my message. Always like this?';
      if (st === 'preguntar') return `Did you send the message to ${nombreCorto(c)}?`;
      if (st === 'hecha') return resto;
      return st === 'toca' && c.pie ? c.pie : '';
    },
    // “Más”: lo que no es lo principal (“I already handled it by phone”, “Hoy no”, “Está mal”, su ficha) y “Enséñale a Veta con este caso”.
    // Las cosas con su lista de opciones (c.otraCosa) abren la hoja del carril (a-toca-mas, en hojas/dia.js); las demás, la común (h02)
    mas: p => { const c = cosaDe(p.id); return estadoDe(c) === 'toca' && tieneOtra(c) ? {hoja: Array.isArray(c.otraCosa) ? 'a-toca-mas' : 'h02', de: c.id} : null; },
    nota: p => {
      const c = cosaDe(p.id), st = estadoDe(c);
      return st === 'toca' && c.sale && !pal(c).ir ? 'envio' : '';
    },
    // de qué va la pantalla, para cuando se toca el micro (“Enséñale a Veta” sobre este mensaje)
    casoDictado: p => {
      const c = cosaDe(p.id); if (!c || c.reabierta) return null;
      const br = borradorDe(c);
      return {de: c.id, quien: c.cliente, titulo: c.titulo, texto: br ? (br.texto || String(br.html).replace(/<[^>]+>/g, '')) : (c.resumen || '')};
    },
    pinta: p => {
      const c = cosaDe(p.id), st = estadoDe(c);
      if (st === 'nada') return R7.vacio('This is no longer on your list.');
      const panel = c.cliente ? ` data-panel="cliente/${esc(c.cliente)}"` : '';
      let h;
      if (st === 'reabierta' || st === 'cerrada') h = R7.tarjeta({i: 0, veta: true, de: 'I had closed it', html: `<p><b>${esc(c.x.titulo)}.</b> ${esc(c.x.texto)}</p>`});
      else if (st === 'aprender') h = cuerpoAprender(c, porAprender(c));
      else if (st === 'preguntar') { const b = borradorDe(c); h = b ? R7.tarjeta({i: 0, veta: true, de: 'The message', html: `<p class="a1-msg">${b.html ? b.html : esc(b.texto)}</p>`}) : ''; }
      else if (st === 'hecha') h = cuerpoHecha(c);
      else h = cuerpoToca(c);
      return `<div class="a1-toca"${panel}>${h}</div>`;
    },
    botonFijo: p => {
      const c = cosaDe(p.id), st = estadoDe(c);
      if (st === 'nada') return R7.sigue();
      if (st === 'cerrada' || st === 'aprender') return '';
      if (st === 'reabierta') return R7.botones({texto: 'Close it yourself', accion: 'r6-recierra', de: c.id});
      if (st === 'preguntar') return R7.botones({texto: 'Yes, sent', accion: 'si-enviado', de: c.id}, {texto: 'Not yet', accion: 'todavia-no', de: c.id});
      // hecha: el paso siguiente, o “Ir a Inicio” si ya no queda nada
      if (st === 'hecha') { const s = siguiente(c); return s ? R7.sigue({texto: 'Next: ' + nombreCorto(s), accion: 'r7-siguiente', datos: {ruta: rutaDe(s)}}) : R7.sigue(); }
      return R7.botones(botonDe(c).negro);
    },
    alMontar: montaDia,
    acciones: {
      principal(ev, el) { A.principal(el); VETA.pintaBarra(); },
      'r7-siguiente'(ev, el) { VETA.ir(el.dataset.ruta, {reemplaza: true}); },
      'r6-recierra'(ev, el) { P('abiertas', abiertas().filter(x => x !== el.dataset.de)); VETA.pintaBarra(); VETA.aviso('Done. I will close it myself.'); VETA.atras(); },
      // “Sí, siempre” · “Solo con Marta” · “Solo esta vez”
      'r6-aprende'(ev, el) {
        const k = E('cambio'), c = k && M.cosa(k.id); if (!c) return;
        const amb = el.dataset.valor;
        if (amb === 'vez') { P('cambio', null); VETA.repinta(); VETA.aviso('OK. Only this time.'); return; }
        const d = A.dif(k.antes, k.ahora), t = A.tipoCambio(k.antes, k.ahora), ap = R6().aplica;
        if (amb === 'siempre') {
          r6.ensena({regla: t.regla, antes: d.antesTxt, ahora: d.ahoraTxt, ambito: 'siempre', tipo: t.tipo, de: c.cliente});
          const sig = t.tipo === 'dos-horas' && ap && M.cosa(ap.cosa);
          if (sig && sig.estado === 'por-hacer') M.marca(ap.cosa, 'por-hacer', {r6: true, aviso: ap.aviso, borradorHtml: vivo.marca(ap.texto, ap.frase)});
        } else P('solo', {regla: t.regla, cliente: c.cliente, corto: c.corto || c.titulo, cuando: VETA.ahora()});
        k.resuelto = amb; k.regla = t.regla; k.seq = A.seq(); P('cambio', k);
        VETA.repinta();
      },
      'r6-desaprende'() {
        const k = E('cambio'); if (!k) return;
        if (k.resuelto === 'siempre') { r6.olvida(); A.r6.limpia(); } else P('solo', null);
        delete k.resuelto; delete k.seq; P('cambio', k); VETA.repinta();
      }
    }
  });
})();
