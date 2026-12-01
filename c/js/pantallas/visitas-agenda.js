/* Veta demo · revisión de Gintare (1-dic) · js/pantallas/visitas-agenda.js · carril C
   A21 #/visitas: un solo listado por tiempo, con cabeceras pegajosas y cuatro filtros. Vuelve a registrar la pantalla de visitas.js (que se queda como estaba).
   Los grupos son los de VETA.agenda.cubo (el mismo reparto que Inicio): Hoy · Esta semana (1-7 días) · Este mes (8-30) · Más adelante. Sin filas, sin cabecera.
   Filtros: Próximas (hoy entero y lo que viene) · Por confirmar (pendiente, esperando al propietario u otra hora propuesta) · Confirmadas (las que aún no
   han pasado) · Pasadas (las acabadas; grupos «Hoy» y «Antes», la más reciente primero). La elegida se guarda en VETA.est «ag.filtroVisitas».
   Cada visita es VETA.ag.tarjetaVisita: fecha y hora, piso, cliente con su presupuesto y su encaje (solo si existen los dos datos), estado y, a la derecha,
   WhatsApp, Google Maps y Aprobar (solo mientras está pendiente). En las pasadas, el estado es el del acta (lo decide VETA.ag.estado).
   Se sustituyen la tira de días y la tarjeta-héroe de la versión anterior: lo que tocaba de la visita de hoy (contarla, el acta, el informe) se abre en A22. */
(function () {
  'use strict';
  const r7 = VETA.r7, A = () => VETA.agenda, K = 'ag.filtroVisitas';
  const POR_CONFIRMAR = ['pendiente', 'esperando-propietario', 'propuesta'];
  const PREDETERMINADO = 'proximas';

  const FILTROS = [
    {id: 'proximas', texto: 'Próximas', vale: v => !v.pasada || A().cubo(v.iso) === 'hoy'},
    {id: 'confirmar', texto: 'Por confirmar', vale: v => !v.pasada && POR_CONFIRMAR.indexOf(v.estado) >= 0},
    {id: 'confirmadas', texto: 'Confirmadas', vale: v => !v.pasada && v.estado === 'confirmada'},
    {id: 'pasadas', texto: 'Pasadas', vale: v => v.pasada}
  ];
  const elegido = () => { const x = VETA.est.lee(K, PREDETERMINADO); return FILTROS.some(f => f.id === x) ? x : PREDETERMINADO; };

  // cabeceras de grupo: el rótulo y, si el nombre no dice cuántos días son, la aclaración pequeña y apagada
  const CAB = {hoy: ['Hoy', ''], semana: ['Esta semana', 'próximos 7 días'], mes: ['Este mes', 'próximos 30 días'], despues: ['Más adelante', ''], antes: ['Antes', '']};
  const ORDEN = {proximas: ['hoy', 'semana', 'mes', 'despues'], pasadas: ['hoy', 'antes']};
  const porFecha = (a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0);

  const grupo = (clave, vs) => {
    const c = CAB[clave];
    return `<section class="ag-gr" data-gr="${clave}"><h2 class="ag-cab"><span>${VETA.esc(c[0])}</span>${c[1] ? ' ' : ''}${c[1] ? `<small class="ag-cab-x">${VETA.esc(c[1])}</small>` : ''}</h2>` +
      `<div class="ag-gr-l">${vs.map(VETA.ag.tarjetaVisita).join('')}</div></section>`;
  };

  VETA.pantalla('A21', {
    titulo: 'Visitas',
    sub: 'Todas tus visitas, por fecha. Toca una para ver los detalles.',
    pinta: () => {
      const todas = A().visitas(), f = elegido();
      const cab = VETA.ag.filtros(FILTROS.map(x => ({id: x.id, texto: x.texto, cuenta: todas.filter(x.vale).length})), {valor: f, accion: 'filtra', etiqueta: 'Qué visitas ver'});
      const lista = todas.filter(FILTROS.find(x => x.id === f).vale);
      if (!lista.length) return cab + r7.vacio('Nada aquí.');
      const pas = f === 'pasadas', orden = (ORDEN[pas ? 'pasadas' : 'proximas']);
      const ordenadas = lista.slice().sort(porFecha); if (pas) ordenadas.reverse();   // las pasadas, la más reciente primero
      return cab + orden.map(g => { const vs = ordenadas.filter(v => A().cubo(v.iso) === g); return vs.length ? grupo(g, vs) : ''; }).join('');
    },
    acciones: {
      filtra(ev, el) { VETA.est.pon(K, el.dataset.valor); VETA.repinta(); }
    }
  });
})();
