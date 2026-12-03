/* Veta demo · núcleo · estado.js
   Estado de la demo en memoria y en sessionStorage (clave veta_demo_v1): sobrevive a recargar,
   se borra con ?nuevo y al cerrar la pestaña. Preferencias (tema, guía) en localStorage.
   Todo acceso al almacenamiento va en try/catch: si falla, la app sigue en memoria.
   (tanda L, L4) El estado vivo es PERSONAL por defecto: se guarda bajo la cuenta que lo escribe (datos['@' + perfil]) y solo
   esa cuenta lo lee; otra cuenta en la misma pestaña no lo ve, y al volver la primera lo recupera. Solo es común lo de COMUN. */
(function () {
  'use strict';
  const CLAVE = 'veta_demo_en_v1', CLAVE_PREF = 'veta_pref_v1';
  const copia = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  // lo común de la pestaña, cada clave con su motivo. Ante la duda, personal: una clave que no está aquí es de quien la escribe
  const COMUN = new Set([
    'perfil', 'dentro', 'portadaVista',   // la pestaña: quién mira (es una sola), si hay sesión abierta y si ya vio la portada antes de entrar
    'pila', 'serie', 'mov',               // la pestaña: su camino (al cambiar de cuenta, cambiaPerfil va a Inicio y lo rehace), el historial y el ?mov=
    'cosas',   // tarjetas y decisiones: lo que decide dirección (Carmen, la cartera de Teresa, la regla de la oficina) llega a las agentes,
               // dirección ve que la agente contestó (nunca el texto) y lo pendiente pasa con el cliente en un traspaso. Las reglas NO: modelo.js
               // las guarda en «reglas», personal
    'seq',     // el contador del orden de «cosas» (sin texto)
    'd.asignados', 'd.opLleva', 'd.carteraA',   // dirección asigna un contacto, cambia quién lleva una operación (ponLleva), pasa la cartera de Teresa
    'd.cosasPasadas',   // lo pendiente que pasa de la saliente a la entrante en un traspaso
    'd.preguntasOp'     // lo que dirección pregunta a quien lleva una operación: le llega a su Inicio («Montse te pregunta»)
  ]);
  let datos = {};
  try { if (VETA.tieneParam('nuevo')) sessionStorage.removeItem(CLAVE); } catch (e) {}
  try { datos = JSON.parse(sessionStorage.getItem(CLAVE) || '{}') || {}; } catch (e) { datos = {}; }
  // un estado de la versión anterior (todo junto, sin dueño): se queda lo de la pestaña y lo demás se pierde (no se sabe de quién era)
  if (datos._v !== 2) datos = ['perfil', 'dentro', 'portadaVista', 'pila', 'serie', 'mov'].reduce((t, k) => { if (k in datos) t[k] = datos[k]; return t; }, {_v: 2});
  const guarda = () => { try { sessionStorage.setItem(CLAVE, JSON.stringify(datos)); } catch (e) {} };
  const caja = (k, quien) => (COMUN.has(k) ? datos : datos['@' + (quien || datos.perfil || 'laura')] || {});
  const tiene = (c, k) => Object.prototype.hasOwnProperty.call(c, k);
  const oyentes = [];

  VETA.est = {
    lee(k, porDefecto) { const c = caja(k); return tiene(c, k) ? copia(c[k]) : porDefecto; },
    pon(k, v) {
      const antes = datos.perfil, c = COMUN.has(k) ? datos : (datos['@' + (datos.perfil || 'laura')] = caja(k)); c[k] = copia(v); guarda();
      if (k === 'perfil' && v !== antes) oyentes.forEach(f => { try { f(); } catch (e) { setTimeout(() => { throw e; }); } });
    },
    quita(k) { delete caja(k)[k]; guarda(); },
    borraTodo() { datos = {_v: 2}; guarda(); },
    // lo personal de OTRA cuenta: solo para lo que una agente manda a dirección (c.aOficina, la regla que propone a la oficina)
    deCuenta(quien, k) { const c = caja(k, quien); return tiene(c, k) ? copia(c[k]) : undefined; },
    // el único aviso de cambio de cuenta: lo que una pantalla tiene a medias en memoria (tecleado, dictado) se vacía aquí
    alCambiarCuenta(f) { oyentes.push(f); },
    // (tanda K, K1) lo dictado en esta pestaña es de quien lo dictó (campo quien): otra cuenta en la misma pestaña no lo ve
    mio(k) { const u = this.lee(k, null); return u && VETA.yo && u.quien === VETA.yo().id ? u : null; }
  };

  let pref = {};
  try { pref = JSON.parse(localStorage.getItem(CLAVE_PREF) || '{}') || {}; } catch (e) { pref = {}; }
  VETA.pref = {
    lee(k, porDefecto) { return Object.prototype.hasOwnProperty.call(pref, k) ? pref[k] : porDefecto; },
    pon(k, v) { pref[k] = v; try { localStorage.setItem(CLAVE_PREF, JSON.stringify(pref)); } catch (e) {} }
  };
})();
