#!/usr/bin/env node
/* Humo de la fase 0 (conexión de Hoy). Uso: node c/pruebas/humo.js   (sale 0 si todo pasa, 1 si algo falla)
   A) la app SIN API_BASE llega a Hoy de la maqueta, pinta tarjetas, no pide nada a /api/ y no da errores de consola.
   B) el servidor falso (sin app) cumple lo que las fases siguientes necesitan: sesión → hoy → 401 → errores forzados.
   C) fase 1: VETA.api con la app y el API en orígenes distintos (dos puertos): sin base no hace peticiones; con base
      traduce cada error a su codigo, guarda el token solo en sessionStorage y abrirWa navega con el único campo `vale`.
   D) fase 1, cierre: 401 sin cuerpo contractual, carreras de token, salir con reintento, cuerpo cíclico y destinos de abrirWa.
   Solo módulos de serie y Playwright global; sin npm install. No toca nada fuera de c/pruebas/. */
'use strict';
const {arranca} = require('./servidor_falso.js');
const {chromium} = require('playwright');

const filas = []; let fallos = 0;
const chequea = (nombre, ok, detalle = '') => { filas.push(`${ok ? 'OK ' : 'FALLA'} ${nombre}${detalle ? ' · ' + detalle : ''}`); if (!ok) fallos++; };
const ONCE = ['id', 'orden', 'tipo', 'nombre', 'motivo', 'estado', 'cita', 'borrador', 'borrador_integro', 'borrador_sello', 'audio_revisado'];

const esApi = r => /\/api\//.test(new URL(r.url()).pathname);
const CAMINO = async pg => { // portada → «Castellano» → «Soy agente» → Hoy
  await pg.click('[data-accion=idioma][data-l=es]');
  await pg.waitForFunction(() => location.hash === '#/entrar');
  await pg.click('[data-accion=papel][data-de=laura]');
  await pg.waitForFunction(() => location.hash === '#/inicio');
  await pg.waitForSelector('article.hy-tj');
};

async function parteA(base) {
  const navegador = await chromium.launch(), peticionesApi = [], errores = [];
  try {
    const pg = await navegador.newPage();
    pg.on('request', r => { if (esApi(r)) peticionesApi.push(r.method() + ' ' + r.url()); });
    pg.on('pageerror', e => errores.push('pageerror: ' + e.message));
    pg.on('console', m => { if (m.type() === 'error') errores.push('console.error: ' + m.text()); });
    pg.on('requestfailed', r => errores.push('requestfailed: ' + r.url()));
    pg.on('response', r => { if (r.status() >= 400) errores.push(`HTTP ${r.status()}: ${r.url()}`); });
    await pg.goto(`${base}/c/index.html`);
    // camino a Hoy de la agente: portada → «Castellano» → «Soy agente» → #/inicio (Hoy)
    await CAMINO(pg);
    const n = await pg.$$eval('article.hy-tj', e => e.length);
    const saludo = await pg.innerText('.r7-hola-t'), frase = await pg.innerText('.r7-hola-f');
    const sinApiBase = await pg.evaluate(() => typeof window.VETA_API_BASE === 'undefined');
    chequea('app sin API_BASE: llega a Hoy (#/inicio) y pinta sus 6 tarjetas', n === 6, `${n} tarjetas · «${saludo}» · «${frase}»`);
    chequea('app sin VETA_API_BASE: no está definido', sinApiBase);
    const sinApi = await pg.evaluate(async () => {
      const a = VETA.api, cod = async f => { try { await f(); return 'resolvió'; } catch (e) { return e && e.codigo; } };
      return {activa: a.activa(), todas: [await cod(() => a.hoy()), await cod(() => a.entrar('a@b.c', 'x')), await cod(() => a.yo()), await cod(() => a.tarjeta('x')),
        await cod(() => a.waLink('x', 's')), await cod(() => a.enviado('x')), await cod(() => a.leido()), await cod(() => a.vetaHoy())], wa: a.abrirWa('/api/v1/abrir/wa', 'v')};
    });
    chequea('app sin API_BASE: VETA.api.activa() es false y toda función rechaza sin_api (abrirWa no navega)', sinApi.activa === false && sinApi.todas.every(c => c === 'sin_api') && sinApi.wa === false, JSON.stringify(sinApi));
    chequea('app sin API_BASE: ninguna petición a /api/ (tampoco al llamar a VETA.api)', peticionesApi.length === 0, peticionesApi.join(' | '));
    // base: solo un origen absoluto http(s) activa la capa; cualquier otra cosa es modo maqueta (nunca peticiones)
    const bs = await pg.evaluate(() => {
      const act = v => { window.VETA_API_BASE = v; return VETA.api.activa(); };
      const malos = ['/', '/api', 'api.example.com', 'ftp://x.test', 'javascript:1', 'http://', '   ', 42].map(v => [String(v), act(v)]).filter(x => x[1]);
      const buenos = ['http://127.0.0.1:9', 'http://127.0.0.1:9/', ' https://api.example.com '].map(v => act(v));
      delete window.VETA_API_BASE; return {malos, buenos, final: VETA.api.activa()};
    });
    chequea('VETA_API_BASE: solo un origen absoluto http(s) activa la capa; «/», rutas, esquemas ajenos o vacío = maqueta', bs.malos.length === 0 && bs.buenos.every(Boolean) && bs.final === false, JSON.stringify(bs));
    chequea('app sin API_BASE: sin errores de consola ni de red', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

async function parteB(api) {
  const u = (r, o = {}) => fetch(api.url + '/api/v1/' + r, o);
  const post = (r, cuerpo, tok, extra = {}) => u(r, {method: 'POST', headers: Object.assign({'Content-Type': 'application/json'}, tok ? {Authorization: 'Bearer ' + tok} : {}), body: JSON.stringify(cuerpo), ...extra});
  const get = (r, tok) => u(r, tok ? {headers: {Authorization: 'Bearer ' + tok}} : {});
  const cod = async r => { const j = await r.json(); return r.status + ' ' + (j.error ? j.error.codigo + (j.error.motivo ? '/' + j.error.motivo : '') : '?'); };

  let r = await post('sesion', {correo: 'agente@prueba.local', contrasena: 'mala'});
  chequea('sesión con credenciales malas: 401 sin_sesion', (await cod(r)) === '401 sin_sesion');
  r = await post('sesion', {correo: 'agente@prueba.local', contrasena: 'prueba-1234'});
  const s = await r.json(), tok = s.token;
  chequea('sesión buena: 200 {token, yo}', r.status === 200 && typeof tok === 'string' && s.yo && 'papel' in s.yo && 'oficina' in s.yo, `claves ${Object.keys(s)}`);
  r = await get('yo', tok);
  chequea('GET yo con token: 200', r.status === 200 && (await r.json()).papel === 'agente');
  chequea('GET hoy sin token: 401 sin_sesion', (await cod(await get('hoy'))) === '401 sin_sesion');
  r = await get('hoy', tok); const hoy = await r.json();
  chequea('GET hoy: 3 tarjetas de once claves en orden, sin euros', hoy.tarjetas.length === 3 && hoy.tarjetas.every(t => JSON.stringify(Object.keys(t)) === JSON.stringify(ONCE)) && !/€|euro/i.test(JSON.stringify(hoy)), `claves lista: ${Object.keys(hoy)}`);
  const [a, b, c] = hoy.tarjetas;
  // la `cita` que sirve el servidor real: {texto con « », fecha ISO con zona, mensaje y chat de 26 a-z2-7} o null, con la clave SIEMPRE presente
  const citaReal = x => x && typeof x === 'object' && JSON.stringify(Object.keys(x)) === JSON.stringify(['texto', 'fecha', 'mensaje', 'chat']) && /^«.+»$/s.test(x.texto) &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?[+-]\d\d:\d\d$/.test(x.fecha) && /^[a-z2-7]{26}$/.test(x.mensaje) && /^[a-z2-7]{26}$/.test(x.chat);
  chequea('cita del servidor falso = la del real: {texto « », fecha ISO con zona, mensaje y chat de 26} o null, clave siempre presente',
    hoy.tarjetas.every(t => 'cita' in t && (t.cita === null || citaReal(t.cita))) && hoy.tarjetas.filter(t => t.cita === null).length === 1 && hoy.tarjetas.every(t => /^[a-z2-7]{26}$/.test(t.id)), JSON.stringify(hoy.tarjetas.map(t => t.cita && [t.cita.mensaje.length, t.cita.chat.length])));
  chequea('casos: sello no nulo · audio_revisado false · cita null', !!a.borrador_sello && b.audio_revisado === false && c.cita === null && c.borrador_sello === null);
  chequea('GET hoy/{id}: 200 y no repite una inexistente (404 no_existe)', (await get('hoy/' + a.id, tok)).status === 200 && (await cod(await get('hoy/zzzz', tok))) === '404 no_existe');
  chequea('borrador con sello viejo: 409 conflicto/borrador_cambiado', (await cod(await post(`hoy/${a.id}/borrador`, {texto: 'x', sello: 'viejo'}, tok))) === '409 conflicto/borrador_cambiado');
  chequea('borrador con cuerpo no JSON: 422 datos_mal con campos, antes del 401', await (async () => { const q = await u(`hoy/${a.id}/borrador`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{no json'}); const j = await q.json(); return q.status === 422 && j.error.campos[0].campo === '1' && !j.error.motivo; })());
  r = await post(`hoy/${a.id}/wa-link`, {sello: a.borrador_sello}, tok); const wl = await r.json();
  chequea('wa-link con sello bueno: 200 {abrir relativo, vale}', r.status === 200 && wl.abrir === '/api/v1/abrir/wa' && !!wl.vale);
  r = await u('abrir/wa', {method: 'POST', redirect: 'manual', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams({vale: wl.vale})});
  chequea('abrir con vale: 303 a una URL local de pega, nunca wa.me', r.status === 303 && !/wa\.me/.test(r.headers.get('location')) && r.headers.get('location').startsWith(api.url), r.headers.get('location'));
  chequea('wa-link con audio_revisado false: 409 conflicto/audio_sin_revisar', (await cod(await post(`hoy/${b.id}/wa-link`, {sello: b.borrador_sello}, tok))) === '409 conflicto/audio_sin_revisar');
  chequea('wa-link sin sello (cuerpo vacío): 422 datos_mal/sello_ausente', (await cod(await u(`hoy/${a.id}/wa-link`, {method: 'POST', headers: {Authorization: 'Bearer ' + tok}}))) === '422 datos_mal/sello_ausente');
  chequea('estado con vocablo ajeno: 422 datos_mal', (await cod(await post(`hoy/${a.id}/estado`, {estado: 'enviada'}, tok))) === '422 datos_mal');
  const f = {};
  for (const k of [401, 404, 409, 422, 500]) f[k] = await cod(await get('hoy?forzar=' + k, tok));
  chequea('errores forzados por query: 401 · 404 · 409 · 422 · 500', f[401] === '401 sin_sesion' && f[404] === '404 no_existe' && f[409] === '409 conflicto' && f[422] === '422 datos_mal' && f[500] === '500 fallo', JSON.stringify(f));
  chequea('forzado 503: 503 fallo (base caída)', (await cod(await get('hoy?forzar=503', tok))) === '503 fallo');
  chequea('forzado por cabecera X-Forzar y con motivo', (await cod(await u('hoy', {headers: {'X-Forzar': '500'}}))) === '500 fallo' && (await cod(await get('hoy?forzar=409&motivo=audio_sin_revisar', tok))) === '409 conflicto/audio_sin_revisar');
  r = await u('hoy', {method: 'OPTIONS', headers: {Origin: 'http://otro.test', 'Access-Control-Request-Method': 'GET'}});
  chequea('OPTIONS desde otro origen: sin Access-Control-Allow-Origin', r.status === 204 && !r.headers.get('access-control-allow-origin'));
  chequea('salir: 200 {cerrada: true} y el token queda muerto (401)', (await (await post('sesion/salir', null, tok, {body: ''})).json()).cerrada === true && (await cod(await get('hoy', tok))) === '401 sin_sesion');
}

// Fase 1: VETA.api con app y API en orígenes distintos. `app` sirve la maqueta; `api` es el API falso con CORS para `app`.
async function parteC(app, api, muerta) {
  const navegador = await chromium.launch(), peticiones = [], errores = [];
  const reinicia = () => fetch(api.url + '/_prueba/reiniciar', {method: 'POST'});
  try {
    await reinicia();
    const pg = await navegador.newPage();
    await pg.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    pg.on('request', r => { if (esApi(r)) peticiones.push(r.method() + ' ' + r.url()); });
    pg.on('pageerror', e => errores.push('pageerror: ' + e.message));
    await pg.goto(`${app.url}/c/index.html`);
    const ev = (f, a) => pg.evaluate(f, a);
    // cada intento devuelve lo que resolvió o el error normalizado
    const intenta = (js, a) => pg.evaluate(async ([cuerpo, arg]) => { try { return {ok: await (new Function('VETA', 'arg', 'return (' + cuerpo + ')'))(VETA, arg)}; } catch (e) { return {err: e}; } }, [js, a]);
    chequea('con VETA_API_BASE: VETA.api.activa() es true y aún no hay sesión', (await ev(() => VETA.api.activa() && !VETA.api.haySesion())) === true);
    chequea('detector en negativo: con base definida, VETA_API_BASE sí es visible para la comprobación de la parte A', await ev(() => typeof window.VETA_API_BASE === 'string'));
    // (c) el detector de «sin peticiones a /api/» SÍ cuenta cuando hay base y una llamada
    const antes = peticiones.length; await intenta('VETA.api.hoy()');
    chequea('detector en negativo: con base definida, una llamada sí cuenta peticiones a /api/', peticiones.length > antes, `${peticiones.length - antes} nuevas`);
    let r = await intenta("VETA.api.entrar('agente@prueba.local', 'mala')");
    chequea('entrar con credenciales malas: rechaza {401, sin_sesion} y no hay token', r.err && r.err.estado === 401 && r.err.codigo === 'sin_sesion' && !(await ev(() => VETA.api.haySesion())), JSON.stringify(r.err));
    r = await intenta("VETA.api.entrar('agente@prueba.local', 'prueba-1234')");
    const tok = await pg.evaluate(() => sessionStorage.getItem('veta_api_v1'));
    chequea('entrar bueno: devuelve yo y guarda el token en sessionStorage', r.ok && r.ok.yo && r.ok.yo.papel === 'agente' && typeof tok === 'string' && tok.length > 8 && (await ev(() => VETA.api.haySesion())), `claves ${r.ok && Object.keys(r.ok)}`);
    r = await intenta('VETA.api.yo()');
    chequea('yo(): 200 con la agente', r.ok && r.ok.papel === 'agente');
    r = await intenta('VETA.api.hoy()');
    chequea('hoy(): 3 tarjetas de once claves', r.ok && r.ok.tarjetas.length === 3 && r.ok.tarjetas.every(t => JSON.stringify(Object.keys(t)) === JSON.stringify(ONCE)));
    const [a, , c] = r.ok.tarjetas; // c: sin cita ni sello (b tiene el audio sin revisar y no admite estado)
    const fine = {};
    fine.tarjeta = (await intenta('VETA.api.tarjeta(arg)', a.id)).ok;
    fine.guardar = (await intenta('VETA.api.guardarBorrador(arg[0], "Hola, te llamo mañana.", arg[1])', [a.id, a.borrador_sello])).ok;
    fine.estado = (await intenta('VETA.api.estado(arg, "no-hace-falta")', c.id)).ok;
    const wl = (await intenta('VETA.api.waLink(arg[0], arg[1])', [a.id, fine.guardar && fine.guardar.borrador_sello])).ok;
    fine.enviado = (await intenta('VETA.api.enviado(arg)', a.id)).ok;
    fine.resultado = (await intenta('VETA.api.resultado(arg, "reply")', a.id)).ok;
    fine.aprender = (await intenta('VETA.api.aprender(arg, "siempre")', a.id)).ok;
    fine.leido = (await intenta('VETA.api.leido()')).ok; fine.vetaHoy = (await intenta('VETA.api.vetaHoy()')).ok;
    chequea('funciones finas: tarjeta, guardarBorrador (sello nuevo), estado, waLink, enviado, resultado, aprender, leido, vetaHoy',
      fine.tarjeta && fine.tarjeta.id === a.id && fine.guardar && fine.guardar.borrador_sello && fine.estado && fine.estado.estado === 'no-hace-falta' && wl && wl.abrir === '/api/v1/abrir/wa' && wl.vale &&
      fine.enviado && fine.enviado.estado === 'enviada' && fine.resultado && fine.resultado.resultado === 'reply' && fine.aprender && fine.aprender.registrado === true && fine.leido && fine.leido.hoy && fine.vetaHoy && fine.vetaHoy.cerradas === 3, JSON.stringify(fine).slice(0, 200));
    const reg = await (await fetch(api.url + '/_prueba/registro')).json();
    const sinCuerpo = reg.find(x => x.ruta.endsWith('/enviado'));
    chequea('rutas y cuerpos exactos: enviado sin cuerpo, borrador {texto, sello}, wa-link {sello}, estado {estado}', sinCuerpo && sinCuerpo.metodo === 'POST' && sinCuerpo.cuerpo === '' &&
      reg.some(x => x.ruta === `/api/v1/hoy/${a.id}/borrador` && x.cuerpo === JSON.stringify({texto: 'Hola, te llamo mañana.', sello: a.borrador_sello})) &&
      reg.some(x => x.ruta === `/api/v1/hoy/${a.id}/wa-link` && x.cuerpo === JSON.stringify({sello: fine.guardar.borrador_sello})) && reg.some(x => x.ruta === `/api/v1/hoy/${c.id}/estado` && x.cuerpo === '{"estado":"no-hace-falta"}') && sinCuerpo.bearer && reg.filter(x => /\/(borrador|estado|wa-link)$/.test(x.ruta)).every(x => x.bearer && /^application\/json/.test(x.tipo)));
    // errores: el token se pierde solo con el 401, así que el 401 va el último
    await reinicia(); await intenta("VETA.api.entrar('agente@prueba.local', 'prueba-1234')");
    const f = {};
    for (const k of [404, 409, 422, 500]) { const e = (await intenta(`VETA.api.pide('GET', 'hoy?forzar=${k}')`)).err; f[k] = e && e.estado + ' ' + e.codigo; }
    chequea('errores forzados 404 · 409 · 422 · 500: su estado y su codigo', f[404] === '404 no_existe' && f[409] === '409 conflicto' && f[422] === '422 datos_mal' && f[500] === '500 fallo', JSON.stringify(f));
    const e409 = (await intenta("VETA.api.pide('GET', 'hoy?forzar=409&motivo=audio_sin_revisar')")).err;
    const e422 = (await intenta('VETA.api.estado(arg, "enviada")', a.id)).err;
    chequea('error con motivo y con campos: se leen del cuerpo del contrato', e409 && e409.motivo === 'audio_sin_revisar' && e422 && e422.campos && e422.campos[0].campo === 'estado' && e422.motivo === null, JSON.stringify([e409, e422]));
    const web = (await intenta("VETA.api.pide('POST', 'abrir/wa?forzar=500', undefined)")).err, noJson = (await intenta("VETA.api.pide('GET', 'abrir/wa')")).err; // página HTML 404 (no JSON)
    chequea('cuerpo no JSON o estado inesperado: codigo fallo, con su estado', web && web.codigo === 'fallo' && web.estado === 500 && noJson && noJson.codigo === 'fallo' && noJson.estado === 404, JSON.stringify([web, noJson]));
    const e401 = (await intenta("VETA.api.pide('GET', 'hoy?forzar=401')")).err;
    chequea('401: rechaza sin_sesion y el token desaparece (memoria y sessionStorage)', e401 && e401.estado === 401 && e401.codigo === 'sin_sesion' && !(await ev(() => VETA.api.haySesion())) && (await ev(() => sessionStorage.getItem('veta_api_v1'))) === null);
    // sesión nueva: el token sobrevive a una recarga y no está ni en la URL ni en localStorage
    await reinicia(); await intenta("VETA.api.entrar('agente@prueba.local', 'prueba-1234')");
    const t2 = await ev(() => sessionStorage.getItem('veta_api_v1'));
    await pg.reload(); await pg.waitForFunction(() => window.VETA && VETA.api);
    r = await intenta('VETA.api.hoy()');
    const ls = await ev(() => JSON.stringify(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
    chequea('el token sobrevive a una recarga y hoy() sigue dando 3 tarjetas', r.ok && r.ok.tarjetas.length === 3 && (await ev(() => sessionStorage.getItem('veta_api_v1'))) === t2);
    chequea('el token no aparece en la URL ni en localStorage', !!t2 && !pg.url().includes(t2) && !ls.includes(t2) && !reg.some(x => x.ruta.includes(t2)), pg.url());
    // sin red: el API apagado (puerto que acaba de cerrarse) → sin_red, sin excepción cruda
    const e0 = (await pg.evaluate(async b => { const antes = window.VETA_API_BASE; window.VETA_API_BASE = b; try { await VETA.api.hoy(); return 'resolvió'; } catch (e) { return e; } finally { window.VETA_API_BASE = antes; } }, muerta)) || {};
    chequea('servidor apagado: rechaza {codigo: sin_red}', e0.codigo === 'sin_red' && e0.estado === 0, JSON.stringify(e0));
    // salir con el servidor apagado: rechaza sin_red tras UN reintento y el token se CONSERVA; la pantalla decide y llama a olvidar()
    const s0 = await pg.evaluate(async b => { const antes = window.VETA_API_BASE; window.VETA_API_BASE = b; let c; try { await VETA.api.salir(); } catch (e) { c = e.codigo; }
      const t = {c, hay: VETA.api.haySesion(), st: sessionStorage.getItem('veta_api_v1')};
      if (typeof VETA.api.olvidar === 'function') VETA.api.olvidar();
      window.VETA_API_BASE = antes; return Object.assign(t, {hay2: VETA.api.haySesion(), st2: sessionStorage.getItem('veta_api_v1')}); }, muerta);
    chequea('salir con el servidor apagado: rechaza sin_red, conserva el token y olvidar() lo borra', s0.c === 'sin_red' && s0.hay === true && typeof s0.st === 'string' && s0.hay2 === false && s0.st2 === null, JSON.stringify(s0));
    await reinicia(); await intenta("VETA.api.entrar('agente@prueba.local', 'prueba-1234')");
    r = await intenta('VETA.api.salir()');
    chequea('salir bueno: {cerrada: true} y sin token', r.ok && r.ok.cerrada === true && !(await ev(() => VETA.api.haySesion())));
    // abrirWa: formulario POST con `target` (la pantalla abre la ventana con nombre en el mismo toque), solo el campo vale, sin Bearer
    await reinicia(); await intenta("VETA.api.entrar('agente@prueba.local', 'prueba-1234')");
    const h = (await intenta('VETA.api.hoy()')).ok.tarjetas[0];
    const w = (await intenta('VETA.api.waLink(arg[0], arg[1])', [h.id, h.borrador_sello])).ok;
    const urlApp = pg.url(), formas = await ev(() => document.forms.length);
    const [pop, lanzo] = await Promise.all([pg.waitForEvent('popup', {timeout: 4000}).catch(() => null),
      ev(([x, v]) => { window.open('', 'veta_wa_prueba'); return VETA.api.abrirWa(x, v, 'veta_wa_prueba'); }, [w.abrir, w.vale]).catch(() => 'contexto destruido')]);
    const llego = pop ? await pop.waitForURL(u => u.origin === api.url && u.pathname === '/_prueba/pega/wa', {timeout: 4000}).then(() => true, () => false) : false;
    const reg2 = await (await fetch(api.url + '/_prueba/registro')).json(), post = reg2.filter(x => x.ruta === '/api/v1/abrir/wa').pop();
    chequea('abrirWa: envía el formulario a la ventana con nombre (la propia ventana no navega), solo el campo vale, sin Bearer, y quita el formulario',
      lanzo === true && llego && pg.url() === urlApp && (await ev(() => document.forms.length)) === formas && post && post.metodo === 'POST' && post.bearer === false && /^application\/x-www-form-urlencoded/.test(post.tipo) && post.cuerpo === 'vale=' + encodeURIComponent(w.vale),
      `lanzo=${lanzo} llego=${llego} app=${pg.url()} · ${JSON.stringify(post)}`);
    chequea('fase 1: sin errores de página', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// Fase 1 (cierre): defectos hallados en la verificación independiente de api.js. Cada caso usa una página propia: si falla, no arrastra a los demás.
async function parteD(app, api) {
  const navegador = await chromium.launch(), K = 'veta_api_v1';
  const reinicia = () => fetch(api.url + '/_prueba/reiniciar', {method: 'POST'});
  const nueva = async () => {
    const pg = await navegador.newPage();
    await pg.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    await pg.goto(`${app.url}/c/index.html`);
    await pg.evaluate(() => VETA.api.entrar('agente@prueba.local', 'prueba-1234'));
    return pg;
  };
  const norm = e => e && e.codigo !== undefined ? {estado: e.estado, codigo: e.codigo} : {raro: String(e)};
  try {
    // 1) un 401 sin el cuerpo del contrato (HTML, vacío, {"detail":..}) cierra la sesión local y sale como sin_sesion
    for (const crudo of ['html', 'vacio', 'detail']) {
      await reinicia(); const pg = await nueva();
      const r = await pg.evaluate(async c => { const e = await VETA.api.pide('GET', 'hoy?forzar=401&crudo=' + c).then(() => 'resolvió', x => x); return {e: e && e.codigo !== undefined ? {estado: e.estado, codigo: e.codigo} : String(e), hay: VETA.api.haySesion(), st: sessionStorage.getItem('veta_api_v1')}; }, crudo);
      chequea(`401 no contractual (${crudo}): rechaza {401, sin_sesion} y borra el token`, r.e && r.e.estado === 401 && r.e.codigo === 'sin_sesion' && r.hay === false && r.st === null, JSON.stringify(r));
      await pg.close();
    }
    // 2) carrera: el 401 de una petición hecha con el token VIEJO no borra el token NUEVO
    await reinicia(); let pg = await nueva();
    let r = await pg.evaluate(async () => {
      const t1 = sessionStorage.getItem('veta_api_v1');
      const lenta = VETA.api.pide('GET', 'hoy?forzar=401&lento=500').then(() => 'resolvió', e => e);
      await new Promise(x => setTimeout(x, 100));
      const t2 = (await VETA.api.entrar('agente@prueba.local', 'prueba-1234')).token, e = await lenta;
      return {cambio: t1 !== t2, e: e && e.estado, hay: VETA.api.haySesion(), nuevo: sessionStorage.getItem('veta_api_v1') === t2};
    });
    chequea('carrera: un 401 de la petición con el token viejo no borra el token nuevo', r.cambio && r.e === 401 && r.hay === true && r.nuevo === true, JSON.stringify(r));
    await pg.close();
    // 2b) lo mismo con salir(): su respuesta tardía no borra el token de una sesión nueva
    await reinicia(); pg = await nueva();
    await pg.route(u => u.pathname === '/api/v1/sesion/salir', async ro => { await new Promise(x => setTimeout(x, 500)); await ro.continue().catch(() => {}); });
    r = await pg.evaluate(async () => {
      const lenta = VETA.api.salir().then(() => 'resolvió', e => e);
      await new Promise(x => setTimeout(x, 150));
      const t2 = (await VETA.api.entrar('agente@prueba.local', 'prueba-1234')).token, e = await lenta;
      return {e: e && e.codigo !== undefined ? e.codigo : e, hay: VETA.api.haySesion(), nuevo: sessionStorage.getItem('veta_api_v1') === t2};
    });
    chequea('carrera: salir() con el token viejo no borra el token de la sesión nueva', r.hay === true && r.nuevo === true, JSON.stringify(r));
    await pg.close();
    // 4) salir: borra solo con 200 o 401; UN reintento ante 5xx/sin_red; olvidar() es el borrado local
    const pruebaSalir = async (nombre, guion, espera) => {
      await reinicia(); const p = await nueva(); let n = 0;
      await p.route(u => u.pathname === '/api/v1/sesion/salir', ro => { if (ro.request().method() !== 'POST') return ro.fallback(); n++; return guion(n, ro); });
      const x = await p.evaluate(async () => { const e = await VETA.api.salir().then(d => ({ok: d}), z => z); return {e: e && e.ok ? 'ok:' + JSON.stringify(e.ok) : (e && e.codigo !== undefined ? e.estado + ' ' + e.codigo : String(e)), hay: VETA.api.haySesion(), st: sessionStorage.getItem('veta_api_v1') !== null}; });
      const o = await p.evaluate(() => { if (typeof VETA.api.olvidar !== 'function') return 'sin olvidar'; VETA.api.olvidar(); return {hay: VETA.api.haySesion(), st: sessionStorage.getItem('veta_api_v1')}; });
      chequea(nombre, espera(x, n, o), JSON.stringify({x, n, o})); await p.close();
    };
    const cors = {'Access-Control-Allow-Origin': app.url};
    await pruebaSalir('salir con 5xx siempre: UN reintento (2 peticiones), rechaza 500, conserva el token y olvidar() lo borra',
      (n, ro) => ro.fulfill({status: 500, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo"}}'}),
      (x, n, o) => n === 2 && x.e === '500 fallo' && x.hay === true && x.st === true && o && o.hay === false && o.st === null);
    await pruebaSalir('salir con 5xx y luego 200: el reintento cierra bien y borra el token',
      (n, ro) => n === 1 ? ro.fulfill({status: 503, contentType: 'text/html', headers: cors, body: '<p>no</p>'}) : ro.continue(),
      (x, n) => n === 2 && /^ok:.*"cerrada":true/.test(x.e) && x.hay === false && x.st === false);
    await pruebaSalir('salir con 4xx distinto de 401 (409): rechaza sin reintentar y conserva el token',
      (n, ro) => ro.fulfill({status: 409, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"conflicto"}}'}),
      (x, n) => n === 1 && x.e === '409 conflicto' && x.hay === true && x.st === true);
    await pruebaSalir('salir con 401 (sesión ya muerta, cuerpo HTML): rechaza sin_sesion y borra el token',
      (n, ro) => ro.fulfill({status: 401, contentType: 'text/html', headers: cors, body: '<p>no</p>'}),
      (x, n) => n === 1 && x.e === '401 sin_sesion' && x.hay === false && x.st === false);
    // 5) un cuerpo que no se puede serializar rechaza con fallo, sin excepción síncrona y sin temporizador vivo
    await reinicia(); pg = await nueva();
    r = await pg.evaluate(async () => {
      const vivos = new Set(), st = window.setTimeout, ct = window.clearTimeout;
      window.setTimeout = (f, ms, ...a) => { const id = st(f, ms, ...a); if (ms === 15000) vivos.add(id); return id; };
      window.clearTimeout = id => { vivos.delete(id); return ct(id); };
      const ciclo = {}; ciclo.yo = ciclo; let res;
      try { res = await VETA.api.pide('POST', 'hoy/x/borrador', ciclo).then(() => 'resolvió', e => e); } catch (e) { res = 'lanzó: ' + String(e); }
      window.setTimeout = st; window.clearTimeout = ct;
      return {res: res && res.codigo !== undefined ? {estado: res.estado, codigo: res.codigo} : res, vivos: vivos.size};
    });
    chequea('cuerpo cíclico: rechaza {0, fallo} (sin lanzar) y no deja el temporizador vivo', r.res && r.res.codigo === 'fallo' && r.res.estado === 0 && r.vivos === 0, JSON.stringify(r));
    await pg.close();
    // 3 y 6) abrirWa: sin destino no envía; solo se envía al origen de la base y a /api/v1/abrir/wa
    const registroAbrir = async () => (await (await fetch(api.url + '/_prueba/registro')).json()).filter(x => /abrir\/wa/.test(x.ruta)).length;
    const intentoAbrir = async (abrir, conDestino) => {
      await reinicia(); const p = await nueva(), otras = [];
      const w = await p.evaluate(async () => { const h = (await VETA.api.hoy()).tarjetas[0]; return VETA.api.waLink(h.id, h.borrador_sello); });
      p.context().on('request', q => { const u = new URL(q.url()); if (/evil\.test|abrir|otra/.test(u.href) && q.method() === 'POST') otras.push(q.method() + ' ' + q.url()); });
      const res = await p.evaluate(([x, v, d]) => { window.open('', 'veta_wa_prueba'); return d ? VETA.api.abrirWa(x, v, 'veta_wa_prueba') : VETA.api.abrirWa(x, v); }, [abrir === null ? w.abrir : abrir, w.vale, conDestino]).catch(() => 'contexto destruido (navegó)');
      await new Promise(x => setTimeout(x, 400));
      const out = {res, otras, enServidor: await registroAbrir()}; await p.close(); return out;
    };
    let o = await intentoAbrir(null, false);
    chequea('abrirWa sin destino: devuelve false y no envía nada', o.res === false && o.otras.length === 0 && o.enServidor === 0, JSON.stringify(o));
    for (const malo of ['https://evil.test/x', '//evil.test/x', '/otra/ruta', '/api/v1/abrir/wa/../otra', 'http://127.0.0.1:1/api/v1/abrir/wa']) {
      o = await intentoAbrir(malo, true);
      chequea(`abrirWa rechaza el destino «${malo}»: false y ningún envío`, o.res === false && o.otras.length === 0 && o.enServidor === 0, JSON.stringify(o));
    }
  } finally { await navegador.close(); }
}


// Fase 2: entrar y salir de verdad con el formulario de correo de #/entrar, contra VETA.api (app y API en orígenes distintos)
async function parteE(app, api) {
  const navegador = await chromium.launch(), errores = [];
  const reinicia = () => fetch(api.url + '/_prueba/reiniciar', {method: 'POST'});
  const cors = {'Access-Control-Allow-Origin': app.url};
  const nueva = async () => { const c = await navegador.newContext(), p = await c.newPage(); await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    p.on('pageerror', e => errores.push('pageerror: ' + e.message)); await p.goto(`${app.url}/c/index.html`); await p.waitForSelector('#c-correo'); return p; };
  const llena = async (p, c, k, z = '') => { await p.fill('#c-correo', c); await p.fill('#c-clave-e', k); await p.fill('#c-codigo', z); };
  const err = p => p.evaluate(() => { const e = document.getElementById('cn-err'); return e && !e.hidden ? e.textContent : ''; });
  const vals = p => p.evaluate(() => ['c-correo', 'c-clave-e', 'c-codigo'].map(i => (document.getElementById(i) || {}).value));
  const FALLO = 'Algo ha fallado de nuestro lado. Prueba otra vez en un rato.';
  try {
    await reinicia(); let p = await nueva();
    chequea('con servidor y sin sesión: la app abre en #/entrar con el formulario de correo y sin cuentas de ejemplo ni aviso de demo',
      (await p.evaluate(() => location.hash)) === '#/entrar' && !(await p.$('[data-accion=papel]')) && !(await p.$('.port-aviso')) && !!(await p.$('#c-codigo')), await p.evaluate(() => location.hash));
    chequea('el campo del segundo paso se llama «Código de segundo paso (si lo tienes)»', /Código de segundo paso \(si lo tienes\)/.test(await p.innerText('.c-entrar-campos')));
    await p.evaluate(() => { location.hash = '#/inicio'; }); await p.waitForTimeout(300);
    chequea('sin sesión, escribir #/inicio a mano no entra: sigue en Entrar', (await p.evaluate(() => location.hash)) === '#/entrar' && !!(await p.$('#c-correo')));
    // credencial mala: una sola frase, sin distinguir causa, y el correo queda escrito
    await llena(p, 'agente@prueba.local', 'mala'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => { const e = document.getElementById('cn-err'); return e && !e.hidden; });
    chequea('credencial mala (401 sin_sesion): «El correo o la contraseña no son correctos.», se queda en Entrar con el correo escrito', (await err(p)) === 'El correo o la contraseña no son correctos.' && (await vals(p))[0] === 'agente@prueba.local' && (await p.evaluate(() => location.hash)) === '#/entrar', await err(p));
    await llena(p, 'otra@prueba.local', 'prueba-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /no son correctos/.test((document.getElementById('cn-err') || {}).textContent || ''));
    chequea('correo que no existe: la misma frase (no distingue causa)', (await err(p)) === 'El correo o la contraseña no son correctos.');
    await llena(p, 'sinalta@prueba.local', 'prueba-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /todavía no puede entrar/.test((document.getElementById('cn-err') || {}).textContent || ''));
    chequea('401 segundo_paso: «Esta cuenta todavía no puede entrar en la app. Usa la web.» y no entra', (await err(p)) === 'Esta cuenta todavía no puede entrar en la app. Usa la web.' && !(await p.evaluate(() => VETA.api.haySesion())));
    await llena(p, 'agente@prueba.local', ''); await p.click('[data-accion=entrar]');
    chequea('contraseña vacía: «Hay datos que no son válidos. Contraseña.» sin pintar nombres crudos de campo', (await err(p)) === 'Hay datos que no son válidos. Contraseña.', await err(p));
    // base caída: 503 fallo, sin sesión, sin culpar a la contraseña, sin borrar lo tecleado y con reintento
    let n503 = 0;
    await p.route(u => u.pathname === '/api/v1/sesion', ro => { if (ro.request().method() !== 'POST') return ro.fallback(); n503++; return ro.fulfill({status: 503, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo","mensaje":"x"}}'}); });
    await llena(p, 'agente@prueba.local', 'prueba-1234', '123456'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /ha fallado/.test((document.getElementById('cn-err') || {}).textContent || ''));
    chequea('503 fallo al entrar: «Algo ha fallado de nuestro lado…», NO «correo o contraseña», sin sesión, y se conserva lo tecleado (correo, contraseña y código)',
      (await err(p)) === FALLO && !/contraseña/i.test(await err(p)) && !(await p.evaluate(() => VETA.api.haySesion())) && JSON.stringify(await vals(p)) === JSON.stringify(['agente@prueba.local', 'prueba-1234', '123456']), JSON.stringify([await err(p), await vals(p)]));
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => n => true, 0).catch(() => {}); await p.waitForTimeout(300);
    chequea('503: se puede reintentar (el botón sigue vivo y la segunda petición sale)', n503 === 2 && (await err(p)) === FALLO, `peticiones ${n503}`);
    await p.unrouteAll({behavior: 'ignoreErrors'});
    // sin red: frase propia, sin borrar nada
    await p.route(u => u.pathname === '/api/v1/sesion', ro => { if (ro.request().method() !== 'POST') return ro.fallback(); return ro.abort(); });
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /Sin conexión/.test((document.getElementById('cn-err') || {}).textContent || ''));
    chequea('sin red al entrar: «Sin conexión. Prueba otra vez cuando tengas red.», sin tocar lo escrito', (await err(p)) === 'Sin conexión. Prueba otra vez cuando tengas red.' && JSON.stringify(await vals(p)) === JSON.stringify(['agente@prueba.local', 'prueba-1234', '123456']));
    await p.unrouteAll({behavior: 'ignoreErrors'});
    // credenciales buenas: Hoy, sin nada de la maqueta
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio');
    await p.waitForSelector('.r7-hola-t');
    const cuerpo = await p.innerText('body'), tok = await p.evaluate(() => sessionStorage.getItem('veta_api_v1'));
    chequea('credenciales buenas: llega a Hoy (#/inicio) con «Hola.» sin nombre, la fecha de hoy y nada de la maqueta (ni Laura, ni tarjetas de ejemplo)',
      (await p.innerText('.r7-hola-t')) === 'Hola.' && !/Laura|Montse|Sergi|Núria|Pere/.test(cuerpo) && !(await p.$('article.hy-tj:not(.cn-tj)')) && /\d/.test(await p.innerText('.r7-hola-d')), cuerpo.slice(0, 120));
    chequea('la sesión: el token vive en sessionStorage y no en localStorage ni en la URL', !!tok && (await p.evaluate(t => !JSON.stringify(localStorage).includes(t) && !location.href.includes(t), tok)));
    chequea('con servidor, no hay barra de abajo ni menú (todo era de la maqueta)', await p.evaluate(() => getComputedStyle(document.getElementById('barra')).display === 'none' && getComputedStyle(document.getElementById('lateral')).display === 'none'));
    await p.reload(); await p.waitForSelector('.r7-hola-t');
    chequea('recargar conserva la sesión (sigue en Hoy y con token)', (await p.evaluate(() => location.hash)) === '#/inicio' && (await p.evaluate(() => VETA.api.haySesion())));
    await p.evaluate(() => { location.hash = '#/clientes'; }); await p.waitForTimeout(300);
    chequea('con sesión, una ruta de la maqueta (#/clientes) escrita a mano acaba en Hoy', (await p.evaluate(() => location.hash)) === '#/inicio');
    // Cuenta y salir
    await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.waitForSelector('[data-accion=cierra-sesion]');
    const cu = await p.innerText('body');
    chequea('Cuenta: la oficina que dice el servidor, «Cerrar sesión» y la línea fija; nada de la maqueta', /Oficina de pruebas/.test(cu) && /Cierra también tu sesión en la web y en tus otros dispositivos\./.test(cu) && !/Laura|Idioma|Desconectar WhatsApp/.test(cu), cu.slice(0, 160));
    await p.click('[data-accion=cierra-sesion]'); await p.waitForFunction(() => location.hash === '#/entrar'); await p.waitForSelector('#c-correo');
    const reg = await (await fetch(api.url + '/_prueba/registro')).json();
    chequea('salir: llama a POST sesion/salir, borra el token y vuelve a Entrar sin frase', reg.some(x => x.metodo === 'POST' && /sesion\/salir$/.test(x.ruta)) && (await p.evaluate(() => sessionStorage.getItem('veta_api_v1'))) === null && (await err(p)) === '');
    await p.reload(); await p.waitForSelector('#c-correo');
    chequea('tras salir, recargar no recupera la sesión', (await p.evaluate(() => location.hash)) === '#/entrar' && !(await p.evaluate(() => VETA.api.haySesion())));
    // salir con el servidor caído: sale en local y lo dice
    await llena(p, 'agente@prueba.local', 'prueba-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.r7-yo');
    await p.route(u => u.pathname === '/api/v1/sesion/salir', ro => ro.fulfill({status: 503, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo"}}'}));
    await p.click('.r7-yo'); await p.waitForSelector('[data-accion=cierra-sesion]'); await p.click('[data-accion=cierra-sesion]'); await p.waitForFunction(() => location.hash === '#/entrar'); await p.waitForSelector('#cn-err:not([hidden])');
    chequea('salir con 5xx: sale en este dispositivo y dice «Has salido en este dispositivo…»', /^Has salido en este dispositivo\. No hemos podido cerrar tu sesión/.test(await err(p)) && !(await p.evaluate(() => VETA.api.haySesion())), await err(p));
    await p.unrouteAll({behavior: 'ignoreErrors'});
    // 401 en una ruta con sesión: «Tu sesión ha caducado»
    await llena(p, 'agente@prueba.local', 'prueba-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio');
    await p.evaluate(() => { VETA.api.yo().catch(() => VETA.sesionCaducada()); }); // una lectura cualquiera con el token ya muerto
    await fetch(api.url + '/_prueba/reiniciar', {method: 'POST'});
    await p.evaluate(() => VETA.api.yo().catch(() => VETA.sesionCaducada())); await p.waitForFunction(() => location.hash === '#/entrar'); await p.waitForSelector('#cn-err:not([hidden])');
    chequea('401 con sesión: vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.»', (await err(p)) === 'Tu sesión ha caducado. Entra de nuevo.' && !(await p.evaluate(() => VETA.api.haySesion())), await err(p));
    chequea('sin errores de página en toda la fase 2', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}


// Fase 3: la lista de Hoy leída del servidor (GET hoy), con la app y el API en orígenes distintos
async function parteF(app, api) {
  const navegador = await chromium.launch(), errores = [];
  const cors = {'Access-Control-Allow-Origin': app.url};
  const T = (i, extra = {}) => Object.assign({id: 'abcdefghijklmnopqrstuvwx' + (i < 10 ? '2' + i : '' + i).slice(-2).replace(/[01]/g, '3'), orden: i, tipo: 'seller', nombre: 'Nombre ' + i, motivo: 'Seguimiento', estado: 'pendiente',
    cita: {texto: '«Cita ' + i + '»', fecha: '2026-11-0' + (i % 9 + 1) + 'T11:0' + (i % 9) + ':00+01:00', mensaje: 'm'.repeat(26), chat: 'c'.repeat(26)}, borrador: 'b', borrador_integro: true, borrador_sello: null, audio_revisado: null}, extra);
  const sirve = (p, cuerpo, status = 200) => p.route(u => u.pathname === '/api/v1/hoy', ro => ro.request().method() !== 'GET' ? ro.fallback()
    : ro.fulfill({status, contentType: 'application/json', headers: cors, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)}));
  const entra = async (p, esperaLista = true) => { await p.goto(`${app.url}/c/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agente@prueba.local'); await p.fill('#c-clave-e', 'prueba-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); if (esperaLista) await p.waitForFunction(() => document.querySelector('.cn-lista, .cn-estado:not([aria-busy])') || (document.querySelector('.r7-hola-f') || {}).textContent); };
  const nueva = async (inicio) => { await fetch(api.url + '/_prueba/reiniciar', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage();
    await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); if (inicio) await inicio(p); return p; };
  const frase = p => p.innerText('.r7-hola-f');
  try {
    // 1) el servidor falso: tres tarjetas, en su orden, con sus textos literales
    let p = await nueva(); await entra(p);
    const tj = await p.$$eval('.cn-tj', l => l.map(a => ({n: a.querySelector('.hy-tj-nom').textContent, m: (a.querySelector('.hy-tj-pasa') || {}).textContent || null, c: (a.querySelector('.cn-cita-t') || {}).textContent || null, f: (a.querySelector('.cn-cita-f') || {}).textContent || null, sin: !!a.querySelector('.cn-sin')})));
    chequea('Hoy con servidor: pinta las 3 tarjetas del servidor en su orden, con nombre y motivo literales', tj.length === 3 && tj[0].n === 'Clara Ventura' && tj[0].m === 'Señal fresca (últimos 7 días)' && tj[1].n === 'Oriol Sala' && tj[1].m === 'Seguimiento' && tj[2].n === 'Berta Roca', JSON.stringify(tj));
    chequea('la cita llega con sus « » y su fecha compuesta por la app («27 nov, 18:42»)', tj[0].c === '«¿Sigue disponible el piso de la calle Ejemplo? Me interesa verlo.»' && tj[0].f === '27 nov, 18:42' && tj[1].f === '26 nov, 10:05', JSON.stringify(tj.slice(0, 2)));
    chequea('con cita null (Berta): ni cita, ni fecha, ni motivo; el rótulo «Sin cita verificable»', tj[2].c === null && tj[2].f === null && tj[2].m === null && tj[2].sin === true);
    chequea('la frase cuenta las tarjetas: «Hoy te tocan 3 cosas.»', (await frase(p)) === 'Hoy te tocan 3 cosas.', await frase(p));
    const cuerpo = await p.innerText('body'), html = await p.evaluate(() => document.querySelector('.cn-lista').innerHTML);
    chequea('ningún identificador a la vista (ni localizadores de 26, ni «chat», ni «mensaje»), ni euros, ni piso, ni chapa, ni cara', !/[a-z2-7]{26}/.test(cuerpo + html.replace(/<[^>]*>/g, ' ')) && !/€|euro/i.test(cuerpo) && !(await p.$('.cn-tj .hy-tj-piso, .cn-tj .v-chapa, .cn-tj .v-cara, .cn-tj .hy-tj-btn')), cuerpo.slice(0, 80));
    chequea('con servidor, Hoy no mezcla nada de la maqueta (ni tira, ni «Pendiente/Hecho», ni «Veta ha hecho hoy», ni sus 6 tarjetas)', !(await p.$('.hy-tira, .v-conm, .hy-fin')) && !/Veta ha hecho hoy|Pendiente|Cerrar el día/.test(cuerpo));
    await p.context().close();
    // 2) orden, claves de más, citas a medias, hay_mas, y texto hostil escapado
    const MAL = '<img src=x onerror="window.__xss=1">&amp;"\'';
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: false, tarjetas: [T(3, {nombre: 'C', clave_nueva: {a: 1}}), T(1, {nombre: MAL, motivo: MAL, cita: Object.assign(T(1).cita, {texto: '«' + MAL + '»'})}),
      T(2, {nombre: 'B', cita: {texto: '«sin fecha»', fecha: null, mensaje: 'm'.repeat(26), chat: 'c'.repeat(26)}, motivo: 'Promesa vencida sin cumplir'}),
      T(4, {nombre: 'D', cita: null, motivo: 'Promesa vencida sin cumplir'}), {sin: 'id'}, null, 'x'].map(x => x)}));
    await entra(p);
    const r2 = await p.evaluate(() => ({n: [...document.querySelectorAll('.cn-tj .hy-tj-nom')].map(e => e.textContent), imgs: document.querySelectorAll('.cn-lista img, .cn-lista [onerror]').length, xss: window.__xss || 0,
      motivos: [...document.querySelectorAll('.cn-tj')].map(a => (a.querySelector('.hy-tj-pasa') || {}).textContent || null), sin: document.querySelectorAll('.cn-sin').length}));
    chequea('se ordena por `orden`, se ignoran las claves y las tarjetas desconocidas o sin id, y nada se rompe', JSON.stringify(r2.n) === JSON.stringify([MAL, 'B', 'C', 'D']), JSON.stringify(r2.n));
    chequea('texto hostil en nombre, motivo y cita sale como TEXTO: ningún nodo creado, ningún script ejecutado', r2.imgs === 0 && r2.xss === 0 && r2.motivos[0] === MAL, JSON.stringify({imgs: r2.imgs, xss: r2.xss}));
    chequea('cita a medias (sin fecha) o null: sin cita y sin afirmar el motivo (aunque el servidor lo mande)', r2.sin === 2 && r2.motivos[1] === null && r2.motivos[3] === null && r2.motivos[2] === 'Seguimiento', JSON.stringify(r2.motivos));
    chequea('frase con 4 tarjetas: «Hoy te tocan 4 cosas.»', (await frase(p)) === 'Hoy te tocan 4 cosas.', await frase(p));
    await p.context().close();
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: true, tarjetas: [T(1)]})); await entra(p);
    chequea('hay_mas true: «Hoy te tocan más de 50 cosas.» y no pinta n como total', (await frase(p)) === 'Hoy te tocan más de 50 cosas.', await frase(p)); await p.context().close();
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: false, tarjetas: [T(1)]})); await entra(p);
    chequea('una tarjeta: «Hoy te toca 1 cosa.»', (await frase(p)) === 'Hoy te toca 1 cosa.', await frase(p)); await p.context().close();
    // 3) vacío, cargando, errores
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: false, tarjetas: []})); await entra(p);
    chequea('lista vacía: «No tienes nada pendiente ahora.», sin «0 cosas» ni tarjetas', (await frase(p)) === 'No tienes nada pendiente ahora.' && !(await p.$('.cn-tj')) && !/\b0 cosas/.test(await p.innerText('body')), await frase(p)); await p.context().close();
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', async ro => { if (ro.request().method() !== 'GET') return ro.fallback(); await new Promise(x => setTimeout(x, 900)); return ro.fallback(); }));
    await p.goto(`${app.url}/c/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agente@prueba.local'); await p.fill('#c-clave-e', 'prueba-1234'); await p.click('[data-accion=entrar]');
    await p.waitForSelector('.cn-estado[aria-busy]'); const carga = await p.innerText('.cn-estado');
    await p.waitForSelector('.cn-lista');
    chequea('mientras llega la lista: estado «Cargando…» (sin tarjetas ni frase de n), y después la lista', carga === 'Cargando…' && (await p.$$('.cn-tj')).length === 3); await p.context().close();
    // errores: 500 → frase de fallo y reintento; 503 no es sesión caducada; sin red → su frase
    let falla = true;
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => { if (ro.request().method() !== 'GET') return ro.fallback(); return falla ? ro.fulfill({status: 500, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo","mensaje":"x"}}'}) : ro.fallback(); }));
    await entra(p, false); await p.waitForSelector('.cn-estado [data-accion=cn-reintenta]');
    chequea('GET hoy con 500: «Algo ha fallado de nuestro lado…», sin tarjetas, sin traceback y con «Probar otra vez»; la sesión sigue', (await p.innerText('.cn-estado p')) === 'Algo ha fallado de nuestro lado. Prueba otra vez en un rato.' && !(await p.$('.cn-tj')) && (await p.evaluate(() => VETA.api.haySesion())));
    falla = false; await p.click('[data-accion=cn-reintenta]'); await p.waitForSelector('.cn-lista');
    chequea('«Probar otra vez» vuelve a pedir y pinta la lista', (await p.$$('.cn-tj')).length === 3); await p.context().close();
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => ro.request().method() !== 'GET' ? ro.fallback() : ro.fulfill({status: 503, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo","mensaje":"x"}}'})));
    await entra(p, false); await p.waitForSelector('.cn-estado [data-accion=cn-reintenta]');
    chequea('GET hoy con 503 (base caída): frase de fallo, NO «sesión caducada», y no sale de Hoy', (await p.innerText('.cn-estado p')) === 'Algo ha fallado de nuestro lado. Prueba otra vez en un rato.' && (await p.evaluate(() => location.hash)) === '#/inicio' && (await p.evaluate(() => VETA.api.haySesion()))); await p.context().close();
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => ro.request().method() !== 'GET' ? ro.fallback() : ro.abort()));
    await entra(p, false); await p.waitForSelector('.cn-estado [data-accion=cn-reintenta]');
    chequea('GET hoy sin red y sin nada leído: «Sin conexión. Prueba otra vez cuando tengas red.»', (await p.innerText('.cn-estado p')) === 'Sin conexión. Prueba otra vez cuando tengas red.'); await p.context().close();
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => ro.request().method() !== 'GET' ? ro.fallback() : ro.fulfill({status: 401, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"sin_sesion","mensaje":"x"}}'})));
    await p.goto(`${app.url}/c/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agente@prueba.local'); await p.fill('#c-clave-e', 'prueba-1234'); await p.click('[data-accion=entrar]');
    await p.waitForSelector('#cn-err:not([hidden])');
    chequea('GET hoy con 401: borra la sesión y vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.»', (await p.innerText('#cn-err')) === 'Tu sesión ha caducado. Entra de nuevo.' && (await p.evaluate(() => location.hash)) === '#/entrar' && !(await p.evaluate(() => VETA.api.haySesion()))); await p.context().close();
    // 4) refresco con la lista ya leída: si falla, se conserva y se avisa
    let corta = false;
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => { if (ro.request().method() !== 'GET') return ro.fallback(); return corta ? ro.abort() : ro.fallback(); }));
    await entra(p); await p.evaluate(() => { VETA.hoyRefresca = 0; }); corta = true;
    await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.evaluate(() => VETA.ir('inicio')); await p.waitForSelector('.cn-aviso');
    chequea('refresco sin red con la lista ya leída: la conserva y dice «Sin conexión. Lo que ves puede no estar al día.»', (await p.innerText('.cn-aviso')) === 'Sin conexión. Lo que ves puede no estar al día.' && (await p.$$('.cn-tj')).length === 3); await p.context().close();
    // 5) al salir y entrar no queda nada de antes
    p = await nueva(); await entra(p);
    await p.click('.r7-yo'); await p.waitForSelector('[data-accion=cierra-sesion]'); await p.click('[data-accion=cierra-sesion]'); await p.waitForFunction(() => location.hash === '#/entrar'); await p.waitForSelector('#c-correo');
    chequea('tras salir no queda ninguna tarjeta en el documento', !(await p.$('.cn-tj')) && !/Clara Ventura/.test(await p.innerText('body')));
    chequea('sin errores de página en toda la fase 3', errores.length === 0, errores.slice(0, 3).join(' | ')); await p.context().close();
  } finally { await navegador.close(); }
}

(async () => {
  const sApp = await arranca({puerto: 0}); // sirve la raíz del repo como estáticos (la app); la API falsa va aparte, en otro origen
  const sApi = await arranca({puerto: 0, origen: sApp.url});
  try {
    await parteA(sApp.url);
    // CORS con origen exacto: se comprueba aquí, con el servidor que sí lo tiene configurado
    let r = await fetch(sApi.url + '/api/v1/hoy', {method: 'OPTIONS', headers: {Origin: sApp.url, 'Access-Control-Request-Method': 'GET'}});
    chequea('OPTIONS con origen exacto: lo permite; con otro, no', r.headers.get('access-control-allow-origin') === sApp.url && !(await fetch(sApi.url + '/api/v1/hoy', {method: 'OPTIONS', headers: {Origin: 'http://otro.test'}})).headers.get('access-control-allow-origin'));
    await parteB(sApi);
    const sMuerta = await arranca({puerto: 0, origen: sApp.url}), urlMuerta = sMuerta.url; await sMuerta.cierra(); // un puerto que acaba de cerrarse
    await parteC(sApp, sApi, urlMuerta);
    await parteD(sApp, sApi);
    await parteE(sApp, sApi);
    await parteF(sApp, sApi);
  } catch (e) { chequea('el guion no debe lanzar', false, e && e.message); }
  finally { await sApp.cierra(); await sApi.cierra(); }
  console.log(filas.join('\n'));
  console.log(fallos ? `\nHUMO: ${fallos} comprobación(es) fallan.` : `\nHUMO: ${filas.length} comprobaciones, todas bien.`);
  process.exit(fallos ? 1 : 0);
})();
