/* Veta demo · núcleo · adaptador.js
   De lo que sirve GET hoy (once claves por tarjeta, PIDE §5 ter) a lo que pinta la pantalla. Lo que el servidor no da NO se pinta:
   ni piso, ni chapa, ni cara, ni «encaja». Una clave desconocida se ignora; una cita a medias es null (frontera 9: texto + fecha + mensaje + chat o nada).
   Con cita null no hay cita, ni fecha, ni se afirma el motivo. Ningún identificador sale a la vista (id, mensaje y chat son solo para el código). */
(function () {
  'use strict';
  const VETA = window.VETA = window.VETA || {};
  const MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const texto = v => typeof v === 'string' && v.trim() !== '';
  // «2026-11-02T11:01:00+01:00» → «2 nov, 11:01», tomado de la cadena tal como viene (hora de Madrid del servidor), sin convertir a la zona del aparato
  function fechaCita(iso) {
    const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(typeof iso === 'string' ? iso : '');
    if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31 || +m[4] > 23 || +m[5] > 59) return null;
    return +m[3] + ' ' + MES3[+m[2] - 1] + ', ' + m[4] + ':' + m[5];
  }
  function cita(c) {
    if (!c || typeof c !== 'object' || !texto(c.texto) || !texto(c.mensaje) || !texto(c.chat)) return null;
    const f = fechaCita(c.fecha);
    return f ? {texto: c.texto, cuando: f} : null;
  }
  function tarjeta(t) {
    if (!t || typeof t !== 'object' || !texto(t.id)) return null;
    const c = cita(t.cita);
    return {id: t.id, orden: typeof t.orden === 'number' ? t.orden : Infinity, nombre: typeof t.nombre === 'string' ? t.nombre : '',
      motivo: c && texto(t.motivo) ? t.motivo : null, cita: c};
  }
  // {tarjetas, hayMas} o null si la respuesta no tiene la forma del contrato
  function lista(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.tarjetas)) return null;
    const l = d.tarjetas.map(tarjeta).filter(Boolean).map((t, i) => Object.assign(t, {_i: i}));
    l.sort((a, b) => (a.orden === b.orden ? a._i - b._i : a.orden - b.orden));
    return {tarjetas: l, hayMas: d.hay_mas === true};
  }
  // la frase de arriba: n solo como total si no hay más (hay_mas); vacío no dice «0 cosas»
  function frase(n, hayMas) {
    if (hayMas) return 'Hoy te tocan más de 50 cosas.';
    return n === 0 ? 'No tienes nada pendiente ahora.' : n === 1 ? 'Hoy te toca 1 cosa.' : `Hoy te tocan ${n} cosas.`;
  }
  VETA.adaptador = {lista, tarjeta, cita, fechaCita, frase};
})();
