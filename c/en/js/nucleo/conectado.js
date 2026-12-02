/* Veta demo · núcleo · conectado.js
   El modo «con servidor»: solo si VETA.api está activa (window.VETA_API_BASE válido). Sin base, nada de esto actúa y la
   maqueta se comporta como siempre. Con base, la app enseña SOLO lo que sirve el servidor (Entrar, Hoy y Cuenta) y nada de la maqueta. */
(function () {
  'use strict';
  const VETA = window.VETA = window.VETA || {};
  VETA.conectado = () => !!(VETA.api && VETA.api.activa());
  if (VETA.conectado()) document.documentElement.setAttribute('data-conectado', 'si'); // oculta la barra y el menú (css/conectado.css)
  // ¿hay sesión? Conectado: la del servidor (el token). Maqueta: la bandera de siempre.
  VETA.dentro = () => (VETA.conectado() ? VETA.api.haySesion() : !!VETA.est.lee('dentro', false));
  // la pantalla a la que se vuelve sin sesión: con servidor, Entrar (la portada es de la maqueta)
  VETA.rutaSinSesion = () => (VETA.conectado() ? 'entrar' : 'portada');
  // la fecha de hoy, del reloj del aparato en Europe/Madrid (PIDE fila 1; no es dato del servidor): “Tuesday 1 December”
  VETA.hoyLargo = () => {
    try {
      const o = {}; new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long'}).formatToParts(new Date()).forEach(x => { o[x.type] = x.value; });
      return o.weekday + ' ' + o.day + ' ' + o.month;
    } catch (e) { return ''; }
  };
})();
