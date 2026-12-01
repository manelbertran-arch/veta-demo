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
  } catch (e) { chequea('el guion no debe lanzar', false, e && e.message); }
  finally { await sApp.cierra(); await sApi.cierra(); }
  console.log(filas.join('\n'));
  console.log(fallos ? `\nHUMO: ${fallos} comprobación(es) fallan.` : `\nHUMO: ${filas.length} comprobaciones, todas bien.`);
  process.exit(fallos ? 1 : 0);
})();
