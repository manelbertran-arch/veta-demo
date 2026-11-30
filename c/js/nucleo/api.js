/* Veta demo · núcleo · api.js
   Capa de red hacia el API v1 (contrato: PIDE.md §5 ter). Sin pantalla: nadie la usa todavía.
   - La base sale de window.VETA_API_BASE (cadena). Sin ella, modo maqueta: ninguna función hace
     peticiones y todas rechazan con {codigo:'sin_api'}.
   - Sesión por Authorization: Bearer. El token vive en memoria y en sessionStorage (clave propia);
     nunca en la URL ni en localStorage. Todo acceso al almacenamiento va en try/catch.
   - Un único sitio (pide) traduce cada respuesta: éxito → datos; error → rechaza con
     {estado, codigo, motivo, campos}. Nunca lanza una excepción cruda ni escribe nada en consola. */
(function () {
  'use strict';
  const VETA = window.VETA = window.VETA || {};
  const CLAVE = 'veta_api_v1', TOPE_MS = 15000;
  // los ocho codigo cerrados del backend (PIDE §6); cualquier otro se trata como fallo
  const CODIGOS = ['sin_sesion', 'segundo_paso', 'sin_permiso', 'no_existe', 'datos_mal', 'conflicto', 'demasiadas', 'fallo'];
  let token = null, leido = false;

  const base = () => { const b = window.VETA_API_BASE; return typeof b === 'string' && b.trim() ? b.trim().replace(/\/+$/, '') : ''; };
  const activa = () => base() !== '';
  const guardado = {
    leer() { try { return window.sessionStorage.getItem(CLAVE); } catch (e) { return null; } },
    poner(t) { try { window.sessionStorage.setItem(CLAVE, t); } catch (e) { /* sigue en memoria */ } },
    quitar() { try { window.sessionStorage.removeItem(CLAVE); } catch (e) { /* nada que borrar */ } }
  };
  function elToken() { if (!leido) { leido = true; token = guardado.leer() || null; } return token; }
  function fijaToken(t) { leido = true; token = t || null; if (t) guardado.poner(t); else guardado.quitar(); }

  const fallo = (estado, codigo, motivo, campos) => ({estado: estado || 0, codigo, motivo: motivo || null, campos: Array.isArray(campos) ? campos : null});
  const sinApi = () => Promise.reject(fallo(0, 'sin_api'));
  const enc = s => encodeURIComponent(String(s));

  // Una petición, normalizada. ruta es relativa a /api/v1/ (sin barra inicial ni final).
  function pide(metodo, ruta, cuerpo) {
    if (!activa()) return sinApi();
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const reloj = setTimeout(() => { if (ctl) ctl.abort(); }, TOPE_MS);
    const cab = {};
    const t = elToken();
    if (t) cab.Authorization = 'Bearer ' + t;
    const op = {method: metodo, headers: cab, cache: 'no-store', credentials: 'omit'};
    if (cuerpo !== undefined) { cab['Content-Type'] = 'application/json'; op.body = JSON.stringify(cuerpo); }
    if (ctl) op.signal = ctl.signal;
    let envio;
    try { envio = fetch(base() + '/api/v1/' + ruta, op); } catch (e) { clearTimeout(reloj); return Promise.reject(fallo(0, 'sin_red')); }
    return envio.then(
      res => res.text().then(texto => {
        clearTimeout(reloj);
        let j; try { j = texto ? JSON.parse(texto) : null; } catch (e) { return Promise.reject(fallo(res.status, 'fallo')); }
        if (res.ok && res.status === 200 && j !== null && typeof j === 'object') return j;
        const err = j && j.error;
        if (!err || typeof err !== 'object' || res.ok) return Promise.reject(fallo(res.status, 'fallo')); // estado inesperado
        if (res.status === 401) fijaToken(null);
        const codigo = CODIGOS.indexOf(err.codigo) >= 0 ? err.codigo : 'fallo';
        return Promise.reject(fallo(res.status, codigo, typeof err.motivo === 'string' ? err.motivo : null, err.campos));
      }, () => { clearTimeout(reloj); return Promise.reject(fallo(0, 'sin_red')); }),
      () => { clearTimeout(reloj); return Promise.reject(fallo(0, 'sin_red')); }
    );
  }

  const api = VETA.api = {
    activa, pide,
    haySesion: () => activa() && !!elToken(),
    // sesión
    entrar(correo, contrasena, codigo2fa) {
      const c = {correo, contrasena};
      if (codigo2fa !== undefined && codigo2fa !== null && codigo2fa !== '') c.codigo_2fa = codigo2fa;
      return pide('POST', 'sesion', c).then(d => {
        if (!d || typeof d.token !== 'string' || !d.token) return Promise.reject(fallo(200, 'fallo'));
        fijaToken(d.token); return d;
      });
    },
    yo: () => pide('GET', 'yo'),
    salir() { // el token se borra aunque la petición falle
      const p = pide('POST', 'sesion/salir');
      const borra = () => fijaToken(null);
      return p.then(d => { borra(); return d; }, e => { borra(); return Promise.reject(e); });
    },
    // Hoy
    hoy: () => pide('GET', 'hoy'),
    tarjeta: id => pide('GET', 'hoy/' + enc(id)),
    guardarBorrador: (id, texto, sello) => pide('POST', 'hoy/' + enc(id) + '/borrador', {texto, sello}),
    estado: (id, estado) => pide('POST', 'hoy/' + enc(id) + '/estado', {estado}),
    resultado: (id, resultado) => pide('POST', 'hoy/' + enc(id) + '/resultado', {resultado}),
    waLink: (id, sello) => pide('POST', 'hoy/' + enc(id) + '/wa-link', {sello}),
    enviado: id => pide('POST', 'hoy/' + enc(id) + '/enviado'), // sin cuerpo (PIDE §5 ter)
    aprender: (id, alcance) => pide('POST', 'hoy/' + enc(id) + '/aprender', {alcance}),
    leido: () => pide('GET', 'leido'),
    vetaHoy: () => pide('GET', 'veta-hoy'),
    // Formulario POST con el único campo `vale` hacia API_BASE + abrir: es una navegación, nunca fetch.
    // Sin Bearer ni cookie (la sesión va dentro del vale). Devuelve false si no pudo enviarlo.
    abrirWa(abrir, vale) {
      if (!activa() || typeof abrir !== 'string' || abrir.charAt(0) !== '/' || typeof vale !== 'string' || !vale) return false;
      try {
        const f = document.createElement('form'), i = document.createElement('input');
        f.method = 'POST'; f.action = base() + abrir; f.hidden = true;
        i.type = 'hidden'; i.name = 'vale'; i.value = vale;
        f.appendChild(i); document.body.appendChild(f); f.submit();
        return true;
      } catch (e) { return false; }
    }
  };
  api.CODIGOS = CODIGOS.slice();
})();
