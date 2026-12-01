/* Veta demo · revisión de Gintare (1-dic) · js/pantallas/reserva.js · carril A
   A25 #/reserva/:cliente (enlace para reservar, lo ve la agente) y A26 #/reservar/:cliente (lo que ve quien abre el enlace).
   El carril 0 solo deja el fichero enlazado desde index.html; lo escribe su carril A (PLAN.md de revision_gintare, §4) y borra lo de abajo.
   Provisional del carril 0: registra las dos rutas con un cuerpo vacío para que existan (rutas.js solo resuelve las pantallas registradas)
   y la prueba p0 pueda comprobar que la agente las abre y dirección no. */
(function () {
  'use strict';
  VETA.pantalla('A25', {titulo: 'Enlace para reservar', pinta: () => ''});
  VETA.pantalla('A26', {titulo: 'Elige una hora', pinta: () => ''});
})();
