/* Veta demo · núcleo · veta.js
   El espacio de nombres VETA y utilidades pequeñas que usa todo el mundo.
   Guiones clásicos, sin módulos: cada archivo rellena window.VETA. */
(function () {
  'use strict';
  const VETA = window.VETA = window.VETA || {};
  VETA.datos = VETA.datos || {};

  VETA.$ = (q, r) => (r || document).querySelector(q);
  VETA.$$ = (q, r) => Array.from((r || document).querySelectorAll(q));

  // escapa texto para meterlo en HTML (lo que escribe la persona en un campo)
  VETA.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

  // hora de la demo: el reloj arranca a las 9:41 del lunes 23 al abrir la app y corre con el tiempo real
  // (como mucho 20 minutos, lo que dura el guion). Así cuadra con los datos se enseñe a la hora que se enseñe.
  // Con desfase en minutos (“Leído hasta las…” es la hora menos 3).
  const INICIO = 9 * 60 + 41, T0 = Date.now();
  VETA.ahora = (desfaseMin) => {
    const corre = Math.min(20, Math.floor((Date.now() - T0) / 60000));
    const m = INICIO + corre + (desfaseMin || 0);
    return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  };
  // the same time with its full date (“2026-11-23T09:41”): stored by a reassignment (row 11); never painted
  VETA.ahoraISO = () => { const [h, mi] = VETA.ahora().split(':'); return ((VETA.datos.fecha || {}).hoyISO || '') + 'T' + h.padStart(2, '0') + ':' + mi; };

  // ---- fechas y horas: un solo formato en toda la app (ronda 8, 6.3). Tres formas cerradas; nadie escribe una fecha a mano ----
  //   VETA.fecha.corta('2026-11-25')        → “Mié 25”   la cola de una fila y cualquier sitio estrecho. Hoy, ayer y mañana → “Hoy”, “Ayer”, “Mañana”;
  //                                            a más de seis días → “3 dic”. Con hora: “Mié 25, 10:00” · “Hoy, 9:41”
  //   VETA.fecha.larga('2026-11-25T10:00')  → “Miércoles 25 de noviembre, 10:00”   cabeceras y documentos
  //   VETA.fecha.hora('2026-11-25T9:05') · VETA.fecha.hora('09:05') → “9:05”   24 horas, sin cero delante y sin “h”
  // Dentro de una frase, en minúscula: {frase: true} → “mié 25”, “hoy”, “miércoles 25 de noviembre”. {dia: true} en corta no dice “Hoy”: “Lun 23”.
  // Aceptan 'AAAA-MM-DD', 'AAAA-MM-DDTHH:MM' o un Date. “Hoy” es el de la demo (datos.fecha.hoyISO).
  const DIAS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], DIA3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MESES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MES3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const parte = x => {
    if (x instanceof Date) return {d: new Date(x.getFullYear(), x.getMonth(), x.getDate()), h: x.getHours() + ':' + String(x.getMinutes()).padStart(2, '0')};
    const m = /^(\d{4})-(\d\d?)-(\d\d?)(?:[T ](\d\d?):(\d\d))?/.exec(String(x || '')); if (!m) return null;
    return {d: new Date(+m[1], m[2] - 1, +m[3]), h: m[4] != null ? +m[4] + ':' + m[5] : null};
  };
  const mayus = (t, o) => (o && o.frase ? t : t.replace(/^./, c => c.toUpperCase()));
  const hoyD = () => (parte((VETA.datos.fecha || {}).hoyISO) || {d: new Date()}).d;
  VETA.fecha = {
    hora: x => { const m = /(\d\d?):(\d\d)\s*$/.exec(String(x || '')); if (m) return +m[1] + ':' + m[2]; const p = parte(x); return p && p.h ? p.h : ''; },
    corta: (x, o) => {
      const p = parte(x); if (!p) return String(x || '');
      const n = Math.round((p.d - hoyD()) / 864e5);
      const dia = !(o && o.dia) && n >= -1 && n <= 1 ? ['yesterday', 'today', 'tomorrow'][n + 1] : Math.abs(n) <= 6 ? DIA3[p.d.getDay()] + ' ' + p.d.getDate() : p.d.getDate() + ' ' + MES3[p.d.getMonth()];
      return mayus(dia, o) + (p.h ? ', ' + p.h : '');
    },
    larga: (x, o) => {
      const p = parte(x); if (!p) return String(x || '');
      return mayus(DIAS[p.d.getDay()], o) + ' ' + p.d.getDate() + ' ' + MESES[p.d.getMonth()] + (p.d.getFullYear() !== hoyD().getFullYear() ? ' ' + p.d.getFullYear() : '') + (p.h ? ', ' + p.h : '');
    }
  };

  // privacidad de dirección: un cliente es “ajeno” si quien mira es dirección y lo lleva otra persona.
  // De un cliente ajeno no se enseña nunca el texto de su chat (ni citas ni burbujas): solo quién lo lleva y los hitos.
  // (tanda E, E6) el valor de una clave PROPIA de un objeto de datos; un nombre de Object.prototype no es un id de nadie
  VETA.de = (o, k) => (o && k != null && Object.hasOwn(o, k) ? o[k] : undefined);   // (tanda F, F6-2) la única guarda de ids de ruta: propiedad propia, nunca la heredada de Object.prototype
  // (tanda E, E6) quién lleva AHORA un cliente (lo reasignado en vivo incluido: VETA.llevaAhora, en rutas.js); antes de cargarse rutas.js, el dato
  const llevaDe = id => {
    const c = VETA.de(VETA.datos.clientes, id); if (!c) return null;
    if (VETA.llevaAhora) return VETA.llevaAhora(id);
    const asig = !c.lleva && VETA.dir && VETA.dir.asignado ? VETA.dir.asignado(id) : null;
    return c.lleva || (asig && asig.a) || null;
  };
  VETA.ajeno = id => {
    const yo = VETA.yo && VETA.yo(); if (!yo || yo.papel !== 'direccion') return false;
    // un contacto sin dueño que dirección asigna a otra persona pasa a ser de esa persona; un cliente traspasado en vivo, de quien lo recibe
    const lleva = llevaDe(id);
    return !!(lleva && lleva !== yo.id);
  };
  // ¿puede quien mira leer el literal (cita, burbuja) de este contacto? Una sola puerta para todo lo que pinta texto de un contacto.
  // Agente: sí. Dirección: solo si el contacto es SUYO; el que no tiene dueño o lo lleva otra persona enseña el estado, nunca el texto.
  VETA.verLiteral = id => {
    const yo = VETA.yo && VETA.yo(); if (!yo || yo.papel !== 'direccion') return true;
    return VETA.esSuyo(id);
  };
  VETA.esSuyo = id => {
    const yo = VETA.yo && VETA.yo(); if (!yo) return false;
    const lleva = llevaDe(id); return !!lleva && lleva === yo.id;
  };
  VETA.sinLiteral = id => !VETA.verLiteral(id);
  VETA.recibido = () => { const y = VETA.yo && VETA.yo(); return !!y && y.papel !== 'direccion' && !!VETA.modelo && !VETA.modelo.mios(); };   // (batch L, L2) an agent who is not the owner of the data: what the owner lived before a transfer is not told to her in the second person
  // (tanda M, M1) un mensaje preparado se firma con el nombre de quien lo va a enviar: «soy Laura» → «soy Marc» para quien recibe un cliente de laura; laura y dirección, igual
  VETA.firma = t => {
    if (typeof t !== 'string' || !VETA.recibido()) return t;
    t = VETA.terceros(t);   // (tanda N, F2) y sin nombrar a un cliente de otra cartera («Toni Ribas volverá…» en el informe de Pere)
    const P = VETA.datos.personas || {}, de = (P[VETA.datos.datosDe] || {}).corto, yo = (VETA.yo() || {}).corto;
    return de && yo && de !== yo ? t.replace(new RegExp('(^|[^\\p{L}])(soy|Soy|it\'s|It\'s) ' + de + '(?![\\p{L}])', 'gu'), '$1$2 ' + yo) : t;
  };
  // (tanda M, M3) lo que el dato marca como escrito por quien usa la app (tu: true, el tipo «You») es de la agente que llevaba al cliente en el dato:
  // si quien mira es otra agente (lo recibió en un traspaso), se le dice «The previous agent», sin nombrarla; lo que escribe ella después sí es «You». Dirección, igual
  VETA.ANTERIOR = 'The previous agent';
  VETA.deAntes = cliente => { const y = VETA.yo && VETA.yo(), c = cliente ? VETA.de(VETA.datos.clientes, cliente) : null; return !!y && y.papel !== 'direccion' && !!c && !!c.lleva && c.lleva !== y.id; };
  VETA.autorTu = (cliente, por) => { const y = VETA.yo && VETA.yo(); if (por) return y && y.papel !== 'direccion' && por !== y.id ? VETA.ANTERIOR : 'You'; return VETA.deAntes(cliente) ? VETA.ANTERIOR : 'You'; };   // (tanda M, M4) «por»: quién lo envió, si se guardó
  // (tanda N, F2) el nombre entero de un cliente que quien mira no lleva (la agente que recibe por traspaso a Pere lee las notas de visita de su piso,
  // no quién las dejó): «Un comprador» («Unos compradores» si el dato marca `varios`). Dirección y quien lo lleva, el nombre. Nunca dentro de una cita
  VETA.UN_COMPRADOR = ['A buyer', 'Some buyers'];
  let enTerceros = false;   // llevaAhora lee el modelo, que firma sus borradores: sin volver a entrar
  VETA.terceros = t => { const y = VETA.yo && VETA.yo(); if (enTerceros || typeof t !== 'string' || !y || y.papel === 'direccion' || !VETA.llevaAhora) return t;
    enTerceros = true; try { Object.values(VETA.datos.clientes || {}).forEach(c => { const ns = c && c.nombre ? [c.nombre].concat(c.alias || []).filter(n => t.includes(n)) : [];
      if (ns.length && VETA.llevaAhora(c.id) !== y.id) ns.forEach(n => { t = t.split(n).join(VETA.UN_COMPRADOR[c.varios ? 1 : 0]); }); }); } finally { enTerceros = false; } return t; };   // `alias`: otra grafía del nombre en el dato
  // (tanda N, F4) lo mismo para un piso: a quien recibió un cliente y no lleva al dueño del piso, el piso sin calle, precio, fotos ni enlace
  // («An office listing · 3 habitaciones · terraza»: solo dos rasgos que no lo identifican). Laura, dirección y quien lleva al dueño, el piso entero
  VETA.UN_PISO = 'An office listing';
  VETA.pisoDe = p => { if (!p || !p.de || !VETA.recibido() || !VETA.llevaAhora || VETA.llevaAhora(p.de) === VETA.yo().id) return p;
    return {id: p.id, oculto: true, nombre: VETA.UN_PISO, corto: VETA.UN_PISO, zona: '', datos: String(p.datos || '').split(' · ').slice(0, 2).join(' · '), fotos: []}; };
  // (tanda N, clase) lo mismo en un texto libre («Viewing today at 9:00 at Verdi 42»): la calle del piso de un dueño que no lleva pasa a «an office listing»
  const PISO_EN = [[v => '(?:the )?' + v + ' flat', 'the office listing'], [v => 'on ' + v + ' street', 'in the office listings'], [v => '(?:c/ )?' + v + '(?: \\d+(?:, \\d\\.º \\d\\.ª)?)?(?:, [\\p{L}]+)?', 'an office listing']];
  VETA.sinPisos = t => { if (typeof t !== 'string' || !VETA.recibido || !VETA.recibido() || !VETA.pisoDe) return t;
    Object.values(VETA.datos.pisos || {}).forEach(p => { if (!p || VETA.pisoDe(p) === p) return; const via = String(p.nombre).split(/[ ,]/)[0];
      PISO_EN.forEach(([re, por]) => { t = t.replace(new RegExp('(?<![\\p{L}])' + re(via) + '(?![\\p{L}])', 'gu'), por); }); if (p.precio) t = t.split(VETA.euros(p.precio)).join(''); }); return t; };
  // la última pasada de lo pintado (pantalla, hoja, título) para una agente que recibió clientes: nombres (terceros) y pisos (sinPisos), fuera de las citas literales
  const CITAS = '.cita,.burbuja,.cn-cita,.v-es-cita,.v-es-chat,.cita-t,blockquote,q';
  // (fl8, H-2) la cita literal del cliente se marca por elemento (CITAS), no por las comillas: un ejemplo que escribe la app entre «» no es una cita
  // (fl9, F-1) lo fijo del día de quien trae los datos (su parte, su semana) a otra agente: solo las líneas de clientes que lleva AHORA.
  // Cada línea declara de quién habla (`de`: ids; `general`: de nadie); sin declarar o con uno que no lleva, se quita; un bloque que se queda vacío, también
  VETA.loSuyo = bloques => { if (!Array.isArray(bloques) || !VETA.recibido || !VETA.recibido()) return bloques;
    const yo = VETA.yo().id, suya = x => !!x && (x.general === true || (Array.isArray(x.de) && x.de.length > 0 && x.de.every(id => VETA.llevaAhora(id) === yo)));
    return bloques.map(b => { if (!b || (!b.semana && !b.lista)) return suya(b) ? b : null;
      const semana = (b.semana || []).filter(suya), lista = (b.lista || []).filter((_, k) => suya((b.listaDe || [])[k]));
      return semana.length || lista.length ? Object.assign({}, b, {semana, lista}) : null; }).filter(Boolean); };
  VETA.parte = id => { const p = VETA.de(VETA.datos.partes, id); return p ? Object.assign({}, p, {bloques: VETA.loSuyo(p.bloques || [])}) : null; };   // el único lector de VETA.datos.partes
  VETA.limpiaTexto = t => (typeof t === 'string' ? VETA.sinPisos(VETA.terceros(t)) : t);
  VETA.limpiaRecibido = el => { if (!el || !VETA.recibido || !VETA.recibido()) return;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (n.parentElement && n.parentElement.closest(CITAS)) continue; const t = VETA.limpiaTexto(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
    el.querySelectorAll('[title],[aria-label],[alt],[placeholder]').forEach(x => ['title', 'aria-label', 'alt', 'placeholder'].forEach(a => { const v = x.getAttribute(a); if (v && VETA.limpiaTexto(v) !== v) x.setAttribute(a, VETA.limpiaTexto(v)); })); };
  // lo mismo para quien PUEDE no saber de quién es el chat (duenoDe da null): para dirección, sin dueño conocido se cierra por defecto; la agente lee siempre
  VETA.literalCerrado = dueno => (dueno ? VETA.sinLiteral(dueno) : !!(VETA.yo && VETA.yo() && VETA.yo().papel === 'direccion'));
  // el cliente dueño de un chat (“pere-voz” → pere) o de una cosa de la cola (“c-marta” → marta)
  VETA.duenoDe = ({chat, de} = {}) => {
    const cl = VETA.datos.clientes || {};
    if (chat) { const c = Object.values(cl).find(x => x && (x.chat === chat || (x.chats || []).includes(chat))) || VETA.de(cl, chat); return c ? c.id : null; }   // (row 15) by exact id against the client's list of chats (`chats`; `chat` counts as a list of one), or its own id; no prefix
    if (de) {
      if (VETA.de(cl, de)) return de;
      const k = VETA.modelo && VETA.modelo.cosa && VETA.modelo.cosa(de); if (k && k.cliente) return k.cliente;
      const id = String(de).replace(/^[a-z]+-/, ''); return VETA.de(cl, id) ? id : null;
    }
    return null;
  };
  // “Está en el chat de Laura con Jordi”: la frase que sustituye a una cita ajena
  VETA.chatAjenoTexto = id => {
    const c = VETA.de(VETA.datos.clientes, id) || {}, p = VETA.de(VETA.datos.personas, llevaDe(id));
    if (!p) return 'Nobody looks after them yet. Management does not read what contacts write: it only sees the status.';
    return `It is in ${p.corto || 'another person'}'s chat with ${c.corto || c.nombre || 'their client'}. Management does not read each person's chats.`;
  };

  // cifras con punto de miles a la española (1.196), también en números de 4 cifras
  VETA.num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  VETA.euros = n => '€' + VETA.num(n);
  VETA.horas = min => { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return h ? (h + ' h' + (m ? ' ' + m + ' min' : '')) : (m + ' min'); };

  VETA.param = k => { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } };
  VETA.tieneParam = k => { try { return new URLSearchParams(location.search).has(k); } catch (e) { return false; } };

  VETA.reducido = () => document.documentElement.dataset.mov === 'reducido';
  VETA.ordenador = () => !!(window.matchMedia && matchMedia('(min-width: 900px)').matches);

  // iniciales de un nombre: “Montse Ribas” → “MR”
  VETA.iniciales = nombre => String(nombre || '?').replace(/\s+family$/, '').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
})();
