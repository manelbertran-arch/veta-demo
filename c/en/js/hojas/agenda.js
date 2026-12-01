/* Veta demo · revisión de Gintare (1-dic) · js/hojas/agenda.js · carril 0
   Las tres hojas que comparten Inicio, Visitas, Reservas y Cuenta (lo que lleva la agenda de Laura, VETA.agenda):
   · ag-otra-hora {id}   “{Toni} pidió el {mié 25, 18:00}.” + horas libres de ese día y los 3 siguientes (8 como mucho, las más cercanas a la pedida) →
                         VETA.agenda.proponer + aviso “Nueva hora enviada a {Toni}.” con “Deshacer”
   · ag-confirmacion {id} “A {Toni}” / “A {Pere}” con VETA.agenda.mensajes(id) y la nota “En esta demo no sale ningún mensaje.”
   · ag-calendario       “Leo tus citas para saber cuándo estás libre; no las cambio.” · las opciones del dato y “Desconectar” · aviso con “Deshacer”
   Se abren con data-hoja="ag-…" (y data-id="<visita>" para las dos primeras). Todo es simulado: no sale ningún mensaje. */
(function () {
  'use strict';
  const esc = VETA.esc, A = () => VETA.agenda, R7 = () => VETA.r7;

  // ---- ag-otra-hora ----
  const sumaDias = (dia, n) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(dia), d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3] + n)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
  const minDia = h => { const p = String(h).split(':'); return +p[0] * 60 + +p[1]; };
  // de cada uno de los 4 días (el de la petición y los 3 siguientes), las 2 horas libres más cercanas a la que pidió: 8 como mucho
  // la hora de la que se parte: la que pidió el cliente mientras la visita está pendiente; si ya tiene hora (puesta, propuesta…), la que tiene ahora
  const parte = v => (v.estado === 'pendiente' ? v.pidioISO : v.iso);
  const ofertas = v => {
    const a = A(), dia0 = String(parte(v)).slice(0, 10), pidio = VETA.fecha.hora(parte(v)), tod = minDia(pidio), out = [];
    for (let k = 0; k < 4; k++) {
      const dia = sumaDias(dia0, k);
      a.huecos(dia, {piso: v.piso, sinId: v.id}).filter(h => !(k === 0 && h === pidio))
        .sort((x, y) => Math.abs(minDia(x) - tod) - Math.abs(minDia(y) - tod) || minDia(x) - minDia(y)).slice(0, 2)
        .sort((x, y) => minDia(x) - minDia(y)).forEach(h => out.push(dia + 'T' + String(minDia(h) / 60 | 0).padStart(2, '0') + ':' + h.split(':')[1]));
    }
    return out;
  };
  VETA.hojaDef('ag-otra-hora', {
    titulo: 'Suggest a new time',
    pinta: d => {
      const v = A().visita(d.id); if (!v) return '<p class="hoja-x">This viewing no longer exists.</p>';
      const l = ofertas(v);
      const que = v.estado === 'pendiente' ? `${v.corto} asked for ${VETA.fecha.corta(v.pidioISO, {frase: true})}.` : `It is now on ${VETA.fecha.corta(v.iso, {frase: true, dia: true})}.`;
      return `<p class="hoja-x">${esc(que)}</p>` +
        (l.length ? `<div class="ag-horas" role="group" aria-label="Free slots">${l.map(iso => `<button type="button" class="ag-hora-b" data-accion="elige" data-iso="${esc(iso)}">${esc(VETA.fecha.corta(iso))}</button>`).join('')}</div>`
          : '<p class="hoja-x tenue">I have no free slots on those days.</p>');
    },
    acciones: {
      elige(ev, el, d) {
        const a = A(), v = a.visita(d.id), iso = el.dataset.iso; if (!v || !iso) return;
        if (!a.proponer(d.id, iso)) return;
        VETA.cierraHoja({foco: false}); VETA.repinta();
        VETA.aviso(`New time sent to ${v.corto}.`, {deshacer: () => { a.deshaz(d.id); VETA.repinta(); }});
      }
    }
  });

  // ---- ag-confirmacion ----
  VETA.hojaDef('ag-confirmacion', {
    titulo: 'What was sent',
    pinta: d => {
      const a = A(), v = a.visita(d.id); if (!v) return '<p class="hoja-x">This viewing no longer exists.</p>';
      const dueno = (a.pisoInfo(v.piso) || {}).propietario;
      const l = a.mensajes(d.id);
      return (l.length ? l.map(m => R7().tarjeta({de: 'To ' + (m.a === 'cliente' ? v.corto : (dueno ? dueno.corto : 'the owner')), texto: m.texto})).join('')
        : '<p class="hoja-x tenue">Nothing has gone out yet.</p>') + R7().nota('No message goes out in this demo.', {candado: true});
    }
  });

  // ---- ag-calendario ----
  VETA.hojaElegir('ag-calendario', {
    titulo: 'Calendar',
    texto: 'I read your appointments to know when you are free; I do not change them.',
    opciones: () => A().calendario ? VETA.datos.agenda.calendario.opciones.map(x => ({id: x, texto: x})).concat(A().calendario() ? [{id: '', texto: 'Disconnect'}] : []) : [],
    valor: () => A().calendario() || '',
    alElegir: op => {
      const a = A(), antes = a.calendario();
      if (op.id === antes || (op.id === '' && !antes)) return;
      a.ponCalendario(op.id === '' ? null : op.id);
      VETA.repinta();
      VETA.aviso(op.id === '' ? 'Calendar disconnected.' : 'Calendar connected: ' + op.id, {deshacer: () => { a.ponCalendario(antes); VETA.repinta(); }});
    }
  });
})();
