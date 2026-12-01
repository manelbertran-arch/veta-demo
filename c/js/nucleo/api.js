/* Veta demo · núcleo · api.js
   Capa de red hacia el API v1 (contrato: PIDE.md §5 ter). Sin pantalla: nadie la usa todavía.
   - La base sale de window.VETA_API_BASE: un ORIGEN completo, absoluto y http(s), p. ej. 'https://api.ejemplo.com'
     (sin ruta; una barra final se ignora). Sin ella, o con cualquier otra cosa ('/', '/api', 'api.x.com', otro
     esquema), modo maqueta: ninguna función hace peticiones y todas rechazan con {codigo:'sin_api'}.
   - Sesión por Authorization: Bearer. El token vive en memoria y en sessionStorage (clave propia);
     nunca en la URL ni en localStorage. Todo acceso al almacenamiento va en try/catch.
   - Un 401 (con el cuerpo que sea) borra el token, pero solo si sigue siendo el que usó esa petición: la
     respuesta tardía de una sesión vieja no puede tumbar la nueva. Un 401 sin `error` válido sale como sin_sesion.
   - Un único sitio (pide) traduce cada respuesta: éxito → datos; error → rechaza con
     {estado, codigo, motivo, campos}. Nunca lanza una excepción cruda ni escribe nada en consola.
   - El hilo (chat y mensajes) no se guarda en ninguna caché: cada llamada es una petición. Su 200 solo se entrega si la respuesta trae
     `Cache-Control: no-store` (se COMPRUEBA, no se manda), no trae un `Veta-API` distinto de «1» y casa con la lista cerrada de claves
     y de valores (VETA.adaptador); si no, rechaza con {estado: 200, codigo: 'fallo'}: ni hueco ni dato a medias. Un error se traduce como siempre.
     `Veta-API` NO se exige: entre orígenes el navegador solo deja leer las cabeceras de la lista segura de CORS más las de
     `Access-Control-Expose-Headers`, y el servidor real no expone `Veta-API` (`get` da null aunque la mande). Ausente = «no se puede
     leer»; una versión que sí se lee y no es «1» se rechaza. `Cache-Control` sí se ve (lista segura). */
(function () {
  'use strict';
  const VETA = window.VETA = window.VETA || {};
  const CLAVE = 'veta_api_v1', TOPE_MS = 15000;
  // los ocho codigo cerrados del backend (PIDE §6); cualquier otro se trata como fallo
  const CODIGOS = ['sin_sesion', 'segundo_paso', 'sin_permiso', 'no_existe', 'datos_mal', 'conflicto', 'demasiadas', 'fallo'];
  let token = null, leido = false;

  const base = () => { // solo una URL absoluta http(s); lo demás es modo maqueta
    const b = window.VETA_API_BASE;
    if (typeof b !== 'string') return '';
    try { // origen y nada más: con ruta, consulta o fragmento es modo maqueta (abrirWa solo usa el origen)
      const u = new URL(b.trim());
      return /^https?:$/.test(u.protocol) && u.pathname === '/' && !u.search && !u.hash && !u.username && !u.password ? u.origin : '';
    } catch (e) { return ''; }
  };
  const activa = () => base() !== '';
  const guardado = {
    leer() { try { return window.sessionStorage.getItem(CLAVE); } catch (e) { return null; } },
    poner(t) { try { window.sessionStorage.setItem(CLAVE, t); } catch (e) { /* sigue en memoria */ } },
    quitar() { try { window.sessionStorage.removeItem(CLAVE); } catch (e) { /* nada que borrar */ } }
  };
  function elToken() { if (!leido) { leido = true; token = guardado.leer() || null; } return token; }
  function fijaToken(t) { leido = true; token = t || null; if (t) guardado.poner(t); else guardado.quitar(); }
  function soltar(usado) { if (elToken() === usado) fijaToken(null); } // borra solo si nadie lo ha cambiado desde que salió la petición

  const fallo = (estado, codigo, motivo, campos) => ({estado: estado || 0, codigo, motivo: motivo || null, campos: Array.isArray(campos) ? campos : null});
  const sinApi = () => Promise.reject(fallo(0, 'sin_api'));
  const enc = s => encodeURIComponent(String(s));

  const conSello = res => { // `Cache-Control` trae la directiva no-store y `Veta-API`, si se puede leer (null = no legible entre orígenes), es exactamente «1»
    const v = res.headers.get('veta-api'), c = res.headers.get('cache-control');
    return (v === null || v === '1') && typeof c === 'string' && c.split(',').some(x => x.trim().toLowerCase() === 'no-store');
  };
  // Una petición, normalizada. ruta es relativa a /api/v1/ (sin barra inicial ni final).
  function pide(metodo, ruta, cuerpo, sello) { // sello: exige en el 200 `no-store` y ningún `Veta-API` distinto de «1» (se miran en la respuesta, no se mandan)
    if (!activa()) return sinApi();
    const cab = {}, t = elToken(); // el token con el que sale ESTA petición: solo ese puede ser borrado por su 401
    if (t) cab.Authorization = 'Bearer ' + t;
    const op = {method: metodo, headers: cab, cache: 'no-store', credentials: 'omit'};
    if (cuerpo !== undefined) { // antes del temporizador: un cuerpo no serializable no deja nada vivo
      cab['Content-Type'] = 'application/json';
      try { op.body = JSON.stringify(cuerpo); } catch (e) { return Promise.reject(fallo(0, 'fallo')); }
    }
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const reloj = setTimeout(() => { if (ctl) ctl.abort(); }, TOPE_MS);
    if (ctl) op.signal = ctl.signal;
    let envio;
    try { envio = fetch(base() + '/api/v1/' + ruta, op); } catch (e) { clearTimeout(reloj); return Promise.reject(fallo(0, 'sin_red')); }
    return envio.then(
      res => res.text().then(texto => {
        clearTimeout(reloj);
        if (res.status === 401) soltar(t); // antes de mirar el cuerpo: un 401 siempre cierra la sesión local
        let j; try { j = texto ? JSON.parse(texto) : null; } catch (e) { j = undefined; } // undefined = cuerpo no JSON
        if (res.ok && res.status === 200 && j !== null && typeof j === 'object') return sello && !conSello(res) ? Promise.reject(fallo(200, 'fallo')) : j;
        const err = j && j.error;
        if (!err || typeof err !== 'object' || res.ok) return Promise.reject(fallo(res.status, res.status === 401 ? 'sin_sesion' : 'fallo')); // estado inesperado
        const codigo = CODIGOS.indexOf(err.codigo) >= 0 ? err.codigo : 'fallo';
        return Promise.reject(fallo(res.status, codigo, typeof err.motivo === 'string' ? err.motivo : null, err.campos));
      }, () => { clearTimeout(reloj); return Promise.reject(fallo(0, 'sin_red')); }),
      () => { clearTimeout(reloj); return Promise.reject(fallo(0, 'sin_red')); }
    );
  }

  // lo que no casa con la lista cerrada no llega a quien llama
  function entrega(d, validador, chat, pedido) {
    const A = VETA.adaptador, ok = A && typeof A[validador] === 'function' ? A[validador](d, chat, pedido) : null;
    return ok ? ok : Promise.reject(fallo(200, 'fallo'));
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
    // salir (PIDE §6): borra el token solo con 200 o 401; ante 5xx o sin_red hace UN reintento y, si sigue fallando,
    // rechaza SIN borrar: la pantalla dice su frase y llama a olvidar(). Otros 4xx tampoco borran.
    salir() {
      const usado = elToken(), caido = e => !!e && (e.estado >= 500 || e.codigo === 'sin_red');
      return pide('POST', 'sesion/salir').catch(e => caido(e) ? pide('POST', 'sesion/salir') : Promise.reject(e))
        .then(d => { soltar(usado); return d; }, e => { if (e && (e.estado === 200 || e.estado === 401)) soltar(usado); return Promise.reject(e); });
    },
    olvidar: () => fijaToken(null), // borrado local, sin red (la pantalla lo llama cuando salir() no pudo cerrar en el servidor)
    // Hoy
    hoy: () => pide('GET', 'hoy'),
    tarjeta: id => pide('GET', 'hoy/' + enc(id)),
    guardarBorrador: (id, texto, sello) => pide('POST', 'hoy/' + enc(id) + '/borrador', {texto, sello}),
    estado: (id, estado) => pide('POST', 'hoy/' + enc(id) + '/estado', {estado}),
    resultado: (id, resultado) => pide('POST', 'hoy/' + enc(id) + '/resultado', {resultado}),
    waLink: (id, sello) => pide('POST', 'hoy/' + enc(id) + '/wa-link', {sello}),
    enviado: id => pide('POST', 'hoy/' + enc(id) + '/enviado'), // sin cuerpo (PIDE §5 ter)
    aprender: (id, alcance) => pide('POST', 'hoy/' + enc(id) + '/aprender', {alcance}),
    // Hilo (chats.md y chats_mensajes.md). Sin caché; respuesta validada (ver arriba). `chat` = Cita.chat.
    // o: {limite, antes | despues | alrededor}; se mandan con esos nombres (el servidor da 422 si hay más de un selector).
    chat: id => pide('GET', 'chats/' + enc(id), undefined, true).then(d => entrega(d, 'cabeceraChat', String(id))),
    mensajes(id, o) {
      const p = o && typeof o === 'object' ? o : {}, q = [];
      for (const k of ['limite', 'antes', 'despues', 'alrededor']) if (p[k] !== undefined && p[k] !== null) q.push(k + '=' + enc(p[k]));
      return pide('GET', 'chats/' + enc(id) + '/mensajes' + (q.length ? '?' + q.join('&') : ''), undefined, true).then(d => entrega(d, 'tramoChat', String(id), p));
    },
    leido: () => pide('GET', 'leido'),
    vetaHoy: () => pide('GET', 'veta-hoy'),
    // Formulario POST con el único campo `vale` hacia la ventana `destino`: es una navegación, nunca fetch.
    // La pantalla abre esa ventana con nombre en el mismo toque (PIDE §5 ter, «Cómo se abre»); aquí no se abre.
    // Sin `destino`, o si `abrir` no cae en el origen de la base y en /api/v1/abrir/wa, no envía y devuelve false.
    // Sin Bearer ni cookie (la sesión va dentro del vale).
    abrirWa(abrir, vale, destino) {
      if (!activa() || typeof abrir !== 'string' || typeof vale !== 'string' || !vale || typeof destino !== 'string' || !destino) return false;
      try {
        const b = new URL(base()), u = new URL(abrir, b);
        if (u.origin !== b.origin || u.pathname !== '/api/v1/abrir/wa') return false;
        const f = document.createElement('form'), i = document.createElement('input');
        f.method = 'POST'; f.action = u.origin + u.pathname; f.target = destino; f.hidden = true;
        i.type = 'hidden'; i.name = 'vale'; i.value = vale;
        f.appendChild(i); document.body.appendChild(f); f.submit(); f.remove();
        return true;
      } catch (e) { return false; }
    }
  };
  api.CODIGOS = CODIGOS.slice();
})();
