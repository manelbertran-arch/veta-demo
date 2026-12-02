#!/usr/bin/env node
/* Humo de la fase 0 (conexión de Hoy). Uso: node c/en/pruebas/humo.js   (sale 0 si todo pasa, 1 si algo falla)
   A) la app SIN API_BASE llega a Hoy de la maqueta, pinta tarjetas, no pide nada a /api/ y no da errores de consola.
   B) el servidor falso (sin app) cumple lo que las fases siguientes necesitan: sesión → hoy → 401 → errores forzados.
   C) fase 1: VETA.api con la app y el API en orígenes distintos (dos puertos): sin base no hace peticiones; con base
      traduce cada error a su codigo, guarda el token solo en sessionStorage y abrirWa navega con el único campo `vale`.
   D) fase 1, cierre: 401 sin cuerpo contractual, carreras de token, salir con reintento, cuerpo cíclico y destinos de abrirWa.
   E) fase 2: entrar y salir. F) fase 3: la lista de Hoy. G) fase 4: el detalle de una tarjeta y su mensaje, leído y guardado en el servidor.
   H) fase 5: enviar (wa-link, abrir WhatsApp, «Lo he enviado»).
   I) fase 6: cerrar una tarjeta (estado), anotar el resultado, «¿Lo escribo siempre así?» (aprender) y las lecturas «Veta ha hecho hoy» (veta-hoy, leido).
   J) fase 7: con servidor la pantalla no ofrece nada que el servidor no sirva (Cerrar el día, Montse te pregunta, Deshacer, h01, h02) y la maqueta sí lo ve.
   HUMO_SOLO=I (o J) corre solo la parte I (para probar mutantes; sale 1 a propósito).
   Solo módulos de serie y Playwright global; sin npm install. No toca nada fuera de c/en/pruebas/. */
'use strict';
const {arranca} = require('./servidor_falso.js');
const {chromium} = require('playwright');
const crypto = require('crypto');
const sha = t => crypto.createHash('sha256').update(t, 'utf8').digest('hex');

const fetchP = (u, o = {}) => fetch(u, {signal: AbortSignal.timeout(5000), ...o}); // los /_test/* del propio guion nunca esperan más de 5 s
const filas = []; let fallos = 0;
const chequea = (nombre, ok, detalle = '') => { filas.push(`${ok ? 'OK ' : 'FAIL'} ${nombre}${detalle ? ' · ' + detalle : ''}`); if (!ok) fallos++; };
const ONCE = ['id', 'orden', 'tipo', 'nombre', 'motivo', 'estado', 'cita', 'borrador', 'borrador_integro', 'borrador_sello', 'audio_revisado'];

const esApi = r => /\/api\//.test(new URL(r.url()).pathname);
const CAMINO = async pg => { // portada → «Castellano» → «Soy agente» → Hoy
  await pg.click('[data-accion=idioma][data-l=en]');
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
    await pg.goto(`${base}/c/en/index.html`);
    // camino a Hoy de la agente: portada → «Castellano» → «Soy agente» → #/inicio (Hoy)
    await CAMINO(pg);
    const n = await pg.$$eval('article.hy-tj', e => e.length);
    const saludo = await pg.innerText('.r7-hola-t'), frase = await pg.innerText('.r7-hola-f');
    const sinApiBase = await pg.evaluate(() => typeof window.VETA_API_BASE === 'undefined');
    chequea('app without API_BASE: reaches Today (#/inicio) and paints its 6 cards', n === 6, `${n} tarjetas · «${saludo}» · «${frase}»`);
    chequea('app without VETA_API_BASE: it is not defined', sinApiBase);
    const sinApi = await pg.evaluate(async () => {
      const a = VETA.api, cod = async f => { try { await f(); return 'resolved'; } catch (e) { return e && e.codigo; } };
      return {activa: a.activa(), todas: [await cod(() => a.hoy()), await cod(() => a.entrar('a@b.c', 'x')), await cod(() => a.yo()), await cod(() => a.tarjeta('x')),
        await cod(() => a.waLink('x', 's')), await cod(() => a.enviado('x')), await cod(() => a.leido()), await cod(() => a.vetaHoy())], wa: a.abrirWa('/api/v1/abrir/wa', 'v')};
    });
    chequea('app without API_BASE: VETA.api.activa() is false and every function rejects sin_api (abrirWa does not navigate)', sinApi.activa === false && sinApi.todas.every(c => c === 'sin_api') && sinApi.wa === false, JSON.stringify(sinApi));
    chequea('app without API_BASE: no request to /api/ (not even when calling VETA.api)', peticionesApi.length === 0, peticionesApi.join(' | '));
    // base: solo un origen absoluto http(s) activa la capa; cualquier otra cosa es modo maqueta (nunca peticiones)
    const bs = await pg.evaluate(() => {
      const act = v => { window.VETA_API_BASE = v; return VETA.api.activa(); };
      const malos = ['/', '/api', 'api.example.com', 'ftp://x.test', 'javascript:1', 'http://', '   ', 42, 'http://127.0.0.1:9/api', 'https://api.example.com/v1/', 'https://api.example.com/?a=1', 'https://api.example.com/#x', 'https://u:p@api.example.com'].map(v => [String(v), act(v)]).filter(x => x[1]);
      const buenos = ['http://127.0.0.1:9', 'http://127.0.0.1:9/', ' https://api.example.com '].map(v => act(v));
      delete window.VETA_API_BASE; return {malos, buenos, final: VETA.api.activa()};
    });
    chequea('VETA_API_BASE: only an absolute http(s) origin switches the layer on; “/”, paths, foreign schemes or empty = mock-up', bs.malos.length === 0 && bs.buenos.every(Boolean) && bs.final === false, JSON.stringify(bs));
    const sinCn = await pg.evaluate(() => ({pant: Object.keys(VETA.pantallas).filter(k => /^CN/.test(k)).concat(Object.keys(VETA.hojaDefs).filter(k => /^cn-/.test(k))), ruta: !!VETA.resuelve('tarjeta/k3j5q7m2x4v6b2n4c6d2f4g6h2'), ed: !!VETA.resuelve('tarjeta/k3j5q7m2x4v6b2n4c6d2f4g6h2/mensaje')}));
    chequea('app without API_BASE: the screens, sheets and routes of the connected card do not exist (tarjeta/<id>)', sinCn.pant.length === 0 && !sinCn.ruta && !sinCn.ed, JSON.stringify(sinCn));
    // en un móvil la maqueta enseña su barra de abajo y su Cuenta (nombre y oficina de ejemplo) igual que en 518efd0
    const mc = await navegador.newContext({viewport: {width: 390, height: 800}}), mp = await mc.newPage(), fotos = [];
    mp.on('request', q => { if (/perfiles\/laura\.webp/.test(q.url())) fotos.push(q.url()); });
    await mp.goto(`${base}/c/en/index.html`); await CAMINO(mp); await mp.waitForSelector('.r7-yo'); await mp.click('.r7-yo'); await mp.waitForFunction(() => location.hash === '#/cuenta'); await mp.waitForTimeout(500);
    const CUENTA = 'Laura Mart\u00ed · Agent · Gr\u00e0cia office\n\nHow Veta works\nWhat I read\nChats I don\'t read\n3\nWhat I found in your chats\nSee the first day\nDisconnect WhatsApp\nWho sees what\nWhat management sees\nPassword and code\nData agreement\nIf you leave the agency\nThe app\nLanguage\nEnglish\nHow it looks\nAlerts on your phone\nNo\nUse it offline\nSign out\nStart again\nSign out';
    const vis = await mp.evaluate(() => { const b = document.getElementById('barra'), c = getComputedStyle(b); return {d: c.display, v: c.visibility, w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, tabs: b.querySelectorAll('[data-tab]').length}; });
    chequea('app without API_BASE (phone): the bottom bar is visible (display, visibility and size) and has its places', vis.d !== 'none' && vis.v === 'visible' && vis.w > 100 && vis.h > 20 && vis.tabs >= 4, JSON.stringify(vis));
    chequea('app without API_BASE: the mock-up Account is the same as in 518efd0 (example name and office, “Sign out” at the end of the mock-up)', (await mp.innerText('.pant')) === CUENTA, (await mp.innerText('.pant')).slice(0, 80));
    chequea('app without API_BASE: the mock-up DOES download the example photo (the connected-mode check looks at something that exists)', fotos.length > 0); await mc.close();
    chequea('app without API_BASE: no console or network errors', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

async function parteB(api) {
  const u = (r, o = {}) => fetch(api.url + '/api/v1/' + r, o);
  const post = (r, cuerpo, tok, extra = {}) => u(r, {method: 'POST', headers: Object.assign({'Content-Type': 'application/json'}, tok ? {Authorization: 'Bearer ' + tok} : {}), body: JSON.stringify(cuerpo), ...extra});
  const get = (r, tok) => u(r, tok ? {headers: {Authorization: 'Bearer ' + tok}} : {});
  const cod = async r => { const j = await r.json(); return r.status + ' ' + (j.error ? j.error.codigo + (j.error.motivo ? '/' + j.error.motivo : '') : '?'); };

  let r = await post('sesion', {correo: 'agent@test.local', contrasena: 'mala'});
  chequea('session with wrong credentials: 401 sin_sesion', (await cod(r)) === '401 sin_sesion');
  r = await post('sesion', {correo: 'agent@test.local', contrasena: 'test-1234'});
  const s = await r.json(), tok = s.token;
  chequea('good session: 200 {token, yo}', r.status === 200 && typeof tok === 'string' && s.yo && 'papel' in s.yo && 'oficina' in s.yo, `keys ${Object.keys(s)}`);
  r = await get('yo', tok);
  chequea('GET yo with token: 200', r.status === 200 && (await r.json()).papel === 'agente');
  chequea('GET ho\u0079 without token: 401 sin_sesion', (await cod(await get('hoy'))) === '401 sin_sesion');
  r = await get('hoy', tok); const hoy = await r.json();
  chequea('GET ho\u0079: 3 cards with eleven keys in order, no euros', hoy.tarjetas.length === 3 && hoy.tarjetas.every(t => JSON.stringify(Object.keys(t)) === JSON.stringify(ONCE)) && !/€|euro/i.test(JSON.stringify(hoy)), `list keys: ${Object.keys(hoy)}`);
  const [a, b, c] = hoy.tarjetas;
  // la `cita` que sirve el servidor real: {texto con « », fecha ISO con zona, mensaje y chat de 26 a-z2-7} o null, con la clave SIEMPRE presente
  const citaReal = x => x && typeof x === 'object' && JSON.stringify(Object.keys(x)) === JSON.stringify(['texto', 'fecha', 'mensaje', 'chat']) && /^«.+»$/s.test(x.texto) &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?[+-]\d\d:\d\d$/.test(x.fecha) && /^[a-z2-7]{26}$/.test(x.mensaje) && /^[a-z2-7]{26}$/.test(x.chat);
  chequea('fake-server quote = the real one: {texto « », ISO date with zone, message and chat of 26} or null, key always present',
    hoy.tarjetas.every(t => 'cita' in t && (t.cita === null || citaReal(t.cita))) && hoy.tarjetas.filter(t => t.cita === null).length === 1 && hoy.tarjetas.every(t => /^[a-z2-7]{26}$/.test(t.id)), JSON.stringify(hoy.tarjetas.map(t => t.cita && [t.cita.mensaje.length, t.cita.chat.length])));
  chequea('cases: seal not null · audio_revisado false · quote null', !!a.borrador_sello && b.audio_revisado === false && c.cita === null && c.borrador_sello === null);
  chequea('GET ho\u0079/{id}: 200 and it does not repeat a nonexistent one (404 no_existe)', (await get('hoy/' + a.id, tok)).status === 200 && (await cod(await get('hoy/zzzz', tok))) === '404 no_existe');
  chequea('draft with an old seal: 409 conflicto/borrador_cambiado', (await cod(await post(`ho\u0079/${a.id}/borrador`, {texto: 'x', sello: 'viejo'}, tok))) === '409 conflicto/borrador_cambiado');
  chequea('draft with a non-JSON body: 422 datos_mal with fields, before the 401', await (async () => { const q = await u(`ho\u0079/${a.id}/borrador`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{not json'}); const j = await q.json(); return q.status === 422 && j.error.campos[0].campo === '1' && !j.error.motivo; })());
  r = await post(`ho\u0079/${a.id}/wa-link`, {sello: a.borrador_sello}, tok); const wl = await r.json();
  chequea('wa-link with a good seal: 200 {abrir relative, vale}', r.status === 200 && wl.abrir === '/api/v1/abrir/wa' && !!wl.vale);
  r = await u('abrir/wa', {method: 'POST', redirect: 'manual', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams({vale: wl.vale})});
  chequea('\u0061brir with vale: 303 to a placeholder local URL, never wa.me', r.status === 303 && !/wa\.me/.test(r.headers.get('location')) && r.headers.get('location').startsWith(api.url), r.headers.get('location'));
  await fetchP(api.url + '/_test/change', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: a.id, sin_telefono: true})});
  chequea('wa-link with a contact without a phone: 409 conflicto/sin_telefono (backend diagnosis, after the audio guard)', (await cod(await post(`ho\u0079/${a.id}/wa-link`, {sello: a.borrador_sello}, tok))) === '409 conflicto/sin_telefono');
  await fetchP(api.url + '/_test/change', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: a.id, sin_telefono: false})});
  chequea('wa-link with audio_revisado false: 409 conflicto/audio_sin_revisar', (await cod(await post(`ho\u0079/${b.id}/wa-link`, {sello: b.borrador_sello}, tok))) === '409 conflicto/audio_sin_revisar');
  chequea('wa-link without seal (empty body): 422 datos_mal/sello_ausente', (await cod(await u(`ho\u0079/${a.id}/wa-link`, {method: 'POST', headers: {Authorization: 'Bearer ' + tok}}))) === '422 datos_mal/sello_ausente');
  chequea('estado with a foreign word: 422 datos_mal', (await cod(await post(`ho\u0079/${a.id}/estado`, {estado: 'enviada'}, tok))) === '422 datos_mal');
  r = await post(`ho\u0079/${a.id}/borrador`, {texto: 'Hi, [Tel\u00e9fono] and [telefono] are not marks.', sello: a.borrador_sello}, tok);
  chequea('draft with `[Tel\u00e9fono]` or `[telefono]` (other capital or no accent): not a mark, 200 (\u0068oy_borrador.md)', r.status === 200, String(r.status));
  chequea('draft with `[tel\u00e9fono]`: 422 datos_mal/borrador_\u0063on_marca', (await cod(await post(`ho\u0079/${a.id}/borrador`, {texto: 'Call Jordi on [tel\u00e9fono]', sello: (await r.json()).borrador_sello}, tok))) === '422 datos_mal/borrador_\u0063on_marca');
  await fetchP(api.url + '/_test/change', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: a.id, texto: 'Call me on 612 345 678 today.'})});
  r = await post(`ho\u0079/${a.id}/enviado`, null, tok, {body: ''}); const env = await r.json();
  chequea('\u0065nviado: texto_\u0065nviado comes out REDACTED (the raw phone number does not come out), as \u0068oy_envio.md says', r.status === 200 && env.texto_enviado === 'Call me on [tel\u00e9fono] today.' && !/\d{3}/.test(env.texto_enviado), JSON.stringify(env));
  const FRACC = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}[+-]\d\d:\d\d$/;
  chequea('`actualizado` of ho\u0079 and `\u0065nviado_en` carry microseconds with an offset (`13:07:00.939164+01:00`), like the real one', FRACC.test(hoy.actualizado) && FRACC.test(env.enviado_en), `${hoy.actualizado} · ${env.enviado_en}`);
  const e1 = await (await post(`ho\u0079/${c.id}/estado`, {estado: 'hecha'}, tok)).json(), e2 = await post(`ho\u0079/${c.id}/estado`, {estado: 'hecha'}, tok), e2j = await e2.json();
  chequea('repeating an already applied `estado`: 200 with the SAME `actualizado` (\u0068oy_estado.md, Idempotency)', e2.status === 200 && !!e1.actualizado && e2j.actualizado === e1.actualizado && FRACC.test(e1.actualizado), `${e1.actualizado} · ${e2j.actualizado}`);
  const rs1 = await (await post(`ho\u0079/${a.id}/resultado`, {resultado: 'reply'}, tok)).json(), rs2 = await (await post(`ho\u0079/${a.id}/resultado`, {resultado: 'reply'}, tok)).json();
  chequea('repeating the same `resultado`: the SAME `actualizado`; a different result: 409 with motivo', !!rs1.actualizado && rs2.actualizado === rs1.actualizado && (await cod(await post(`ho\u0079/${a.id}/resultado`, {resultado: 'visit'}, tok))) === '409 conflicto/resultado_ya_registrado');
  chequea('the 409s of the POSTs always carry `motivo` (estado, wa-link, \u0065nviado on a resolved one); the 409 of GET ho\u0079/{id} does NOT carry it (\u0068oy_id.md)',
    (await cod(await post(`ho\u0079/${c.id}/estado`, {estado: 'mal'}, tok))) === '409 conflicto/ya_resuelta' && (await cod(await post(`ho\u0079/${c.id}/wa-link`, {sello: 'x'}, tok))) === '409 conflicto/ya_resuelta' &&
    (await cod(await post(`ho\u0079/${c.id}/resultado`, {resultado: 'reply'}, tok))) === '409 conflicto/ya_resuelta' && (await cod(await get(`hoy/${c.id}`, tok))) === '409 conflicto');
  const l1 = await (await get('leido?caso=sin_hoy', tok)).json(), l0 = await (await get('leido', tok)).json();
  chequea('leido can arrive as {canales: []} WITHOUT the `ho\u0079` key; the normal one carries it', JSON.stringify(l1) === '{"canales":[]}' && !('hoy' in l1) && !!l0.hoy && !/\.\d{6}/.test(JSON.stringify(l0)));
  const f = {};
  for (const k of [401, 404, 409, 422, 500]) f[k] = await cod(await get('hoy?forzar=' + k, tok));
  chequea('errors forced by query: 401 · 404 · 409 · 422 · 500', f[401] === '401 sin_sesion' && f[404] === '404 no_existe' && f[409] === '409 conflicto' && f[422] === '422 datos_mal' && f[500] === '500 fallo', JSON.stringify(f));
  chequea('forced 503: 503 fallo (database down)', (await cod(await get('ho\u0079?forzar=503', tok))) === '503 fallo');
  chequea('forced by X-Forzar header and with motivo', (await cod(await u('hoy', {headers: {'X-Forzar': '500'}}))) === '500 fallo' && (await cod(await get('hoy?forzar=409&motivo=audio_sin_revisar', tok))) === '409 conflicto/audio_sin_revisar');
  r = await u('hoy', {method: 'OPTIONS', headers: {Origin: 'http://otro.test', 'Access-Control-Request-Method': 'GET'}});
  chequea('OPTIONS from another origin: no Access-Control-Allow-Origin', r.status === 204 && !r.headers.get('access-control-allow-origin'));
  chequea('salir: 200 {cerrada: true} and the token is dead (401)', (await (await post('sesion/salir', null, tok, {body: ''})).json()).cerrada === true && (await cod(await get('hoy', tok))) === '401 sin_sesion');
}

// Fase 1: VETA.api con app y API en orígenes distintos. `app` sirve la maqueta; `api` es el API falso con CORS para `app`.
async function parteC(app, api, muerta) {
  const navegador = await chromium.launch(), peticiones = [], errores = [];
  const reinicia = () => fetchP(api.url + '/_test/reset', {method: 'POST'});
  try {
    await reinicia();
    const pg = await navegador.newPage();
    await pg.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    pg.on('request', r => { if (esApi(r)) peticiones.push(r.method() + ' ' + r.url()); });
    pg.on('pageerror', e => errores.push('pageerror: ' + e.message));
    await pg.goto(`${app.url}/c/en/index.html`);
    const ev = (f, a) => pg.evaluate(f, a);
    // cada intento devuelve lo que resolvió o el error normalizado
    const intenta = (js, a) => pg.evaluate(async ([cuerpo, arg]) => { try { return {ok: await (new Function('VETA', 'arg', 'return (' + cuerpo + ')'))(VETA, arg)}; } catch (e) { return {err: e}; } }, [js, a]);
    chequea('with VETA_API_BASE: VETA.api.activa() is true and there is no session yet', (await ev(() => VETA.api.activa() && !VETA.api.haySesion())) === true);
    chequea('negative detector: with a base defined, VETA_API_BASE is visible to the part A check', await ev(() => typeof window.VETA_API_BASE === 'string'));
    // (c) el detector de «sin peticiones a /api/» SÍ cuenta cuando hay base y una llamada
    const antes = peticiones.length; await intenta('VETA.api.hoy()');
    chequea('negative detector: with a base defined, a call does count requests to /api/', peticiones.length > antes, `${peticiones.length - antes} new`);
    let r = await intenta("VETA.api.entrar('agent@test.local', 'wrong')");
    chequea('signing in with wrong credentials: rejects {401, sin_sesion} and there is no token', r.err && r.err.estado === 401 && r.err.codigo === 'sin_sesion' && !(await ev(() => VETA.api.haySesion())), JSON.stringify(r.err));
    r = await intenta("VETA.api.entrar('agent@test.local', 'test-1234')");
    const tok = await pg.evaluate(() => sessionStorage.getItem('veta_api_v1'));
    chequea('good sign-in: returns yo and stores the token in sessionStorage', r.ok && r.ok.yo && r.ok.yo.papel === 'agente' && typeof tok === 'string' && tok.length > 8 && (await ev(() => VETA.api.haySesion())), `keys ${r.ok && Object.keys(r.ok)}`);
    r = await intenta('VETA.api.yo()');
    chequea('yo(): 200 with the agent', r.ok && r.ok.papel === 'agente');
    r = await intenta('VETA.api.hoy()');
    chequea('ho\u0079(): 3 cards with eleven keys', r.ok && r.ok.tarjetas.length === 3 && r.ok.tarjetas.every(t => JSON.stringify(Object.keys(t)) === JSON.stringify(ONCE)));
    const [a, , c] = r.ok.tarjetas; // c: sin cita ni sello (b tiene el audio sin revisar y no admite estado)
    const fine = {};
    fine.tarjeta = (await intenta('VETA.api.tarjeta(arg)', a.id)).ok;
    fine.guardar = (await intenta('VETA.api.guardarBorrador(arg[0], "Hi, I will call you tomorrow.", arg[1])', [a.id, a.borrador_sello])).ok;
    fine.estado = (await intenta('VETA.api.estado(arg,"no-hace-falta")', c.id)).ok;
    const wl = (await intenta('VETA.api.waLink(arg[0],arg[1])', [a.id, fine.guardar && fine.guardar.borrador_sello])).ok;
    fine.enviado = (await intenta('VETA.api.enviado(arg)', a.id)).ok;
    fine.resultado = (await intenta('VETA.api.resultado(arg,"reply")', a.id)).ok;
    fine.aprender = (await intenta('VETA.api.aprender(arg,"siempre")', a.id)).ok;
    fine.leido = (await intenta('VETA.api.leido()')).ok; fine.vetaHoy = (await intenta('VETA.api.vetaHoy()')).ok;
    chequea('thin functions: tarjeta, guardarBorrador (new seal), estado, waLink, \u0065nviado, resultado, aprender, leido, vetaHoy',
      fine.tarjeta && fine.tarjeta.id === a.id && fine.guardar && fine.guardar.borrador_sello && fine.estado && fine.estado.estado === 'no-hace-falta' && wl && wl.abrir === '/api/v1/abrir/wa' && wl.vale &&
      fine.enviado && fine.enviado.estado === 'enviada' && fine.resultado && fine.resultado.resultado === 'reply' && fine.aprender && fine.aprender.registrado === true && fine.leido && fine.leido.hoy && fine.vetaHoy && fine.vetaHoy.cerradas === 3, JSON.stringify(fine).slice(0, 200));
    const reg = await (await fetchP(api.url + '/_test/log')).json();
    const sinCuerpo = reg.find(x => x.ruta.endsWith('/enviado'));
    chequea('rutas y cuerpos exactos: enviado sin cuerpo, borrador {texto, sello}, wa-link {sello}, estado {estado}', sinCuerpo && sinCuerpo.metodo === 'POST' && sinCuerpo.cuerpo === '' &&
      reg.some(x => x.ruta === `/api/v1/ho\u0079/${a.id}/borrador` && x.cuerpo === JSON.stringify({texto: 'Hi, I will call you tomorrow.', sello: a.borrador_sello})) &&
      reg.some(x => x.ruta === `/api/v1/ho\u0079/${a.id}/wa-link` && x.cuerpo === JSON.stringify({sello: fine.guardar.borrador_sello})) && reg.some(x => x.ruta === `/api/v1/ho\u0079/${c.id}/estado` && x.cuerpo === '{"estado":"no-hace-falta"}') && sinCuerpo.bearer && reg.filter(x => /\/(borrador|estado|wa-link)$/.test(x.ruta)).every(x => x.bearer && /^application\/json/.test(x.tipo)));
    // errores: el token se pierde solo con el 401, así que el 401 va el último
    await reinicia(); await intenta("VETA.api.entrar('agent@test.local', 'test-1234')");
    const f = {};
    for (const k of [404, 409, 422, 500]) { const e = (await intenta(`VETA.api.pide('GET','ho\u0079?forzar=${k}')`)).err; f[k] = e && e.estado + ' ' + e.codigo; }
    chequea('forced errors 404 · 409 · 422 · 500: their status and their codigo', f[404] === '404 no_existe' && f[409] === '409 conflicto' && f[422] === '422 datos_mal' && f[500] === '500 fallo', JSON.stringify(f));
    const e409 = (await intenta("VETA.api.pide('GET','ho\u0079?forzar=409&motivo=audio_sin_revisar')")).err;
    const e422 = (await intenta('VETA.api.estado(arg,"enviada")', a.id)).err;
    chequea('error with motivo and with fields: they are read from the body of the contract', e409 && e409.motivo === 'audio_sin_revisar' && e422 && e422.campos && e422.campos[0].campo === 'estado' && e422.motivo === null, JSON.stringify([e409, e422]));
    const web = (await intenta("VETA.api.pide('POST', 'abrir/wa?forzar=500', undefined)")).err, noJson = (await intenta("VETA.api.pide('GET','abrir/wa')")).err; // página HTML 404 (no JSON)
    chequea('non-JSON body or unexpected status: codigo fallo, with its status', web && web.codigo === 'fallo' && web.estado === 500 && noJson && noJson.codigo === 'fallo' && noJson.estado === 404, JSON.stringify([web, noJson]));
    const e401 = (await intenta("VETA.api.pide('GET','ho\u0079?forzar=401')")).err;
    chequea('401: rejects sin_sesion and the token disappears (memory and sessionStorage)', e401 && e401.estado === 401 && e401.codigo === 'sin_sesion' && !(await ev(() => VETA.api.haySesion())) && (await ev(() => sessionStorage.getItem('veta_api_v1'))) === null);
    // sesión nueva: el token sobrevive a una recarga y no está ni en la URL ni en localStorage
    await reinicia(); await intenta("VETA.api.entrar('agent@test.local', 'test-1234')");
    const t2 = await ev(() => sessionStorage.getItem('veta_api_v1'));
    await pg.reload(); await pg.waitForFunction(() => window.VETA && VETA.api);
    r = await intenta('VETA.api.hoy()');
    const ls = await ev(() => JSON.stringify(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
    chequea('the token survives a reload and ho\u0079() still gives 3 cards', r.ok && r.ok.tarjetas.length === 3 && (await ev(() => sessionStorage.getItem('veta_api_v1'))) === t2);
    chequea('the token does not appear in the URL or in localStorage', !!t2 && !pg.url().includes(t2) && !ls.includes(t2) && !reg.some(x => x.ruta.includes(t2)), pg.url());
    // sin red: el API apagado (puerto que acaba de cerrarse) → sin_red, sin excepción cruda
    const e0 = (await pg.evaluate(async b => { const antes = window.VETA_API_BASE; window.VETA_API_BASE = b; try { await VETA.api.hoy(); return 'resolved'; } catch (e) { return e; } finally { window.VETA_API_BASE = antes; } }, muerta)) || {};
    chequea('server switched off: rejects {codigo: sin_red}', e0.codigo === 'sin_red' && e0.estado === 0, JSON.stringify(e0));
    // salir con el servidor apagado: rechaza sin_red tras UN reintento y el token se CONSERVA; la pantalla decide y llama a olvidar()
    const s0 = await pg.evaluate(async b => { const antes = window.VETA_API_BASE; window.VETA_API_BASE = b; let c; try { await VETA.api.salir(); } catch (e) { c = e.codigo; }
      const t = {c, hay: VETA.api.haySesion(), st: sessionStorage.getItem('veta_api_v1')};
      if (typeof VETA.api.olvidar === 'function') VETA.api.olvidar();
      window.VETA_API_BASE = antes; return Object.assign(t, {hay2: VETA.api.haySesion(), st2: sessionStorage.getItem('veta_api_v1')}); }, muerta);
    chequea('salir with the server switched off: rejects sin_red, keeps the token and olvidar() deletes it', s0.c === 'sin_red' && s0.hay === true && typeof s0.st === 'string' && s0.hay2 === false && s0.st2 === null, JSON.stringify(s0));
    await reinicia(); await intenta("VETA.api.entrar('agent@test.local', 'test-1234')");
    r = await intenta('VETA.api.salir()');
    chequea('good salir: {cerrada: true} and no token', r.ok && r.ok.cerrada === true && !(await ev(() => VETA.api.haySesion())));
    // abrirWa: formulario POST con `target` (la pantalla abre la ventana con nombre en el mismo toque), solo el campo vale, sin Bearer
    await reinicia(); await intenta("VETA.api.entrar('agent@test.local', 'test-1234')");
    const h = (await intenta('VETA.api.hoy()')).ok.tarjetas[0];
    const w = (await intenta('VETA.api.waLink(arg[0],arg[1])', [h.id, h.borrador_sello])).ok;
    const urlApp = pg.url(), formas = await ev(() => document.forms.length);
    const [pop, lanzo] = await Promise.all([pg.waitForEvent('popup', {timeout: 4000}).catch(() => null),
      ev(([x, v]) => { window.open('', 'veta_wa_prueba'); return VETA.api.abrirWa(x, v, 'veta_wa_prueba'); }, [w.abrir, w.vale]).catch(() => 'context destroyed')]);
    const llego = pop ? await pop.waitForURL(u => u.origin === api.url && u.pathname === '/_test/stub/wa', {timeout: 4000}).then(() => true, () => false) : false;
    const reg2 = await (await fetchP(api.url + '/_test/log')).json(), post = reg2.filter(x => x.ruta === '/api/v1/abrir/wa').pop();
    chequea('abrirWa: sends the form to the named window (the window itself does not navigate), only the vale field, no Bearer, and removes the form',
      lanzo === true && llego && pg.url() === urlApp && (await ev(() => document.forms.length)) === formas && post && post.metodo === 'POST' && post.bearer === false && /^application\/x-www-form-urlencoded/.test(post.tipo) && post.cuerpo === 'vale=' + encodeURIComponent(w.vale),
      `lanzo=${lanzo} llego=${llego} app=${pg.url()} · ${JSON.stringify(post)}`);
    chequea('phase 1: no page errors', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// Fase 1 (cierre): defectos hallados en la verificación independiente de api.js. Cada caso usa una página propia: si falla, no arrastra a los demás.
async function parteD(app, api) {
  const navegador = await chromium.launch(), K = 'veta_api_v1';
  const reinicia = () => fetchP(api.url + '/_test/reset', {method: 'POST'});
  const nueva = async () => {
    const pg = await navegador.newPage();
    await pg.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    await pg.goto(`${app.url}/c/en/index.html`);
    await pg.evaluate(() => VETA.api.entrar('agent@test.local', 'test-1234'));
    return pg;
  };
  const norm = e => e && e.codigo !== undefined ? {estado: e.estado, codigo: e.codigo} : {raro: String(e)};
  try {
    // 1) un 401 sin el cuerpo del contrato (HTML, vacío, {"detail":..}) cierra la sesión local y sale como sin_sesion
    for (const crudo of ['html', 'vacio', 'detail']) {
      await reinicia(); const pg = await nueva();
      const r = await pg.evaluate(async c => { const e = await VETA.api.pide('GET', 'ho\u0079?forzar=401&crudo=' + c).then(() => 'resolved', x => x); return {e: e && e.codigo !== undefined ? {estado: e.estado, codigo: e.codigo} : String(e), hay: VETA.api.haySesion(), st: sessionStorage.getItem('veta_api_v1')}; }, crudo);
      chequea(`non-contract 401 (${crudo}, e.g. “Not authenticated”): rejects {401, sin_sesion} and deletes the token`, r.e && r.e.estado === 401 && r.e.codigo === 'sin_sesion' && r.hay === false && r.st === null, JSON.stringify(r));
      await pg.close();
    }
    // 2) carrera: el 401 de una petición hecha con el token VIEJO no borra el token NUEVO
    await reinicia(); let pg = await nueva();
    let r = await pg.evaluate(async () => {
      const t1 = sessionStorage.getItem('veta_api_v1');
      const lenta = VETA.api.pide('GET', 'ho\u0079?forzar=401&lento=500').then(() => 'resolved', e => e);
      await new Promise(x => setTimeout(x, 100));
      const t2 = (await VETA.api.entrar('agent@test.local', 'test-1234')).token, e = await lenta;
      return {cambio: t1 !== t2, e: e && e.estado, hay: VETA.api.haySesion(), nuevo: sessionStorage.getItem('veta_api_v1') === t2};
    });
    chequea('race: a 401 from the request with the old token does not delete the new token', r.cambio && r.e === 401 && r.hay === true && r.nuevo === true, JSON.stringify(r));
    await pg.close();
    // 2b) lo mismo con salir(): su respuesta tardía no borra el token de una sesión nueva
    await reinicia(); pg = await nueva();
    await pg.route(u => u.pathname === '/api/v1/sesion/salir', async ro => { await new Promise(x => setTimeout(x, 500)); await ro.continue().catch(() => {}); });
    r = await pg.evaluate(async () => {
      const lenta = VETA.api.salir().then(() => 'resolved', e => e);
      await new Promise(x => setTimeout(x, 150));
      const t2 = (await VETA.api.entrar('agent@test.local', 'test-1234')).token, e = await lenta;
      return {e: e && e.codigo !== undefined ? e.codigo : e, hay: VETA.api.haySesion(), nuevo: sessionStorage.getItem('veta_api_v1') === t2};
    });
    chequea('race: salir() with the old token does not delete the token of the new session', r.hay === true && r.nuevo === true, JSON.stringify(r));
    await pg.close();
    // 4) salir: borra solo con 200 o 401; UN reintento ante 5xx/sin_red; olvidar() es el borrado local
    const pruebaSalir = async (nombre, guion, espera) => {
      await reinicia(); const p = await nueva(); let n = 0;
      await p.route(u => u.pathname === '/api/v1/sesion/salir', ro => { if (ro.request().method() !== 'POST') return ro.fallback(); n++; return guion(n, ro); });
      const x = await p.evaluate(async () => { const e = await VETA.api.salir().then(d => ({ok: d}), z => z); return {e: e && e.ok ? 'ok:' + JSON.stringify(e.ok) : (e && e.codigo !== undefined ? e.estado + ' ' + e.codigo : String(e)), hay: VETA.api.haySesion(), st: sessionStorage.getItem('veta_api_v1') !== null}; });
      const o = await p.evaluate(() => { if (typeof VETA.api.olvidar !== 'function') return 'without olvidar'; VETA.api.olvidar(); return {hay: VETA.api.haySesion(), st: sessionStorage.getItem('veta_api_v1')}; });
      chequea(nombre, espera(x, n, o), JSON.stringify({x, n, o})); await p.close();
    };
    const cors = {'Access-Control-Allow-Origin': app.url};
    await pruebaSalir('salir with 5xx every time: ONE retry (2 requests), rejects 500, keeps the token and olvidar() deletes it',
      (n, ro) => ro.fulfill({status: 500, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo"}}'}),
      (x, n, o) => n === 2 && x.e === '500 fallo' && x.hay === true && x.st === true && o && o.hay === false && o.st === null);
    await pruebaSalir('salir with 5xx and then 200: the retry closes it properly and deletes the token',
      (n, ro) => n === 1 ? ro.fulfill({status: 503, contentType: 'text/html', headers: cors, body: '<p>no</p>'}) : ro.continue(),
      (x, n) => n === 2 && /^ok:.*"cerrada":true/.test(x.e) && x.hay === false && x.st === false);
    await pruebaSalir('salir with a 4xx other than 401 (409): rejects without retrying and keeps the token',
      (n, ro) => ro.fulfill({status: 409, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"conflicto"}}'}),
      (x, n) => n === 1 && x.e === '409 conflicto' && x.hay === true && x.st === true);
    await pruebaSalir('salir with 401 (session already dead, HTML body): rejects sin_sesion and deletes the token',
      (n, ro) => ro.fulfill({status: 401, contentType: 'text/html', headers: cors, body: '<p>no</p>'}),
      (x, n) => n === 1 && x.e === '401 sin_sesion' && x.hay === false && x.st === false);
    // 5) un cuerpo que no se puede serializar rechaza con fallo, sin excepción síncrona y sin temporizador vivo
    await reinicia(); pg = await nueva();
    r = await pg.evaluate(async () => {
      const vivos = new Set(), st = window.setTimeout, ct = window.clearTimeout;
      window.setTimeout = (f, ms, ...a) => { const id = st(f, ms, ...a); if (ms === 15000) vivos.add(id); return id; };
      window.clearTimeout = id => { vivos.delete(id); return ct(id); };
      const ciclo = {}; ciclo.yo = ciclo; let res;
      try { res = await VETA.api.pide('POST', 'hoy/x/borrador', ciclo).then(() => 'resolved', e => e); } catch (e) { res = 'threw: ' + String(e); }
      window.setTimeout = st; window.clearTimeout = ct;
      return {res: res && res.codigo !== undefined ? {estado: res.estado, codigo: res.codigo} : res, vivos: vivos.size};
    });
    chequea('cyclic body: rejects {0, fallo} (without throwing) and leaves no timer alive', r.res && r.res.codigo === 'fallo' && r.res.estado === 0 && r.vivos === 0, JSON.stringify(r));
    await pg.close();
    // 3 y 6) abrirWa: sin destino no envía; solo se envía al origen de la base y a /api/v1/abrir/wa
    const registroAbrir = async () => (await (await fetchP(api.url + '/_test/log')).json()).filter(x => /abrir\/wa/.test(x.ruta)).length;
    const intentoAbrir = async (abrir, conDestino) => {
      await reinicia(); const p = await nueva(), otras = [];
      const w = await p.evaluate(async () => { const h = (await VETA.api.hoy()).tarjetas[0]; return VETA.api.waLink(h.id, h.borrador_sello); });
      p.context().on('request', q => { const u = new URL(q.url()); if (/evil\.test|abrir|otra/.test(u.href) && q.method() === 'POST') otras.push(q.method() + ' ' + q.url()); });
      const res = await p.evaluate(([x, v, d]) => { window.open('', 'veta_wa_prueba'); return d ? VETA.api.abrirWa(x, v, 'veta_wa_prueba') : VETA.api.abrirWa(x, v); }, [abrir === null ? w.abrir : abrir, w.vale, conDestino]).catch(() => 'context destroyed (it navigated)');
      await new Promise(x => setTimeout(x, 400));
      const out = {res, otras, enServidor: await registroAbrir()}; await p.close(); return out;
    };
    let o = await intentoAbrir(null, false);
    chequea('abrirWa without a destination: returns false and sends nothing', o.res === false && o.otras.length === 0 && o.enServidor === 0, JSON.stringify(o));
    for (const malo of ['https://evil.test/x', '//evil.test/x', '/otra/ruta', '/api/v1/abrir/wa/../otra', 'http://127.0.0.1:1/api/v1/abrir/wa']) {
      o = await intentoAbrir(malo, true);
      chequea(`abrirWa rejects the destination “${malo}”: false and no submission`, o.res === false && o.otras.length === 0 && o.enServidor === 0, JSON.stringify(o));
    }
  } finally { await navegador.close(); }
}


// Fase 2: entrar y salir de verdad con el formulario de correo de #/entrar, contra VETA.api (app y API en orígenes distintos)
async function parteE(app, api) {
  const navegador = await chromium.launch(), errores = [];
  const reinicia = () => fetchP(api.url + '/_test/reset', {method: 'POST'});
  const cors = {'Access-Control-Allow-Origin': app.url};
  const nueva = async () => { const c = await navegador.newContext(), p = await c.newPage(); await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    p.on('pageerror', e => errores.push('pageerror: ' + e.message)); await p.goto(`${app.url}/c/en/index.html`); await p.waitForSelector('#c-correo'); return p; };
  const llena = async (p, c, k, z = '') => { await p.fill('#c-correo', c); await p.fill('#c-clave-e', k); await p.fill('#c-codigo', z); };
  const err = p => p.evaluate(() => { const e = document.getElementById('cn-err'); return e && !e.hidden ? e.textContent : ''; });
  const vals = p => p.evaluate(() => ['c-correo', 'c-clave-e', 'c-codigo'].map(i => (document.getElementById(i) || {}).value));
  const FALLO = 'Something went wrong on our side. Try again in a little while.';
  try {
    await reinicia(); let p = await nueva();
    chequea('with a server and no session: the app opens at #/entrar with the email form and no example accounts or demo notice',
      (await p.evaluate(() => location.hash)) === '#/entrar' && !(await p.$('[data-accion=papel]')) && !(await p.$('.port-aviso')) && !!(await p.$('#c-codigo')), await p.evaluate(() => location.hash));
    chequea('the second-step field is called “Second-step code (if you have one)”', /Second-step code \(if you have one\)/.test(await p.innerText('.c-entrar-campos')));
    await p.evaluate(() => { location.hash = '#/inicio'; }); await p.waitForTimeout(300);
    chequea('without a session, typing #/inicio by hand does not get in: it stays on Sign in', (await p.evaluate(() => location.hash)) === '#/entrar' && !!(await p.$('#c-correo')));
    // credencial mala: una sola frase, sin distinguir causa, y el correo queda escrito
    await llena(p, 'agent@test.local', 'mala'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => { const e = document.getElementById('cn-err'); return e && !e.hidden; });
    chequea('bad credential (401 sin_sesion): “The email or password is not correct.”, it stays on Sign in with the email typed', (await err(p)) === 'The email or password is not correct.' && (await vals(p))[0] === 'agent@test.local' && (await p.evaluate(() => location.hash)) === '#/entrar', await err(p));
    await llena(p, 'other@test.local', 'test-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /is not correct/.test((document.getElementById('cn-err') || {}).textContent || ''));
    chequea('an email that does not exist: the same sentence (it does not tell the cause)', (await err(p)) === 'The email or password is not correct.');
    await llena(p, 'unregistered@test.local', 'test-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /cannot sign in to the app yet/.test((document.getElementById('cn-err') || {}).textContent || ''));
    chequea('401 segundo_paso: “This account cannot sign in to the app yet. Use the web.” and it does not get in', (await err(p)) === 'This account cannot sign in to the app yet. Use the web.' && !(await p.evaluate(() => VETA.api.haySesion())));
    await llena(p, 'agent@test.local', ''); await p.click('[data-accion=entrar]');
    chequea('empty password: “Some details are not valid. Password.” without painting raw field names', (await err(p)) === 'Some details are not valid. Password.', await err(p));
    // base caída: 503 fallo, sin sesión, sin culpar a la contraseña, sin borrar lo tecleado y con reintento
    let n503 = 0;
    await p.route(u => u.pathname === '/api/v1/sesion', ro => { if (ro.request().method() !== 'POST') return ro.fallback(); n503++; return ro.fulfill({status: 503, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo","mensaje":"x"}}'}); });
    await llena(p, 'agent@test.local', 'test-1234', '123456'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /went wrong/.test((document.getElementById('cn-err') || {}).textContent || ''), null, {timeout: 4000}).catch(() => {});
    chequea('503 fallo when signing in: “Something went wrong on our side…”, NOT “email or password”, no session, and what was typed is kept (email, password and code)',
      (await err(p)) === FALLO && !/password/i.test(await err(p)) && !(await p.evaluate(() => VETA.api.haySesion())) && JSON.stringify(await vals(p)) === JSON.stringify(['agent@test.local', 'test-1234', '123456']), JSON.stringify([await err(p), await vals(p)]));
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => n => true, 0).catch(() => {}); await p.waitForTimeout(300);
    chequea('503: it can be retried (the button stays alive and the second request goes out)', n503 === 2 && (await err(p)) === FALLO, `requests ${n503}`);
    await p.unrouteAll({behavior: 'ignoreErrors'});
    // sin red: frase propia, sin borrar nada
    await p.route(u => u.pathname === '/api/v1/sesion', ro => { if (ro.request().method() !== 'POST') return ro.fallback(); return ro.abort(); });
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /No connection/.test((document.getElementById('cn-err') || {}).textContent || ''));
    chequea('no network when signing in: “No connection. Try again when you have a signal.”, without touching what was written', (await err(p)) === 'No connection. Try again when you have a signal.' && JSON.stringify(await vals(p)) === JSON.stringify(['agent@test.local', 'test-1234', '123456']));
    await p.unrouteAll({behavior: 'ignoreErrors'});
    // credenciales buenas: Hoy, sin nada de la maqueta
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio');
    await p.waitForSelector('.r7-hola-t');
    const cuerpo = await p.innerText('body'), tok = await p.evaluate(() => sessionStorage.getItem('veta_api_v1'));
    chequea('good credentials: reaches Today (#/inicio) with “Hello.” without a name, today\'s date and nothing from the mock-up (no Laura, no example cards)',
      (await p.innerText('.r7-hola-t')) === 'Hello.' && !/Laura|Montse|Sergi|Núria|Pere/.test(cuerpo) && !(await p.$('article.hy-tj:not(.cn-tj)')) && /\d/.test(await p.innerText('.r7-hola-d')), cuerpo.slice(0, 120));
    chequea('the session: the token lives in sessionStorage and not in localStorage or in the URL', !!tok && (await p.evaluate(t => !JSON.stringify(localStorage).includes(t) && !location.href.includes(t), tok)));
    chequea('with a server, there is no bottom bar or menu (it was all mock-up)', await p.evaluate(() => getComputedStyle(document.getElementById('barra')).display === 'none' && getComputedStyle(document.getElementById('lateral')).display === 'none'));
    await p.reload(); await p.waitForSelector('.r7-hola-t');
    chequea('reloading keeps the session (it stays on Today and with a token)', (await p.evaluate(() => location.hash)) === '#/inicio' && (await p.evaluate(() => VETA.api.haySesion())));
    await p.evaluate(() => { location.hash = '#/clientes'; }); await p.waitForTimeout(300);
    chequea('with a session, a mock-up route (#/clientes) typed by hand ends on Today', (await p.evaluate(() => location.hash)) === '#/inicio');
    // Cuenta y salir
    await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.waitForSelector('[data-accion=cierra-sesion]');
    const cu = await p.innerText('body');
    chequea('Account: the office the server says, “Sign out” and the fixed line; nothing from the mock-up', /Test office/.test(cu) && /This also signs you out on the web and on your other devices\./.test(cu) && !/Laura|Language|Disconnect WhatsApp/.test(cu), cu.slice(0, 160));
    await p.click('[data-accion=cierra-sesion]'); await p.waitForFunction(() => location.hash === '#/entrar'); await p.waitForSelector('#c-correo');
    const reg = await (await fetchP(api.url + '/_test/log')).json();
    chequea('salir: calls POST sesion/salir, deletes the token and goes back to Sign in without a sentence', reg.some(x => x.metodo === 'POST' && /sesion\/salir$/.test(x.ruta)) && (await p.evaluate(() => sessionStorage.getItem('veta_api_v1'))) === null && (await err(p)) === '');
    await p.reload(); await p.waitForSelector('#c-correo');
    chequea('after signing out, reloading does not recover the session', (await p.evaluate(() => location.hash)) === '#/entrar' && !(await p.evaluate(() => VETA.api.haySesion())));
    // salir con el servidor caído: sale en local y lo dice
    await llena(p, 'agent@test.local', 'test-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.r7-yo');
    await p.route(u => u.pathname === '/api/v1/sesion/salir', ro => ro.fulfill({status: 503, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo"}}'}));
    await p.click('.r7-yo'); await p.waitForSelector('[data-accion=cierra-sesion]'); await p.click('[data-accion=cierra-sesion]'); await p.waitForFunction(() => location.hash === '#/entrar'); await p.waitForSelector('#cn-err:not([hidden])');
    chequea('salir with 5xx: it signs out on this device and says “You have signed out on this device…”', /^You have signed out on this device\. We could not sign you out/.test(await err(p)) && !(await p.evaluate(() => VETA.api.haySesion())), await err(p));
    await p.unrouteAll({behavior: 'ignoreErrors'});
    // 401 en una ruta con sesión: «Tu sesión ha caducado»
    await llena(p, 'agent@test.local', 'test-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio');
    await p.evaluate(() => { VETA.api.yo().catch(() => VETA.sesionCaducada()); }); // una lectura cualquiera con el token ya muerto
    await fetchP(api.url + '/_test/reset', {method: 'POST'});
    await p.evaluate(() => VETA.api.yo().catch(() => VETA.sesionCaducada())); await p.waitForFunction(() => location.hash === '#/entrar'); await p.waitForSelector('#cn-err:not([hidden])');
    chequea('401 with a session: back to Sign in with “Your session has expired. Sign in again.”', (await err(p)) === 'Your session has expired. Sign in again.' && !(await p.evaluate(() => VETA.api.haySesion())), await err(p));
    chequea('no page errors in the whole of phase 2', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}


// Fase 3: la lista de Hoy leída del servidor (GET hoy), con la app y el API en orígenes distintos
async function parteF(app, api) {
  const navegador = await chromium.launch(), errores = [];
  const cors = {'Access-Control-Allow-Origin': app.url};
  const T = (i, extra = {}) => Object.assign({id: 'abcdefghijklmnopqrstuvwx' + (i < 10 ? '2' + i : '' + i).slice(-2).replace(/[01]/g, '3'), orden: i, tipo: 'seller', nombre: 'Name ' + i, motivo: 'Follow-up', estado: 'pendiente',
    cita: {texto: '«Cita ' + i + '»', fecha: '2026-11-0' + (i % 9 + 1) + 'T11:0' + (i % 9) + ':00+01:00', mensaje: 'm'.repeat(26), chat: 'c'.repeat(26)}, borrador: 'b', borrador_integro: true, borrador_sello: null, audio_revisado: null}, extra);
  const sirve = (p, cuerpo, status = 200) => p.route(u => u.pathname === '/api/v1/hoy', ro => ro.request().method() !== 'GET' ? ro.fallback()
    : ro.fulfill({status, contentType: 'application/json', headers: cors, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)}));
  const entra = async (p, esperaLista = true) => { await p.goto(`${app.url}/c/en/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agent@test.local'); await p.fill('#c-clave-e', 'test-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); if (esperaLista) await p.waitForFunction(() => document.querySelector('.cn-lista, .cn-estado:not([aria-busy])') || (document.querySelector('.r7-hola-f') || {}).textContent); };
  const nueva = async (inicio) => { await fetchP(api.url + '/_test/reset', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage();
    await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); if (inicio) await inicio(p); return p; };
  const frase = p => p.innerText('.r7-hola-f');
  try {
    // 1) el servidor falso: tres tarjetas, en su orden, con sus textos literales
    let p = await nueva(); await entra(p);
    const tj = await p.$$eval('.cn-tj', l => l.map(a => ({n: a.querySelector('.hy-tj-nom').textContent, m: (a.querySelector('.hy-tj-pasa') || {}).textContent || null, c: (a.querySelector('.cn-cita-t') || {}).textContent || null, f: (a.querySelector('.cn-cita-f') || {}).textContent || null, sin: !!a.querySelector('.cn-sin')})));
    chequea('Today with a server: paints the 3 cards from the server in their order, with name and reason verbatim', tj.length === 3 && tj[0].n === 'Clara Ventura' && tj[0].m === 'Fresh signal (last 7 days)' && tj[1].n === 'Oriol Sala' && tj[1].m === 'Follow-up' && tj[2].n === 'Bertha Ross', JSON.stringify(tj));
    chequea('the quote arrives with its « » and its date composed by the app («27 Nov, 18:42»)', tj[0].c === '«Is the flat on Example Street still available? I would like to see it.»' && tj[0].f === '27 Nov, 18:42' && tj[1].f === '26 Nov, 10:05', JSON.stringify(tj.slice(0, 2)));
    chequea('with a null quote (Bertha): no quote, no date, no reason; the label “No verifiable quote”', tj[2].c === null && tj[2].f === null && tj[2].m === null && tj[2].sin === true);
    chequea('the sentence counts the cards: “You have 3 things today.”', (await frase(p)) === 'You have 3 things today.', await frase(p));
    const cuerpo = await p.innerText('body'), html = await p.evaluate(() => document.querySelector('.cn-lista').innerHTML);
    chequea('no identifier in sight (no 26-character locators, no “chat”, no “message”), no euros, no flat, no badge, no face', !/[a-z2-7]{26}/.test(cuerpo + html.replace(/<[^>]*>/g, ' ')) && !/€|euro/i.test(cuerpo) && !(await p.$('.cn-tj .hy-tj-piso, .cn-tj .v-chapa, .cn-tj .v-cara, .cn-tj .hy-tj-btn')), cuerpo.slice(0, 80));
    chequea('with a server, Today mixes nothing from the mock-up (no strip, no “Pending/Done”, no “Veta did today” strip from the mock-up, no 6 cards; those of phase 6 are rows of server figures)', !(await p.$('.hy-tira, .v-conm, .hy-fin, .v-franja-veta')) && !/Pending|Close the day/.test(cuerpo));
    await p.context().close();
    // 2) orden, claves de más, citas a medias, hay_mas, y texto hostil escapado
    const MAL = '<img src=x onerror="window.__xss=1">&amp;"\'';
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: false, tarjetas: [T(3, {nombre: 'C', clave_nueva: {a: 1}}), T(1, {nombre: MAL, motivo: MAL, cita: Object.assign(T(1).cita, {texto: '«' + MAL + '»'})}),
      T(2, {nombre: 'B', cita: {texto: '«sin fecha»', fecha: null, mensaje: 'm'.repeat(26), chat: 'c'.repeat(26)}, motivo: 'Overdue promise not kept'}),
      T(4, {nombre: 'D', cita: null, motivo: 'Overdue promise not kept'}), {sin: 'id'}, null, 'x'].map(x => x)}));
    await entra(p);
    const r2 = await p.evaluate(() => ({n: [...document.querySelectorAll('.cn-tj .hy-tj-nom')].map(e => e.textContent), imgs: document.querySelectorAll('.cn-lista img, .cn-lista [onerror]').length, xss: window.__xss || 0,
      motivos: [...document.querySelectorAll('.cn-tj')].map(a => (a.querySelector('.hy-tj-pasa') || {}).textContent || null), sin: document.querySelectorAll('.cn-sin').length}));
    chequea('it is ordered by `orden`, unknown keys and cards without an id are ignored, and nothing breaks', JSON.stringify(r2.n) === JSON.stringify([MAL, 'B', 'C', 'D']), JSON.stringify(r2.n));
    chequea('hostile text in name, reason and quote comes out as TEXT: no node created, no script run', r2.imgs === 0 && r2.xss === 0 && r2.motivos[0] === MAL, JSON.stringify({imgs: r2.imgs, xss: r2.xss}));
    chequea('half a quote (no date) or null: no quote and the reason is not asserted (even if the server sends it)', r2.sin === 2 && r2.motivos[1] === null && r2.motivos[3] === null && r2.motivos[2] === 'Follow-up', JSON.stringify(r2.motivos));
    chequea('sentence with 4 cards: “You have 4 things today.”', (await frase(p)) === 'You have 4 things today.', await frase(p));
    await p.context().close();
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: true, tarjetas: [T(1)]})); await entra(p);
    chequea('\u0068ay_mas true: “You have more than 50 things today.” and it does not paint n as a total', (await frase(p)) === 'You have more than 50 things today.', await frase(p)); await p.context().close();
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: false, tarjetas: [T(1)]})); await entra(p);
    chequea('one card: “You have 1 thing today.”', (await frase(p)) === 'You have 1 thing today.', await frase(p)); await p.context().close();
    // fechas de la cita: sin desplazamiento de Madrid o imposibles no se pintan (ni fecha ni motivo)
    const F = f => ({texto: '«x»', fecha: f, mensaje: 'm'.repeat(26), chat: 'c'.repeat(26)});
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: false, tarjetas: [T(1, {cita: F('2026-02-31T10:00:00+01:00')}), T(2, {cita: F('2026-11-27T18:42:00Z')}), T(3, {cita: F('2026-11-27T18:42:00')}),
      T(4, {cita: F('2026-11-27T18:42:00+00:00')}), T(5, {cita: F('2026-07-05T10:00:00+02:00')}), T(6, {cita: F('2025-02-29T10:00:00+01:00')}), T(7, {cita: F('2024-02-29T10:00:00+01:00')})]})); await entra(p);
    const fe = await p.$$eval('.cn-tj', l => l.map(a => ({m: (a.querySelector('.hy-tj-pasa') || {}).textContent || null, f: (a.querySelector('.cn-cita-f') || {}).textContent || null, sin: !!a.querySelector('.cn-sin')})));
    chequea('quote with 31 February, with “Z”, no zone, with +00:00 or with 29 February of a non-leap year: “No verifiable quote”, no date or reason; the valid ones (+02:00, leap year) are painted',
      [0, 1, 2, 3, 5].every(i => fe[i].sin && fe[i].f === null && fe[i].m === null) && fe[4].f === '5 Jul, 10:00' && fe[4].m === 'Follow-up' && fe[6].f === '29 Feb, 10:00', JSON.stringify(fe)); await p.context().close();
    // con servidor el menú lateral (oculto) no se pinta ni descarga la foto de ejemplo
    const fotosCn = [];
    p = await nueva(async q => { q.on('request', x => { if (/perfiles\//.test(x.url())) fotosCn.push(x.url()); }); }); await entra(p);
    await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.waitForTimeout(600);
    chequea('with a server no photo from perfiles/ is downloaded (not even laura.webp) and the side menu is not painted', fotosCn.length === 0 && !(await p.$('#lateral .lat-yo')), fotosCn.join(' | ')); await p.context().close();
    // 3) vacío, cargando, errores
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: false, tarjetas: []})); await entra(p);
    chequea('empty list: “You have nothing pending right now.”, no “0 things” and no cards', (await frase(p)) === 'You have nothing pending right now.' && !(await p.$('.cn-tj')) && !/\b0 things/.test(await p.innerText('body')), await frase(p)); await p.context().close();
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', async ro => { if (ro.request().method() !== 'GET') return ro.fallback(); await new Promise(x => setTimeout(x, 900)); return ro.fallback(); }));
    await p.goto(`${app.url}/c/en/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agent@test.local'); await p.fill('#c-clave-e', 'test-1234'); await p.click('[data-accion=entrar]');
    await p.waitForSelector('.cn-estado[aria-busy]'); const carga = await p.innerText('.cn-estado');
    await p.waitForSelector('.cn-lista');
    chequea('while the list arrives: “Loading…” state (no cards or sentence with n), and then the list', carga === 'Loading…' && (await p.$$('.cn-tj')).length === 3); await p.context().close();
    // errores: 500 → frase de fallo y reintento; 503 no es sesión caducada; sin red → su frase
    let falla = true;
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => { if (ro.request().method() !== 'GET') return ro.fallback(); return falla ? ro.fulfill({status: 500, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo","mensaje":"x"}}'}) : ro.fallback(); }));
    await entra(p, false); await p.waitForSelector('.cn-estado [data-accion=cn-reintenta]');
    chequea('GET ho\u0079 with 500: “Something went wrong on our side…”, no cards, no traceback and with “Try again”; the session goes on', (await p.innerText('.cn-estado p')) === 'Something went wrong on our side. Try again in a little while.' && !(await p.$('.cn-tj')) && (await p.evaluate(() => VETA.api.haySesion())));
    falla = false; await p.click('[data-accion=cn-reintenta]'); await p.waitForSelector('.cn-lista');
    chequea('“Try again” asks again and paints the list', (await p.$$('.cn-tj')).length === 3); await p.context().close();
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => ro.request().method() !== 'GET' ? ro.fallback() : ro.fulfill({status: 503, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo","mensaje":"x"}}'})));
    await entra(p, false); await p.waitForSelector('.cn-estado [data-accion=cn-reintenta]');
    chequea('GET ho\u0079 with 503 (database down): failure sentence, NOT “session expired”, and it does not leave Today', (await p.innerText('.cn-estado p')) === 'Something went wrong on our side. Try again in a little while.' && (await p.evaluate(() => location.hash)) === '#/inicio' && (await p.evaluate(() => VETA.api.haySesion()))); await p.context().close();
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => ro.request().method() !== 'GET' ? ro.fallback() : ro.abort()));
    await entra(p, false); await p.waitForSelector('.cn-estado [data-accion=cn-reintenta]');
    chequea('GET ho\u0079 with no network and nothing read: “No connection. Try again when you have a signal.”', (await p.innerText('.cn-estado p')) === 'No connection. Try again when you have a signal.'); await p.context().close();
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => ro.request().method() !== 'GET' ? ro.fallback() : ro.fulfill({status: 401, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"sin_sesion","mensaje":"x"}}'})));
    await p.goto(`${app.url}/c/en/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agent@test.local'); await p.fill('#c-clave-e', 'test-1234'); await p.click('[data-accion=entrar]');
    await p.waitForSelector('#cn-err:not([hidden])', {timeout: 4000}).catch(() => {});
    chequea('GET ho\u0079 with 401: deletes the session and goes back to Sign in with “Your session has expired. Sign in again.”', (await p.innerText('#cn-err', {timeout: 1000}).catch(() => '(sin aviso)')) === 'Your session has expired. Sign in again.' && (await p.evaluate(() => location.hash)) === '#/entrar' && !(await p.evaluate(() => VETA.api.haySesion()))); await p.context().close();
    // 4) refresco con la lista ya leída: si falla, se conserva y se avisa
    let corta = false;
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => { if (ro.request().method() !== 'GET') return ro.fallback(); return corta ? ro.abort() : ro.fallback(); }));
    await entra(p); await p.evaluate(() => { VETA.hoyRefresca = 80; }); await p.waitForTimeout(400); corta = true; // 80 ms y no 0: con 0 cualquier repintado relanzaría la lectura sin parar
    await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.evaluate(() => VETA.ir('inicio')); await p.waitForSelector('.cn-aviso');
    chequea('refresh with no network and the list already read: it keeps it and says “No connection. What you see may be out of date.”', (await p.innerText('.cn-aviso')) === 'No connection. What you see may be out of date.' && (await p.$$('.cn-tj')).length === 3); await p.context().close();
    // 5) al salir y entrar no queda nada de antes
    p = await nueva(); await entra(p);
    await p.click('.r7-yo'); await p.waitForSelector('[data-accion=cierra-sesion]'); await p.click('[data-accion=cierra-sesion]'); await p.waitForFunction(() => location.hash === '#/entrar'); await p.waitForSelector('#c-correo');
    chequea('after signing out no card is left in the document', !(await p.$('.cn-tj')) && !/Clara Ventura/.test(await p.innerText('body')));
    chequea('no page errors in the whole of phase 3', errores.length === 0, errores.slice(0, 3).join(' | ')); await p.context().close();
  } finally { await navegador.close(); }
}


// Fase 4: el detalle de una tarjeta (GET hoy/{id}) y su mensaje (POST borrador con sello), con la app y el API en orígenes distintos
const intenta = async (nombre, f) => { try { await f(); } catch (e) { chequea(nombre, false, 'exception: ' + String(e && e.message).split('\n')[0]); } };
async function parteG(app, api) {
  const navegador = await chromium.launch(), errores = [], ID = api.ids;
  const cors = {'Access-Control-Allow-Origin': app.url};
  const reg = async () => (await fetchP(api.url + '/_test/log')).json();
  const cambia = o => fetchP(api.url + '/_test/change', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(o)});
  const ERR = (codigo, motivo) => ({error: Object.assign({codigo, mensaje: 'x'}, motivo ? {motivo} : {})});
  const ruta = (p, met, re, status, cuerpo) => p.route(u => re.test(u.pathname), ro => ro.request().method() !== met ? ro.fallback()
    : ro.fulfill({status, contentType: 'application/json', headers: cors, body: JSON.stringify(cuerpo)}));
  const DET = /^\/api\/v1\/hoy\/[a-z2-7]{26}$/, BOR = /^\/api\/v1\/hoy\/[a-z2-7]{26}\/borrador$/;
  const TJ = extra => Object.assign({id: ID.a, orden: 1, tipo: 'seller', nombre: 'Clara Ventura', motivo: 'Follow-up', estado: 'pendiente',
    cita: {texto: '«Hello»', fecha: '2026-11-27T18:42:00+01:00', mensaje: 'm'.repeat(26), chat: 'c'.repeat(26)}, borrador: 'Hello', borrador_integro: true, borrador_sello: 's'.repeat(64), audio_revisado: null}, extra);
  const nueva = async () => { await fetchP(api.url + '/_test/reset', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); return p; };
  const entra = async p => { await p.goto(`${app.url}/c/en/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agent@test.local'); await p.fill('#c-clave-e', 'test-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista'); };
  const LISTO = '.pant-CN1 :is(.cn-cita,.cn-sin,.cn-estado:not([aria-busy]))';
  const abre = async (p, id) => { await p.click(`[data-ir="tarjeta/${id}"]`); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, id); await p.waitForSelector(LISTO); };
  const aEditor = async (p, id) => { await p.click('.pant-CN1 .r7-enlace'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i + '/mensaje', id); await p.waitForSelector('#a-msg'); };
  const ayer = async p => { await p.waitForFunction(() => { const n = document.getElementById('cn-ed-err'); return n && !n.hidden; }); return p.innerText('#cn-ed-err'); };
  const guardaPosts = async () => (await reg()).filter(x => x.metodo === 'POST' && /\/borrador$/.test(x.ruta));
  const FALLO = 'Something went wrong on our side. Try again in a little while.';
  const MAL = '<img src=x onerror="window.__xss=1">&amp;"\'';
  try {
    // 1) abrir la tarjeta desde Hoy: lo que sirve el servidor, y nada más
    await intenta('detalle', async () => {
      const p = await nueva(); await entra(p);
      const botones = await p.$$eval('.cn-tj .cn-abre', l => l.map(b => b.textContent));
      chequea('in Today each card opens by its name (a button with the verbatim name)', JSON.stringify(botones) === JSON.stringify(['Clara Ventura', 'Oriol Sala', 'Bertha Ross']), JSON.stringify(botones));
      await abre(p, ID.a);
      const tx = await p.innerText('.pant-CN1'), titulo = await p.innerText('.cab-t'), sub = await p.innerText('.r7-sub');
      chequea('open card: title = name, subtitle = reason, the quote with its date and “The message” with the verbatim draft', titulo === 'Clara Ventura' && sub === 'Fresh signal (last 7 days)' && /still available/.test(tx) && /27 Nov, 18:42/.test(tx) && /The message/.test(tx) && /Hi Clara, I am writing about the flat on Example Street\./.test(tx), JSON.stringify([titulo, sub, tx.slice(0, 200)]));
      const r = await reg();
      chequea('opening it reads GET ho\u0079/{id} with Bearer (and writes nothing)', r.some(x => x.metodo === 'GET' && x.ruta === '/api/v1/hoy/' + ID.a && x.bearer) && !r.some(x => x.metodo === 'POST' && /\/hoy\//.test(x.ruta)));
      const cuerpo = await p.innerText('body'), html = await p.evaluate(() => document.body.innerHTML.replace(/ data-[a-z-]+="[^"]*"/g, ''));
      chequea('no identifier in sight (no locators, no 64-hex seal, no “chat”, no “message” from the quote), no euros', !/[a-z2-7]{26}/.test(cuerpo) && !/[0-9a-f]{64}/.test(cuerpo + html) && !/€|euro/i.test(cuerpo), cuerpo.slice(0, 100));
      chequea('with a seal “Change the message” is offered', /Change the message/.test(tx));
      await p.goBack(); await p.waitForFunction(() => location.hash === '#/inicio'); await abre(p, ID.c);
      const tc = await p.innerText('.pant-CN1');
      chequea('card with no quote or seal (Bertha): “No verifiable quote”, its message read-only and changing it is NOT offered', /No verifiable quote/.test(tc) && /Hi Bertha/.test(tc) && !/Change the message/.test(tc) && !(await p.$('.pant-CN1 .r7-enlace')), tc.slice(0, 160));
      await p.goBack(); await p.waitForFunction(() => location.hash === '#/inicio'); await abre(p, ID.b);
      const to = await p.innerText('.pant-CN1');
      chequea('revisar_audio card (Oriol): the fixed line “Audio still to review. It is reviewed and sent from the web.”', /Audio still to review\. It is reviewed and sent from the web\./.test(to), to.slice(0, 200));
      await p.context().close();
    });
    // 2) abrir a mano, ruta mal escrita, texto hostil
    await intenta('cold detail', async () => {
      const p = await nueva(); await entra(p);
      await p.evaluate(id => { location.hash = '#/tarjeta/' + id; }, ID.a); await p.waitForSelector(LISTO);
      chequea('cold entry through #/tarjeta/<id> with a session: it loads the card and the arrow goes back to Home', (await p.innerText('.cab-t')) === 'Clara Ventura' && (await p.innerText('.cab-de')) === 'Today' || (await p.innerText('.cab-t')) === 'Clara Ventura', await p.innerText('.cab-de'));
      await p.click('.cab-atras'); await p.waitForFunction(() => location.hash === '#/inicio');
      await p.evaluate(() => { location.hash = '#/tarjeta/no-es-un-localizador'; }); await p.waitForTimeout(300);
      chequea('a locator that is not 26 characters (by hand): it ends on Home and asks for nothing', (await p.evaluate(() => location.hash)) === '#/inicio' && !(await reg()).some(x => /no-es-un/.test(x.ruta)));
      await p.context().close();
    });
    await intenta('hostil', async () => {
      const MAL2 = '</textarea><img src=x onerror="window.__xss=1">';
      const p = await nueva(); await ruta(p, 'GET', DET, 200, TJ({nombre: MAL, motivo: MAL, borrador: MAL2, cita: Object.assign(TJ().cita, {texto: '«' + MAL + '»'})}));
      await entra(p); await p.evaluate(id => { location.hash = '#/tarjeta/' + id; }, ID.a); await p.waitForSelector(LISTO);
      const r = await p.evaluate(() => ({imgs: document.querySelectorAll('img[src="x"], [onerror]').length, xss: window.__xss || 0, t: document.querySelector('.cab-t').textContent, msg: document.querySelector('.cn-msg p').textContent}));
      chequea('hostile text in name, reason, quote and message comes out as TEXT: no node, no script', r.imgs === 0 && r.xss === 0 && r.t === MAL && r.msg === MAL2, JSON.stringify(r));
      await aEditor(p, ID.a);
      const e = await p.evaluate(() => ({v: document.getElementById('a-msg').value, imgs: document.querySelectorAll('img[src="x"], [onerror]').length, xss: window.__xss || 0}));
      chequea('the same text in the writing box: it is the literal value, without closing the box or creating nodes', e.v === MAL2 && e.imgs === 0 && e.xss === 0, JSON.stringify(e));
      await p.context().close();
    });
    // 3) errores al leer la tarjeta
    await intenta('read errors', async () => {
      let p = await nueva(); await entra(p); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'GET', DET, 404, ERR('no_existe'));
      await p.click(`[data-ir="tarjeta/${ID.a}"]`); await p.waitForFunction(() => location.hash === '#/inicio' && !document.querySelector('.cn-estado[aria-busy]')); await p.waitForSelector('.cn-lista');
      const av = await p.evaluate(() => (document.querySelector('.aviso, #aviso, [role=status].aviso') || {}).textContent || document.body.innerText);
      chequea('GET ho\u0079/{id} 404: “This is not on your list.”, back to Today and the card is gone', /This is not on your list\./.test(av) && !(await p.$(`[data-ir="tarjeta/${ID.a}"]`)) && (await p.$$('.cn-tj')).length === 2, (await p.$$('.cn-tj')).length + ' · ' + av.slice(0, 80)); await p.context().close();
      p = await nueva(); await entra(p); await cambia({id: ID.b, estado: 'descartada'}); let n409 = 0; await p.route(u => DET.test(u.pathname), ro => { if (ro.request().method() !== 'GET') return ro.fallback(); n409++; return ro.fulfill({status: 409, contentType: 'application/json', headers: cors, body: JSON.stringify(ERR('conflicto'))}); });
      await p.click(`[data-ir="tarjeta/${ID.b}"]`); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('GET ho\u0079/{id} 409 without motivo: “This is no longer pending here.”, back to Today and it does not ask for it again', /This is no longer pending here\./.test(await p.innerText('body')) && !(await p.$(`[data-ir="tarjeta/${ID.b}"]`)) && n409 === 1); await p.context().close();
      p = await nueva(); await entra(p); let cae = true;
      await p.route(u => DET.test(u.pathname), ro => ro.request().method() !== 'GET' ? ro.fallback() : cae ? ro.fulfill({status: 500, contentType: 'application/json', headers: cors, body: JSON.stringify(ERR('fallo'))}) : ro.fallback());
      await p.click(`[data-ir="tarjeta/${ID.a}"]`); await p.waitForSelector('.pant-CN1 [data-accion=cn-det-reintenta]');
      chequea('GET ho\u0079/{id} 500: failure sentence and “Try again”, no traceback; it stays on the card', (await p.innerText('.pant-CN1 .cn-estado p')) === FALLO && (await p.evaluate(() => location.hash)) === '#/tarjeta/' + ID.a);
      cae = false; await p.click('[data-accion=cn-det-reintenta]'); await p.waitForSelector('.pant-CN1 .cn-cita');
      chequea('“Try again” asks for it again and paints it', /Hi Clara/.test(await p.innerText('.pant-CN1'))); await p.context().close();
      p = await nueva(); await entra(p); await p.route(u => DET.test(u.pathname), ro => ro.request().method() !== 'GET' ? ro.fallback() : ro.abort());
      await p.click(`[data-ir="tarjeta/${ID.a}"]`); await p.waitForSelector('.pant-CN1 [data-accion=cn-det-reintenta]');
      chequea('GET ho\u0079/{id} with no network: “No connection. Try again when you have a signal.”', (await p.innerText('.pant-CN1 .cn-estado p')) === 'No connection. Try again when you have a signal.'); await p.context().close();
      p = await nueva(); await entra(p); await ruta(p, 'GET', DET, 401, ERR('sin_sesion'));
      await p.click(`[data-ir="tarjeta/${ID.a}"]`); await p.waitForSelector('#cn-err:not([hidden])');
      chequea('GET ho\u0079/{id} 401: back to Sign in with “Your session has expired. Sign in again.”, no cards and no session', (await p.innerText('#cn-err')) === 'Your session has expired. Sign in again.' && !(await p.evaluate(() => VETA.api.haySesion())) && !(await p.$('.cn-tj')) && !/Clara Ventura/.test(await p.innerText('body'))); await p.context().close();
    });
    // 4) cambiar el mensaje y guardarlo con su sello
    await intenta('guardar', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      const v0 = await p.inputValue('#a-msg');
      chequea('the editor brings the server message as it is in the box', v0 === 'Hi Clara, I am writing about the flat on Example Street. Would Thursday afternoon suit you to see it?', v0);
      const N1 = 'Hi Clara, does Friday at 5 suit you?\nBest wishes.';
      await p.fill('#a-msg', N1); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await p.waitForSelector('.pant-CN1 .cn-msg');
      let post = await guardaPosts(), cu = post[0] && JSON.parse(post[0].cuerpo);
      chequea('save: POST ho\u0079/{id}/borrador with {texto, sello}: the text as it is and the seal read (the server one for the earlier draft)', post.length === 1 && cu.texto === N1 && cu.sello === sha('Hi Clara, I am writing about the flat on Example Street. Would Thursday afternoon suit you to see it?') && post[0].bearer && /json/.test(post[0].tipo), JSON.stringify(post[0] || null).slice(0, 200));
      chequea('on going back to the card the saved message is seen', (await p.innerText('.pant-CN1 .cn-msg p')) === N1);
      const sinGet = (await reg()).filter(x => x.metodo === 'GET' && x.ruta === '/api/v1/hoy/' + ID.a).length;
      await aEditor(p, ID.a); await p.fill('#a-msg', 'Second version.'); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await p.waitForSelector('.pant-CN1 .cn-msg');
      post = await guardaPosts(); cu = JSON.parse(post[1].cuerpo);
      chequea('the second save uses the new seal from the 200 (without rereading the card between one and the other)', cu.sello === sha(N1) && (await reg()).filter(x => x.metodo === 'GET' && x.ruta === '/api/v1/hoy/' + ID.a).length === sinGet, cu.sello);
      // lo tecleado no se pierde al salir del editor sin guardar
      await aEditor(p, ID.a); await p.fill('#a-msg', 'Half-written'); await p.click('.cab-atras'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await aEditor(p, ID.a);
      chequea('leaving the editor without saving and coming back: what was typed is still there and nothing has been sent to the server', (await p.inputValue('#a-msg')) === 'Half-written' && (await guardaPosts()).length === 2);
      await p.fill('#a-msg', 'Second version.'); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a);
      chequea('saving the same text that is already there writes nothing', (await guardaPosts()).length === 2);
      await p.context().close();
    });
    // 5) lo que rechaza el servidor: la frase, lo tecleado se queda y se puede reintentar
    await intenta('rechazos', async () => {
      let p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      const prueba = async (texto, frase, nombre) => {
        await p.fill('#a-msg', texto); await p.click('[data-accion=cn-guarda]'); const f = await ayer(p);
        chequea(nombre, f === frase && (await p.inputValue('#a-msg')) === texto && !(await p.$('[data-accion=cn-guarda][disabled]')) && (await p.evaluate(() => location.hash)).endsWith('/mensaje'), JSON.stringify([f, (await p.inputValue('#a-msg')).slice(0, 20)]));
      };
      await prueba('Call Jordi on [tel\u00e9fono]', 'The message has a blank in square brackets that is not filled in. Complete it or delete it.', '422 borrador_\u0063on_marca: its sentence, what was typed intact and the button alive');
      await prueba('   ', 'Write something in the message.', '422 borrador_vacio: “Write something in the message.”');
      await prueba('x'.repeat(4097), 'The message is too long for WhatsApp. Shorten it.', '422 borrador_largo: its sentence and the 4097 characters are still in the box');
      chequea('none of those rejections changed the server draft (the seal is still the earlier one)', (await guardaPosts()).length === 3);
      await p.unrouteAll({behavior: 'ignoreErrors'});
      await p.route(u => BOR.test(u.pathname), ro => ro.request().method() !== 'POST' ? ro.fallback() : ro.abort());
      await prueba('My text with no network', 'No connection. Try again when you have a signal.', 'no network when saving: “No connection. Try again when you have a signal.”, what was typed stays');
      await p.unrouteAll({behavior: 'ignoreErrors'}); await ruta(p, 'POST', BOR, 500, ERR('fallo'));
      await prueba('My text with 500', FALLO, '500 when saving: the failure sentence, what was typed stays and it can be retried');
      await p.click('.cab-atras'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await aEditor(p, ID.a);
      chequea('5xx when saving the message, leaving the editor and coming back: what was typed is still there', (await p.inputValue('#a-msg')) === 'My text with 500', await p.inputValue('#a-msg'));
      await p.unrouteAll({behavior: 'ignoreErrors'});
      await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a);
      chequea('after the failure, retrying saves what was typed', /My text with 500/.test(await p.innerText('.pant-CN1 .cn-msg')) && (await guardaPosts()).length === 4, String((await guardaPosts()).length)); // los rechazos de la red y del 500 no llegaron al servidor falso
      await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await ruta(p, 'POST', BOR, 409, ERR('conflicto', 'no_editable')); await p.fill('#a-msg', 'Mine'); await p.click('[data-accion=cn-guarda]');
      chequea('409 no_editable: “This message cannot be changed from here right now.” and what was typed stays', (await ayer(p)) === 'This message cannot be changed from here right now.' && (await p.inputValue('#a-msg')) === 'Mine'); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await ruta(p, 'POST', BOR, 404, ERR('no_existe')); await cambia({id: ID.a, estado: 'descartada'}); await p.fill('#a-msg', 'Text that no longer has a card'); await p.click('[data-accion=cn-guarda]'); await p.waitForSelector('.pant-CN2 .cn-error');
      const t404 = await p.innerText('.pant-CN2');
      chequea('404 when saving: “This is not on your list.”, the card leaves Today and what had been written is still seen (it is not thrown away)', /This is not on your list\./.test(t404) && /Text that no longer has a card/.test(t404) && /Go to Home/.test(await p.innerText('.fijo')), t404.slice(0, 120));
      await p.click('.fijo .r7-boton'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('and from there it goes back to Today without that card', (await p.$$('.cn-tj')).length === 2 && !(await p.$(`[data-ir="tarjeta/${ID.a}"]`))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await ruta(p, 'POST', BOR, 401, ERR('sin_sesion')); await p.fill('#a-msg', 'x'); await p.click('[data-accion=cn-guarda]'); await p.waitForSelector('#cn-err:not([hidden])');
      chequea('401 when saving: back to Sign in with “Your session has expired. Sign in again.” and nothing of the card is left', (await p.innerText('#cn-err')) === 'Your session has expired. Sign in again.' && !/Clara Ventura|x/.test((await p.innerText('body')).replace(/Sign in|Email|Password|Second-step|expired|Your session|email|password|code/g, ''))); await p.context().close();
    });
    // 6) alguien cambió la tarjeta: 409 borrador_cambiado, sin pisar nada sin decírselo
    await intenta('409 cambiado', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await p.fill('#a-msg', 'My version'); await cambia({id: ID.a, texto: 'Someone else\'s version'});
      await p.click('[data-accion=cn-guarda]'); const f = await ayer(p); await p.waitForSelector('.pant-CN2 .cn-msg');
      chequea('409 borrador_cambiado: its sentence, its text stays in the box and it shows what is saved now (“It is now saved like this”)', f === 'Someone has changed this message. Read it again before you save it.' && (await p.inputValue('#a-msg')) === 'My version' && (await p.innerText('.pant-CN2 .cn-msg p')) === 'Someone else\'s version' && /It is now saved like this/.test(await p.innerText('.pant-CN2')), f);
      const post = await guardaPosts();
      chequea('it overwrote nothing: there was only one attempt and the server keeps the other person\'s text until they tap Save again', post.length === 1);
      await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await p.waitForSelector('.pant-CN1 .cn-msg');
      const p2 = await guardaPosts();
      chequea('on tapping Save again it uses the reread seal (that of the other person\'s text) and saves theirs', p2.length === 2 && JSON.parse(p2[1].cuerpo).sello === sha('Someone else\'s version') && (await p.innerText('.pant-CN1 .cn-msg p')) === 'My version');
      await p.context().close();
    });
    // 7) guardado, pero ya no íntegro: un teléfono tecleado
    await intenta('not intact', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await p.fill('#a-msg', 'Call me on 600 123 456'); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a);
      await p.waitForFunction(() => /It has details that are not shown here/.test((document.querySelector('.pant-CN1') || {innerText: ''}).innerText));
      const t = await p.innerText('.pant-CN1');
      chequea('a typed phone number is saved but comes back not intact: it is reread, comes out redacted, with “It has details that are not shown here. Send it from the web.” and without “Change the message”', /\[tel\u00e9fono\]/.test(t) && !/600 123 456/.test(t) && !/Change the message/.test(t) && !(await p.$('.pant-CN1 .r7-enlace')), t.slice(0, 200));
      await p.context().close();
    });
    chequea('no page errors in the whole of phase 4', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}


// Fase 5: enviar. wa-link → ventana abierta en el mismo toque → formulario POST a abrir con solo `vale` → «¿Lo has enviado?» → enviado
async function parteH(app, api) {
  const navegador = await chromium.launch(), errores = [], ID = api.ids;
  const cors = {'Access-Control-Allow-Origin': app.url};
  const reg = async () => (await fetchP(api.url + '/_test/log')).json();
  const cambia = o => fetchP(api.url + '/_test/change', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(o)});
  const ERR = (codigo, motivo) => ({error: Object.assign({codigo, mensaje: 'x'}, motivo ? {motivo} : {})});
  const ruta = (p, met, re, status, cuerpo) => p.route(u => re.test(u.pathname), ro => ro.request().method() !== met ? ro.fallback()
    : ro.fulfill({status, contentType: 'application/json', headers: cors, body: JSON.stringify(cuerpo)}));
  const WAL = /\/wa-link$/, ENV = /\/enviado$/;
  const TEXTO_A = 'Hi Clara, I am writing about the flat on Example Street. Would Thursday afternoon suit you to see it?';
  const FALLO = 'Something went wrong on our side. Try again in a little while.', SINRED = 'No connection. Try again when you have a signal.';
  const nueva = async (bloqueaVentana) => { await fetchP(api.url + '/_test/reset', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    await p.addInitScript(({b, bloquea}) => { window.VETA_API_BASE = b; window.__abre = []; const o = window.open.bind(window);
      window.open = function (...a) { window.__abre.push({a, ev: window.event && window.event.type}); return bloquea ? null : o(...a); }; }, {b: api.url, bloquea: !!bloqueaVentana});
    p.pops = []; p.on('popup', x => p.pops.push(x)); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); return p; };
  const entra = async p => { await p.goto(`${app.url}/c/en/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agent@test.local'); await p.fill('#c-clave-e', 'test-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista'); };
  const LISTO = '.pant-CN1 :is(.cn-cita,.cn-sin,.cn-estado:not([aria-busy]))';
  const abre = async (p, id) => { await p.click(`[data-ir="tarjeta/${id}"]`); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, id); await p.waitForSelector(LISTO); };
  const fijo = p => p.evaluate(() => (document.querySelector('.fijo') || {}).innerText || '');
  const posts = async re => (await reg()).filter(x => x.metodo === 'POST' && re.test(x.ruta));
  const aviso = p => p.innerText('.pant-CN1 .cn-error');
  const toca = async p => { await p.click('[data-accion=cn-abre-wa]'); };
  const hastaVale = async p => { await toca(p); await p.waitForSelector('[data-accion=cn-enviado]'); };
  try {
    await intenta('complete send', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a);
      chequea('sendable card (Clara): “Open WhatsApp with the message” button, the promise “Nothing goes out without you.” and still no “I have sent it”', /Open WhatsApp with the message/.test(await fijo(p)) && /Nothing goes out without you\./.test(await fijo(p)) && !/I have sent it/.test(await p.innerText('body')));
      const pop = p.waitForEvent('popup').catch(() => null); await toca(p); const w = await pop; if (!w) throw new Error('no window was opened'); await w.waitForURL(/\/_test\/stub\/wa/); await p.waitForSelector('[data-accion=cn-enviado]', {timeout: 1500}).catch(() => {}); // la espera no aborta: que falle la aserción de abajo
      const ab = await p.evaluate(() => window.__abre);
      chequea('the screen opens the window IN THE SAME TAP (window.open inside the click event, with a name), before asking for the vale', ab.length === 1 && ab[0].ev === 'click' && ab[0].a[1] === 'veta_wa', JSON.stringify(ab));
      const wl = await posts(WAL), ar = await posts(/\/abrir\/wa$/);
      chequea('POST wa-link with {sello} (that of the message read) in the body, never in the URL', wl.length === 1 && JSON.parse(wl[0].cuerpo).sello === sha(TEXTO_A) && !/sello/.test(wl[0].ruta) && wl[0].bearer);
      chequea('abrir: POST x-www-form-urlencoded form with ONLY the `vale` field, no Bearer, and the window ends on the WhatsApp page (placeholder)', ar.length === 1 && /^vale=[^&]+$/.test(ar[0].cuerpo) && /x-www-form-urlencoded/.test(ar[0].tipo) && !ar[0].bearer && /WhatsApp would go here/.test(await w.innerText('body')), JSON.stringify(ar[0]));
      chequea('after opening it asks “Did you send it?” with “I have sent it”; and it has NOT marked anything: no POST \u0065nviado and the card is still pending', /Did you send it\?/.test(await p.innerText('.pant-CN1')) && /I have sent it/.test(await fijo(p)) && (await posts(ENV)).length === 0);
      await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.cn-ok');
      const en = await posts(ENV), ok = await p.innerText('.pant-CN1 .cn-ok') + ' ' + await p.innerText('.pant-CN1 .cn-msg');
      chequea('“I have sent it”: POST \u0065nviado without a body; “Sent at HH:MM.” is seen and what was sent just as the server returned it', en.length === 1 && en[0].cuerpo === '' && /^Sent at \d\d:\d\d\./.test(ok) && ok.includes(TEXTO_A), ok.slice(0, 160));
      await p.click('.fijo .r7-boton'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('and the card is no longer in Today', (await p.$$('.cn-tj')).length === 2 && !(await p.$(`[data-ir="tarjeta/${ID.a}"]`)));
      await p.context().close();
    });
    await intenta('not sendable', async () => {
      const p = await nueva(); await entra(p);
      await abre(p, ID.c); chequea('without quote or seal (Bertha): no send button', !(await p.$('[data-accion=cn-abre-wa]')) && (await fijo(p)) === '');
      await p.goBack(); await p.waitForSelector('.cn-lista'); await abre(p, ID.b);
      chequea('audio to review (Oriol): no send button', !(await p.$('[data-accion=cn-abre-wa]')));
      await p.goBack(); await p.waitForSelector('.cn-lista'); await abre(p, ID.a);
      await p.click('.pant-CN1 .r7-enlace'); await p.waitForSelector('#a-msg'); await p.fill('#a-msg', 'Call me on 600 123 456'); await p.click('[data-accion=cn-guarda]');
      await p.waitForFunction(() => /It has details that are not shown here/.test((document.querySelector('.pant-CN1') || {innerText: ''}).innerText));
      chequea('draft not intact: no send button', !(await p.$('[data-accion=cn-abre-wa]')) && (await fijo(p)) === '' && (await p.evaluate(() => window.__abre)).length === 0 && (await posts(WAL)).length === 0);
      await p.context().close();
    });
    await intenta('time with and without a fraction of a second', async () => {
      for (const frac of [true, false]) {
        const p = await nueva(); await fetchP(api.url + '/_test/fraction', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({on: frac})});
        await entra(p); await abre(p, ID.a); await hastaVale(p); const resp = p.waitForResponse(r => ENV.test(new URL(r.url()).pathname)); await p.click('[data-accion=cn-enviado]');
        const j = await (await resp).json(); await p.waitForSelector('.cn-ok', {timeout: 1500}).catch(() => null);
        const m = /T(\d\d:\d\d)/.exec(j.enviado_en || ''), ok = await p.innerText('.pant-CN1 .cn-ok', {timeout: 500}).catch(() => '');
        chequea(`\u0065nviado_en ${frac ? 'CON' : 'SIN'} fraction of a second (${j.enviado_en}): “Sent at HH:MM.” is painted with the Madrid time just as it comes`, !!m && (/\.\d{6}/.test(j.enviado_en) === frac) && ok === `Sent at ${m[1]}.`, ok); await p.context().close();
      }
    });
    await intenta('wa-link sin_telefono from the server', async () => {
      const FR = 'This contact has no phone number to write to.';
      const p = await nueva(); await entra(p); await cambia({id: ID.a, sin_telefono: true}); await abre(p, ID.a); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null); await p.waitForTimeout(150);
      chequea('wa-link 409 sin_telefono (from the fake server): its own sentence, window closed, WITHOUT “Did you send it?”, no enviado or abrir, and the WhatsApp button is not offered',
        (await aviso(p)) === FR && !!p.pops[0] && p.pops[0].isClosed() && !(await p.$('[data-accion=cn-enviado]')) && !(await p.$('[data-accion=cn-abre-wa]')) && (await posts(ENV)).length === 0 && (await posts(/\/abrir\/wa$/)).length === 0, String(await aviso(p)));
      await p.goBack(); await p.waitForSelector('.cn-lista'); await abre(p, ID.a);
      chequea('on reopening that card WhatsApp is still not offered and no other vale is asked for', !(await p.$('[data-accion=cn-abre-wa]')) && (await posts(WAL)).length === 1);
      await p.context().close();
    });
    await intenta('wa-link rechazado', async () => {
      const casos = [['audio_sin_revisar', 'Audio still to review. It is reviewed and sent from the web.', true], ['prohibido', 'Sending this is not allowed.', true], ['no_enviable', 'This is not sent from here.', true],
        ['recordatorio_propio', 'A note for you. It is not sent.', true], ['sin_telefono', 'This contact has no phone number to write to.', true], ['comprobacion_no_superada', 'This is not ready to send.', true], ['borrador_con_marca', 'The message has a blank in square brackets that is not filled in. Complete it or delete it.', true],
        ['borrador_cambiado', 'The message has changed. Read it again before you send it.', false], [undefined, 'This cannot be sent from here.', false]];
      for (const [motivo, frase, cierraVia] of casos) {
        const p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', WAL, 409, ERR('conflicto', motivo));
        await toca(p); await p.waitForSelector('.pant-CN1 .cn-error'); await p.waitForTimeout(150);
        const pop = p.pops[0];
        chequea(`wa-link 409 ${motivo || '(sin motivo)'}: “${frase.slice(0, 38)}…”, the window is closed, “Did you send it?” is NOT asked and nothing is marked` + (cierraVia ? ' and it is not offered again' : ' and the card is reread to retry'),
          (await aviso(p)) === frase && !!pop && pop.isClosed() && !(await p.$('[data-accion=cn-enviado]')) && (await posts(ENV)).length === 0 && (await posts(/\/abrir\/wa$/)).length === 0 && (cierraVia ? !(await p.$('[data-accion=cn-abre-wa]')) : !!(await p.$('[data-accion=cn-abre-wa]'))), String(await aviso(p)));
        await p.context().close();
      }
      let p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', WAL, 500, ERR('fallo')); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error'); await p.waitForTimeout(150);
      chequea('wa-link 500: failure sentence, window closed, nothing marked and it can be tapped again', (await aviso(p)) === FALLO && p.pops[0].isClosed() && !!(await p.$('[data-accion=cn-abre-wa]')) && !(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await p.route(u => WAL.test(u.pathname), ro => ro.request().method() !== 'POST' ? ro.fallback() : ro.abort()); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error'); await p.waitForTimeout(150);
      chequea('wa-link with no network: “No connection. Try again when you have a signal.”, window closed, nothing marked and retryable', (await aviso(p)) === SINRED && p.pops[0].isClosed() && !!(await p.$('[data-accion=cn-abre-wa]')) && !(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', WAL, 404, ERR('no_existe')); await toca(p); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('wa-link 404: “This is not on your list.”, back to Today without the card and with the window closed', /This is not on your list\./.test(await p.innerText('body')) && (await p.$$('.cn-tj')).length === 2 && p.pops[0].isClosed()); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', WAL, 401, ERR('sin_sesion')); await toca(p); await p.waitForSelector('#cn-err:not([hidden])');
      chequea('wa-link 401: back to Sign in with “Your session has expired. Sign in again.” and the window closed', (await p.innerText('#cn-err')) === 'Your session has expired. Sign in again.' && p.pops[0].isClosed()); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a);
      await ruta(p, 'POST', WAL, 200, {abrir: 'https://otro.example/api/v1/abrir/wa', vale: 'x.y.z'}); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error'); await p.waitForTimeout(150);
      chequea('wa-link gives 200 but `abrir` points to another origin: “WhatsApp cannot be opened from here right now.”, the form is not sent, window closed and it does not ask “Did you send it?”', (await aviso(p)) === 'WhatsApp cannot be opened from here right now.' && p.pops[0].isClosed() && !(await p.$('[data-accion=cn-enviado]')) && (await posts(/\/abrir\/wa$/)).length === 0); await p.context().close();
      p = await nueva(true); await entra(p); await abre(p, ID.a); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error');
      chequea('if the browser does not let the window open: “WhatsApp cannot be opened from here right now.”, no vale is asked for and it does not ask “Did you send it?”', (await aviso(p)) === 'WhatsApp cannot be opened from here right now.' && (await posts(WAL)).length === 0 && !(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await p.evaluate(() => { const b = document.querySelector('[data-accion=cn-abre-wa]'); b.click(); b.click(); }); await p.waitForSelector('[data-accion=cn-enviado]');
      chequea('two taps in a row on “Open WhatsApp”: a single vale and a single window', (await posts(WAL)).length === 1 && (await p.evaluate(() => window.__abre.length)) === 1); await p.context().close();
      for (const [como, pon] of [['500', p => ruta(p, 'POST', WAL, 500, ERR('fallo'))], ['sin red', p => p.route(u => WAL.test(u.pathname), ro => ro.request().method() !== 'POST' ? ro.fallback() : ro.abort())]]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await pon(p); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error');
        const sigue = !!(await p.$('[data-accion=cn-enviado]')); let ok = false;
        if (sigue) { await p.click('[data-accion=cn-enviado]'); ok = !!(await p.waitForSelector('.cn-ok').catch(() => null)); }
        chequea(`a second vale that fails (${como}) after opening WhatsApp: “I have sent it” stays and confirms the send already open`, sigue && ok && (await posts(ENV)).length === 1, JSON.stringify([sigue, ok])); await p.context().close();
      }
    });
    await intenta('redacted send', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await cambia({id: ID.a, texto: 'Call me on 612 345 678 today.'}); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.cn-ok');
      const v = await p.innerText('.pant-CN1');
      chequea('“What you sent” shows what the server returns, redacted: [tel\u00e9fono] yes, the digits of the phone no', /Call me on \[tel\u00e9fono\] today\./.test(v) && !/612|345 678/.test(v), v.slice(0, 160)); await p.context().close();
    });
    await intenta('send rejected', async () => {
      let p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await ruta(p, 'POST', ENV, 500, ERR('fallo')); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-error');
      chequea('\u0065nviado 500: failure sentence, it is NOT recorded as sent (it stays in Today and pending on the server) and it can be retried', (await aviso(p)) === FALLO && !!(await p.$('[data-accion=cn-enviado]')) && !(await p.$('.cn-ok')));
      await p.unrouteAll({behavior: 'ignoreErrors'}); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.cn-ok');
      chequea('retrying it after the failure marks it (only once on the server)', (await posts(ENV)).length === 1); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await p.route(u => ENV.test(u.pathname), ro => ro.request().method() !== 'POST' ? ro.fallback() : ro.abort()); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-error');
      chequea('\u0065nviado with no network: “No connection. Try again when you have a signal.” and it is not recorded as sent', (await aviso(p)) === SINRED && !(await p.$('.cn-ok')) && !!(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await ruta(p, 'POST', ENV, 200, {}); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-error');
      chequea('\u0065nviado 200 without the shape of the contract: it is not taken as sent', !(await p.$('.cn-ok')) && (await aviso(p)) === FALLO); await p.context().close();
      for (const [motivo, frase] of [['audio_sin_revisar', 'Audio still to review. It is reviewed and sent from the web.'], ['borrador_con_marca', 'The message has a blank in square brackets that is not filled in. Complete it or delete it.'], ['recordatorio_propio', 'A note for you. It is not sent.']]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await ruta(p, 'POST', ENV, 409, ERR('conflicto', motivo)); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-error');
        chequea(`\u0065nviado 409 ${motivo}: its sentence, it is not recorded as sent and “I have sent it” or sending is no longer offered`, (await aviso(p)) === frase && !(await p.$('.cn-ok')) && !(await p.$('[data-accion=cn-enviado]')) && !(await p.$('[data-accion=cn-abre-wa]'))); await p.context().close();
      }
      p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', ENV, 409, ERR('conflicto', 'ya_resuelta')); await p.click('[data-accion=cn-enviado]');
      await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('\u0065nviado 409 ya_resuelta: it is reread, “This is no longer pending here.” and it goes back to Today without the card', /This is no longer pending here\./.test(await p.innerText('body')) && (await p.$$('.cn-tj')).length === 2); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); const MAL = '<img src=x onerror="window.__xss=1">&amp;';
      await ruta(p, 'POST', ENV, 200, {id: ID.a, estado: 'enviada', enviado_en: '2026-11-30T09:23:01+01:00', texto_enviado: MAL}); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.cn-ok');
      const h = await p.evaluate(() => ({ok: document.querySelector('.cn-ok').textContent, imgs: document.querySelectorAll('img[src="x"], [onerror]').length, xss: window.__xss || 0, t: document.querySelector('.pant-CN1 .cn-msg p').textContent}));
      chequea('“Sent at 09:23.” with the time just as it comes (Madrid) and what was sent escaped: text, no nodes or scripts', h.ok === 'Sent at 09:23.' && h.imgs === 0 && h.xss === 0 && h.t === MAL, JSON.stringify(h)); await p.context().close();
    });
    await intenta('editing cancels the vale', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p);
      chequea('with the vale open changing the message is not offered (first it is said whether it was sent)', !(await p.$('.pant-CN1 .r7-enlace[data-ir]')));
      await p.evaluate(() => VETA.cn.detDe(Object.keys(VETA.cn.DET)[0]).vale = false); await p.evaluate(() => VETA.repinta());
      await p.click('.pant-CN1 .r7-enlace[data-ir]'); await p.waitForSelector('#a-msg'); await p.fill('#a-msg', 'Another text'); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await p.waitForSelector('.pant-CN1 .cn-msg');
      chequea('after saving another message WhatsApp has to be opened again: the button is “Open WhatsApp…” and no longer “I have sent it”', /Open WhatsApp with the message/.test(await fijo(p)) && !(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
    });
    chequea('no page errors in the whole of phase 5', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// Fase 6: cerrar una tarjeta (estado), anotar el resultado, «¿Lo escribo siempre así?» (aprender) y «Veta ha hecho hoy» (veta-hoy y leido)
async function parteI(app, api) {
  const navegador = await chromium.launch(), errores = [], ID = api.ids;
  const cors = {'Access-Control-Allow-Origin': app.url};
  const reg = async () => (await fetchP(api.url + '/_test/log')).json();
  const cambia = o => fetchP(api.url + '/_test/change', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(o)});
  const ERR = (codigo, motivo) => ({error: Object.assign({codigo, mensaje: 'x'}, motivo ? {motivo} : {})});
  const ruta = (p, met, re, status, cuerpo) => p.route(u => re.test(u.pathname), ro => ro.request().method() !== met ? ro.fallback()
    : ro.fulfill({status, contentType: 'application/json', headers: cors, body: JSON.stringify(cuerpo)}));
  const sinRed = (p, met, re) => p.route(u => re.test(u.pathname), ro => ro.request().method() !== met ? ro.fallback() : ro.abort());
  const EST = /\/estado$/, RES = /\/resultado$/, APR = /\/aprender$/, ENV = /\/enviado$/, LEI = /\/leido$/, VH = /\/veta-hoy$/;
  const FALLO = 'Something went wrong on our side. Try again in a little while.', SINRED = 'No connection. Try again when you have a signal.';
  const nueva = async () => { await fetchP(api.url + '/_test/reset', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); return p; };
  const entra = async p => { await p.goto(`${app.url}/c/en/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agent@test.local'); await p.fill('#c-clave-e', 'test-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista'); };
  const LISTO = '.pant-CN1 :is(.cn-cita,.cn-sin,.cn-estado:not([aria-busy]))';
  const abre = async (p, id) => { await p.click(`[data-ir="tarjeta/${id}"]`); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, id); await p.waitForSelector(LISTO); };
  const posts = async re => (await reg()).filter(x => x.metodo === 'POST' && re.test(x.ruta));
  const gets = async re => (await reg()).filter(x => x.metodo === 'GET' && re.test(x.ruta));
  const aviso = p => p.innerText('.pant-CN1 .cn-error', {timeout: 500}).catch(() => null);
  const cuerpoTxt = p => p.innerText('body');
  const MAS = '[data-hoja="cn-mas"]';
  const ops = p => p.$$eval('#hoja .op .op-t', l => l.map(x => x.textContent));
  const abreMas = async p => { await p.click(MAS); await p.waitForSelector('#hoja.on .op'); };
  const elige = async (p, texto) => { await p.click(`#hoja .op:has(.op-t:text-is("${texto}"))`); };
  const enviada = async (p, id) => { await abre(p, id); await p.click('[data-accion=cn-abre-wa]'); await p.waitForSelector('[data-accion=cn-enviado]'); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-ok'); };
  const hojaRes = async p => { await p.click('[data-accion=cn-resultado]'); await p.waitForSelector('#hoja.on .op'); };
  const edita = async (p, texto) => { await p.click('.pant-CN1 .r7-enlace[data-ir]'); await p.waitForSelector('#a-msg'); await p.fill('#a-msg', texto); await p.click('[data-accion=cn-guarda]');
    await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await p.waitForSelector('.pant-CN1 .cn-msg'); };
  const PREGUNTA = 'Should I always write it like this?', FILAS = '.pant-CN1 [data-r7-elige] .r7-fila-n';
  const textos = (p, sel) => p.$$eval(sel, l => l.map(x => x.textContent));
  try {
    // ---------- cerrar una tarjeta: POST estado, con los cuatro vocablos de la agente y sin «para mañana» ni «deshacer» ----------
    await intenta('cerrar', async () => {
      let p = await nueva(); await entra(p); await abre(p, ID.a);
      chequea('pending card with a server: “More” opens a sheet with ONLY the four exits (no “For tomorrow” or “Undo”)', (await p.$$(MAS)).length === 1);
      await abreMas(p);
      const o = await ops(p);
      chequea('the four exits, just as they were decided', JSON.stringify(o) === JSON.stringify(['I already handled it by phone', 'It is already resolved', 'Not needed', 'Veta got it wrong']), JSON.stringify(o));
      chequea('“For tomorrow”, “Undo” and “Teach Veta” are not offered (none of that is in the contract)', !/tomorrow|later|Undo|Teach Veta/i.test(await p.innerText('#hoja')) && !/Undo/.test(await cuerpoTxt(p)));
      await elige(p, 'I already handled it by phone'); await p.waitForSelector('.pant-CN1 .cn-ok');
      const e = await posts(EST), t = await p.innerText('.pant-CN1 .cn-ok');
      chequea('“I already handled it by phone”: a POST estado with ONLY {estado: "\u0068echa"} and Bearer; only after the 200 is “Resolved · you handled it by phone” said', e.length === 1 && e[0].cuerpo === '{"estado":"hecha"}' && e[0].bearer && t === 'Resolved · you handled it by phone', JSON.stringify(e[0]) + t);
      chequea('after closing there is no undo, no “More” and no sending; only “Go to Home”', !/Undo/.test(await cuerpoTxt(p)) && (await p.$$(MAS)).length === 0 && !(await p.$('[data-accion=cn-abre-wa]')) && /Go to Home/.test(await p.innerText('.fijo')));
      await p.click('.fijo .r7-boton'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('and the card is no longer in Today', (await p.$$('.cn-tj')).length === 2 && !(await p.$(`[data-ir="tarjeta/${ID.a}"]`)));
      await p.context().close();
      for (const [texto, estado, linea] of [['It is already resolved', 'resuelto', 'Removed · it was already resolved'], ['Not needed', 'no-hace-falta', 'Removed · it was not needed'], ['Veta got it wrong', 'mal', 'Noted.']]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await abreMas(p); await elige(p, texto); await p.waitForSelector('.pant-CN1 .cn-ok');
        const q = await posts(EST);
        chequea(`“${texto}”: POST estado ${estado} and the line “${linea}”`, q.length === 1 && q[0].cuerpo === JSON.stringify({estado}) && (await p.innerText('.pant-CN1 .cn-ok')) === linea); await p.context().close();
      }
      p = await nueva(); await entra(p); await abre(p, ID.a); await abreMas(p);
      await p.evaluate(() => { const b = document.querySelector('#hoja .op'); b.click(); b.click(); }); await p.waitForSelector('.pant-CN1 .cn-ok');
      chequea('two taps in a row: a single POST estado', (await posts(EST)).length === 1); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await p.click('[data-accion=cn-abre-wa]'); await p.waitForSelector('[data-accion=cn-enviado]');
      chequea('with the WhatsApp window open (“Did you send it?”) closing it another way is not offered', (await p.$$(MAS)).length === 0); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.b); await abreMas(p); await elige(p, 'I already handled it by phone'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado 409 audio_sin_revisar (for real, from the fake server): “Before you close it, review the audio on the web.”, it is not closed and another exit can be tried', (await aviso(p)) === 'Before you close it, review the audio on the web.' && !(await p.$('.pant-CN1 .cn-ok')) && (await p.$$(MAS)).length === 1); await p.context().close();
    });
    await intenta('close rejected', async () => {
      const MALOS = [[409, ERR('conflicto', 'ya_resuelta'), 'ya_resuelta'], [409, ERR('conflicto', 'otro_motivo'), 'unknown reason'], [500, ERR('fallo'), '500'], [422, {error: {codigo: 'datos_mal', mensaje: 'x', campos: [{campo: 'estado', mensaje: 'x'}]}}, '422']];
      let p = await nueva(); await entra(p); await abre(p, ID.a); await p.evaluate(id => { VETA.cn.BORR[id] = {texto: 'what was being typed'}; }, ID.a);
      await ruta(p, 'POST', EST, 500, ERR('fallo')); await abreMas(p); await elige(p, 'Not needed'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado 500: failure sentence, it is NOT closed (no closing line), what was typed is not lost and it can be tried again', (await aviso(p)) === FALLO && !(await p.$('.pant-CN1 .cn-ok')) && (await p.evaluate(id => (VETA.cn.BORR[id] || {}).texto, ID.a)) === 'what was being typed' && (await p.$$(MAS)).length === 1);
      await p.unrouteAll({behavior: 'ignoreErrors'}); await abreMas(p); await elige(p, 'Not needed'); await p.waitForSelector('.pant-CN1 .cn-ok');
      chequea('retrying it after the failure closes it (200: only that request reaches the server)', (await posts(EST)).length === 1 && (await p.innerText('.pant-CN1 .cn-ok')) === 'Removed · it was not needed'); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await sinRed(p, 'POST', EST); await abreMas(p); await elige(p, 'Not needed'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado with no network: “No connection. Try again when you have a signal.” and it is not closed', (await aviso(p)) === SINRED && !(await p.$('.pant-CN1 .cn-ok'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', EST, 422, MALOS[3][1]); await abreMas(p); await elige(p, 'Not needed'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado 422: “Some details are not valid.”, no field name, and it is not closed', (await aviso(p)) === 'Some details are not valid.' && !(await p.$('.pant-CN1 .cn-ok'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', EST, 409, ERR('conflicto', 'ya_resuelta')); await abreMas(p); await elige(p, 'Not needed');
      await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('estado 409 ya_resuelta: it is reread, “This is no longer pending here.” and it goes back to Today without the card', /This is no longer pending here\./.test(await cuerpoTxt(p)) && (await p.$$('.cn-tj')).length === 2); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', EST, 409, ERR('conflicto', 'otro_motivo')); await abreMas(p); await elige(p, 'Not needed'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado 409 with an unknown motivo: “This has changed. Look at it again before you go on.” and it is not closed', (await aviso(p)) === 'This has changed. Look at it again before you go on.' && !(await p.$('.pant-CN1 .cn-ok'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', EST, 404, ERR('no_existe')); await abreMas(p); await elige(p, 'Not needed');
      await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('estado 404: “This is not on your list.” and it goes back to Today without the card', /This is not on your list\./.test(await cuerpoTxt(p)) && (await p.$$('.cn-tj')).length === 2); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', EST, 401, ERR('sin_sesion')); await abreMas(p); await elige(p, 'Not needed'); await p.waitForSelector('#cn-err:not([hidden])', {timeout: 1500}).catch(() => null);
      chequea('estado 401: back to Sign in with “Your session has expired. Sign in again.”', (await p.innerText('#cn-err', {timeout: 500}).catch(() => null)) === 'Your session has expired. Sign in again.'); await p.context().close();
      for (const [cuerpo, nombre] of [[{}, '{}'], [{id: ID.a, estado: 'mal', actualizado: 'x'}, 'another estado of the request'], [{id: ID.b, estado: 'hecha'}, 'another card']]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', EST, 200, cuerpo); await abreMas(p); await elige(p, 'I already handled it by phone'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
        chequea(`estado 200 that does not confirm what was asked (${nombre}): it is not taken as closed`, (await aviso(p)) === FALLO && !(await p.$('.pant-CN1 .cn-ok'))); await p.context().close();
      }
    });
    // ---------- el resultado de lo enviado ----------
    await intenta('resultado', async () => {
      let p = await nueva(); await entra(p); await enviada(p, ID.a);
      chequea('after sending “What happened?” is offered; resultado has not been called yet', /What happened\?/.test(await p.innerText('.pant-CN1')) && (await posts(RES)).length === 0);
      await hojaRes(p);
      const t = await p.innerText('#hoja .hoja-t'), o = await ops(p);
      chequea('the sheet “What happened with Clara Ventura?” (name as the server serves it) with its four answers', t === 'What happened with Clara Ventura?' && JSON.stringify(o) === JSON.stringify(['Replied', 'We arranged a viewing', 'Signed the exclusive', 'Nothing yet']), t + JSON.stringify(o));
      await elige(p, 'Nothing yet'); await p.waitForTimeout(200);
      chequea('“Nothing yet” writes nothing to the server (the `none` word stays fixed for ever) nor asserts anything; the sheet closes and it can be noted later', (await posts(RES)).length === 0 && !/Noted/.test(await cuerpoTxt(p)) && !!(await p.$('[data-accion=cn-resultado]')));
      await hojaRes(p); await elige(p, 'We arranged a viewing'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Noted")');
      const r = await posts(RES);
      chequea('“We arranged a viewing”: POST resultado {resultado: "visit"} with Bearer; only after the 200: “Noted · viewing with Clara Ventura”; noting it again is no longer offered', r.length === 1 && r[0].cuerpo === '{"resultado":"visit"}' && r[0].bearer && /Noted · viewing with Clara Ventura/.test(await p.innerText('.pant-CN1')) && !(await p.$('[data-accion=cn-resultado]')) && /^Sent at/.test(await p.innerText('.pant-CN1 .cn-ok')));
      const un = await p.evaluate(() => ({s: VETA.adaptador.resultados('seller').map(x => x.valor), r: VETA.adaptador.resultados('referral').map(x => x.valor), v: VETA.adaptador.resultados('').map(x => x.valor), n: VETA.adaptador.lineaResultado('reply', '')}));
      { // nombre hostil: la hoja «¿Qué pasó con {nombre}?» lo pinta como texto, nunca como HTML
        const HOSTIL = '<img src=x onerror="window.__xss=1">';
        const q = await nueva(); await q.route(u => u.pathname === '/api/v1/hoy/' + ID.a, async ro => {
          if (ro.request().method() !== 'GET') return ro.fallback();
          const r = await ro.fetch(), j = await r.json(); j.nombre = HOSTIL; await ro.fulfill({response: r, json: j}); });
        await entra(q); await enviada(q, ID.a); await hojaRes(q);
        const t = await q.innerText('#hoja .hoja-t'), im = await q.$$('#hoja img'), x = await q.evaluate(() => window.__xss);
        chequea('hostile name (<img onerror>) in the sheet “What happened with …?”: it is seen as literal text, with no img element or script run', t === `What happened with ${HOSTIL}?` && im.length === 0 && x === undefined, t); await q.context().close();
      }
      chequea('“Signed the exclusive” is only offered to a seller (type seller); without a name from the server the line is just “Noted.”', JSON.stringify(un.s) === '["reply","visit","exclusive",null]' && JSON.stringify(un.r) === '["reply","visit",null]' && JSON.stringify(un.v) === '["reply","visit",null]' && un.n === 'Noted.', JSON.stringify(un));
      await p.context().close();
      for (const [texto, valor, linea] of [['Replied', 'reply', 'Noted · Clara Ventura replied'], ['Signed the exclusive', 'exclusive', 'Noted · Clara Ventura signed the exclusive']]) {
        p = await nueva(); await entra(p); await enviada(p, ID.a); await hojaRes(p); await elige(p, texto); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Noted")');
        const q = await posts(RES); chequea(`«${texto}»: POST resultado ${valor} y «${linea}»`, q.length === 1 && q[0].cuerpo === JSON.stringify({resultado: valor}) && (await p.innerText('.pant-CN1')).includes(linea)); await p.context().close();
      }
      const MALOS = [[409, ERR('conflicto', 'resultado_ya_registrado'), 'There is already another result noted.', true], [409, ERR('conflicto', 'no_enviada'), 'This is not yet recorded as sent.', true], [409, ERR('conflicto', 'ya_resuelta'), 'This is no longer pending.', true],
        [500, ERR('fallo'), FALLO, false], [404, ERR('no_existe'), 'This is not on your list.', false], [422, {error: {codigo: 'datos_mal', mensaje: 'x', campos: [{campo: 'resultado', mensaje: 'x'}]}}, 'Some details are not valid.', false]];
      for (const [st, cuerpo, frase, cierra] of MALOS) {
        p = await nueva(); await entra(p); await enviada(p, ID.a); await ruta(p, 'POST', RES, st, cuerpo); await hojaRes(p); await elige(p, 'Replied'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
        chequea(`resultado ${st} ${(cuerpo.error.motivo || cuerpo.error.codigo)}: “${frase.slice(0, 36)}”, NOT recorded as noted and what was sent stays in sight` + (cierra ? ', without offering to note it again' : ', and it can be retried'),
          (await aviso(p)) === frase && !/Noted/.test(await p.innerText('.pant-CN1')) && /^Sent at/.test(await p.innerText('.pant-CN1 .cn-ok')) && (!!(await p.$('[data-accion=cn-resultado]')) === !cierra), await aviso(p)); await p.context().close();
      }
      p = await nueva(); await entra(p); await enviada(p, ID.a); await sinRed(p, 'POST', RES); await hojaRes(p); await elige(p, 'Replied'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('resultado with no network: “No connection. Try again when you have a signal.”, not recorded and retryable', (await aviso(p)) === SINRED && !/Noted/.test(await p.innerText('.pant-CN1')) && !!(await p.$('[data-accion=cn-resultado]')));
      await p.unrouteAll({behavior: 'ignoreErrors'}); await hojaRes(p); await elige(p, 'Replied'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Noted")');
      chequea('retrying it notes it (200) and the error notice disappears', !(await p.$('.pant-CN1 .cn-error'))); await p.context().close();
      p = await nueva(); await entra(p); await enviada(p, ID.a); await ruta(p, 'POST', RES, 401, ERR('sin_sesion')); await hojaRes(p); await elige(p, 'Replied'); await p.waitForSelector('#cn-err:not([hidden])', {timeout: 1500}).catch(() => null);
      chequea('resultado 401: back to Sign in with “Your session has expired. Sign in again.”', (await p.innerText('#cn-err', {timeout: 500}).catch(() => null)) === 'Your session has expired. Sign in again.'); await p.context().close();
      for (const [cuerpo, nombre] of [[{}, '{}'], [{id: ID.a, estado: 'enviada', resultado: 'none'}, 'another resultado of the request'], [{id: ID.a, estado: 'hecha', resultado: 'reply'}, 'estado that is not \u0065nviada']]) {
        p = await nueva(); await entra(p); await enviada(p, ID.a); await ruta(p, 'POST', RES, 200, cuerpo); await hojaRes(p); await elige(p, 'Replied'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
        chequea(`resultado 200 that does not confirm what was asked (${nombre}): it is not recorded as noted`, (await aviso(p)) === FALLO && !/Noted/.test(await p.innerText('.pant-CN1'))); await p.context().close();
      }
    });
    // ---------- «¿Lo escribo siempre así?»: solo se anota la petición; nada afirma que Veta ya lo haga ----------
    await intenta('aprender', async () => {
      let p = await nueva(); await entra(p); await abre(p, ID.a);
      chequea('without having changed the message “Should I always write it like this?” is not asked', !/Should I always write it like this\?/.test(await p.innerText('.pant-CN1')) && (await posts(APR)).length === 0);
      await edita(p, 'Hi Clara, Thursday afternoon suits you, right?');
      const fs = await textos(p, FILAS);
      chequea('after saving a changed message, on the pending card: “Should I always write it like this?” with “Yes, always”, “Only with Clara Ventura” and “Only this time”; nothing called or asserted yet', /Should I always write it like this\?/.test(await p.innerText('.pant-CN1')) && JSON.stringify(fs) === JSON.stringify(['Yes, always', 'Only with Clara Ventura', 'Only this time']) && (await posts(APR)).length === 0 && !/Noted/.test(await p.innerText('.pant-CN1')), JSON.stringify(fs));
      await p.click('[data-r7-elige]:has-text("Only this time")'); await p.waitForTimeout(250);
      chequea('“Only this time”: writes nothing to the server, confirms nothing, and the question goes away', (await posts(APR)).length === 0 && !/Anotado|¿Lo escribo/.test(await p.innerText('.pant-CN1')));
      await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Another text for Clara'); await p.click('[data-r7-elige]:has-text("Yes, always")'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Noted")');
      const a = await posts(APR), cuerpo = await p.innerText('.pant-CN1');
      chequea('“Yes, always”: POST aprender {alcance: "\u0073iempre"} with Bearer; with registrado:true the confirmation is exactly “Noted.” and it is not asked again', a.length === 1 && a[0].cuerpo === '{"alcance":"siempre"}' && a[0].bearer && (await p.innerText('.pant-CN1 .cn-ok')) === 'Noted.' && !/Should I always/.test(cuerpo));
      chequea('the app does not say that Veta has already learned it or will do it (nothing of “Learned”, “from now on”, “always like this” as done)', !/learned|from now on|I will do it|I already do it|activ/i.test(cuerpo.replace(/Should I always write it like this\?/g, '')), cuerpo.slice(0, 200));
      await p.click('.pant-CN1 .r7-enlace[data-ir]'); await p.waitForSelector('#a-msg');
      await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'And a third text'); await p.click('[data-r7-elige]:has-text("Only with Clara Ventura")'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Noted")');
      chequea('“Only with Clara Ventura”: POST aprender {alcance: "solo_\u0065ste_\u0063liente"}', JSON.stringify((await posts(APR)).map(x => x.cuerpo)) === '["{\\"alcance\\":\\"solo_este_cliente\\"}"]'); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Fourth text'); await ruta(p, 'POST', APR, 200, {id: ID.a, alcance: 'siempre', registrado: false}); await p.click('[data-r7-elige]:has-text("Yes, always")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('aprender 200 with registrado:false (the server did not note it): “Noted.” is NOT said, failure sentence and the question stays to retry', !/Noted/.test(await p.innerText('.pant-CN1')) && (await aviso(p)) === FALLO && (await textos(p, FILAS)).length === 3); await p.context().close();
      for (const [cuerpo, nombre] of [[{id: ID.a, alcance: 'vez', registrado: true}, 'another scope'], [{id: ID.b, alcance: 'siempre', registrado: true}, 'another card'], [{}, '{}']]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Fifth text'); await ruta(p, 'POST', APR, 200, cuerpo); await p.click('[data-r7-elige]:has-text("Yes, always")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
        chequea(`aprender 200 that does not confirm what was asked (${nombre}): “Noted.” is not said`, !/Noted/.test(await p.innerText('.pant-CN1')) && (await aviso(p)) === FALLO); await p.context().close();
      }
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Sixth text'); await ruta(p, 'POST', APR, 500, ERR('fallo')); await p.click('[data-r7-elige]:has-text("Yes, always")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('aprender 500: failure sentence, not recorded, the saved message stays as it was and the question stays to retry', (await aviso(p)) === FALLO && !/Noted/.test(await p.innerText('.pant-CN1')) && (await textos(p, FILAS)).length === 3 && /Sixth text/.test(await p.innerText('.pant-CN1')));
      await p.unrouteAll({behavior: 'ignoreErrors'}); await p.click('[data-r7-elige]:has-text("Yes, always")'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Noted")');
      chequea('retrying it after the failure notes it (200: only that request reaches the server)', (await posts(APR)).length === 1); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Seventh text'); await sinRed(p, 'POST', APR); await p.click('[data-r7-elige]:has-text("Yes, always")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('aprender with no network: “No connection. Try again when you have a signal.” and not recorded', (await aviso(p)) === SINRED && !/Noted/.test(await p.innerText('.pant-CN1'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Eighth text'); await ruta(p, 'POST', APR, 409, ERR('conflicto')); await p.click('[data-r7-elige]:has-text("Yes, always")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('aprender 409 (the contract says it never comes out): failure sentence and the card is NOT removed', (await aviso(p)) === FALLO && /#\/tarjeta\//.test(await p.evaluate(() => location.hash)) && !/Noted/.test(await p.innerText('.pant-CN1'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Ninth text'); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', APR, 404, ERR('no_existe')); await p.click('[data-r7-elige]:has-text("Yes, always")');
      await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('aprender 404: “This is not on your list.” and the card leaves Today', /This is not on your list\./.test(await cuerpoTxt(p)) && (await p.$$('.cn-tj')).length === 2); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Tenth text'); await ruta(p, 'POST', APR, 401, ERR('sin_sesion')); await p.click('[data-r7-elige]:has-text("Yes, always")'); await p.waitForSelector('#cn-err:not([hidden])', {timeout: 1500}).catch(() => null);
      chequea('aprender 401: back to Sign in with “Your session has expired. Sign in again.”', (await p.innerText('#cn-err', {timeout: 500}).catch(() => null)) === 'Your session has expired. Sign in again.'); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Eleventh text'); await p.click('[data-accion=cn-abre-wa]'); await p.waitForSelector('[data-accion=cn-enviado]'); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-ok');
      chequea('an already sent card does not offer “Should I always write it like this?” (pending ones only)', !/Should I always write it like this\?/.test(await p.innerText('.pant-CN1')) && (await posts(APR)).length === 0); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Twelfth text'); await p.evaluate(id => { VETA.cn.DET[id].fase = 'nuevo'; }, ID.a); await p.evaluate(() => VETA.repinta()); await p.waitForSelector('.pant-CN1 .cn-msg');
      chequea('if the card is reread with the same message the question stays; if someone else changes the message it is withdrawn (it is no longer “what you changed”)', (await textos(p, FILAS)).length === 3);
      await cambia({id: ID.a, texto: 'Someone has changed it from the web'}); await p.evaluate(id => { VETA.cn.DET[id].fase = 'nuevo'; }, ID.a); await p.evaluate(() => VETA.repinta()); await p.waitForFunction(() => /from the web/.test(document.querySelector('.pant-CN1').innerText));
      chequea('…and after the other person\'s change the question is no longer there', (await textos(p, FILAS)).length === 0); await p.context().close();
    });
    // ---------- «Veta ha hecho hoy»: veta-hoy y leido; una clave ausente = la línea se calla ----------
    await intenta('veta-ho\u0079 and leido', async () => {
      const bloque = p => p.evaluate(() => { const g = [...document.querySelectorAll('.r7-grupo')].find(x => /Veta did today/.test(x.innerText)); return g ? g.innerText.replace(/\s+/g, ' ').trim() : null; });
      const con = async (vh, le, f) => { const p = await nueva(); if (vh) await ruta(p, 'GET', VH, vh[0], vh[1]); if (le) await ruta(p, 'GET', LEI, le[0], le[1]); await entra(p); await p.waitForTimeout(400); try { await f(p); } finally { await p.context().close(); } };
      await con(null, null, async p => {
        const b = await bloque(p), r = await reg();
        chequea('with the fake server (veta-ho\u0079 3 and 5, leido 7): “Veta did today” with “I already closed these 3”, “What I am watching for you 5” and “I read 7 chats today”; asked for with Bearer', b === 'Veta did today I already closed these 3 What I am watching for you 5 I read 7 chats today' && r.filter(x => x.metodo === 'GET' && /\/(leido|veta-hoy)$/.test(x.ruta) && x.bearer).length === 2, String(b));
        chequea('the channel name is not painted (the contract does not decide its sentence) nor identifiers, and the Today list goes on', !/Sales|tel\u00e9fono/.test(await cuerpoTxt(p)) && (await p.$$('.cn-tj')).length === 3);
        chequea('the rows are not tappable (there is no case with a quote to open: the contract only serves the figure)', (await p.$$('.r7-grupo .r7-fila-quieta')).length === 3 && (await p.$$('.r7-grupo button')).length === 0);
      });
      const CAN = [{nombre: 'Laura\'s line', hace: '2026-11-21T09:00:00+01:00'}];
      await con([200, {cerradas: 1, vigiladas: 0}], [200, {canales: CAN}], async p => {
        const b = await bloque(p);
        chequea('leido WITHOUT the `ho\u0079` key (no reading): no “I read” line or number of chats appears; a 0 from veta-ho\u0079 that arrives IS painted', b === 'Veta did today I already closed these 1 What I am watching for you 0', String(b));
      });
      await con([200, {}], [200, {canales: []}], async p => chequea('veta-ho\u0079 without keys and leido without `ho\u0079`: no “Veta did today” block or any figure', (await bloque(p)) === null && !/I read|I already closed|watching/.test(await cuerpoTxt(p))));
      await con([200, {cerradas: 0}], [200, {canales: [], hoy: {chats: 0, audios: 0, porEscuchar: 0}}], async p => {
        const b = await bloque(p);
        chequea('a 0 that arrives is painted: “I already closed these 0” and “I read 0 chats today”; the missing `vigiladas` key stays quiet', b === 'Veta did today I already closed these 0 I read 0 chats today', String(b));
      });
      await con([200, {vigiladas: 2}], [200, {hoy: {chats: 1}}], async p => chequea('“I read 1 chat today” in the singular; only the figure that arrives', (await bloque(p)) === 'Veta did today What I am watching for you 2 I read 1 chat today', String(await bloque(p))));
      await con([200, {cerradas: '3', vigiladas: -1}], [200, {hoy: {chats: 2.5}}], async p => chequea('a figure that is not a non-negative integer is not painted (neither “NaN” nor “-1”)', (await bloque(p)) === null && !/NaN|-1|2\.5/.test(await cuerpoTxt(p))));
      await con([500, ERR('fallo')], [500, ERR('fallo')], async p => chequea('veta-ho\u0079 and leido with 500: no figure is painted, nor is “nobody” or “0” asserted, nor is an error from those routes shown; the Today list goes on', (await bloque(p)) === null && (await p.$$('.cn-tj')).length === 3 && !/Something went wrong/.test(await cuerpoTxt(p))));
      const p = await nueva(); await sinRed(p, 'GET', VH); await entra(p); await p.waitForTimeout(400);
      chequea('veta-ho\u0079 with no network: what arrived from leido is painted alone and nothing is asserted about the other', (await bloque(p)) === 'Veta did today I read 7 chats today'); await p.context().close();
      const q = await nueva(); await ruta(q, 'GET', VH, 401, ERR('sin_sesion')); await q.goto(`${app.url}/c/en/index.html`); await q.waitForSelector('#c-correo'); await q.fill('#c-correo', 'agent@test.local'); await q.fill('#c-clave-e', 'test-1234'); await q.click('[data-accion=entrar]');
      await q.waitForSelector('#cn-err:not([hidden])', {timeout: 1500}).catch(() => null);
      chequea('veta-ho\u0079 401: back to Sign in with “Your session has expired. Sign in again.”', (await q.innerText('#cn-err', {timeout: 500}).catch(() => null)) === 'Your session has expired. Sign in again.'); await q.context().close();
      const r = await nueva(); await ruta(r, 'GET', VH, 200, {cerradas: 4, vigiladas: 1}); await entra(r); await r.waitForTimeout(300);
      await r.evaluate(() => { VETA.hoyRefresca = 80; }); await r.waitForTimeout(200); await ruta(r, 'GET', VH, 500, ERR('fallo')); await r.click('.r7-yo'); await r.waitForFunction(() => location.hash === '#/cuenta'); await r.goBack(); await r.waitForSelector('.cn-lista'); await r.waitForTimeout(500);
      chequea('if the reread fails the old figure does not stay in sight (a figure that is no longer known to be current is not shown)', (await bloque(r)) === 'Veta did today I read 7 chats today', String(await bloque(r))); await r.context().close();
    });
    chequea('no page errors in the whole of phase 6', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// Fase 7: la regla «con servidor, nada que el servidor todavía no sirva; sin servidor, la maqueta igual». Testigos de que lo de la maqueta SE VE
// en modo maqueta (si no, «no está» en modo conectado no probaría nada) y de que con servidor no hay ni rastro, ni por pantalla ni por ruta ni por hoja.
async function parteJ(app, api) {
  const navegador = await chromium.launch(), errores = [], ID = api.ids;
  const nueva = async conServidor => { await fetchP(api.url + '/_test/reset', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    if (conServidor) await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); return p; };
  // lo que cuenta como «ofrecido»: texto del DOM entero (visible o no), acciones y hojas tocables
  const rastro = p => p.evaluate(() => ({texto: document.documentElement.textContent, hojas: [...document.querySelectorAll('[data-hoja]')].map(e => e.dataset.hoja),
    acciones: [...document.querySelectorAll('[data-accion]')].map(e => e.dataset.accion), chat: !!document.querySelector('[data-chat],.burbujas,.burbuja')}));
  const vigilaHojas = p => p.evaluate(() => { if (window.__hojas) return; window.__hojas = []; const h = VETA.hoja; VETA.hoja = (id, d) => { window.__hojas.push(id); return h(id, d); }; });
  const hojasAbiertas = p => p.evaluate(() => window.__hojas || []);
  const reg = async () => (await fetchP(api.url + '/_test/log')).json();
  const entra = async p => { await p.goto(`${app.url}/c/en/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agent@test.local'); await p.fill('#c-clave-e', 'test-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista'); await vigilaHojas(p); };
  // el estado de la maqueta, como lo dejaría un usuario: la cola de Laura hecha (?momento=fin, el atajo de la propia maqueta) y Montse (dirección) preguntando por una operación suya
  const FIN = () => { VETA.modelo.momentoFin(); VETA.repinta(); }, PREGUNTA = () => { const o = VETA.dir.ops().find(x => x.lleva === 'laura'); VETA.dir.pregunta(o.id, 'How is it going?'); VETA.repinta(); };
  const VUELVE = async p => { await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.goBack(); await p.waitForSelector('.cn-lista'); await p.waitForTimeout(300); };
  const SALIDAS = ['hecha', 'resuelto', 'no-hace-falta', 'mal', 'para-manana'], RESULT = ['reply', 'visit', 'exclusive', 'none']; // los vocablos cerrados de hoy_estado.md
  const ABRE = async (p, id) => { await p.click(`[data-ir="tarjeta/${id}"]`); await p.waitForSelector('.pant-CN1 :is(.cn-cita,.cn-sin)'); };
  try {
    await intenta('maqueta', async () => {
      // dos estados que no coinciden (la pregunta de Montse cuenta como algo que te toca, y «Cerrar el día» solo sale con 0): cada uno con su página
      const p = await nueva(false); await p.goto(`${app.url}/c/en/index.html?momento=fin`); await p.click('[data-accion=idioma][data-l=en]'); await p.waitForFunction(() => location.hash === '#/entrar'); await p.click('[data-accion=papel][data-de=laura]'); await p.waitForFunction(() => location.hash === '#/inicio');
      await p.waitForSelector('[data-accion=cerrar-dia]');
      chequea('mock-up: the “Close the day” button is SEEN (queue done with ?momento=fin, the mock-up\'s own shortcut) and its action is cerrar-dia', await p.isVisible('[data-accion=cerrar-dia]') && /Close the day/.test(await p.innerText('.fijo')));
      await p.context().close();
      const q = await nueva(false); await q.goto(`${app.url}/c/en/index.html`); await CAMINO(q); await q.evaluate(PREGUNTA); await q.waitForSelector('[data-hoja=r8-pregunta]');
      chequea('mock-up: the “Montse asks you” row is SEEN (Montse asks about one of Laura\'s operations, with the mock-up\'s local state) and it opens r8-pregunta', await q.isVisible('[data-hoja=r8-pregunta]') && /Montse asks you/.test(await q.innerText('.pant')));
      await q.context().close();
    });
    await intenta('conectado', async () => {
      const p = await nueva(true); await entra(p); const sale = r => /Close the day|asks you|Day closed/.test(r.texto) || r.acciones.includes('cerrar-dia') || r.hojas.includes('r8-pregunta');
      await p.evaluate(FIN); await VUELVE(p); const r1 = await rastro(p), est1 = await p.evaluate(() => VETA.r6.tocan('laura').quedan === 0 && VETA.modelo.cola('laura').length > 0);
      await p.evaluate(PREGUNTA); await VUELVE(p); const r = await rastro(p), est2 = await p.evaluate(() => VETA.A.preguntas('laura').length > 0);
      chequea('connected: with the mock-up in the state where “Close the day” appears (queue done), neither the button nor its text is in the DOM of Home (neither visible nor hidden)', est1 && !sale(r1), JSON.stringify({est1, a: r1.acciones, h: r1.hojas}));
      chequea('connected: with Montse asking (mock-up state), neither “Montse asks you” nor r8-pregunta is in the DOM of Home (neither visible nor hidden)', est2 && !sale(r), JSON.stringify({est2, a: r.acciones, h: r.hojas}));
      chequea('connected: Home shows the server list (3 cards) and no fixed button', (await p.$$('.cn-tj')).length === 3 && !(await p.$('.fijo .r7-boton')), String((await p.$$('.cn-tj')).length));
      // puntos 2 y 4: ninguna ruta de la maqueta (la tarjeta «hecha» con «Deshacer lo aprendido», el chat de origen…) se alcanza escribiéndola a mano
      const ids = await p.evaluate(() => VETA.modelo.cola('laura').map(c => c.id)), malas = [];
      for (const h of ids.map(i => 'toca/' + i).concat(ids.map(i => 'mensaje/' + i), ['toca', 'hoy', 'pregunta/montse', 'chat/x', 'cliente/marta', 'ficha/marta', 'visita/x', 'veta', 'dia', 'semana'])) {
        await p.evaluate(h => { location.hash = '#/' + h; }, h); await p.waitForTimeout(120);
        const q = await p.evaluate(() => { const t = document.querySelector('.pant') ? document.querySelector('.pant').textContent : ''; return {h: location.hash, d: !!document.querySelector('[data-accion=r6-desaprende],[data-accion=deshacer],[data-accion=no-lo-envie]'), t: /Undo|Where it comes from|conversation|Close the day/.test(t)}; });
        if (q.h !== '#/inicio' || q.d || q.t) malas.push(h + ' → ' + JSON.stringify(q));
      }
      chequea('connected: typing the mock-up routes by hand (toca/<id>, m\u0065nsaje/<id>, pregunta, chat, \u0063liente, ficha…) leads to Home and does not paint “Undo what I learned”, “Undo” or the conversation', ids.length > 3 && malas.length === 0, malas.slice(0, 3).join(' | '));
      chequea('connected: no mock-up sheet (h01, h02, h03, r8-*, a-toca-mas…) was opened in that whole run', (await hojasAbiertas(p)).length === 0, JSON.stringify(await hojasAbiertas(p)));
      await p.context().close();
    });
    await intenta('conectado-tarjeta', async () => {
      const p = await nueva(true); await entra(p); const HOJAS = ['cn-mas', 'cn-res'];
      // recorrido: Inicio, tarjeta, «Más» con su hoja y editor del mensaje: nada de la maqueta y ningún acceso a la conversación
      const malos = [], mira = async d => { const r = await rastro(p), raros = r.hojas.filter(h => !HOJAS.includes(h)), t = /Undo|Where it comes from|See the conversation|See the chat/i.test(r.texto), acc = r.acciones.filter(a => /desaprende|^deshacer$|no-lo-envie|cerrar-dia|^elige$/.test(a));
        if (raros.length || r.chat || t || acc.length) malos.push(JSON.stringify({d, raros, chat: r.chat, t, acc})); };
      await mira('inicio'); await ABRE(p, ID.a); await mira('tarjeta');
      await p.click('[data-hoja="cn-mas"]'); await p.waitForSelector('#hoja.on .op'); await mira('mas');
      const ofrecidas = await p.$$eval('#hoja .op .op-t', l => l.map(x => x.textContent));
      await p.evaluate(() => VETA.cierraHoja({foco: false})); await p.waitForTimeout(200);
      await p.click('.pant-CN1 .r7-enlace[data-ir]'); await p.waitForSelector('#a-msg'); await mira('editor');
      chequea('connected: in Home, card, “More” and editor there is no mock-up sheet, no link to the chat, no bubbles, no “Where it comes from”, no “Undo”', malos.length === 0, malos.slice(0, 2).join(' | '));
      // punto 3: los motivos de cierre ofrecidos son vocablos del contrato (ni uno más), y cada toque manda uno
      const ES = await p.evaluate(() => VETA.adaptador.ESTADOS.map(o => [o.texto, o.estado]));
      chequea('connected: “More” offers exactly four exits and each one is a state word of the contract', JSON.stringify(ofrecidas) === JSON.stringify(ES.map(x => x[0])) && ES.length === 4 && ES.every(x => SALIDAS.includes(x[1])), JSON.stringify(ES));
      await p.context().close();
      const enviados = [];
      for (const [texto] of ES) {
        const q = await nueva(true); await entra(q); await ABRE(q, ID.a); await q.click('[data-hoja="cn-mas"]'); await q.waitForSelector('#hoja.on .op');
        await q.click(`#hoja .op:has(.op-t:text-is("${texto}"))`); await q.waitForSelector('.pant-CN1 .cn-ok');
        enviados.push(...(await reg()).filter(x => x.metodo === 'POST' && /\/estado$/.test(x.ruta)).map(x => JSON.parse(x.cuerpo).estado)); await q.context().close();
      }
      chequea('connected: each exit of “More” sends a word of the contract and the four are different', enviados.length === 4 && enviados.every(v => SALIDAS.includes(v)) && new Set(enviados).size === 4, JSON.stringify(enviados));
      // resultado de lo enviado: las opciones de la hoja y lo que mandan
      const r = await nueva(true); await entra(r); await ABRE(r, ID.a); await r.click('[data-accion=cn-abre-wa]'); await r.waitForSelector('[data-accion=cn-enviado]'); await r.click('[data-accion=cn-enviado]'); await r.waitForSelector('.pant-CN1 .cn-ok');
      await r.click('[data-accion=cn-resultado]'); await r.waitForSelector('#hoja.on .op');
      const opsR = await r.$$eval('#hoja .op .op-t', l => l.map(x => x.textContent)), valores = await r.evaluate(() => ['seller', 'otro', undefined, null].map(t => VETA.adaptador.resultados(t).map(o => o.valor)));
      const plano = valores.flat().filter(v => v !== null);
      chequea('connected: the results offered (with or without a seller) are words of the contract (reply, visit, exclusive, none) and “Nothing yet” sends nothing', plano.length > 0 && plano.every(v => RESULT.includes(v)) && opsR.includes('Nothing yet') && opsR.length === 4 && valores.every(l => l.includes(null)), JSON.stringify({opsR, valores}));
      const mandados = [];
      for (const t of opsR.filter(x => x !== 'Nothing yet')) { const s = await nueva(true); await entra(s); await ABRE(s, ID.a); await s.click('[data-accion=cn-abre-wa]'); await s.waitForSelector('[data-accion=cn-enviado]'); await s.click('[data-accion=cn-enviado]'); await s.waitForSelector('.pant-CN1 .cn-ok');
        await s.click('[data-accion=cn-resultado]'); await s.waitForSelector('#hoja.on .op'); await s.click(`#hoja .op:has(.op-t:text-is("${t}"))`); await s.waitForTimeout(250);
        mandados.push(...(await reg()).filter(x => x.metodo === 'POST' && /\/resultado$/.test(x.ruta)).map(x => JSON.parse(x.cuerpo).resultado)); await s.context().close(); }
      chequea('connected: each result offered that sends something sends a word of the contract', mandados.length === 3 && mandados.every(v => RESULT.includes(v)), JSON.stringify(mandados));
      chequea('connected: sending and noting the result did not open more sheets than cn-mas and cn-res', (await hojasAbiertas(r)).every(h => HOJAS.includes(h)), JSON.stringify(await hojasAbiertas(r)));
      await r.context().close();
    });
    chequea('no page errors in the whole of phase 7', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// «todas bien» solo sale por aquí cuando `completo` es true: el guion llegó al final de TODAS sus partes (A..J) sin lanzar.
// Cualquier otra salida (límite global, HUMO_SOLO, excepción, autoprueba) imprime otra cosa.
let completo = false;
const informe = () => {
  console.log(filas.join('\n'));
  console.log(fallos ? `\nSMOKE: ${fallos} check(s) fail.` : `\nSMOKE: ${filas.length} checks, all passed.`);
};
const informeIncompleto = s => { // sin «todas bien»; no hay fuente fiable del total de la corrida completa, así que solo las hechas
  const f = filas.filter(x => x.startsWith('FAIL'));
  if (f.length) console.log(f.join('\n'));
  console.log(`\nSMOKE: INCOMPLETE: ${filas.length} checks done, global limit exhausted (${s} s)` + (fallos ? `; ${fallos} FAIL` : ''));
};
const TOPE_S = Number(process.env.HUMO_TOPE_S) > 0 ? Number(process.env.HUMO_TOPE_S) : 600; // límite global; HUMO_TOPE_S lo cambia
setTimeout(() => { informeIncompleto(TOPE_S); process.exit(2); }, TOPE_S * 1000).unref(); // unref: no alarga una corrida buena

(async () => {
  const sApp = await arranca({puerto: 0}); // sirve la raíz del repo como estáticos (la app); la API falsa va aparte, en otro origen
  const sApi = await arranca({puerto: 0, origen: sApp.url});
  try {
    if (process.env.HUMO_AUTOPRUEBA === 'cuelgue') { // autoprueba del arnés: deja una conexión abierta a medias y comprueba que el proceso termina igual
      const sock = require('net').connect(sApp.puerto, '127.0.0.1'); sock.on('error', () => {});
      await new Promise(r => sock.on('connect', r)); sock.write('POST /_test/change HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n{"id":'); // petición activa a medias (cuerpo que no llega): ni está ociosa ni se cierra sola
      chequea('self-test: connection left hanging against the fake server (the process must still finish)', true);
    } else if (process.env.HUMO_AUTOPRUEBA === 'tope') { // autoprueba del tope: relanza el humo con un tope corto y exige rc 2, INCOMPLETO y ni rastro de «todas bien»
      const o = await new Promise(r => require('child_process').execFile(process.execPath, [__filename], {env: {...process.env, HUMO_AUTOPRUEBA: '', HUMO_TOPE_S: '3'}, timeout: 60000}, (e, so, se) => r({rc: e ? (e.code === undefined ? -1 : e.code) : 0, t: so + se})));
      chequea('self-test cap: with a short cap it exits rc 2, says INCOMPLETE and does not say “all passed”', o.rc === 2 && /SMOKE: INCOMPLETE: \d+ checks done/.test(o.t) && !/all passed/.test(o.t), JSON.stringify({rc: o.rc, fin: o.t.slice(-200)}));
    } else {
    if (process.env.HUMO_SOLO === 'J') { await parteJ(sApp, sApi); throw new Error('HUMO_SOLO=J: only phase 7 (for mutants; it does not count as a smoke test)'); }
    if (process.env.HUMO_SOLO === 'I') { await parteI(sApp, sApi); throw new Error('HUMO_SOLO=I: only phase 6 (for mutants; it does not count as a smoke test)'); }
    await parteA(sApp.url);
    // CORS con origen exacto: se comprueba aquí, con el servidor que sí lo tiene configurado
    let r = await fetch(sApi.url + '/api/v1/hoy', {method: 'OPTIONS', headers: {Origin: sApp.url, 'Access-Control-Request-Method': 'GET'}});
    chequea('OPTIONS with the exact origin: it allows it; with another, it does not', r.headers.get('access-control-allow-origin') === sApp.url && !(await fetch(sApi.url + '/api/v1/hoy', {method: 'OPTIONS', headers: {Origin: 'http://otro.test'}})).headers.get('access-control-allow-origin'));
    await parteB(sApi);
    const sMuerta = await arranca({puerto: 0, origen: sApp.url}), urlMuerta = sMuerta.url; await sMuerta.cierra(); // un puerto que acaba de cerrarse
    await parteC(sApp, sApi, urlMuerta);
    await parteD(sApp, sApi);
    await parteE(sApp, sApi);
    await parteF(sApp, sApi);
    await parteG(sApp, sApi);
    await parteH(sApp, sApi);
    await parteI(sApp, sApi);
    await parteJ(sApp, sApi);
    completo = true;
    }
  } catch (e) { chequea('the script must not throw', false, e && e.message); }
  finally {
    const auto = process.env.HUMO_AUTOPRUEBA; // la autoprueba no es el humo: no puede decir «todas bien»
    if (auto) { console.log(filas.join('\n')); console.log(`\nSMOKE: self-test ${auto}: ${fallos ? 'FAIL' : 'ok'} (it is not the full smoke test)`); }
    else if (completo) informe(); // el informe sale ANTES de cerrar: un cierre que se cuelga no puede taparlo
    else { console.log(filas.join('\n')); console.log(`\nSMOKE: INCOMPLETE: ${filas.length} checks done, the script did not reach the end${fallos ? `; ${fallos} FAIL` : ''}`); }
    const rc = fallos ? 1 : (auto || completo ? 0 : 1);
    try { await Promise.race([Promise.allSettled([sApp.cierra(), sApi.cierra()]), new Promise(r => setTimeout(r, 6000))]); } catch (e) { /* el rc sale igual */ }
    process.exit(rc);
  }
})();
