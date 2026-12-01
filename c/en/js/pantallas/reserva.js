/* Veta demo · revisión de Gintare (1-dic) · js/pantallas/reserva.js · carril A
   A25 · Enlace para reservar · #/reserva/<cliente>   (lo ve la agente; cuelga de “Enviar enlace para reservar visita” en la tarjeta de quien escribe y en su ficha)
   A26 · Elige una hora · #/reservar/<cliente>        (lo que ve quien abre el enlace: pantalla completa, sin barra, rotulada “demo”)
   La agente elige el piso y el margen para ir de un piso a otro; el cliente elige la hora entre las que quedan libres (VETA.agenda.huecosEnlace: las visitas,
   lo ocupado del calendario y el margen ya están descontados). Lo que pide entra como visita “pendiente”: la agente decide siempre (Aprobar / Proponer otra hora).
   Todo es simulado: no sale ningún mensaje; las frases lo dicen. Ningún euro, ninguna fecha del reloj real (VETA.fecha.* y VETA.agenda).
   Estado (VETA.est): ag.reserva.<cliente> {piso} (el piso elegido en A25) · ag.reservar.<cliente> {iso, id} (la hora marcada y la visita ya pedida en A26) ·
   ag.enlaces y ag.margen son de VETA.agenda. */
(function () {
  'use strict';
  const r7 = VETA.r7, esc = VETA.esc, D = VETA.datos, ic = (n, w) => VETA.ic(n, w);
  const A = () => VETA.agenda, est = () => VETA.est;
  const laura = () => VETA.yo().corto;

  // ---- el piso: el que ya se mandó, el que ha marcado ella, el que le encaja al cliente, el de su ficha, Verdi ----
  const pisoValido = p => !!(p && D.agenda.pisos[p]);
  function pisoDe(c) {
    const e = A().enlace(c); if (e && pisoValido(e.piso)) return e.piso;
    const x = est().lee('ag.reserva.' + c, null); if (x && pisoValido(x.piso)) return x.piso;
    const cl = D.clientes[c] || {}, enc = cl.encajan && cl.encajan.pisos && cl.encajan.pisos[0];
    return [enc, cl.piso, 'verdi'].find(pisoValido) || Object.keys(D.agenda.pisos)[0];
  }
  const enviado = c => A().enlace(c);   // el enlace que sigue en pie: si el “Deshacer” del núcleo devolvió su cosa a “por hacer”, ya no cuenta (auditoría I1)
  const total = dias => dias.reduce((s, d) => s + d.horas.length, 0);
  // '9:00' → '09:00' para armar “2026-11-25T09:00”
  const isoDe = (dia, h) => dia + 'T' + String(h).replace(/^(\d):/, '0$1:');
  const horasN = n => n + (n === 1 ? ' free slot' : ' free slots');

  // ================================================================ A25 · Enlace para reservar (la agente)
  VETA.pantalla('A25', {
    titulo: 'Booking link',
    centra: false,   // lo enviado se lee de arriba abajo (✓, lo que salió, enlace), no centrado en el hueco
    sub: p => { const a = A(); return a.puedeEnlace(p.cliente) && !enviado(p.cliente) ? `For ${a.corto(p.cliente)}. You choose the flat; ${a.corto(p.cliente)} picks the time.` : ''; },
    nota: p => (enviado(p.cliente) ? {texto: 'No message goes out in this demo.', candado: true} : 'envio'),
    pinta: p => {
      const a = A(), c = p.cliente;
      if (!a.puedeEnlace(c)) return r7.vacio('I cannot send a link to this person.');
      const corto = a.corto(c), e = enviado(c);
      // ya enviado: el final de siempre (✓ + qué + hora + Deshacer), lo que salió y la puerta a lo que ve el cliente
      if (e) {
        return r7.hecho({texto: 'Link sent to ' + corto, hora: VETA.fecha.hora(e.hora), deshacer: a.puedeDeshacerEnlace(c) ? 'deshaz' : null}) +
          r7.tarjeta({i: 1, de: 'To ' + corto, texto: a.mensajeEnlace(c, e.piso)}) +
          r7.enlace({i: 2, texto: 'See what ' + corto + ' sees', accion: 'ver'});
      }
      const piso = pisoDe(c), cal = a.calendario(), dias = a.huecosEnlace(c, piso), n = total(dias);
      const filas = Object.keys(D.agenda.pisos).map(id => { const i = a.pisoInfo(id) || {}; const nom = i.nombre || id; return {id, texto: nom, sub: i.zona && nom.indexOf(i.zona) < 0 ? i.zona : ''}; });
      const margenes = D.agenda.margenes.map(m => ({id: m, texto: m + ' min'}));
      const porque = cal ? `They come from your calendar (${cal}); booked viewings, busy time and travel time are not offered.`
        : 'No calendar connected: I only count the viewings you have in Veta.';
      const frase = n ? `${corto} will see ${horasN(n)} in the next ${D.agenda.diasEnlace} days. ${porque}`
        : `${corto} would see no free slots in the next ${D.agenda.diasEnlace} days. ${porque}`;
      return r7.elegir(filas, {i: 0, valor: piso, accion: 'piso', rotulo: 'The flat'}) +
        r7.grupo('Travel time between flats', VETA.ag.filtros(margenes, {valor: a.margen(), accion: 'margen', etiqueta: 'Travel time between flats'}), {i: 1}) +
        r7.sub(frase, {i: 2}) +
        (cal ? '' : r7.lista([{nombre: 'Connect the calendar', hoja: 'ag-calendario'}], {i: 3})) +
        r7.tarjeta({i: 4, veta: true, de: 'I write it for you', texto: a.mensajeEnlace(c, piso)});
    },
    botonFijo: p => {
      const a = A(), c = p.cliente;
      if (!a.puedeEnlace(c)) return '';
      if (enviado(c)) return r7.sigue();
      return r7.botones({texto: 'Open WhatsApp with the link', accion: 'envia', deshabilitado: total(a.huecosEnlace(c, pisoDe(c))) === 0});
    },
    acciones: {
      piso(ev, el, p) { est().pon('ag.reserva.' + p.cliente, {piso: el.dataset.valor}); VETA.repinta(); },
      margen(ev, el) { A().ponMargen(Number(el.dataset.valor)); VETA.repinta(); },
      // enviar el enlace resuelve “Contestar a Marta” (VETA.agenda lo hace) y deja el final en pantalla; nada sale de la demo
      envia(ev, el, p) {
        const a = A(), c = p.cliente;
        if (!a.puedeEnlace(c) || enviado(c)) return;
        a.enviaEnlace(c, pisoDe(c));
        VETA.repinta({hecho: true});
      },
      deshaz(ev, el, p) { A().deshazEnlace(p.cliente); VETA.repinta(); },
      // “Ver lo que ve Marta”: A26 siempre empieza de cero (sin la hora que se marcó o pidió la vez anterior)
      ver(ev, el, p) { est().quita('ag.reservar.' + p.cliente); VETA.ir('reservar/' + p.cliente); }
    }
  });

  // ================================================================ A26 · Elige una hora (el cliente, simulado)
  const franja = corto => `<p class="rs-franja" data-i="0">${ic('ojo', 18)}<span>This is what ${esc(corto)} sees when opening the link · demo</span></p>`;
  // la hora marcada solo vale si sigue entre las libres (cambiar el margen o el calendario la puede quitar)
  function marcada(c, piso) {
    const s = est().lee('ag.reservar.' + c, {}) || {};
    return s.iso && A().huecosEnlace(c, piso).some(d => d.horas.some(h => isoDe(d.dia, h) === s.iso)) ? s.iso : null;
  }
  const pedida = c => { const s = est().lee('ag.reservar.' + c, {}) || {}; return s.id ? A().visita(s.id) : null; };
  const cuando = iso => VETA.fecha.corta(iso, {frase: true, dia: true});

  VETA.pantalla('A26', {
    titulo: 'Pick a time',
    pinta: p => {
      const a = A(), c = p.cliente;
      if (!a.puedeEnlace(c)) return r7.vacio('This link cannot be opened.');
      const corto = a.corto(c), v = pedida(c);
      if (v) {
        return franja(corto) + r7.tarjeta({i: 1, html: `<span class="rs-ok-ic">${ic('check', 28)}</span><h2 class="rs-ok-t">Request sent</h2>` +
          `<p class="rs-ok-v">${esc(a.pisoCorto(v.piso))} · ${esc(cuando(v.iso))}</p>` +
          `<p>${esc(laura())} will confirm by WhatsApp with the address and the calendar invite.</p>`});
      }
      const piso = pisoDe(c), info = a.pisoInfo(piso) || {}, dias = a.huecosEnlace(c, piso), sel = marcada(c, piso);
      let h = franja(corto) + r7.sub(`${a.pisoCorto(piso)}${info.zona ? ' · ' + info.zona : ''}. The viewing lasts about ${D.agenda.durMin} minutes.`, {i: 1});
      if (!dias.length) return h + r7.vacio('There are no free slots right now.');
      dias.forEach((d, k) => {
        h += r7.grupo(VETA.fecha.larga(d.dia), `<div class="ag-horas" role="group" aria-label="Free slots on ${esc(VETA.fecha.larga(d.dia, {frase: true}))}">` +
          d.horas.map(x => { const iso = isoDe(d.dia, x); return `<button type="button" class="ag-hora-b" data-accion="hora" data-iso="${esc(iso)}" aria-pressed="${iso === sel}">${esc(x)}</button>`; }).join('') + '</div>', {i: 2 + k});
      });
      return h;
    },
    botonFijo: p => {
      const a = A(), c = p.cliente;
      if (!a.puedeEnlace(c)) return '';
      if (pedida(c)) return r7.botones({texto: 'Back to ' + laura() + "'s app", accion: 'vuelve'});
      const sel = marcada(c, pisoDe(c));
      return sel ? r7.botones({texto: 'Request ' + cuando(sel), accion: 'pide'}) : r7.botones({texto: 'Pick a time', deshabilitado: true});
    },
    acciones: {
      hora(ev, el, p) { est().pon('ag.reservar.' + p.cliente, {iso: el.dataset.iso}); VETA.repinta(); },
      // la petición nace “pendiente”: sale arriba en Inicio, en Visitas “Por confirmar” y entra sola en Operaciones
      pide(ev, el, p) {
        const a = A(), c = p.cliente, piso = pisoDe(c), iso = marcada(c, piso); if (!iso) return;
        est().pon('ag.reservar.' + c, {id: a.pide(c, piso, iso)});
        VETA.repinta();
      },
      vuelve(ev, el, p) { est().quita('ag.reservar.' + p.cliente); VETA.ir('inicio'); VETA.aviso('New viewing waiting for approval.'); }
    }
  });
})();
