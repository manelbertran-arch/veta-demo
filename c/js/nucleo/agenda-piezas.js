/* Veta demo · revisión de Gintare (1-dic) · js/nucleo/agenda-piezas.js · carril 0
   Las piezas de la agenda que comparten Inicio, Visitas y Operaciones de la agente: VETA.ag.* (devuelven HTML; los estilos, en css/agenda.css).
   Se carga después de js/datos/agenda.js, de la que leen todo (VETA.agenda); aquí no hay datos ni reglas.
   - tarjetaVisita(v)     «Mié 25, 18:00» · piso · «Toni Ribas · Hasta 380.000 € · Por encima de su presupuesto» · estado; iconos HERMANOS del cuerpo (no anidados)
   - filaHora(v | tarea)  una fila por hora: hora · piso · cliente · iconos. Una tarea: {hora, titulo, sub, ir, wa, mapa}
   - estado(v)            el estado de la visita como PASTILLA con el color del sistema (enmienda E1 del plan: Gintare pide «status badge»; la rúbrica C7 cede)
   - estadoDe(v)          lo mismo como dato: {texto, tono: 'hecho'|'esp'|'urg'|'neutro'}
   - iconos({wa, mapa, aprueba})  ids: WhatsApp del cliente, Maps del piso, Aprobar la visita (solo si está pendiente). Un único oyente de clic, abajo
   - semaforo(color, {accion, de})  el punto de Operaciones (se toca para cambiarlo si lleva `accion`)
   - enlaceToca(c)        «Enviar enlace para reservar visita» en la tarjeta de quien escribe (solo comprador/inquilino, cosa pendiente de mensaje u oportunidad)
   - filtros(l, o)        VETA.r7.filtros con clase `ag-filtros`: parten en filas en vez de deslizar
   - avisa(texto)         un aviso que solo informa y NO pisa a uno con «Deshacer» (I4): WhatsApp, Maps y el teléfono callan mientras se pueda deshacer
   Nada sale de la demo: WhatsApp y Maps solo avisan. Iconos del núcleo (iconos.js no se toca): chat, pin, check, cal, mic. */
(function () {
  'use strict';
  const esc = VETA.esc, ic = (n, w) => VETA.ic(n, w), A = () => VETA.agenda, R7 = () => VETA.r7;
  const PEND = ['por-hacer', 'pregunta-envio'];
  const ag = VETA.ag = VETA.ag || {};

  // ---- estado de la visita (E1): pastilla con color del sistema ----
  // `falta` (solo en las pasadas con acta lista y su cosa de «Te toca a ti» aún pendiente, I5): lo que queda por hacer, dicho en la fila de «Hoy»; sin él, la visita está «Hecha»
  ag.estadoDe = v => {
    if (v.estado === 'anulada') return {texto: 'Anulada', tono: 'neutro'};
    if (v.pasada) {
      if (v.r7a2 && VETA.a2 && VETA.a2.visita(v.id)) {
        const x = VETA.a2.visita(v.id), s = VETA.a2.estadoActa(x), k = x.cosa ? VETA.modelo.cosa(x.cosa) : null;
        if (s === 'Acta enviada' || s === 'Acta guardada') return {texto: s, tono: 'hecho'};
        if (s === 'Acta lista') return k && PEND.indexOf(k.estado) >= 0 ? {texto: s, tono: 'neutro', falta: 'Acta lista: envíala'} : {texto: s, tono: 'neutro'};
        return {texto: 'Falta tu nota', tono: 'urg'};
      }
      return {texto: 'Hecha', tono: 'neutro'};
    }
    switch (v.estado) {
      case 'pendiente': return {texto: 'Pendiente de confirmar', tono: 'esp'};
      case 'esperando-propietario': return {texto: 'Esperando al propietario', tono: 'esp'};
      case 'propuesta': return {texto: 'Otra hora propuesta', tono: 'esp'};
      case 'confirmada': return v.propietario && v.propietario.modo === 'preguntar' && v.propietario.ok ? {texto: 'Propietario confirmado', tono: 'hecho'} : {texto: 'Confirmada', tono: 'hecho'};
      default: return {texto: String(v.estado || ''), tono: 'neutro'};
    }
  };
  ag.estado = v => { const e = ag.estadoDe(v); return `<span class="ag-est ag-est-${e.tono}">${esc(e.texto)}</span>`; };

  // ---- iconos: WhatsApp · Maps · Aprobar. Botones sueltos, para que una fila o tarjeta pueda llevarlos al lado de su cuerpo ----
  ag.iconos = o => {
    o = o || {}; const a = A(); let h = '';
    if (o.wa) h += `<button type="button" class="ag-ib" data-ag-wa="${esc(o.wa)}" aria-label="WhatsApp con ${esc(a.corto(o.wa))}">${ic('chat', 22)}</button>`;
    if (o.mapa) h += `<button type="button" class="ag-ib" data-ag-mapa="${esc(o.mapa)}" aria-label="Cómo llegar a ${esc(a.pisoCorto(o.mapa))}, en Google Maps">${ic('pin', 22)}</button>`;
    if (o.aprueba) { const v = a.visita(o.aprueba); h += `<button type="button" class="ag-ib ag-ib-ok" data-ag-aprueba="${esc(o.aprueba)}" aria-label="Aprobar la visita de ${esc(v ? v.corto : '')}">${ic('check', 22)}</button>`; }
    return h ? `<span class="ag-ic">${h}</span>` : '';
  };
  const iconosDe = v => ag.iconos({wa: v.cliente, mapa: v.piso, aprueba: v.estado === 'pendiente' && !v.pasada ? v.id : null});

  // ---- tarjeta de visita ----
  ag.tarjetaVisita = v => {
    const a = A(), p = a.presupuesto(v.cliente), enc = a.encaje(v.cliente, v.piso), info = a.pisoInfo(v.piso) || {};
    const cli = [v.nombre].concat(p ? ['Hasta ' + p.texto] : [], enc ? [enc === 'dentro' ? 'Dentro de su presupuesto' : 'Por encima de su presupuesto'] : []).join(' · ');
    return `<div class="ag-tarj" data-vid="${esc(v.id)}"><button type="button" class="ag-tarj-c" data-ir="visita/${esc(v.id)}">` +
      `<span class="ag-t-fecha">${esc(VETA.fecha.corta(v.iso))}</span><span class="ag-t-piso">${esc(info.nombre || a.pisoCorto(v.piso))}</span>` +
      `<span class="ag-t-cli">${esc(cli)}</span>${ag.estado(v)}</button>${iconosDe(v)}</div>`;
  };

  // ---- fila por hora (Hoy de Inicio) ----
  ag.filaHora = x => {
    const a = A();
    if (x && x.iso && x.estado) {   // una visita
      const e = x.pasada ? ag.estadoDe(x) : null;   // I5: si a la visita le falta algo (el acta sin enviar), la fila lo dice en vez de «Hecha» y no se apaga
      const sub = x.nombre + (x.pasada ? ' · ' + ((e && e.falta) || 'Hecha') : '');
      return `<div class="ag-fila${x.pasada && !(e && e.falta) ? ' ag-hecha' : ''}" data-vid="${esc(x.id)}"><button type="button" class="ag-fila-c" data-ir="visita/${esc(x.id)}"><span class="ag-hora">${esc(VETA.fecha.hora(x.iso))}</span>` +
        `<span class="ag-fila-t"><b>${esc(a.pisoCorto(x.piso))}</b><i>${esc(sub)}</i></span></button>${iconosDe(x)}</div>`;
    }
    x = x || {};
    const cuerpo = `${x.hora ? `<span class="ag-hora">${esc(x.hora)}</span>` : ''}<span class="ag-fila-t"><b>${esc(x.titulo || '')}</b>${x.sub ? `<i>${esc(x.sub)}</i>` : ''}</span>`;
    return `<div class="ag-fila">${x.ir ? `<button type="button" class="ag-fila-c" data-ir="${esc(x.ir)}">${cuerpo}</button>` : `<span class="ag-fila-c">${cuerpo}</span>`}${ag.iconos({wa: x.wa, mapa: x.mapa})}</div>`;
  };

  // ---- semáforo: el punto que se toca para cambiar la prioridad ----
  const NOMBRE = {rojo: 'Urgente', ambar: 'Puede esperar', verde: 'Largo plazo'};
  ag.semaforo = (color, o) => {
    o = o || {}; const c = NOMBRE[color] ? color : 'verde';
    const punto = `<i class="ag-sem-p" aria-hidden="true"></i>`;
    if (!o.accion && !o.hoja) return `<span class="ag-sem ag-sem-${c}" role="img" aria-label="Prioridad: ${esc(NOMBRE[c])}">${punto}</span>`;
    return `<button type="button" class="ag-sem ag-sem-${c}"${VETA.UI.attrs({accion: o.accion, hoja: o.hoja, de: o.de})} aria-label="Prioridad: ${esc(NOMBRE[c])}. Cambiar">${punto}</button>`;
  };
  ag.nombreColor = c => NOMBRE[c] || '';

  // ---- enlace para reservar, en la tarjeta de quien escribe (toca/:id) ----
  ag.enlaceToca = c => {
    if (!c || !c.cliente || PEND.indexOf(c.estado) < 0 || ['mensaje', 'oportunidad'].indexOf(c.tipo) < 0) return '';
    if (!A() || !A().puedeEnlace(c.cliente)) return '';
    return R7().enlace({i: 3, texto: 'Enviar enlace para reservar visita', ir: 'reserva/' + c.cliente});
  };

  // ---- filtros que parten en filas ----
  ag.filtros = (l, o) => R7().filtros(l, o).replace('class="r7-filtros"', 'class="r7-filtros ag-filtros"');

  // ---- I4 · un aviso que solo informa («En esta demo WhatsApp no se abre») no pisa a uno que lleva «Deshacer»: el aviso del núcleo tiene un solo hueco y, al perder el
  // «Deshacer» por tocar un icono de al lado, una aprobación hecha por error quedaba sin vuelta atrás ----
  ag.avisa = texto => { if (document.querySelector('#aviso.on .aviso-d')) return false; VETA.aviso(texto); return true; };

  // ---- un único oyente para los tres iconos ----
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-ag-wa],[data-ag-mapa],[data-ag-aprueba]');
    if (!b || b.closest('[inert]') || b.disabled) return;
    if (b.hasAttribute('data-ag-wa')) { ag.avisa('En esta demo WhatsApp no se abre.'); return; }
    if (b.hasAttribute('data-ag-mapa')) { ag.avisa('En esta demo Google Maps no se abre.'); return; }
    const a = A(), id = b.getAttribute('data-ag-aprueba'), v = a.visita(id); if (!v) return;
    const e = a.aprueba(id); if (!e) return;
    const dueno = (a.pisoInfo(v.piso) || {}).propietario;
    const texto = e === 'esperando-propietario' ? `Le pregunto a ${dueno ? dueno.corto : 'el propietario'} antes de confirmar a ${v.corto}.` : `Visita confirmada. ${v.corto} recibe el WhatsApp.`;
    VETA.repinta();
    VETA.aviso(texto, {deshacer: () => { a.deshaz(id); VETA.repinta(); }});
  });
})();
