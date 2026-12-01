/* Veta demo · revisión de Gintare (1-dic) · js/pantallas/operaciones-semaforo.js · carril D
   S2 · Operaciones de la AGENTE (#/operaciones con la cuenta de agente; la de dirección sigue siendo G17, operaciones.js, sin tocar).
   Sustituye lo de operaciones-mias.js (el orden por fase y la línea de cinco pasos): reemplaza VETA.operacionesMiasContenido y ajusta VETA.pantallas.S2.
   Una lista vertical, sin tablero ni columnas, en bandas por cuándo toca actuar (el semáforo lo calcula VETA.agenda, carril 0; el que ella pone a mano manda):
     «Urgente · hoy» (rojo) · «Puede esperar · esta semana» (ámbar) · «Largo plazo · este mes y después» (verde) · «Cerradas» (sin semáforo), al final.
   Dentro de cada banda, por vencimiento. Una banda sin operaciones no se pinta.
   Tarjeta: punto del semáforo (se toca: hoja ag-color) · nombre · «Verdi 42 · Hasta 420.000 €» (el presupuesto, solo el que dio el cliente: fr. 8; su cita literal y su fecha se enseñan en el detalle de la visita)
   · siguiente acción + vencimiento · el paso de la operación en pequeño · «Lo has cambiado tú» / «Lo has añadido tú» · WhatsApp. El cuerpo de la tarjeta lleva a la
   ficha del cliente (cliente/:id): de ahí, «Lo que ha pasado» (su historia, las visitas pasadas y las notas) queda a un toque (enmienda E3 del plan); si la operación
   nace de una visita (op.visita), lleva a ESA visita (visita/:id), porque la ficha de quien solo tiene una visita dice «Nada» (auditoría I7).
   Hojas propias: ag-color («Prioridad de {Marta}», con «Deshacer») y ag-alta (a quién añadir a mano, con «Deshacer»). Pie: «Añadir a Operaciones».
   Nada de euros calculados, ninguna fecha del reloj real (VETA.agenda.ahora(), VETA.fecha.*), ningún identificador a la vista. Todo simulado: nada sale de la demo. */
(function () {
  'use strict';
  const esc = VETA.esc, A = () => VETA.agenda, R7 = () => VETA.r7, AG = () => VETA.ag;

  const BANDAS = [
    {id: 'rojo', rotulo: 'Urgente · hoy'},
    {id: 'ambar', rotulo: 'Puede esperar · esta semana'},
    {id: 'verde', rotulo: 'Largo plazo · este mes y después'}
  ];

  // ---- orden dentro de una banda: por vencimiento. Sin fecha: lo que ya espera (sin contestar, oferta) va primero; lo demás, al final ----
  const completa = iso => (String(iso).length > 10 ? String(iso) : iso + 'T23:59');
  const clave = o => (o.venceISO ? completa(o.venceISO) : (o.motivo === 'sin-contestar' || o.motivo === 'oferta') ? '0000' : '9999');
  const porVence = l => l.map((o, i) => ({o, i, k: clave(o)})).sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i)).map(x => x.o);

  // ---- «Vence ahora» | «Vence mié 26» | «Vence hoy, 18:00» ----
  const vence = o => {
    if (o.cerrada) return '';
    if (!o.venceISO) return o.motivo === 'sin-contestar' || o.motivo === 'oferta' ? 'Vence ahora' : '';
    if (completa(o.venceISO) <= A().ahora()) return 'Vence ahora';
    return 'Vence ' + VETA.fecha.corta(o.venceISO, {frase: true});
  };

  // ---- una tarjeta ----
  const tarjeta = o => {
    const a = A(), p = a.presupuesto(o.cliente);
    const piso = o.piso ? a.pisoCorto(o.piso) : '';
    const dato = [piso, p ? 'Hasta ' + p.texto : ''].filter(Boolean).join(' · ');
    const v = vence(o);
    const sig = o.siguiente ? `<b>${esc(o.siguiente)}</b>` : '';
    const marcas = [o.manual ? 'Lo has cambiado tú' : '', o.alta ? 'Lo has añadido tú' : ''].filter(Boolean).join(' · ');
    const cuerpo = `<span class="ops-t-n">${esc(o.nombre)}</span>` +
      (dato ? `<span class="ops-t-d">${esc(dato)}</span>` : '') +
      (sig || v ? `<span class="ops-t-s">${sig}${sig && v ? ' · ' : ''}${esc(v)}</span>` : '') +
      (o.texto ? `<span class="ops-t-paso">${esc(o.texto)}</span>` : '') +
      (marcas ? `<span class="ops-t-marca">${esc(marcas)}</span>` : '');
    return `<div class="ops-t${o.cerrada ? ' ops-t-cerrada' : ''}" data-cliente="${esc(o.cliente)}">` +
      (o.cerrada ? '' : AG().semaforo(o.color, {hoja: 'ag-color', de: o.cliente})) +
      `<button type="button" class="ops-t-c" data-ir="${esc(o.visita ? 'visita/' + o.visita : 'cliente/' + o.cliente)}">${cuerpo}</button>` +
      AG().iconos({wa: o.cliente}) + '</div>';
  };

  const banda = (id, rotulo, l) => !l.length ? '' :
    `<section class="ops-b ops-b-${id}" aria-label="${esc(rotulo)}"><h2 class="ops-b-cab"><i class="ops-b-p" aria-hidden="true"></i><span>${esc(rotulo)}</span><b class="ops-b-n">${l.length}</b></h2>` +
    `<div class="ops-b-l">${l.map(tarjeta).join('')}</div></section>`;

  VETA.operacionesMiasContenido = () => {
    const l = A() ? A().ops() : [];
    if (!l.length) return R7().vacio('Ahora no llevas ninguna operación.');
    return '<div class="ops-sem">' +
      BANDAS.map(b => banda(b.id, b.rotulo, porVence(l.filter(o => !o.cerrada && o.color === b.id)))).join('') +
      banda('cerradas', 'Cerradas', l.filter(o => o.cerrada)) + '</div>';
  };

  // el título, el pie («Añadir a Operaciones») y su nota; el resto de S2 (ruta, perfil, pinta) es el de operaciones-mias.js
  if (VETA.pantallas && VETA.pantallas.S2) {
    Object.assign(VETA.pantallas.S2, {
      sub: 'Por orden de cuándo te toca actuar.',
      botonFijo: () => (A() && A().ops().length ? R7().boton({texto: 'Añadir a Operaciones', hoja: 'ag-alta', deshabilitado: !A().candidatos().length}) : ''),
      nota: () => (A() && A().ops().length ? 'Entran solas cuando alguien reserva una visita o hace una oferta.' : '')
    });
  }

  // ---- hoja ag-color · la prioridad de una persona (de = el cliente) ----
  const opDe = id => (A().ops().find(o => o.cliente === id) || null);
  VETA.hojaElegir('ag-color', {
    titulo: d => 'Prioridad de ' + A().corto(d.de),
    opciones: () => [{id: 'rojo', texto: 'Urgente: hoy'}, {id: 'ambar', texto: 'Puede esperar'}, {id: 'verde', texto: 'Largo plazo'}, {id: 'auto', texto: 'Como diga Veta'}],
    valor: d => { const o = opDe(d.de); return o && o.manual ? o.manual : 'auto'; },
    alElegir: (op, d) => {
      const a = A(), o = opDe(d.de); if (!o) return;
      const antes = o.manual || null, nuevo = op.id === 'auto' ? null : op.id;
      if (nuevo === antes) return;
      a.ponColor(d.de, nuevo);
      VETA.repinta();
      const c = a.corto(d.de);
      VETA.aviso(nuevo ? `${c} pasa a ${AG().nombreColor(nuevo)}.` : `${c} vuelve a como diga Veta.`, {deshacer: () => { a.ponColor(d.de, antes); VETA.repinta(); }});
    }
  });

  // ---- hoja ag-alta · añadir a mano a un cliente que aún no está en Operaciones ----
  VETA.hojaElegir('ag-alta', {
    titulo: 'Añadir a Operaciones',
    texto: () => (A().candidatos().length ? 'Tus clientes que aún no están en Operaciones.' : 'Todos tus clientes ya están en Operaciones.'),
    opciones: () => A().candidatos().map(x => ({id: x.cliente, texto: x.nombre, av: x.cliente})),
    valor: () => null,
    alElegir: op => {
      const a = A(); a.alta(op.id);
      VETA.repinta();
      VETA.aviso(`${a.corto(op.id)} entra en Operaciones.`, {deshacer: () => { a.quitaAlta(op.id); VETA.repinta(); }});
    }
  });
})();
