/* Veta demo · pantallas · hilo.js · CN3 · #/chat/<chat> (solo con servidor)
   El hilo de una conversación leído de GET chats/{chat} (cabecera) y GET chats/{chat}/mensajes (tramo más reciente). Sin servidor esta pantalla NO existe:
   la maqueta no cambia. Reutiliza las burbujas de la hoja «De dónde sale» (.burbujas, .burbuja, .b-tu, .b-otro).
   Fase 3, primera mitad (conexion/hilo/PLAN.md §2.3 y §3): cabecera y tramo reciente. Desplazar con los cursores, entrar por `alrededor` y la entrada desde Hoy van en la siguiente.
   Lo que se pinta: los mensajes en el orden en que llegan; la burbuja según `de`; `texto` TAL CUAL (ya trae sus « »); `autor` solo si no es null; la hora sin segundos.
   Lo que NO se pinta (§3 del plan): responsable (`lleva` es null y significa «aún no se sirve»), nombres del equipo, «N de M», marca de «se redactó»,
   huecos que sugieran mensajes que faltan, nada que diga «es tuyo». Con la lista vacía se dice que no hay mensajes. */
(function () {
  'use strict';
  if (!VETA.conectado()) return; // sin servidor la ruta no existe
  const esc = VETA.esc, UI = VETA.UI, A = VETA.adaptador;
  const REFRESCA = 60000; // un hilo ya leído se vuelve a pedir al abrirlo si tiene más de esto (ms)
  const H = {};           // H[chat] = {fase: 'nuevo' | 'cargando' | 'ok' | 'error', cab, tramo, error, t}
  let gen = 0;            // al entrar, salir o caducar la sesión no queda nada de la persona anterior
  const hiloDe = chat => H[chat] || (H[chat] = {fase: 'nuevo', cab: null, tramo: null, error: '', t: 0});

  // el reinicio de Hoy (entrar.js lo llama al entrar, salir o caducar la sesión) también vacía los hilos
  const reiniciaHoy = VETA.hoyReinicia;
  VETA.hoyReinicia = function () { gen++; Object.keys(H).forEach(k => { delete H[k]; }); return typeof reiniciaHoy === 'function' ? reiniciaHoy.apply(this, arguments) : undefined; };

  // rótulos de lo que no es texto: la palabra del contrato, sin prosa (PROVISIONALES: no constan como propuesta en hilo/PIDE.md; se preguntan antes de contar la fila 2)
  const TIPO = {audio: 'Audio', imagen: 'Imagen', documento: 'Documento'};
  const rotulo = m => [TIPO[m.tipo], m.transcrito ? 'Transcrito' : '', m.omitido ? 'Omitido' : '', m.borrado ? 'Borrado' : ''].filter(Boolean).join(' · ');
  const cuando = m => A.fechaCita(m.fecha); // «27 nov, 18:42»: la hora de Madrid de la cadena, sin segundos

  function burbuja(m) {
    const r = rotulo(m);
    return `<div class="burbuja ${m.de === 'agente' ? 'b-tu' : 'b-otro'}">` +
      (m.autor !== null ? `<span class="hl-autor">${esc(m.autor)}</span>` : '') +
      (m.texto !== null ? `<p>${esc(m.texto)}</p>` : '') +
      (r ? `<span class="hl-rotulo">${esc(r)}</span>` : '') +
      `<span class="hl-hora">${esc(cuando(m))}</span></div>`;
  }

  function carga(chat) {
    const st = hiloDe(chat); if (st.fase === 'cargando' || !VETA.api.haySesion()) return;
    const mia = gen;
    if (st.fase !== 'ok') { st.fase = 'cargando'; st.error = ''; }
    st.t = Date.now();
    Promise.all([VETA.api.chat(chat), VETA.api.mensajes(chat)]).then(([cab, tramo]) => {
      if (mia !== gen) return;
      Object.assign(st, {fase: 'ok', cab, tramo, error: '', t: Date.now()}); VETA.repinta();
    }, e => {
      if (mia !== gen) return;
      if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada();
      Object.assign(st, {fase: 'error', cab: null, tramo: null, error: A.fraseError(e, 'leer'), t: Date.now()}); VETA.repinta();
    });
  }

  VETA.pantalla('CN3', {
    ruta: 'chat/:id', destino: 'hoy', centra: false,
    titulo: p => { const st = H[p.id]; return st && st.fase === 'ok' && st.cab && st.cab.nombre ? st.cab.nombre : ''; },
    padreRuta: () => 'inicio',
    pinta: p => {
      const st = hiloDe(p.id);
      if (st.fase === 'error') return `<div class="cn-estado" role="alert"><p>${esc(st.error)}</p>` + UI.boton({tipo: 'secundario', texto: 'Probar otra vez', accion: 'hl-reintenta', ancho: false}) + '</div>';
      if (st.fase !== 'ok') return `<div class="cn-estado" role="status" aria-busy="true"><p>Cargando…</p></div>`;
      if (!st.tramo.mensajes.length) return `<div class="cn-estado" role="status"><p>Aún no hay mensajes leídos de este contacto.</p></div>`;
      return `<div class="burbujas hl-hilo" role="log">${st.tramo.mensajes.map(burbuja).join('')}</div>`;
    },
    alMontar: (el, p) => {
      const st = hiloDe(p.id);
      if (st.fase === 'nuevo' || (st.fase === 'ok' && Date.now() - st.t > REFRESCA)) carga(p.id);
    },
    acciones: {'hl-reintenta'(ev, el, p) { hiloDe(p.id).fase = 'nuevo'; VETA.repinta(); }}
  });
})();
