/* Veta demo · pantallas · entrar.js · paquete C (Veta, cuenta y entrada) · ronda 8, carril E
   - E2 · Entrar · #/entrar (completa, sin cabecera)
   La entrada son dos toques: 1 · la marca y el idioma (E1, portada.js) → 2, aquí: elegir el papel entra (ronda 8, D25d).
   Un acceso = una cuenta, y cada papel tiene su propio acceso. Aquí:
   paso 0 · el lema (“Tú trabajas. Veta aprende. Después lo hace por ti.”) y las dos tarjetas del papel, de una línea
            cada una: “Soy agente” y “Soy de dirección”. Tocar una entra con la cuenta de ejemplo de ese papel (Laura Martí;
            Montse Ribas, que además lleva clientes). Debajo, dos enlaces: “Ver cómo es el primer día” y “Entrar con mi correo”
            (lo que en la versión anterior era el segundo paso: ahora no estorba, pero sigue). Al pie, el aviso de demo, que
            vive solo aquí (E-4). Mismo fondo y luz que la portada (VETA.fondoMarca).
   paso 1 · solo con “Entrar con mi correo”: correo, contraseña y el código de 6 números del móvil (dirección; Laura no lo lleva).
   No hay cambio de perfil dentro de la app: se cambia de persona con Cuenta › “Cerrar sesión”, que vuelve al paso 0.
   Las cuentas y la contraseña son de ejemplo; nada sale del navegador. */
(function () {
  'use strict';
  const UI = VETA.UI, esc = VETA.esc;
  let paso = 0, correo = '', error = false;
  const CU = () => VETA.datos.c.cuentas;
  const quien = c => Object.keys(CU()).find(k => CU()[k] === String(c || '').trim().toLowerCase());
  const PAPELES = [
    {id: 'laura', titulo: 'I\'m an agent'},
    {id: 'montse', titulo: 'I\'m in management'}
  ];
  const aviso = `<p class="port-aviso">Example with made-up data. No message goes out.</p>`;
  const marca = `<div class="port-marca" data-i="0"><img src="assets/veta-symbol-gold.png" alt="" width="30" height="24"><b>VETA</b></div>`;
  const cambiar = UI.boton({tipo: 'texto', texto: 'Back', accion: 'otra'});

  VETA.pantalla('E2', {
    titulo: 'Sign in', completa: true, sinCabecera: true, area: 'marca',
    pinta: () => {
      if (VETA.conectado()) return pintaConectado();
      if (paso === 0) {
        return `<div class="portada c-entrar c-lema">${VETA.fondoMarca()}${marca}<div class="c-entrar-c">` +
          `<h1 class="solo-lector">Sign in to Veta</h1><p class="port-h" data-i="1"><span>You work.</span><span class="oro">Veta learns.</span><span class="oro">Then it does it for you.</span></p>` +
          `<div class="c-entrar-cuentas" data-i="2">${PAPELES.map(p =>
            `<button type="button" class="c-cuenta c-papel" data-accion="papel" data-de="${p.id}"><span class="c-cuenta-t">${esc(p.titulo)}</span>` +
            `<span class="c-papel-chev">${VETA.ic('chev', 16)}</span></button>`).join('')}</div>` +
          `<div class="c-primer" data-i="3">${VETA.r7.enlace({texto: 'See what the first day is like', ir: 'primer-dia/0'})}${VETA.r7.enlace({texto: 'Sign in with my email', accion: 'correo'})}</div>` +
          `</div>${aviso}</div>`;
      }
      return `<div class="portada c-entrar">${VETA.fondoMarca()}${marca}<div class="c-entrar-c">` +
        `<h1 class="c-entrar-h" data-i="1">Sign in with your email</h1>` +
        `<div class="c-entrar-campos" data-i="2">${UI.campo({etiqueta: 'Email', id: 'c-correo', valor: correo, tipo: 'email'})}${UI.campo({etiqueta: 'Password', id: 'c-clave-e', valor: correo ? 'ejemplo-veta' : '', tipo: 'password'})}` +
        UI.campo({etiqueta: '6-digit code (management)', id: 'c-codigo', valor: '', tipo: 'text'}) + `</div>` +
        (error ? `<p class="c-entrar-err" role="alert" data-i="2">${VETA.ic('aviso', 18)}<span>${esc(error === 'codigo' ? 'The code has 6 digits.' : 'The email or password doesn\'t match.')}</span></p>` : '') +
        `<div class="port-acc" data-i="4">${UI.boton({tipo: 'claro', texto: 'Sign in', accion: 'entrar'})}${cambiar}</div>` +
        `</div>${aviso}</div>`;
    },
    acciones: {
      papel(ev, el) { fin(el.dataset.de); },
      correo() { correo = ''; error = false; paso = 1; VETA.repinta(); },
      entrar() {
        if (VETA.conectado()) return entraConectado();
        const i = document.getElementById('c-correo'), k = document.getElementById('c-clave-e'), c = document.getElementById('c-codigo');
        correo = i ? i.value : correo;
        const id = quien(correo);
        if (!id || !(k && k.value)) { error = true; VETA.repinta(); return; }
        if (id === 'montse' && (!c || c.value.replace(/\D/g, '').length !== 6)) { error = 'codigo'; VETA.repinta(); return; }
        fin(id);
      },
      otra() { paso = 0; error = false; VETA.repinta(); }
    }
  });
  const deCero = () => { paso = 0; correo = ''; error = false; };
  function fin(id) { deCero(); VETA.est.pon('dentro', true); VETA.cambiaPerfil(id); }
  // portada › “Castellano”: siempre empieza por el lema y el papel
  VETA.entraDeCero = () => { deCero(); VETA.ir('entrar'); };
  // Cuenta › “Cerrar sesión” (y Seguridad): vuelve a la entrada; ahí se elige el otro papel
  VETA.cierraSesion = () => { if (VETA.conectado()) return saleConectado(); deCero(); VETA.est.pon('dentro', false); if (VETA.cierraHoja) VETA.cierraHoja({foco: false}); VETA.ir('entrar', {pestana: true}); };
  VETA.accionGlobal('cierra-sesion', () => VETA.cierraSesion());

  // ---- con servidor (VETA.conectado()): el mismo formulario de correo, contra VETA.api. Nada de cuentas de ejemplo ----
  // Los errores se escriben en su sitio sin repintar: lo tecleado (también la contraseña) no se toca nunca.
  let fraseAviso = null, enCurso = false, saliendo = false;
  const ROTULOS = {correo: 'Email', contrasena: 'Password', codigo_2fa: 'Second-step code (if you have one)'};
  const FALLO = 'Something went wrong on our side. Try again in a little while.';
  function fraseEntrar(e) { // por `codigo` y por la ruta (PIDE §6): aquí un sin_sesion es «credencial mala»
    const c = e && e.codigo;
    if (c === 'sin_sesion') return 'The email or password is not correct.';
    if (c === 'segundo_paso') return 'This account cannot sign in to the app yet. Use the web.';
    if (c === 'datos_mal') {
      const r = (Array.isArray(e.campos) ? e.campos : []).map(x => ROTULOS[x && x.campo]).filter((x, k, l) => x && l.indexOf(x) === k);
      return 'Some details are not valid.' + (r.length ? ' ' + r.join(', ') + '.' : '');
    }
    if (c === 'sin_red') return 'No connection. Try again when you have a signal.';
    if (c === 'demasiadas') return 'Too many attempts. Wait a moment.';
    if (c === 'sin_permiso') return 'You do not have permission for this.';
    return FALLO; // fallo (500, 503 con la base caída), no_existe y cualquier codigo desconocido
  }
  const pon = t => { const p = document.getElementById('cn-err'); if (p) { p.textContent = t || ''; p.hidden = !t; } };
  function pintaConectado() {
    return `<div class="portada c-entrar">${VETA.fondoMarca()}${marca}<div class="c-entrar-c">` +
      `<h1 class="c-entrar-h" data-i="1">Sign in with your email</h1>` +
      `<div class="c-entrar-campos" data-i="2">${UI.campo({etiqueta: 'Email', id: 'c-correo', valor: correo, tipo: 'email'})}${UI.campo({etiqueta: 'Password', id: 'c-clave-e', valor: '', tipo: 'password'})}` +
      UI.campo({etiqueta: 'Second-step code (if you have one)', id: 'c-codigo', valor: '', tipo: 'text'}) + `</div>` +
      `<p class="c-entrar-err" id="cn-err" role="alert" data-i="2"${fraseAviso ? '' : ' hidden'}>${fraseAviso ? esc(fraseAviso) : ''}</p>` +
      `<div class="port-acc" data-i="4">${UI.boton({tipo: 'claro', texto: 'Sign in', accion: 'entrar'})}</div></div></div>`;
  }
  function entraConectado() {
    if (enCurso) return;
    const i = document.getElementById('c-correo'), k = document.getElementById('c-clave-e'), c = document.getElementById('c-codigo');
    correo = i ? i.value : correo; fraseAviso = null;
    const falta = [!correo.trim() && 'Email', !(k && k.value) && 'Password'].filter(Boolean);
    if (falta.length) { pon('Some details are not valid. ' + falta.join(', ') + '.'); return; }
    enCurso = true; pon('');
    VETA.api.entrar(correo, k.value, c ? c.value.trim() : '').then(d => {
      const yo = d && d.yo;
      if (!yo || yo.papel === 'direccion') { // dirección: la app conectada no tiene nada que enseñarle (plan, «lo que desaparece», 5); no se queda sesión local
        VETA.api.olvidar(); pon('This account cannot sign in to the app yet. Use the web.'); return;
      }
      VETA.sesionYo = yo; correo = ''; if (k) k.value = '';
      if (VETA.hoyReinicia) VETA.hoyReinicia();
      VETA.est.pon('perfil', 'laura'); VETA.pintaBarra(); VETA.ir('inicio');
    }, e => pon(fraseEntrar(e))).then(() => { enCurso = false; });
  }
  // la sesión se ha caído (401 en cualquier ruta que no sea entrar): vuelve a Entrar con su frase
  VETA.sesionCaducada = () => {
    fraseAviso = 'Your session has expired. Sign in again.'; VETA.sesionYo = null; VETA.api.olvidar();
    if (VETA.hoyReinicia) VETA.hoyReinicia();
    VETA.ir('entrar', {pestana: true});
  };
  // Cuenta › «Cerrar sesión»: 200 o 401 = cerrada, vuelve a Entrar sin frase; 5xx o sin red tras el reintento (lo hace VETA.api): sale en local y lo dice
  function saleConectado() {
    if (saliendo) return; saliendo = true;
    const fin = frase => { saliendo = false; fraseAviso = frase; correo = ''; VETA.sesionYo = null; if (VETA.hoyReinicia) VETA.hoyReinicia(); VETA.ir('entrar', {pestana: true}); };
    VETA.api.salir().then(() => fin(null), e => {
      if (e && e.estado === 401) return fin(null);
      VETA.api.olvidar();
      fin('You have signed out on this device. We could not sign you out on the web or on the others: sign in and out again later.');
    });
  }
})();
