/* Veta demo · ronda 8 · pantallas · mensaje.js · carril A (El día)
   A2 · Cambiar el mensaje · #/mensaje/<id de la cosa> (cuelga de la cosa de hoy, toca/:id). El mensaje en una caja que crece, los ajustes
   rápidos en una fila de filtros (cuatro como mucho, y “Volver al mío” si lo has cambiado), el enlace “Copiar el texto” y un botón. */
(function () {
  'use strict';
  const UI = VETA.UI, M = VETA.modelo, esc = VETA.esc, r7 = VETA.r7;
  const AJ = [{id: 'corto', texto: 'Shorter'}, {id: 'cercano', texto: 'Warmer'}, {id: 'otroDia', texto: 'Suggest another day'}];
  const limpio = s => String(s || '').replace(/<[^>]+>/g, '');
  const informe = c => c && c.tipo === 'informe' ? ((VETA.datos.diaA || {}).informe || {})[c.cliente] : null;
  // el texto de Veta: el borrador de la cosa (o el que rehízo tras el cambio, o el mensaje del informe)
  const deVeta = c => { const x = c.extra || {}; const inf = informe(c); return VETA.firma(limpio(x.borradorHtml || c.borrador || (inf && inf.mensaje) || '')); };   // (tanda N, F1) por el mismo punto que los ajustes
  // lo que se está editando (vive en la pestaña, por si se sale y se vuelve)
  const ed = id => VETA.est.lee('a.edita.' + id, null);
  const ponEd = (id, v) => VETA.est.pon('a.edita.' + id, v);
  const actual = c => { const e = ed(c.id); if (e) return e.texto; const x = c.extra || {}; return x.borrador ? limpio(x.borrador) : deVeta(c); };
  // ronda 6 · atajo de demostración: un ajuste más, “Dar dos horas”, mientras Veta no lo haya aprendido
  const dosHoras = c => { const d = ((VETA.datos.r6 || {}).dia || {}).dosHoras || {}; return c && d[c.id] && !VETA.r6.siempre() ? d[c.id] : null; };
  const copia24 = c => !!(c.bloqueo && c.boton && c.boton.accion === 'copiar');

  function crece(t) { if (!t) return; t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }

  VETA.pantalla('A2', {
    titulo: 'Change the message',
    nota: 'If you change it, I\'ll ask whether to learn it.',
    pinta: p => {
      const c = M.cosa(p.id);
      if (!c) return r7.vacio('This message is no longer there.');
      const texto = actual(c), veta = deVeta(c), e = ed(c.id) || {}, x = c.extra || {};
      // el mensaje que Veta ha cambiado con lo recién aprendido: la frase nueva va subrayada en oro mientras no se toque
      const oro = !!(x.r6 && x.borradorHtml && texto === veta);
      const aj = ((VETA.datos.diaA || {}).ajustes || {})[c.id];
      let h = `<div class="campo a-msg" data-i="0"><label class="campo-e" for="a-msg">${oro ? 'Your message · what is new is underlined' : 'Your message'}</label><div class="campo-caja">${oro ? `<div class="a-msg-oro" aria-hidden="true">${x.borradorHtml}</div>` : ''}` +
        `<textarea id="a-msg" class="campo-i" rows="3">${esc(texto)}</textarea></div></div>`;
      // cuatro ajustes como mucho (“Dar dos horas” delante mientras Veta no lo haya aprendido); y, si lo has cambiado, volver al mío
      const ajs = (aj ? (dosHoras(c) ? [{id: 'dosHoras', texto: 'Offer two times'}] : []).concat(AJ).slice(0, 4) : []).concat(texto !== veta ? [{id: 'mio', texto: 'Back to mine'}] : []);
      if (ajs.length) h += r7.filtros(ajs, {i: 1, valor: e.ajuste, accion: 'ajusta', etiqueta: 'Ask me for a change'});
      if (copia24(c)) h += r7.tarjeta({i: 2, veta: true, de: 'I looked at it myself', texto: c.bloqueo});
      else if (texto.trim()) h += r7.enlace({i: 2, texto: 'Copy the text', accion: 'copiar-a2'});
      return h;
    },
    botonFijo: p => {
      const c = M.cosa(p.id); if (!c || !actual(c).trim()) return '';
      if (copia24(c)) return r7.botones({texto: 'Copy the text', accion: 'copiar-a2'});
      return r7.botones({texto: c.tipo === 'informe' ? 'Open WhatsApp with the report' : 'Open WhatsApp with the message', accion: 'enviar'});
    },
    alMontar: (el, p) => {
      const t = el.querySelector('#a-msg'); if (!t) return;
      crece(t);
      // el subrayado va justo debajo de las letras: misma letra, mismo sitio y mismo ancho que la caja de escribir
      const oro = el.querySelector('.a-msg-oro');
      if (oro) { const cs = getComputedStyle(t); Object.assign(oro.style, {font: cs.font, letterSpacing: cs.letterSpacing, padding: cs.padding, left: t.offsetLeft + 'px', top: t.offsetTop + 'px', width: t.offsetWidth + 'px', right: 'auto'}); }
      let vacioAntes = !t.value.trim();
      t.addEventListener('input', () => {
        crece(t); if (oro) oro.remove();
        const c = M.cosa(p.id); if (!c) return;
        const e = ed(c.id) || {};
        ponEd(c.id, {texto: t.value, antes: e.antes, ajuste: null});
        const vacio = !t.value.trim();
        // al vaciarse o volver a tener texto cambia el botón: se repinta sin perder el cursor
        const cambiado = t.value !== deVeta(c);
        const marca = el.querySelector('[data-valor="mio"]');
        if (vacio !== vacioAntes || (!!marca) !== cambiado) {
          vacioAntes = vacio; const pos = t.selectionStart; VETA.repinta();
          const n = VETA.$('#a-msg'); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(pos, pos); } catch (x) {} }
        }
      });
    },
    acciones: {
      ajusta(ev, el, p) {
        const c = M.cosa(p.id), aj = VETA.de((VETA.datos.diaA || {}).ajustes, p.id) || {}; if (!c) return;
        const k = el.dataset.valor;
        if (k === 'mio') { ponEd(p.id, {texto: deVeta(c), antes: actual(c)}); VETA.repinta(); return; }
        const txt = VETA.firma(k === 'dosHoras' ? dosHoras(c) : aj[k]); if (!txt) return;   // (tanda M, M1) el ajuste lo firma quien mira
        ponEd(c.id, {texto: txt, antes: actual(c), ajuste: k}); VETA.repinta();
      },
      'copiar-a2'(ev, el, p) {
        const c = M.cosa(p.id); if (!c) return; const t = actual(c);
        VETA.copia(t); VETA.aviso('Text copied. Send it from your WhatsApp.');
        M.marca(c.id, 'por-hacer', {borrador: t, borradorHtml: null, copiado: true, boton: {texto: 'I\'ve sent it', accion: 'ya-lo-envie'}, secundarios: [{texto: 'Copy again', accion: 'copiar'}]});
        VETA.est.pon('a.edita.' + c.id, null);
        VETA.atras();
      },
      enviar(ev, el, p) {
        const c = M.cosa(p.id); if (!c) return; const t = actual(c);
        // Jordi: si aún no ha llegado su mensaje nuevo, el borrador cambia aquí también.
        // FN · Solo si el mensaje sigue siendo el de Veta: si la persona ha escrito el suyo, sale el suyo al primer toque (como con
        // Marta). Antes el primer toque lo cambiaba por el de Veta y lo escrito se perdía.
        if (c.cambio && !(c.extra || {}).cambiado && t.trim() === deVeta(c).trim()) {
          M.marca(c.id, 'por-hacer', {cambiado: true, aviso: c.cambio.aviso, borradorHtml: c.cambio.borradorHtml});
          ponEd(c.id, null); VETA.repinta(); VETA.aviso('Jordi just wrote to you. I\'ve redone the message: take another look.'); return;
        }
        // ronda 6 · el momento de aprender: si el mensaje sale cambiado, Hoy pregunta una vez “¿Lo hago siempre así?”
        if (t.trim() !== deVeta(c).trim() && c.tipo !== 'informe' && !VETA.r6.siempre()) VETA.est.pon('a.r6.cambio', {id: c.id, antes: deVeta(c), ahora: t.trim()});
        else if ((VETA.est.lee('a.r6.cambio', null) || {}).id === c.id) VETA.est.pon('a.r6.cambio', null);
        M.marca(c.id, 'pregunta-envio', t !== deVeta(c) ? {borrador: t, borradorHtml: null} : {});
        ponEd(c.id, null);
        // el informe vuelve a su pantalla, que pregunta “¿Lo enviaste?”; lo demás, a la anterior
        VETA.atras();
      }
    }
  });

  // ---- con servidor: #/tarjeta/<id>/mensaje, cambiar el mensaje de una tarjeta de Hoy (POST hoy/{id}/borrador con el sello leído) ----
  // Lo que la agente teclea vive en VETA.cn.BORR[id] hasta que el servidor lo guarda: ningún error se lo quita. El sello se descarta al releer la tarjeta.
  if (VETA.conectado()) {
    const cn = VETA.cn, A = VETA.adaptador;
    const tuMensaje = txt => r7.tarjeta({de: 'Your message', texto: txt, clase: 'cn-msg'});
    const ponAviso = (st, txt) => { st.edAviso = txt; const n = VETA.$('#cn-ed-err'); if (n) { n.textContent = txt; n.hidden = !txt; } };
    const botonGuarda = on => { const b = VETA.$('[data-accion=cn-guarda]'); if (b) b.disabled = !on; };
    VETA.pantalla('CN2', {
      ruta: 'tarjeta/:id/mensaje', destino: 'hoy', centra: false,
      titulo: 'Change the message',
      padreRuta: p => 'tarjeta/' + p.id,
      pinta: p => {
        const st = cn.DET[p.id], b = cn.BORR[p.id];
        if (!st || st.fase === 'nuevo' || st.fase === 'cargando') return `<div class="cn-estado" role="status" aria-busy="true"><p>Loading…</p></div>`;
        if (st.fase === 'error') return `<div class="cn-estado" role="alert"><p>${esc(st.error)}</p>` + UI.boton({tipo: 'secundario', texto: 'Try again', accion: 'cn-ed-reintenta', ancho: false}) + '</div>';
        if (st.fase === 'quitada') return `<p class="cn-aviso cn-error" role="alert">${esc(st.aviso)}</p>` + (b && b.texto.trim() ? tuMensaje(b.texto) : '');
        if (!A.puedeEditar(st.t)) { // sin sello (o ya no íntegro): solo lectura, y lo que había tecleado sigue a la vista
          return `<p class="cn-aviso cn-error" role="alert">${esc(A.fraseError({codigo: 'conflicto', motivo: 'no_editable'}, 'guardar'))}</p>` + (b && b.texto.trim() ? tuMensaje(b.texto) : '');
        }
        const valor = b ? b.texto : st.t.borrador;
        return `<p class="cn-aviso cn-error" id="cn-ed-err" role="alert"${st.edAviso ? '' : ' hidden'}>${esc(st.edAviso || '')}</p>` +
          (st.cambiado ? r7.tarjeta({de: 'It is now saved like this', texto: st.t.borrador, clase: 'cn-msg'}) : '') +
          `<div class="campo a-msg"><label class="campo-e" for="a-msg">Your message</label><div class="campo-caja"><textarea id="a-msg" class="campo-i" rows="3">\n${esc(valor)}</textarea></div></div>`;
      },
      botonFijo: p => {
        const st = cn.DET[p.id]; if (!st) return '';
        if (st.fase === 'quitada') return r7.sigue();
        return st.fase === 'ok' && A.puedeEditar(st.t) ? r7.botones({texto: 'Save the message', accion: 'cn-guarda'}) : '';
      },
      alMontar: (el, p) => {
        const st = cn.detDe(p.id);
        if (st.fase === 'nuevo') cn.carga(p.id);
        const t = el.querySelector('#a-msg'); if (!t) return;
        crece(t);
        t.addEventListener('input', () => { crece(t); cn.BORR[p.id] = {texto: t.value}; }); // sin repintar: no se pierde ni el cursor ni nada
      },
      acciones: {
        'cn-ed-reintenta'(ev, el, p) { cn.detDe(p.id).fase = 'nuevo'; VETA.repinta(); },
        'cn-guarda'(ev, el, p) {
          const st = cn.DET[p.id]; if (!st || st.fase !== 'ok' || st.guardando || !A.puedeEditar(st.t)) return;
          const ta = VETA.$('#a-msg'), texto = ta ? ta.value : (cn.BORR[p.id] || {texto: st.t.borrador}).texto, id = p.id, mia = cn.gen();
          if (texto === st.t.borrador) { delete cn.BORR[id]; VETA.atras(); return; } // nada que guardar
          cn.BORR[id] = {texto}; ponAviso(st, ''); st.guardando = true; botonGuarda(false);
          VETA.api.guardarBorrador(id, texto, st.t.sello).then(d => {
            if (mia !== cn.gen()) return; st.guardando = false;
            if (!d || d.id !== id || typeof d.borrador_integro !== 'boolean') { botonGuarda(true); return ponAviso(st, A.FALLO); } // el servidor no confirmó: no se da por guardado
            delete cn.BORR[id]; st.cambiado = false; st.edAviso = ''; st.vale = false; st.bloqueo = false; // otro mensaje: el vale de WhatsApp de antes ya no vale
            if (d.borrador_integro === true && typeof d.borrador_sello === 'string' && d.borrador_sello) Object.assign(st, {t: Object.assign({}, st.t, {borrador: texto, sello: d.borrador_sello, integro: true}), t0: Date.now(), aprende: 'pregunta'}); // «¿Lo escribo siempre así?» solo tras un cambio guardado
            else st.fase = 'nuevo'; // guardado, pero ya no es íntegro (p. ej. un teléfono tecleado): se relee lo que sirve
            VETA.atras(); // vuelve a la tarjeta
          }, e => {
            if (mia !== cn.gen()) return; st.guardando = false; botonGuarda(true);
            if (e && e.codigo === 'sin_sesion') return VETA.sesionCaducada();
            const frase = A.fraseError(e, 'guardar');
            if (e && e.codigo === 'no_existe') return cn.quita(id, frase);
            if (e && e.codigo === 'conflicto') { // alguien cambió la tarjeta: se relee, se le dice y se le enseña lo guardado; su texto sigue en la caja y no se pisa nada sin otro toque suyo
              st.cambiado = e.motivo === 'borrador_cambiado'; ponAviso(st, frase); cn.carga(id); return;
            }
            ponAviso(st, frase);
          });
        }
      }
    });
  }
})();
