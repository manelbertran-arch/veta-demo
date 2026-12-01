/* Veta demo · revisión de Gintare (1-dic) · js/pantallas/visita-detalle.js · carril C
   A22 #/visita/:id ampliado. Envoltorio sobre la pantalla de visita.js (que se queda como estaba): hace de A22 con lo que ya tenía
   (contar la visita, “He salido de la visita”, el acta, el informe) y le añade lo que pide la agenda:
     · las visitas de la agenda (`ag-…`: Jordi, Toni, los Casals y las que se piden por el enlace) tienen su propia cara: estado · cliente (presupuesto y
       encaje solo si existen los dos datos) · piso con cómo llegar · “Para entrar” (portal y llaves) · “Propietario” (nombre y teléfono) · “Notas del piso” ·
       “Avisar al propietario” · “Lo que ha salido” · “Grabar una nota de voz”. Pie: pendiente → “Proponer otra hora” / “Aprobar”; esperando al propietario →
       “El propietario ha dicho que sí”; con otra hora propuesta → “{Toni} ha dicho que sí” (simulado) y “Proponer otra hora” (I3). Una visita puesta, esperando al
       propietario o con otra hora propuesta, mientras no haya pasado, lleva “Cambiar la visita”: “Proponer otra hora” y “Anular la visita” (con “Deshacer”). Una anulada tiene pie con “Recuperar la visita” (N4): vuelve al estado que tenía y a las listas.
     · las 4 de Verdi (r7a2) conservan su cara de siempre y suman los mismos bloques de piso: “Para entrar”, “Propietario”, “Notas del piso” y la nota de voz.
   Nada sale de la demo: el teléfono y Google Maps solo avisan; “Aprobar” y “Deshacer” los pone VETA.ag (data-ag-aprueba) y el dato, VETA.agenda.
   Al propietario nunca se le dice el nombre del comprador (los mensajes salen de VETA.agenda.mensajes). */
(function () {
  'use strict';
  const base = VETA.pantallas.A22, r7 = VETA.r7, esc = VETA.esc, A = () => VETA.agenda;
  if (!base || !VETA.agenda || !VETA.ag) return;   // sin la base de la agenda, A22 se queda como estaba

  // la visita de la agenda que abre la ruta (null si no existe, o si es una de las 4 de Verdi: esas llevan su cara de siempre)
  const deAgenda = p => { const v = A().visita(p.id); return v && !v.r7a2 ? v : null; };
  // cualquiera de las dos clases (las de Verdi se buscan también por el cliente o el propietario, como hace la base)
  const cualquiera = p => { const v = deAgenda(p); if (v) return v; const x = VETA.a2.de(p.id); return x ? A().visita(x.id) : null; };
  const info = v => A().pisoInfo(v.piso) || {};
  const dueno = v => info(v).propietario || null;
  const editable = v => !v.pasada && (v.estado === 'pendiente' || v.estado === 'propuesta');

  // ---- bloques que comparten las dos clases de visita ----
  const paraEntrar = v => info(v).codigos ? r7.lista([{nombre: 'Door and keys', pasa: info(v).codigos}], {rotulo: 'Getting in'}) : '';
  const propietario = v => {
    const d = dueno(v);
    return r7.lista(d
      ? [{nombre: d.nombre}, d.tel ? {nombre: 'Phone', dato: d.tel, accion: 'llama'} : null]
      : [{nombre: 'I do not have a contact for this flat\'s owner.'}], {rotulo: 'Owner'});
  };
  const notas = v => info(v).notas ? r7.grupo('Property notes', r7.tarjeta({texto: info(v).notas})) : '';
  const nota = () => r7.enlace({texto: 'Record a voice note', accion: 'voz'});
  const bloquesPiso = v => paraEntrar(v) + propietario(v) + notas(v);

  // ---- lo que explica cada modo, con el nombre del propietario ----
  const frase = (v, n) => {
    const m = v.propietario.modo;
    if (v.estado === 'confirmada') return m === 'avisar' ? `${n} already knows the day and time.` : m === 'preguntar' ? (v.propietario.ok ? `${n} said yes.` : `You have asked ${n}.`) : `${n} will not know anything about this viewing.`;
    if (v.estado === 'esperando-propietario') return `I have asked ${n} whether that suits them. Once they say yes, I will confirm with ${v.corto}.`;
    return m === 'avisar' ? `When you approve, ${n} gets a WhatsApp with the day and time.` : m === 'preguntar' ? `Before confirming with ${v.corto}, I'll check with ${n}.` : `${n} will not know anything about this viewing.`;
  };
  const aviso = v => {
    const d = dueno(v); if (!d || v.pasada) return '';
    const n = d.corto || d.nombre;
    const f = `<p class="avd-frase">${esc(frase(v, n))}</p>`;
    if (!editable(v)) return r7.grupo('Notify the owner', f);   // ya no se cambia: confirmada, o esperando su respuesta
    return r7.elegir([{id: 'no', texto: 'Don\'t tell'}, {id: 'avisar', texto: 'Notify'}, {id: 'preguntar', texto: 'Ask first'}], {valor: v.propietario.modo, accion: 'modo', rotulo: 'Notify the owner'}) + f;
  };
  // I6 · de dónde sale el presupuesto: la frase literal del cliente y cuándo la dijo; al tocarla, su chat con esa frase subrayada (hoja h01)
  const cita = v => {
    const c = A().citaPresupuesto(v.cliente); if (!c) return '';
    return `<button type="button" class="avd-cita"${VETA.UI.attrs({hoja: 'h01', datos: {chat: c.chat, frase: c.texto}})}><span class="avd-cita-o">${esc(c.cuando)} they wrote:</span> <span class="avd-cita-t">“${esc(c.texto)}”</span></button>`;
  };
  // I3 · mover o anular una visita que aún no ha pasado. Una pendiente o con otra hora propuesta ya tiene “Proponer otra hora” en el pie; una puesta o
  // esperando al propietario la lleva aquí. Anular: confirmada, esperando al propietario u otra hora propuesta
  const cambiar = v => {
    if (!A().puedeAnular(v.id)) return '';
    const mover = v.estado === 'confirmada' || v.estado === 'esperando-propietario';
    return r7.lista((mover ? [{nombre: 'Suggest a new time', hoja: 'ag-otra-hora', datos: {id: v.id}}] : []).concat([{nombre: 'Cancel the viewing', accion: 'anula'}]), {rotulo: 'Change the viewing'});
  };
  const quien = v => v.corto.replace(/^./, c => c.toUpperCase()), plural = v => /^the\s/i.test(v.corto);
  const salido = v => {
    const l = A().mensajes(v.id); if (!l.length) return '';
    const d = dueno(v), a = l.map(m => (m.a === 'cliente' ? v.corto : (d ? d.corto || d.nombre : 'the owner')));
    return r7.lista([{nombre: 'What was sent', pasa: 'To ' + a.join(' and '), hoja: 'ag-confirmacion', datos: {id: v.id}}]);
  };

  // ---- la cara de las visitas de la agenda ----
  const cara = v => {
    const p = A().presupuesto(v.cliente), e = A().encaje(v.cliente, v.piso), c = info(v);
    const pasa = [].concat(p ? ['Up to ' + p.texto] : [], e ? [e === 'dentro' ? 'Within budget' : 'Above budget'] : []).join(' · ');
    const extra = v.estado === 'confirmada' && !v.pasada && v.propietario.modo === 'avisar' && dueno(v) ? '<span class="avd-est-x">Owner notified</span>' : '';
    const pedida = v.via === 'enlace' && v.pedidaISO ? `<p class="avd-pedida">Requested by link · ${esc(VETA.fecha.corta(v.pedidaISO))}</p>` : '';
    const mapa = r7.fila({nombre: 'Directions', pasa: 'Google Maps', accion: 'mapa'}).replace('data-accion="mapa"', `data-ag-mapa="${esc(v.piso)}"`);
    return `<div class="avd-est">${VETA.ag.estado(v)}${extra}</div>${pedida}` +
      r7.lista([{cara: v.cliente, nombre: v.nombre, pasa: pasa || null, ir: 'cliente/' + v.cliente}, {foto: v.piso, nombre: A().pisoCorto(v.piso), pasa: c.calle || null}, mapa]) +
      cita(v) + paraEntrar(v) + propietario(v) + notas(v) + (v.estado === 'anulada' ? '' : aviso(v)) + salido(v) + cambiar(v) + nota();
  };

  VETA.pantalla('A22', Object.assign({}, base, {
    titulo: p => { const v = deAgenda(p); return v ? 'Viewing with ' + v.corto : base.titulo(p); },
    sub: p => { const v = deAgenda(p); return v ? VETA.fecha.larga(v.iso) + ' · ' + A().pisoCorto(v.piso) : base.sub(p); },
    casoDictado: p => { const v = deAgenda(p); return v ? {de: v.id, quien: v.cliente, titulo: 'Viewing with ' + v.corto, texto: VETA.fecha.larga(v.iso) + ' · ' + A().pisoCorto(v.piso)} : base.casoDictado(p); },
    pinta: p => {
      const v = deAgenda(p); if (v) return cara(v);
      const x = cualquiera(p);   // una de las 4 de Verdi: lo de siempre y, debajo, el piso
      const sin = base.pinta(p);
      return x ? sin + bloquesPiso(x) + nota() : sin;
    },
    botonFijo: p => {
      const v = deAgenda(p); if (!v) return base.botonFijo(p);
      if (v.estado === 'anulada') return A().puedeRecuperar(v.id) ? r7.botones({texto: 'Restore the viewing', accion: 'recupera'}) : '';   // N4: la anulada tiene vuelta atrás después de los 5 s del aviso
      if (v.pasada) return '';
      if (v.estado === 'propuesta') return r7.botones({texto: `${quien(v)} accepted`, accion: 'acepta'}, {texto: 'Suggest a new time', hoja: 'ag-otra-hora', datos: {id: v.id}});
      if (v.estado === 'pendiente') return r7.botones({texto: 'Approve', accion: 'aprueba', icono: 'check'}, {texto: 'Suggest a new time', hoja: 'ag-otra-hora', datos: {id: v.id}})
        .replace('data-accion="aprueba"', `data-ag-aprueba="${esc(v.id)}"`);   // lo recoge el oyente único de VETA.ag (aprueba + aviso con “Deshacer”)
      if (v.estado === 'esperando-propietario') return r7.botones({texto: 'The owner said yes', accion: 'dice'});
      return '';
    },
    acciones: Object.assign({}, base.acciones, {
      llama() { VETA.ag.avisa('No phone number is dialled in this demo.'); },
      // “{Toni} ha dicho que sí” a la otra hora (simulado): queda como si la aprobaras (con “Preguntar antes”, primero el propietario)
      acepta(ev, el, p) {
        const v = deAgenda(p), e = v && A().clienteDice(v.id); if (!e) return;
        const d = dueno(v);
        VETA.repinta();
        VETA.aviso(e === 'esperando-propietario' ? `I'll check with ${d ? (d.corto || d.nombre) : 'the owner'} before confirming with ${v.corto}.` : `Viewing confirmed. ${quien(v)} ${plural(v) ? 'get' : 'gets'} the WhatsApp.`,
          {deshacer: () => { A().deshaz(v.id); VETA.repinta(); }});
      },
      anula(ev, el, p) {
        const v = deAgenda(p); if (!v || !A().anula(v.id)) return;
        VETA.repinta();
        VETA.aviso('Viewing cancelled.', {deshacer: () => { A().deshaz(v.id); VETA.repinta(); }});
      },
      // N4 · “Recuperar la visita”: vuelve a lo que era (confirmada, esperando al propietario u otra hora propuesta) y a las listas. Sin diálogo, como “Anular la visita”
      recupera(ev, el, p) {
        const v = deAgenda(p); if (!v || !A().recupera(v.id)) return;
        VETA.repinta();
        VETA.aviso('Viewing restored.');
      },
      voz() { VETA.dictar('libre'); },
      modo(ev, el, p) { const v = deAgenda(p); if (v && A().ponPropietario(v.id, el.dataset.valor)) VETA.repinta(); },
      dice(ev, el, p) {
        const v = deAgenda(p); if (!v || !A().propietarioDice(v.id)) return;
        VETA.repinta();
        VETA.aviso(`Owner confirmed. ${quien(v)} ${plural(v) ? 'get' : 'gets'} the WhatsApp.`, {deshacer: () => { A().deshaz(v.id); VETA.repinta(); }});
      }
    })
  }));
})();
