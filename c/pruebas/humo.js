#!/usr/bin/env node
/* Humo de la fase 0 (conexión de Hoy). Uso: node c/pruebas/humo.js   (sale 0 si todo pasa, 1 si algo falla)
   A) la app SIN API_BASE llega a Hoy de la maqueta, pinta tarjetas, no pide nada a /api/ y no da errores de consola.
   B) el servidor falso (sin app) cumple lo que las fases siguientes necesitan: sesión → hoy → 401 → errores forzados.
   C) fase 1: VETA.api con la app y el API en orígenes distintos (dos puertos): sin base no hace peticiones; con base
      traduce cada error a su codigo, guarda el token solo en sessionStorage y abrirWa navega con el único campo `vale`.
   D) fase 1, cierre: 401 sin cuerpo contractual, carreras de token, salir con reintento, cuerpo cíclico y destinos de abrirWa.
   E) fase 2: entrar y salir. F) fase 3: la lista de Hoy. G) fase 4: el detalle de una tarjeta y su mensaje, leído y guardado en el servidor.
   H) fase 5: enviar (wa-link, abrir WhatsApp, «Lo he enviado»).
   I) fase 6: cerrar una tarjeta (estado), anotar el resultado, «¿Lo escribo siempre así?» (aprender) y las lecturas «Veta ha hecho hoy» (veta-hoy, leido).
   J) fase 7: con servidor la pantalla no ofrece nada que el servidor no sirva (Cerrar el día, Montse te pregunta, Deshacer, h01, h02) y la maqueta sí lo ve.
   K) Cuenta C1/C2: con servidor la cabecera dice lo de GET yo y no se ofrece lo que el servidor no sirve (cerrar sesión, desconectar, volver a empezar, chats).
   L) fase 1 del hilo («Arnés»): GET chats/{chat} y GET chats/{chat}/mensajes del servidor falso (límites, cursores, `alrededor`, 404 indistinguibles, 422, 401, 500/503).
   M) fase 2 del hilo («Capa de red»): VETA.api.chat y VETA.api.mensajes — datos solo si la respuesta casa con la lista cerrada y trae Veta-API: 1 y no-store; sin base, sin peticiones; sin caché; cada error con su codigo.
      Las reglas de forma de la capa de red solo están probadas contra el servidor falso, no contra una base real con `borrado`, `transcrito` y `nombre` null (ver c/pruebas/LEEME.md).
   N) fase 3 del hilo, primera mitad («Pantalla»): #/chat/<chat> pinta la cabecera y el tramo reciente (orden, lado, texto tal cual, autor, hora, rótulos, lista vacía) y no deja asomar responsable, nombres del equipo, «N de M», huecos ni «es tuyo»; en maqueta la ruta no existe.
   HUMO_SOLO=E, I, J, K, L, M o N corre solo esa parte (para probar mutantes; sale 1 a propósito).
   Solo módulos de serie y Playwright global; sin npm install. No toca nada fuera de c/pruebas/. */
'use strict';
const {arranca} = require('./servidor_falso.js');
const {chromium} = require('playwright');
const crypto = require('crypto');
const sha = t => crypto.createHash('sha256').update(t, 'utf8').digest('hex');

const fetchP = (u, o = {}) => fetch(u, {signal: AbortSignal.timeout(5000), ...o}); // los /_prueba/* del propio guion nunca esperan más de 5 s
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
      const malos = ['/', '/api', 'api.example.com', 'ftp://x.test', 'javascript:1', 'http://', '   ', 42, 'http://127.0.0.1:9/api', 'https://api.example.com/v1/', 'https://api.example.com/?a=1', 'https://api.example.com/#x', 'https://u:p@api.example.com'].map(v => [String(v), act(v)]).filter(x => x[1]);
      const buenos = ['http://127.0.0.1:9', 'http://127.0.0.1:9/', ' https://api.example.com '].map(v => act(v));
      delete window.VETA_API_BASE; return {malos, buenos, final: VETA.api.activa()};
    });
    chequea('VETA_API_BASE: solo un origen absoluto http(s) activa la capa; «/», rutas, esquemas ajenos o vacío = maqueta', bs.malos.length === 0 && bs.buenos.every(Boolean) && bs.final === false, JSON.stringify(bs));
    const sinCn = await pg.evaluate(() => ({pant: Object.keys(VETA.pantallas).filter(k => /^CN/.test(k)).concat(Object.keys(VETA.hojaDefs).filter(k => /^cn-/.test(k))), ruta: !!VETA.resuelve('tarjeta/k3j5q7m2x4v6b2n4c6d2f4g6h2'), ed: !!VETA.resuelve('tarjeta/k3j5q7m2x4v6b2n4c6d2f4g6h2/mensaje')}));
    chequea('app sin API_BASE: no existen las pantallas, las hojas ni las rutas de la tarjeta conectada (tarjeta/<id>)', sinCn.pant.length === 0 && !sinCn.ruta && !sinCn.ed, JSON.stringify(sinCn));
    // en un móvil la maqueta enseña su barra de abajo y su Cuenta (nombre y oficina de ejemplo) igual que en 518efd0
    const mc = await navegador.newContext({viewport: {width: 390, height: 800}}), mp = await mc.newPage(), fotos = [];
    mp.on('request', q => { if (/perfiles\/laura\.webp/.test(q.url())) fotos.push(q.url()); });
    await mp.goto(`${base}/c/index.html`); await CAMINO(mp); await mp.waitForSelector('.r7-yo'); await mp.click('.r7-yo'); await mp.waitForFunction(() => location.hash === '#/cuenta'); await mp.waitForTimeout(500);
    const CUENTA = 'Laura Martí · Agente · oficina de Gràcia\n\nCómo funciona Veta\nQué leo\nChats que no leo\n3\nLo que encontré en tus chats\nVer el primer día\nDesconectar WhatsApp\nQuién ve qué\nLo que dirección ve de ti\nContraseña y código\nAcuerdo de datos\nSi dejas la agencia\nLa app\nIdioma\nCastellano\nCómo se ve\nAvisos en el móvil\nNo\nUsarlo sin conexión\nSalir\nVolver a empezar\nCerrar sesión';
    const vis = await mp.evaluate(() => { const b = document.getElementById('barra'), c = getComputedStyle(b); return {d: c.display, v: c.visibility, w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height, tabs: b.querySelectorAll('[data-tab]').length}; });
    chequea('app sin API_BASE (móvil): la barra de abajo es visible (display, visibilidad y tamaño) y tiene sus sitios', vis.d !== 'none' && vis.v === 'visible' && vis.w > 100 && vis.h > 20 && vis.tabs >= 4, JSON.stringify(vis));
    chequea('app sin API_BASE: Cuenta de la maqueta sigue igual que en 518efd0 (nombre y oficina de ejemplo, «Cerrar sesión» al final de la maqueta)', (await mp.innerText('.pant')) === CUENTA, (await mp.innerText('.pant')).slice(0, 80));
    chequea('app sin API_BASE: la maqueta SÍ descarga la foto de ejemplo (la comprobación del modo conectado mira algo que existe)', fotos.length > 0); await mc.close();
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
  await fetchP(api.url + '/_prueba/cambia', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: a.id, sin_telefono: true})});
  chequea('wa-link con un contacto sin teléfono: 409 conflicto/sin_telefono (diagnóstico del backend, tras la guarda de audio)', (await cod(await post(`hoy/${a.id}/wa-link`, {sello: a.borrador_sello}, tok))) === '409 conflicto/sin_telefono');
  await fetchP(api.url + '/_prueba/cambia', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: a.id, sin_telefono: false})});
  chequea('wa-link con audio_revisado false: 409 conflicto/audio_sin_revisar', (await cod(await post(`hoy/${b.id}/wa-link`, {sello: b.borrador_sello}, tok))) === '409 conflicto/audio_sin_revisar');
  chequea('wa-link sin sello (cuerpo vacío): 422 datos_mal/sello_ausente', (await cod(await u(`hoy/${a.id}/wa-link`, {method: 'POST', headers: {Authorization: 'Bearer ' + tok}}))) === '422 datos_mal/sello_ausente');
  chequea('estado con vocablo ajeno: 422 datos_mal', (await cod(await post(`hoy/${a.id}/estado`, {estado: 'enviada'}, tok))) === '422 datos_mal');
  r = await post(`hoy/${a.id}/borrador`, {texto: 'Hola, [Teléfono] y [telefono] no son marcas.', sello: a.borrador_sello}, tok);
  chequea('borrador con `[Teléfono]` o `[telefono]` (otra mayúscula o sin tilde): no es marca, 200 (hoy_borrador.md)', r.status === 200, String(r.status));
  chequea('borrador con `[teléfono]`: 422 datos_mal/borrador_con_marca', (await cod(await post(`hoy/${a.id}/borrador`, {texto: 'Llama al [teléfono] de Jordi', sello: (await r.json()).borrador_sello}, tok))) === '422 datos_mal/borrador_con_marca');
  await fetchP(api.url + '/_prueba/cambia', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: a.id, texto: 'Llámame al 612 345 678 hoy.'})});
  r = await post(`hoy/${a.id}/enviado`, null, tok, {body: ''}); const env = await r.json();
  chequea('enviado: texto_enviado sale REDACTADO (el teléfono del crudo no sale), como dice hoy_envio.md', r.status === 200 && env.texto_enviado === 'Llámame al [teléfono] hoy.' && !/\d{3}/.test(env.texto_enviado), JSON.stringify(env));
  const FRACC = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}[+-]\d\d:\d\d$/;
  chequea('`actualizado` de hoy y `enviado_en` llevan microsegundos con desplazamiento (`13:07:00.939164+01:00`), como el real', FRACC.test(hoy.actualizado) && FRACC.test(env.enviado_en), `${hoy.actualizado} · ${env.enviado_en}`);
  const e1 = await (await post(`hoy/${c.id}/estado`, {estado: 'hecha'}, tok)).json(), e2 = await post(`hoy/${c.id}/estado`, {estado: 'hecha'}, tok), e2j = await e2.json();
  chequea('repetir un `estado` ya aplicado: 200 con el MISMO `actualizado` (hoy_estado.md, Idempotencia)', e2.status === 200 && !!e1.actualizado && e2j.actualizado === e1.actualizado && FRACC.test(e1.actualizado), `${e1.actualizado} · ${e2j.actualizado}`);
  const rs1 = await (await post(`hoy/${a.id}/resultado`, {resultado: 'reply'}, tok)).json(), rs2 = await (await post(`hoy/${a.id}/resultado`, {resultado: 'reply'}, tok)).json();
  chequea('repetir el mismo `resultado`: el MISMO `actualizado`; otro resultado distinto: 409 con motivo', !!rs1.actualizado && rs2.actualizado === rs1.actualizado && (await cod(await post(`hoy/${a.id}/resultado`, {resultado: 'visit'}, tok))) === '409 conflicto/resultado_ya_registrado');
  chequea('los 409 de los POST traen siempre `motivo` (estado, wa-link, enviado en una resuelta); el 409 de GET hoy/{id} NO lo trae (hoy_id.md)',
    (await cod(await post(`hoy/${c.id}/estado`, {estado: 'mal'}, tok))) === '409 conflicto/ya_resuelta' && (await cod(await post(`hoy/${c.id}/wa-link`, {sello: 'x'}, tok))) === '409 conflicto/ya_resuelta' &&
    (await cod(await post(`hoy/${c.id}/resultado`, {resultado: 'reply'}, tok))) === '409 conflicto/ya_resuelta' && (await cod(await get(`hoy/${c.id}`, tok))) === '409 conflicto');
  const l1 = await (await get('leido?caso=sin_hoy', tok)).json(), l0 = await (await get('leido', tok)).json();
  chequea('leido puede llegar como {canales: []} SIN la clave `hoy`; el normal sí la trae', JSON.stringify(l1) === '{"canales":[]}' && !('hoy' in l1) && !!l0.hoy && !/\.\d{6}/.test(JSON.stringify(l0)));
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
  const reinicia = () => fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'});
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
    const reg = await (await fetchP(api.url + '/_prueba/registro')).json();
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
    const reg2 = await (await fetchP(api.url + '/_prueba/registro')).json(), post = reg2.filter(x => x.ruta === '/api/v1/abrir/wa').pop();
    chequea('abrirWa: envía el formulario a la ventana con nombre (la propia ventana no navega), solo el campo vale, sin Bearer, y quita el formulario',
      lanzo === true && llego && pg.url() === urlApp && (await ev(() => document.forms.length)) === formas && post && post.metodo === 'POST' && post.bearer === false && /^application\/x-www-form-urlencoded/.test(post.tipo) && post.cuerpo === 'vale=' + encodeURIComponent(w.vale),
      `lanzo=${lanzo} llego=${llego} app=${pg.url()} · ${JSON.stringify(post)}`);
    chequea('fase 1: sin errores de página', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// Fase 1 (cierre): defectos hallados en la verificación independiente de api.js. Cada caso usa una página propia: si falla, no arrastra a los demás.
async function parteD(app, api) {
  const navegador = await chromium.launch(), K = 'veta_api_v1';
  const reinicia = () => fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'});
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
    const registroAbrir = async () => (await (await fetchP(api.url + '/_prueba/registro')).json()).filter(x => /abrir\/wa/.test(x.ruta)).length;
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
  const reinicia = () => fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'});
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
    // E1 · puntos 4, 5 y 5b del plan de Entrar: con servidor no se ofrece lo que era demo; el testigo (maqueta, sin base) SÍ lo ve
    const mc = await navegador.newContext(), mq = await mc.newPage(); mq.on('pageerror', e => errores.push('pageerror (maqueta): ' + e.message));
    await mq.goto(`${app.url}/c/index.html`); await mq.click('[data-accion=idioma][data-l=es]'); await mq.waitForFunction(() => location.hash === '#/entrar'); await mq.waitForSelector('[data-accion=papel]');
    const tc = await p.innerText('body'), tm = await mq.innerText('body');
    chequea('E1 punto 4 · con servidor no hay tarjetas de papel sin contraseña («Soy agente», «Soy de dirección») ni elección de papel', !(await p.$('[data-accion=papel]')) && !(await p.$('.c-papel')) && !/Soy agente|Soy de dirección|Entrar como/.test(tc), tc.slice(0, 120));
    chequea('E1 punto 4 · testigo en maqueta: las dos tarjetas de papel SÍ se ven', (await mq.$$('[data-accion=papel]')).length === 2 && /Soy agente/.test(tm) && /Soy de dirección/.test(tm));
    chequea('E1 punto 5 · con servidor no se ofrece «Ver cómo es el primer día» (Primer día no es pantalla conectada)', !/primer día/i.test(tc) && !(await p.$('[data-ir^="primer-dia"], a[href*="primer-dia"]')), tc.slice(0, 120));
    chequea('E1 punto 5 · testigo en maqueta: «Ver cómo es el primer día» SÍ se ve', /Ver cómo es el primer día/.test(tm));
    chequea('E1 punto 5b · con servidor no hay aviso de demo ni «No sale ningún mensaje»', !(await p.$('.port-aviso')) && !/No sale ningún mensaje|datos inventados/.test(tc), tc.slice(0, 120));
    chequea('E1 punto 5b · testigo en maqueta: el aviso de demo y «No sale ningún mensaje» SÍ se ven', !!(await mq.$('.port-aviso')) && /No sale ningún mensaje/.test(await mq.innerText('.port-aviso')));
    // E1 · punto 5b, lista cerrada: el texto visible de Entrar con servidor es EXACTAMENTE este conjunto; un aviso nuevo, con el texto y el marcado que sea, da rojo
    const lineas = t => t.split('\n').map(x => x.trim()).filter(Boolean), VISIBLE = ['VETA', 'Entra con tu correo', 'Correo', 'Contraseña', 'Código de segundo paso (si lo tienes)', 'Entrar'];
    chequea('E1 cierre 3 · con servidor el texto visible de Entrar es exactamente la lista cerrada (marca, título, tres campos y botón): ningún aviso ni frase de más', JSON.stringify(lineas(tc)) === JSON.stringify(VISIBLE), JSON.stringify(lineas(tc)));
    await p.evaluate(() => { const c = document.querySelector('.c-entrar-c'); c.insertAdjacentHTML('beforeend', '<small id="x-aviso">Esto es una demostración: nada se envía de verdad.</small>'); });
    const conAviso = lineas(await p.innerText('body')); await p.evaluate(() => document.getElementById('x-aviso').remove());
    chequea('E1 cierre 3 · testigo: un aviso nuevo en un <small>, sin `.port-aviso` y con otro texto, SÍ rompe la lista cerrada (y quitarlo la restaura); la maqueta, con su aviso, tampoco la cumple',
      JSON.stringify(conAviso) !== JSON.stringify(VISIBLE) && conAviso.includes('Esto es una demostración: nada se envía de verdad.') && JSON.stringify(lineas(await p.innerText('body'))) === JSON.stringify(VISIBLE) && JSON.stringify(lineas(tm)) !== JSON.stringify(VISIBLE) && lineas(tm).includes('Ejemplo con datos inventados. No sale ningún mensaje.'), JSON.stringify(conAviso));
    await p.evaluate(() => { location.hash = '#/inicio'; }); await p.waitForTimeout(300);
    chequea('sin sesión, escribir #/inicio a mano no entra: sigue en Entrar', (await p.evaluate(() => location.hash)) === '#/entrar' && !!(await p.$('#c-correo')));
    // credencial mala: una sola frase, sin distinguir causa, y el correo queda escrito
    await llena(p, 'agente@prueba.local', 'mala'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => { const e = document.getElementById('cn-err'); return e && !e.hidden; });
    chequea('credencial mala (401 sin_sesion): «El correo o la contraseña no son correctos.», se queda en Entrar con el correo escrito', (await err(p)) === 'El correo o la contraseña no son correctos.' && (await vals(p))[0] === 'agente@prueba.local' && (await p.evaluate(() => location.hash)) === '#/entrar', await err(p));
    await llena(p, 'otra@prueba.local', 'prueba-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /no son correctos/.test((document.getElementById('cn-err') || {}).textContent || ''));
    chequea('correo que no existe: la misma frase (no distingue causa)', (await err(p)) === 'El correo o la contraseña no son correctos.');
    await llena(p, 'sinalta@prueba.local', 'prueba-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /todavía no puede entrar/.test((document.getElementById('cn-err') || {}).textContent || ''));
    chequea('401 segundo_paso: «Esta cuenta todavía no puede entrar en la app. Usa la web.» y no entra', (await err(p)) === 'Esta cuenta todavía no puede entrar en la app. Usa la web.' && !(await p.evaluate(() => VETA.api.haySesion())));
    // E1 · punto 5c: el código se manda tal cual y decide el servidor; nada de «El código tiene 6 números.»; una sola frase de credencial mala
    const FRASE_MALA = 'El correo o la contraseña no son correctos.', cuerpos = async () => (await (await fetchP(api.url + '/_prueba/registro')).json()).filter(x => x.metodo === 'POST' && /\/sesion$/.test(x.ruta)).map(x => { try { return JSON.parse(x.cuerpo); } catch (e) { return null; } });
    const textoErr = async () => { await p.waitForFunction(() => { const e = document.getElementById('cn-err'); return e && !e.hidden && e.textContent; }); return err(p); };
    const antes = (await cuerpos()).length, mal = [];
    for (const codigo of ['abc', '12345']) { // ni son 6 números ni lo parecen: el servidor falso solo da por bueno '123456'
      await llena(p, 'direccion@prueba.local', 'prueba-1234', codigo); await p.click('[data-accion=entrar]'); mal.push([codigo, await textoErr()]);
    }
    const enviados = (await cuerpos()).slice(antes);
    chequea('E1 punto 5c · con servidor, un código que no son 6 números («abc», «12345») llega al servidor tal cual y la pantalla da la frase única de credencial mala, sin frase de formato',
      enviados.length === 2 && enviados[0] && enviados[0].codigo_2fa === 'abc' && enviados[1] && enviados[1].codigo_2fa === '12345' && mal.every(([, t]) => t === FRASE_MALA) && !/6 números/.test(await p.innerText('body')), JSON.stringify([enviados, mal]));
    await llena(p, 'direccion@prueba.local', 'prueba-1234', ''); await p.click('[data-accion=entrar]'); const sinCodigo = await textoErr(), env0 = (await cuerpos()).pop();
    chequea('E1 punto 5c · con servidor, sin código en una cuenta de dirección: sin `codigo_2fa` en el cuerpo y la misma frase única', env0 && !('codigo_2fa' in env0) && sinCodigo === FRASE_MALA, JSON.stringify([env0, sinCodigo]));
    // E1 · punto 2: un código de MÁS de 6 caracteres llega entero al servidor (la app no lo recorta ni lo valida); el servidor falso solo da por bueno '123456'
    const antesL = (await cuerpos()).length, LARGOS = ['1234567', '12345678901234567890'], malL = [];
    for (const codigo of LARGOS) { await llena(p, 'direccion@prueba.local', 'prueba-1234', codigo); await p.click('[data-accion=entrar]'); malL.push(await textoErr()); }
    const enviadosL = (await cuerpos()).slice(antesL);
    // E1 · punto 1: dirección con su código bueno recibe token pero la app no la deja entrar; antes de olvidarlo cierra la sesión en el servidor (POST sesion/salir)
    const FRASE_DIR = 'Esta cuenta todavía no puede entrar en la app. Usa la web.', FIN = 'veta_api_v1';
    const salidas = async () => (await (await fetchP(api.url + '/_prueba/registro')).json()).filter(x => x.metodo === 'POST' && /\/sesion\/salir$/.test(x.ruta)), tokensApp = [];
    p.on('response', async r => { if (r.request().method() === 'POST' && /\/api\/v1\/sesion$/.test(new URL(r.url()).pathname) && r.status() === 200) { try { tokensApp.push((await r.json()).token); } catch (e) { /* sin cuerpo */ } } });
    const dd = await (await fetchP(api.url + '/api/v1/sesion', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({correo: 'direccion@prueba.local', contrasena: 'prueba-1234', codigo_2fa: '123456'})})).json();
    const vivoDir = (await fetchP(api.url + '/api/v1/yo', {headers: {Authorization: 'Bearer ' + dd.token}})).status; // testigo: el login de dirección con código bueno SÍ da un token vivo (200)
    const nSal = (await salidas()).length, nCuerpos = (await cuerpos()).length;
    await llena(p, 'direccion@prueba.local', 'prueba-1234', '123456'); await p.click('[data-accion=entrar]');
    await p.waitForFunction(f => (document.getElementById('cn-err') || {}).textContent === f, FRASE_DIR, {timeout: 4000}).catch(() => {});
    for (let k = 0; k < 40 && !tokensApp.length; k++) await p.waitForTimeout(50);
    const sal = (await salidas()).slice(nSal), tokDir = tokensApp[tokensApp.length - 1], bueno = (await cuerpos()).slice(nCuerpos).pop();
    const viejo = tokDir ? (await fetchP(api.url + '/api/v1/yo', {headers: {Authorization: 'Bearer ' + tokDir}})).status : 0;
    chequea('E1 cierre 1 · con servidor, dirección con su código bueno: la pantalla dice «Esta cuenta todavía no puede entrar…», no queda token guardado, la app llamó a POST sesion/salir con Bearer y el token recibido ya no vale (401); testigo: ese mismo login, hecho a mano, SÍ da un token vivo (200)',
      vivoDir === 200 && (await err(p)) === FRASE_DIR && (await p.evaluate(() => location.hash)) === '#/entrar' && (await p.evaluate(k => sessionStorage.getItem(k), FIN)) === null && !(await p.evaluate(() => VETA.api.haySesion())) && sal.length === 1 && sal[0].bearer && !!tokDir && viejo === 401, JSON.stringify({vivoDir, err: await err(p), salidas: sal.length, tokDir: !!tokDir, viejo}));
    chequea('E1 cierre 2 · con servidor, un código de más de 6 caracteres («1234567» y uno de 20) llega entero al servidor y se contesta con la frase única de credencial mala; testigo: el de 6 llega como «123456»',
      enviadosL.length === 2 && enviadosL.every((e, k) => e && e.codigo_2fa === LARGOS[k]) && malL.every(t => t === FRASE_MALA) && bueno && bueno.codigo_2fa === '123456', JSON.stringify([enviadosL, malL, bueno]));
    // punto 1, variante: si el servidor no deja cerrar (5xx), la app olvida el token en local igualmente y dice la misma frase
    let nSalir503 = 0;
    await p.route(u => u.pathname === '/api/v1/sesion/salir', ro => { if (ro.request().method() !== 'POST') return ro.fallback(); nSalir503++; return ro.fulfill({status: 503, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo"}}'}); });
    await llena(p, 'direccion@prueba.local', 'prueba-1234', '123456'); await p.click('[data-accion=entrar]');
    await p.waitForFunction(f => (document.getElementById('cn-err') || {}).textContent === f, FRASE_DIR, {timeout: 6000}).catch(() => {});
    chequea('E1 cierre 1 · dirección con el servidor sin poder cerrar (503 en sesion/salir, tras intentarlo): la misma frase y el token se olvida en local (nada en sessionStorage ni en memoria)',
      nSalir503 >= 1 && (await err(p)) === FRASE_DIR && (await p.evaluate(k => sessionStorage.getItem(k), FIN)) === null && !(await p.evaluate(() => VETA.api.haySesion())), JSON.stringify({nSalir503, err: await err(p)}));
    await p.unrouteAll({behavior: 'ignoreErrors'});
    // E1 · punto 4: el `yo` de dirección que sirve el servidor falso lleva los dos papeles, como el real
    chequea('E1 cierre 4 · el servidor falso sirve a dirección con `papeles: [\'agente\', \'direccion\']` (como el real)',
      JSON.stringify(dd.yo && dd.yo.papeles) === '["agente","direccion"]' && dd.yo.papel === 'direccion', JSON.stringify(dd.yo));
    // testigo en maqueta: el campo se llama «Código de 6 números (dirección)» y el código malo SÍ lo para la validación local, sin pedir nada
    const cuentas = await mq.evaluate(() => VETA.datos.c.cuentas), sinPeticion = [];
    mq.on('request', r => { if (esApi(r)) sinPeticion.push(r.url()); });
    await mq.click('[data-accion=correo]'); await mq.waitForSelector('#c-correo'); await mq.fill('#c-correo', cuentas.montse); await mq.fill('#c-clave-e', 'x'); await mq.fill('#c-codigo', 'abc'); await mq.click('[data-accion=entrar]'); await mq.waitForSelector('.c-entrar-err');
    chequea('E1 punto 5c · testigo en maqueta: el campo es «Código de 6 números (dirección)» y «abc» da «El código tiene 6 números.» sin pedir nada al servidor',
      /Código de 6 números \(dirección\)/.test(await mq.innerText('.c-entrar-campos')) && (await mq.innerText('.c-entrar-err')).trim() === 'El código tiene 6 números.' && sinPeticion.length === 0, await mq.innerText('.c-entrar-err'));
    await mc.close();
    await llena(p, 'agente@prueba.local', ''); await p.click('[data-accion=entrar]');
    chequea('contraseña vacía: «Hay datos que no son válidos. Contraseña.» sin pintar nombres crudos de campo', (await err(p)) === 'Hay datos que no son válidos. Contraseña.', await err(p));
    // base caída: 503 fallo, sin sesión, sin culpar a la contraseña, sin borrar lo tecleado y con reintento
    let n503 = 0;
    await p.route(u => u.pathname === '/api/v1/sesion', ro => { if (ro.request().method() !== 'POST') return ro.fallback(); n503++; return ro.fulfill({status: 503, contentType: 'application/json', headers: cors, body: '{"error":{"codigo":"fallo","mensaje":"x"}}'}); });
    await llena(p, 'agente@prueba.local', 'prueba-1234', '123456'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => /ha fallado/.test((document.getElementById('cn-err') || {}).textContent || ''), null, {timeout: 4000}).catch(() => {});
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
    const reg = await (await fetchP(api.url + '/_prueba/registro')).json();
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
    await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'});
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
  const nueva = async (inicio) => { await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage();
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
    chequea('con servidor, Hoy no mezcla nada de la maqueta (ni tira, ni «Pendiente/Hecho», ni la franja «Veta ha hecho hoy» de la maqueta, ni sus 6 tarjetas; la de la fase 6 son filas de cifras del servidor)', !(await p.$('.hy-tira, .v-conm, .hy-fin, .v-franja-veta')) && !/Pendiente|Cerrar el día/.test(cuerpo));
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
    // fechas de la cita: sin desplazamiento de Madrid o imposibles no se pintan (ni fecha ni motivo)
    const F = f => ({texto: '«x»', fecha: f, mensaje: 'm'.repeat(26), chat: 'c'.repeat(26)});
    p = await nueva(p => sirve(p, {actualizado: 'x', hay_mas: false, tarjetas: [T(1, {cita: F('2026-02-31T10:00:00+01:00')}), T(2, {cita: F('2026-11-27T18:42:00Z')}), T(3, {cita: F('2026-11-27T18:42:00')}),
      T(4, {cita: F('2026-11-27T18:42:00+00:00')}), T(5, {cita: F('2026-07-05T10:00:00+02:00')}), T(6, {cita: F('2025-02-29T10:00:00+01:00')}), T(7, {cita: F('2024-02-29T10:00:00+01:00')})]})); await entra(p);
    const fe = await p.$$eval('.cn-tj', l => l.map(a => ({m: (a.querySelector('.hy-tj-pasa') || {}).textContent || null, f: (a.querySelector('.cn-cita-f') || {}).textContent || null, sin: !!a.querySelector('.cn-sin')})));
    chequea('cita con 31 de febrero, con «Z», sin zona, con +00:00 o con 29 de febrero de un año no bisiesto: «Sin cita verificable», ni fecha ni motivo; las válidas (+02:00, bisiesto) se pintan',
      [0, 1, 2, 3, 5].every(i => fe[i].sin && fe[i].f === null && fe[i].m === null) && fe[4].f === '5 jul, 10:00' && fe[4].m === 'Seguimiento' && fe[6].f === '29 feb, 10:00', JSON.stringify(fe)); await p.context().close();
    // con servidor el menú lateral (oculto) no se pinta ni descarga la foto de ejemplo
    const fotosCn = [];
    p = await nueva(async q => { q.on('request', x => { if (/perfiles\//.test(x.url())) fotosCn.push(x.url()); }); }); await entra(p);
    await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.waitForTimeout(600);
    chequea('con servidor no se descarga ninguna foto de perfiles/ (ni laura.webp) y el menú lateral no se pinta', fotosCn.length === 0 && !(await p.$('#lateral .lat-yo')), fotosCn.join(' | ')); await p.context().close();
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
    await p.waitForSelector('#cn-err:not([hidden])', {timeout: 4000}).catch(() => {});
    chequea('GET hoy con 401: borra la sesión y vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.»', (await p.innerText('#cn-err', {timeout: 1000}).catch(() => '(sin aviso)')) === 'Tu sesión ha caducado. Entra de nuevo.' && (await p.evaluate(() => location.hash)) === '#/entrar' && !(await p.evaluate(() => VETA.api.haySesion()))); await p.context().close();
    // 4) refresco con la lista ya leída: si falla, se conserva y se avisa
    let corta = false;
    p = await nueva(p => p.route(u => u.pathname === '/api/v1/hoy', ro => { if (ro.request().method() !== 'GET') return ro.fallback(); return corta ? ro.abort() : ro.fallback(); }));
    await entra(p); await p.evaluate(() => { VETA.hoyRefresca = 80; }); await p.waitForTimeout(400); corta = true; // 80 ms y no 0: con 0 cualquier repintado relanzaría la lectura sin parar
    await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.evaluate(() => VETA.ir('inicio')); await p.waitForSelector('.cn-aviso');
    chequea('refresco sin red con la lista ya leída: la conserva y dice «Sin conexión. Lo que ves puede no estar al día.»', (await p.innerText('.cn-aviso')) === 'Sin conexión. Lo que ves puede no estar al día.' && (await p.$$('.cn-tj')).length === 3); await p.context().close();
    // 5) al salir y entrar no queda nada de antes
    p = await nueva(); await entra(p);
    await p.click('.r7-yo'); await p.waitForSelector('[data-accion=cierra-sesion]'); await p.click('[data-accion=cierra-sesion]'); await p.waitForFunction(() => location.hash === '#/entrar'); await p.waitForSelector('#c-correo');
    chequea('tras salir no queda ninguna tarjeta en el documento', !(await p.$('.cn-tj')) && !/Clara Ventura/.test(await p.innerText('body')));
    chequea('sin errores de página en toda la fase 3', errores.length === 0, errores.slice(0, 3).join(' | ')); await p.context().close();
  } finally { await navegador.close(); }
}


// Fase 4: el detalle de una tarjeta (GET hoy/{id}) y su mensaje (POST borrador con sello), con la app y el API en orígenes distintos
const intenta = async (nombre, f) => { try { await f(); } catch (e) { chequea(nombre, false, 'excepción: ' + String(e && e.message).split('\n')[0]); } };
async function parteG(app, api) {
  const navegador = await chromium.launch(), errores = [], ID = api.ids;
  const cors = {'Access-Control-Allow-Origin': app.url};
  const reg = async () => (await fetchP(api.url + '/_prueba/registro')).json();
  const cambia = o => fetchP(api.url + '/_prueba/cambia', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(o)});
  const ERR = (codigo, motivo) => ({error: Object.assign({codigo, mensaje: 'x'}, motivo ? {motivo} : {})});
  const ruta = (p, met, re, status, cuerpo) => p.route(u => re.test(u.pathname), ro => ro.request().method() !== met ? ro.fallback()
    : ro.fulfill({status, contentType: 'application/json', headers: cors, body: JSON.stringify(cuerpo)}));
  const DET = /^\/api\/v1\/hoy\/[a-z2-7]{26}$/, BOR = /^\/api\/v1\/hoy\/[a-z2-7]{26}\/borrador$/;
  const TJ = extra => Object.assign({id: ID.a, orden: 1, tipo: 'seller', nombre: 'Clara Ventura', motivo: 'Seguimiento', estado: 'pendiente',
    cita: {texto: '«Hola»', fecha: '2026-11-27T18:42:00+01:00', mensaje: 'm'.repeat(26), chat: 'c'.repeat(26)}, borrador: 'Hola', borrador_integro: true, borrador_sello: 's'.repeat(64), audio_revisado: null}, extra);
  const nueva = async () => { await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); return p; };
  const entra = async p => { await p.goto(`${app.url}/c/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agente@prueba.local'); await p.fill('#c-clave-e', 'prueba-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista'); };
  const LISTO = '.pant-CN1 :is(.cn-cita,.cn-sin,.cn-estado:not([aria-busy]))';
  const abre = async (p, id) => { await p.click(`[data-ir="tarjeta/${id}"]`); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, id); await p.waitForSelector(LISTO); };
  const aEditor = async (p, id) => { await p.click('.pant-CN1 .r7-enlace'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i + '/mensaje', id); await p.waitForSelector('#a-msg'); };
  const ayer = async p => { await p.waitForFunction(() => { const n = document.getElementById('cn-ed-err'); return n && !n.hidden; }); return p.innerText('#cn-ed-err'); };
  const guardaPosts = async () => (await reg()).filter(x => x.metodo === 'POST' && /\/borrador$/.test(x.ruta));
  const FALLO = 'Algo ha fallado de nuestro lado. Prueba otra vez en un rato.';
  const MAL = '<img src=x onerror="window.__xss=1">&amp;"\'';
  try {
    // 1) abrir la tarjeta desde Hoy: lo que sirve el servidor, y nada más
    await intenta('detalle', async () => {
      const p = await nueva(); await entra(p);
      const botones = await p.$$eval('.cn-tj .cn-abre', l => l.map(b => b.textContent));
      chequea('en Hoy cada tarjeta se abre por su nombre (un botón con el nombre literal)', JSON.stringify(botones) === JSON.stringify(['Clara Ventura', 'Oriol Sala', 'Berta Roca']), JSON.stringify(botones));
      await abre(p, ID.a);
      const tx = await p.innerText('.pant-CN1'), titulo = await p.innerText('.cab-t'), sub = await p.innerText('.r7-sub');
      chequea('tarjeta abierta: título = nombre, subtítulo = motivo, la cita con su fecha y «El mensaje» con el borrador literal', titulo === 'Clara Ventura' && sub === 'Señal fresca (últimos 7 días)' && /Sigue disponible el piso/.test(tx) && /27 nov, 18:42/.test(tx) && /El mensaje/.test(tx) && /Hola Clara, te escribo por el piso de la calle Ejemplo\./.test(tx), JSON.stringify([titulo, sub, tx.slice(0, 200)]));
      const r = await reg();
      chequea('abrirla lee GET hoy/{id} con Bearer (y no escribe nada)', r.some(x => x.metodo === 'GET' && x.ruta === '/api/v1/hoy/' + ID.a && x.bearer) && !r.some(x => x.metodo === 'POST' && /\/hoy\//.test(x.ruta)));
      const cuerpo = await p.innerText('body'), html = await p.evaluate(() => document.body.innerHTML.replace(/ data-[a-z-]+="[^"]*"/g, ''));
      chequea('ningún identificador a la vista (ni localizadores, ni sello de 64 hex, ni «chat», ni «mensaje» de la cita), ni euros', !/[a-z2-7]{26}/.test(cuerpo) && !/[0-9a-f]{64}/.test(cuerpo + html) && !/€|euro/i.test(cuerpo), cuerpo.slice(0, 100));
      chequea('con sello se ofrece «Cambiar el mensaje»', /Cambiar el mensaje/.test(tx));
      await p.goBack(); await p.waitForFunction(() => location.hash === '#/inicio'); await abre(p, ID.c);
      const tc = await p.innerText('.pant-CN1');
      chequea('tarjeta sin cita ni sello (Berta): «Sin cita verificable», su mensaje en solo lectura y NO se ofrece cambiarlo', /Sin cita verificable/.test(tc) && /Hola Berta/.test(tc) && !/Cambiar el mensaje/.test(tc) && !(await p.$('.pant-CN1 .r7-enlace')), tc.slice(0, 160));
      await p.goBack(); await p.waitForFunction(() => location.hash === '#/inicio'); await abre(p, ID.b);
      const to = await p.innerText('.pant-CN1');
      chequea('tarjeta revisar_audio (Oriol): la línea fija «Audio por revisar. Se revisa y se envía desde la web.»', /Audio por revisar\. Se revisa y se envía desde la web\./.test(to), to.slice(0, 200));
      await p.context().close();
    });
    // 2) abrir a mano, ruta mal escrita, texto hostil
    await intenta('detalle frío', async () => {
      const p = await nueva(); await entra(p);
      await p.evaluate(id => { location.hash = '#/tarjeta/' + id; }, ID.a); await p.waitForSelector(LISTO);
      chequea('entrar en frío por #/tarjeta/<id> con sesión: carga la tarjeta y la flecha vuelve a Inicio', (await p.innerText('.cab-t')) === 'Clara Ventura' && (await p.innerText('.cab-de')) === 'Hoy' || (await p.innerText('.cab-t')) === 'Clara Ventura', await p.innerText('.cab-de'));
      await p.click('.cab-atras'); await p.waitForFunction(() => location.hash === '#/inicio');
      await p.evaluate(() => { location.hash = '#/tarjeta/no-es-un-localizador'; }); await p.waitForTimeout(300);
      chequea('un localizador que no es de 26 (a mano): acaba en Inicio y no pide nada', (await p.evaluate(() => location.hash)) === '#/inicio' && !(await reg()).some(x => /no-es-un/.test(x.ruta)));
      await p.context().close();
    });
    await intenta('hostil', async () => {
      const MAL2 = '</textarea><img src=x onerror="window.__xss=1">';
      const p = await nueva(); await ruta(p, 'GET', DET, 200, TJ({nombre: MAL, motivo: MAL, borrador: MAL2, cita: Object.assign(TJ().cita, {texto: '«' + MAL + '»'})}));
      await entra(p); await p.evaluate(id => { location.hash = '#/tarjeta/' + id; }, ID.a); await p.waitForSelector(LISTO);
      const r = await p.evaluate(() => ({imgs: document.querySelectorAll('img[src="x"], [onerror]').length, xss: window.__xss || 0, t: document.querySelector('.cab-t').textContent, msg: document.querySelector('.cn-msg p').textContent}));
      chequea('texto hostil en nombre, motivo, cita y mensaje sale como TEXTO: ningún nodo, ningún script', r.imgs === 0 && r.xss === 0 && r.t === MAL && r.msg === MAL2, JSON.stringify(r));
      await aEditor(p, ID.a);
      const e = await p.evaluate(() => ({v: document.getElementById('a-msg').value, imgs: document.querySelectorAll('img[src="x"], [onerror]').length, xss: window.__xss || 0}));
      chequea('el mismo texto en la caja de escribir: es el valor literal, sin cerrar la caja ni crear nodos', e.v === MAL2 && e.imgs === 0 && e.xss === 0, JSON.stringify(e));
      await p.context().close();
    });
    // 3) errores al leer la tarjeta
    await intenta('errores de lectura', async () => {
      let p = await nueva(); await entra(p); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'GET', DET, 404, ERR('no_existe'));
      await p.click(`[data-ir="tarjeta/${ID.a}"]`); await p.waitForFunction(() => location.hash === '#/inicio' && !document.querySelector('.cn-estado[aria-busy]')); await p.waitForSelector('.cn-lista');
      const av = await p.evaluate(() => (document.querySelector('.aviso, #aviso, [role=status].aviso') || {}).textContent || document.body.innerText);
      chequea('GET hoy/{id} 404: «Esto no está en tu lista.», vuelve a Hoy y la tarjeta ya no está', /Esto no está en tu lista\./.test(av) && !(await p.$(`[data-ir="tarjeta/${ID.a}"]`)) && (await p.$$('.cn-tj')).length === 2, (await p.$$('.cn-tj')).length + ' · ' + av.slice(0, 80)); await p.context().close();
      p = await nueva(); await entra(p); await cambia({id: ID.b, estado: 'descartada'}); let n409 = 0; await p.route(u => DET.test(u.pathname), ro => { if (ro.request().method() !== 'GET') return ro.fallback(); n409++; return ro.fulfill({status: 409, contentType: 'application/json', headers: cors, body: JSON.stringify(ERR('conflicto'))}); });
      await p.click(`[data-ir="tarjeta/${ID.b}"]`); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('GET hoy/{id} 409 sin motivo: «Esto ya no está pendiente aquí.», vuelve a Hoy y no la vuelve a pedir', /Esto ya no está pendiente aquí\./.test(await p.innerText('body')) && !(await p.$(`[data-ir="tarjeta/${ID.b}"]`)) && n409 === 1); await p.context().close();
      p = await nueva(); await entra(p); let cae = true;
      await p.route(u => DET.test(u.pathname), ro => ro.request().method() !== 'GET' ? ro.fallback() : cae ? ro.fulfill({status: 500, contentType: 'application/json', headers: cors, body: JSON.stringify(ERR('fallo'))}) : ro.fallback());
      await p.click(`[data-ir="tarjeta/${ID.a}"]`); await p.waitForSelector('.pant-CN1 [data-accion=cn-det-reintenta]');
      chequea('GET hoy/{id} 500: frase de fallo y «Probar otra vez», sin traceback; sigue en la tarjeta', (await p.innerText('.pant-CN1 .cn-estado p')) === FALLO && (await p.evaluate(() => location.hash)) === '#/tarjeta/' + ID.a);
      cae = false; await p.click('[data-accion=cn-det-reintenta]'); await p.waitForSelector('.pant-CN1 .cn-cita');
      chequea('«Probar otra vez» vuelve a pedirla y la pinta', /Hola Clara/.test(await p.innerText('.pant-CN1'))); await p.context().close();
      p = await nueva(); await entra(p); await p.route(u => DET.test(u.pathname), ro => ro.request().method() !== 'GET' ? ro.fallback() : ro.abort());
      await p.click(`[data-ir="tarjeta/${ID.a}"]`); await p.waitForSelector('.pant-CN1 [data-accion=cn-det-reintenta]');
      chequea('GET hoy/{id} sin red: «Sin conexión. Prueba otra vez cuando tengas red.»', (await p.innerText('.pant-CN1 .cn-estado p')) === 'Sin conexión. Prueba otra vez cuando tengas red.'); await p.context().close();
      p = await nueva(); await entra(p); await ruta(p, 'GET', DET, 401, ERR('sin_sesion'));
      await p.click(`[data-ir="tarjeta/${ID.a}"]`); await p.waitForSelector('#cn-err:not([hidden])');
      chequea('GET hoy/{id} 401: vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.», sin tarjetas ni sesión', (await p.innerText('#cn-err')) === 'Tu sesión ha caducado. Entra de nuevo.' && !(await p.evaluate(() => VETA.api.haySesion())) && !(await p.$('.cn-tj')) && !/Clara Ventura/.test(await p.innerText('body'))); await p.context().close();
    });
    // 4) cambiar el mensaje y guardarlo con su sello
    await intenta('guardar', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      const v0 = await p.inputValue('#a-msg');
      chequea('el editor trae el mensaje del servidor tal cual en la caja', v0 === 'Hola Clara, te escribo por el piso de la calle Ejemplo. ¿Te va bien verlo el jueves por la tarde?', v0);
      const N1 = 'Hola Clara, ¿te va bien el viernes a las 5?\nUn saludo.';
      await p.fill('#a-msg', N1); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await p.waitForSelector('.pant-CN1 .cn-msg');
      let post = await guardaPosts(), cu = post[0] && JSON.parse(post[0].cuerpo);
      chequea('guardar: POST hoy/{id}/borrador con {texto, sello}: el texto tal cual y el sello leído (el del servidor para el borrador de antes)', post.length === 1 && cu.texto === N1 && cu.sello === sha('Hola Clara, te escribo por el piso de la calle Ejemplo. ¿Te va bien verlo el jueves por la tarde?') && post[0].bearer && /json/.test(post[0].tipo), JSON.stringify(post[0] || null).slice(0, 200));
      chequea('al volver a la tarjeta se ve el mensaje guardado', (await p.innerText('.pant-CN1 .cn-msg p')) === N1);
      const sinGet = (await reg()).filter(x => x.metodo === 'GET' && x.ruta === '/api/v1/hoy/' + ID.a).length;
      await aEditor(p, ID.a); await p.fill('#a-msg', 'Segunda versión.'); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await p.waitForSelector('.pant-CN1 .cn-msg');
      post = await guardaPosts(); cu = JSON.parse(post[1].cuerpo);
      chequea('el segundo guardado usa el sello nuevo del 200 (sin releer la tarjeta entre uno y otro)', cu.sello === sha(N1) && (await reg()).filter(x => x.metodo === 'GET' && x.ruta === '/api/v1/hoy/' + ID.a).length === sinGet, cu.sello);
      // lo tecleado no se pierde al salir del editor sin guardar
      await aEditor(p, ID.a); await p.fill('#a-msg', 'A medias'); await p.click('.cab-atras'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await aEditor(p, ID.a);
      chequea('salir del editor sin guardar y volver: lo tecleado sigue ahí y no se ha enviado nada al servidor', (await p.inputValue('#a-msg')) === 'A medias' && (await guardaPosts()).length === 2);
      await p.fill('#a-msg', 'Segunda versión.'); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a);
      chequea('guardar el mismo texto que hay no escribe nada', (await guardaPosts()).length === 2);
      await p.context().close();
    });
    // 5) lo que rechaza el servidor: la frase, lo tecleado se queda y se puede reintentar
    await intenta('rechazos', async () => {
      let p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      const prueba = async (texto, frase, nombre) => {
        await p.fill('#a-msg', texto); await p.click('[data-accion=cn-guarda]'); const f = await ayer(p);
        chequea(nombre, f === frase && (await p.inputValue('#a-msg')) === texto && !(await p.$('[data-accion=cn-guarda][disabled]')) && (await p.evaluate(() => location.hash)).endsWith('/mensaje'), JSON.stringify([f, (await p.inputValue('#a-msg')).slice(0, 20)]));
      };
      await prueba('Llama al [teléfono] de Jordi', 'El mensaje tiene un hueco entre corchetes sin rellenar. Complétalo o bórralo.', '422 borrador_con_marca: su frase, lo tecleado intacto y el botón vivo');
      await prueba('   ', 'Escribe algo en el mensaje.', '422 borrador_vacio: «Escribe algo en el mensaje.»');
      await prueba('x'.repeat(4097), 'El mensaje es demasiado largo para WhatsApp. Acórtalo.', '422 borrador_largo: su frase y los 4097 caracteres siguen en la caja');
      chequea('ninguno de esos rechazos cambió el borrador del servidor (el sello sigue siendo el de antes)', (await guardaPosts()).length === 3);
      await p.unrouteAll({behavior: 'ignoreErrors'});
      await p.route(u => BOR.test(u.pathname), ro => ro.request().method() !== 'POST' ? ro.fallback() : ro.abort());
      await prueba('Mi texto sin red', 'Sin conexión. Prueba otra vez cuando tengas red.', 'sin red al guardar: «Sin conexión. Prueba otra vez cuando tengas red.», lo tecleado se queda');
      await p.unrouteAll({behavior: 'ignoreErrors'}); await ruta(p, 'POST', BOR, 500, ERR('fallo'));
      await prueba('Mi texto con 500', FALLO, '500 al guardar: la frase de fallo, lo tecleado se queda y se puede reintentar');
      await p.click('.cab-atras'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await aEditor(p, ID.a);
      chequea('5xx al guardar el mensaje, salir del editor y volver: sigue lo tecleado', (await p.inputValue('#a-msg')) === 'Mi texto con 500', await p.inputValue('#a-msg'));
      await p.unrouteAll({behavior: 'ignoreErrors'});
      await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a);
      chequea('tras el fallo, reintentar guarda lo tecleado', /Mi texto con 500/.test(await p.innerText('.pant-CN1 .cn-msg')) && (await guardaPosts()).length === 4, String((await guardaPosts()).length)); // los rechazos de la red y del 500 no llegaron al servidor falso
      await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await ruta(p, 'POST', BOR, 409, ERR('conflicto', 'no_editable')); await p.fill('#a-msg', 'Lo mío'); await p.click('[data-accion=cn-guarda]');
      chequea('409 no_editable: «Ahora no se puede cambiar este mensaje desde aquí.» y lo tecleado se queda', (await ayer(p)) === 'Ahora no se puede cambiar este mensaje desde aquí.' && (await p.inputValue('#a-msg')) === 'Lo mío'); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await ruta(p, 'POST', BOR, 404, ERR('no_existe')); await cambia({id: ID.a, estado: 'descartada'}); await p.fill('#a-msg', 'Texto que ya no tiene tarjeta'); await p.click('[data-accion=cn-guarda]'); await p.waitForSelector('.pant-CN2 .cn-error');
      const t404 = await p.innerText('.pant-CN2');
      chequea('404 al guardar: «Esto no está en tu lista.», la tarjeta sale de Hoy y lo que había escrito se sigue viendo (no se tira)', /Esto no está en tu lista\./.test(t404) && /Texto que ya no tiene tarjeta/.test(t404) && /Ir a Inicio/.test(await p.innerText('.fijo')), t404.slice(0, 120));
      await p.click('.fijo .r7-boton'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('y desde ahí vuelve a Hoy sin esa tarjeta', (await p.$$('.cn-tj')).length === 2 && !(await p.$(`[data-ir="tarjeta/${ID.a}"]`))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await ruta(p, 'POST', BOR, 401, ERR('sin_sesion')); await p.fill('#a-msg', 'x'); await p.click('[data-accion=cn-guarda]'); await p.waitForSelector('#cn-err:not([hidden])');
      chequea('401 al guardar: vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.» y no queda nada de la tarjeta', (await p.innerText('#cn-err')) === 'Tu sesión ha caducado. Entra de nuevo.' && !/Clara Ventura|x/.test((await p.innerText('body')).replace(/Entrar|Correo|Contraseña|Código|caducado|correo|contraseña|código|Tu sesión/g, ''))); await p.context().close();
    });
    // 6) alguien cambió la tarjeta: 409 borrador_cambiado, sin pisar nada sin decírselo
    await intenta('409 cambiado', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await p.fill('#a-msg', 'Mi versión'); await cambia({id: ID.a, texto: 'Versión de otra persona'});
      await p.click('[data-accion=cn-guarda]'); const f = await ayer(p); await p.waitForSelector('.pant-CN2 .cn-msg');
      chequea('409 borrador_cambiado: su frase, su texto sigue en la caja y se le enseña lo que hay guardado ahora («Ahora está guardado así»)', f === 'Alguien ha cambiado este mensaje. Léelo otra vez antes de guardarlo.' && (await p.inputValue('#a-msg')) === 'Mi versión' && (await p.innerText('.pant-CN2 .cn-msg p')) === 'Versión de otra persona' && /Ahora está guardado así/.test(await p.innerText('.pant-CN2')), f);
      const post = await guardaPosts();
      chequea('no pisó nada: solo hubo un intento y el servidor sigue con el texto de la otra persona hasta que ella vuelva a tocar Guardar', post.length === 1);
      await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await p.waitForSelector('.pant-CN1 .cn-msg');
      const p2 = await guardaPosts();
      chequea('al volver a tocar Guardar usa el sello releído (el del texto de la otra persona) y guarda lo suyo', p2.length === 2 && JSON.parse(p2[1].cuerpo).sello === sha('Versión de otra persona') && (await p.innerText('.pant-CN1 .cn-msg p')) === 'Mi versión');
      await p.context().close();
    });
    // 7) guardado, pero ya no íntegro: un teléfono tecleado
    await intenta('no íntegro', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await aEditor(p, ID.a);
      await p.fill('#a-msg', 'Llámame al 600 123 456'); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a);
      await p.waitForFunction(() => /Lleva datos que aquí no se enseñan/.test((document.querySelector('.pant-CN1') || {innerText: ''}).innerText));
      const t = await p.innerText('.pant-CN1');
      chequea('un teléfono tecleado se guarda pero vuelve no íntegro: se relee, sale redactado, con «Lleva datos que aquí no se enseñan. Envíalo desde la web.» y sin «Cambiar el mensaje»', /\[teléfono\]/.test(t) && !/600 123 456/.test(t) && !/Cambiar el mensaje/.test(t) && !(await p.$('.pant-CN1 .r7-enlace')), t.slice(0, 200));
      await p.context().close();
    });
    chequea('sin errores de página en toda la fase 4', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}


// Fase 5: enviar. wa-link → ventana abierta en el mismo toque → formulario POST a abrir con solo `vale` → «¿Lo has enviado?» → enviado
async function parteH(app, api) {
  const navegador = await chromium.launch(), errores = [], ID = api.ids;
  const cors = {'Access-Control-Allow-Origin': app.url};
  const reg = async () => (await fetchP(api.url + '/_prueba/registro')).json();
  const cambia = o => fetchP(api.url + '/_prueba/cambia', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(o)});
  const ERR = (codigo, motivo) => ({error: Object.assign({codigo, mensaje: 'x'}, motivo ? {motivo} : {})});
  const ruta = (p, met, re, status, cuerpo) => p.route(u => re.test(u.pathname), ro => ro.request().method() !== met ? ro.fallback()
    : ro.fulfill({status, contentType: 'application/json', headers: cors, body: JSON.stringify(cuerpo)}));
  const WAL = /\/wa-link$/, ENV = /\/enviado$/;
  const TEXTO_A = 'Hola Clara, te escribo por el piso de la calle Ejemplo. ¿Te va bien verlo el jueves por la tarde?';
  const FALLO = 'Algo ha fallado de nuestro lado. Prueba otra vez en un rato.', SINRED = 'Sin conexión. Prueba otra vez cuando tengas red.';
  const nueva = async (bloqueaVentana) => { await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    await p.addInitScript(({b, bloquea}) => { window.VETA_API_BASE = b; window.__abre = []; const o = window.open.bind(window);
      window.open = function (...a) { window.__abre.push({a, ev: window.event && window.event.type}); return bloquea ? null : o(...a); }; }, {b: api.url, bloquea: !!bloqueaVentana});
    p.pops = []; p.on('popup', x => p.pops.push(x)); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); return p; };
  const entra = async p => { await p.goto(`${app.url}/c/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agente@prueba.local'); await p.fill('#c-clave-e', 'prueba-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista'); };
  const LISTO = '.pant-CN1 :is(.cn-cita,.cn-sin,.cn-estado:not([aria-busy]))';
  const abre = async (p, id) => { await p.click(`[data-ir="tarjeta/${id}"]`); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, id); await p.waitForSelector(LISTO); };
  const fijo = p => p.evaluate(() => (document.querySelector('.fijo') || {}).innerText || '');
  const posts = async re => (await reg()).filter(x => x.metodo === 'POST' && re.test(x.ruta));
  const aviso = p => p.innerText('.pant-CN1 .cn-error');
  const toca = async p => { await p.click('[data-accion=cn-abre-wa]'); };
  const hastaVale = async p => { await toca(p); await p.waitForSelector('[data-accion=cn-enviado]'); };
  try {
    await intenta('envío completo', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a);
      chequea('tarjeta enviable (Clara): botón «Abrir WhatsApp con el mensaje», la promesa «No sale hasta que tú lo envíes.» y todavía ningún «Lo he enviado»', /Abrir WhatsApp con el mensaje/.test(await fijo(p)) && /No sale hasta que tú lo envíes\./.test(await fijo(p)) && !/Lo he enviado/.test(await p.innerText('body')));
      const pop = p.waitForEvent('popup').catch(() => null); await toca(p); const w = await pop; if (!w) throw new Error('no se abrió ninguna ventana'); await w.waitForURL(/\/_prueba\/pega\/wa/); await p.waitForSelector('[data-accion=cn-enviado]', {timeout: 1500}).catch(() => {}); // la espera no aborta: que falle la aserción de abajo
      const ab = await p.evaluate(() => window.__abre);
      chequea('la ventana la abre la pantalla EN EL MISMO TOQUE (window.open dentro del evento click, con nombre), antes de pedir el vale', ab.length === 1 && ab[0].ev === 'click' && ab[0].a[1] === 'veta_wa', JSON.stringify(ab));
      const wl = await posts(WAL), ar = await posts(/\/abrir\/wa$/);
      chequea('POST wa-link con {sello} (el del mensaje leído) en el cuerpo, nunca en la URL', wl.length === 1 && JSON.parse(wl[0].cuerpo).sello === sha(TEXTO_A) && !/sello/.test(wl[0].ruta) && wl[0].bearer);
      chequea('abrir: formulario POST x-www-form-urlencoded con SOLO el campo `vale`, sin Bearer, y la ventana acaba en la página de WhatsApp (de pega)', ar.length === 1 && /^vale=[^&]+$/.test(ar[0].cuerpo) && /x-www-form-urlencoded/.test(ar[0].tipo) && !ar[0].bearer && /Aquí iría WhatsApp/.test(await w.innerText('body')), JSON.stringify(ar[0]));
      chequea('tras abrir pregunta «¿Lo has enviado?» con «Lo he enviado»; y NO ha marcado nada: ningún POST enviado y la tarjeta sigue pendiente', /¿Lo has enviado\?/.test(await p.innerText('.pant-CN1')) && /Lo he enviado/.test(await fijo(p)) && (await posts(ENV)).length === 0);
      await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.cn-ok');
      const en = await posts(ENV), ok = await p.innerText('.pant-CN1 .cn-ok') + ' ' + await p.innerText('.pant-CN1 .cn-msg');
      chequea('«Lo he enviado»: POST enviado sin cuerpo; se ve «Enviado a las HH:MM.» y lo enviado tal como lo devolvió el servidor', en.length === 1 && en[0].cuerpo === '' && /^Enviado a las \d\d:\d\d\./.test(ok) && ok.includes(TEXTO_A), ok.slice(0, 160));
      await p.click('.fijo .r7-boton'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('y la tarjeta ya no está en Hoy', (await p.$$('.cn-tj')).length === 2 && !(await p.$(`[data-ir="tarjeta/${ID.a}"]`)));
      await p.context().close();
    });
    await intenta('no enviables', async () => {
      const p = await nueva(); await entra(p);
      await abre(p, ID.c); chequea('sin cita ni sello (Berta): ningún botón de enviar', !(await p.$('[data-accion=cn-abre-wa]')) && (await fijo(p)) === '');
      await p.goBack(); await p.waitForSelector('.cn-lista'); await abre(p, ID.b);
      chequea('audio por revisar (Oriol): ningún botón de enviar', !(await p.$('[data-accion=cn-abre-wa]')));
      await p.goBack(); await p.waitForSelector('.cn-lista'); await abre(p, ID.a);
      await p.click('.pant-CN1 .r7-enlace'); await p.waitForSelector('#a-msg'); await p.fill('#a-msg', 'Llámame al 600 123 456'); await p.click('[data-accion=cn-guarda]');
      await p.waitForFunction(() => /Lleva datos que aquí no se enseñan/.test((document.querySelector('.pant-CN1') || {innerText: ''}).innerText));
      chequea('borrador no íntegro: ningún botón de enviar', !(await p.$('[data-accion=cn-abre-wa]')) && (await fijo(p)) === '' && (await p.evaluate(() => window.__abre)).length === 0 && (await posts(WAL)).length === 0);
      await p.context().close();
    });
    await intenta('hora con y sin fracción de segundo', async () => {
      for (const frac of [true, false]) {
        const p = await nueva(); await fetchP(api.url + '/_prueba/fraccion', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({on: frac})});
        await entra(p); await abre(p, ID.a); await hastaVale(p); const resp = p.waitForResponse(r => ENV.test(new URL(r.url()).pathname)); await p.click('[data-accion=cn-enviado]');
        const j = await (await resp).json(); await p.waitForSelector('.cn-ok', {timeout: 1500}).catch(() => null);
        const m = /T(\d\d:\d\d)/.exec(j.enviado_en || ''), ok = await p.innerText('.pant-CN1 .cn-ok', {timeout: 500}).catch(() => '');
        chequea(`enviado_en ${frac ? 'CON' : 'SIN'} fracción de segundo (${j.enviado_en}): se pinta «Enviado a las HH:MM.» con la hora de Madrid tal como viene`, !!m && (/\.\d{6}/.test(j.enviado_en) === frac) && ok === `Enviado a las ${m[1]}.`, ok); await p.context().close();
      }
    });
    await intenta('wa-link sin_telefono del servidor', async () => {
      const FR = 'Este contacto no tiene un teléfono al que escribir.';
      const p = await nueva(); await entra(p); await cambia({id: ID.a, sin_telefono: true}); await abre(p, ID.a); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null); await p.waitForTimeout(150);
      chequea('wa-link 409 sin_telefono (del servidor falso): frase propia, ventana cerrada, SIN «¿Lo has enviado?», ningún enviado ni abrir, y no se ofrece el botón de WhatsApp',
        (await aviso(p)) === FR && !!p.pops[0] && p.pops[0].isClosed() && !(await p.$('[data-accion=cn-enviado]')) && !(await p.$('[data-accion=cn-abre-wa]')) && (await posts(ENV)).length === 0 && (await posts(/\/abrir\/wa$/)).length === 0, String(await aviso(p)));
      await p.goBack(); await p.waitForSelector('.cn-lista'); await abre(p, ID.a);
      chequea('al volver a abrir esa tarjeta sigue sin ofrecerse WhatsApp y no se pide otro vale', !(await p.$('[data-accion=cn-abre-wa]')) && (await posts(WAL)).length === 1);
      await p.context().close();
    });
    await intenta('wa-link rechazado', async () => {
      const casos = [['audio_sin_revisar', 'Audio por revisar. Se revisa y se envía desde la web.', true], ['prohibido', 'Este envío no está permitido.', true], ['no_enviable', 'Esto no se envía desde aquí.', true],
        ['recordatorio_propio', 'Nota para ti. No se envía.', true], ['sin_telefono', 'Este contacto no tiene un teléfono al que escribir.', true], ['comprobacion_no_superada', 'Esto no está listo para enviar.', true], ['borrador_con_marca', 'El mensaje tiene un hueco entre corchetes sin rellenar. Complétalo o bórralo.', true],
        ['borrador_cambiado', 'El mensaje ha cambiado. Léelo otra vez antes de enviarlo.', false], [undefined, 'Esto no se puede enviar desde aquí.', false]];
      for (const [motivo, frase, cierraVia] of casos) {
        const p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', WAL, 409, ERR('conflicto', motivo));
        await toca(p); await p.waitForSelector('.pant-CN1 .cn-error'); await p.waitForTimeout(150);
        const pop = p.pops[0];
        chequea(`wa-link 409 ${motivo || '(sin motivo)'}: «${frase.slice(0, 38)}…», se cierra la ventana, NO se pregunta «¿Lo has enviado?» ni se marca nada` + (cierraVia ? ' y no se vuelve a ofrecer' : ' y se relee la tarjeta para reintentar'),
          (await aviso(p)) === frase && !!pop && pop.isClosed() && !(await p.$('[data-accion=cn-enviado]')) && (await posts(ENV)).length === 0 && (await posts(/\/abrir\/wa$/)).length === 0 && (cierraVia ? !(await p.$('[data-accion=cn-abre-wa]')) : !!(await p.$('[data-accion=cn-abre-wa]'))), String(await aviso(p)));
        await p.context().close();
      }
      let p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', WAL, 500, ERR('fallo')); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error'); await p.waitForTimeout(150);
      chequea('wa-link 500: frase de fallo, ventana cerrada, nada marcado y se puede volver a tocar', (await aviso(p)) === FALLO && p.pops[0].isClosed() && !!(await p.$('[data-accion=cn-abre-wa]')) && !(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await p.route(u => WAL.test(u.pathname), ro => ro.request().method() !== 'POST' ? ro.fallback() : ro.abort()); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error'); await p.waitForTimeout(150);
      chequea('wa-link sin red: «Sin conexión. Prueba otra vez cuando tengas red.», ventana cerrada, nada marcado y reintentable', (await aviso(p)) === SINRED && p.pops[0].isClosed() && !!(await p.$('[data-accion=cn-abre-wa]')) && !(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', WAL, 404, ERR('no_existe')); await toca(p); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('wa-link 404: «Esto no está en tu lista.», vuelve a Hoy sin la tarjeta y con la ventana cerrada', /Esto no está en tu lista\./.test(await p.innerText('body')) && (await p.$$('.cn-tj')).length === 2 && p.pops[0].isClosed()); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', WAL, 401, ERR('sin_sesion')); await toca(p); await p.waitForSelector('#cn-err:not([hidden])');
      chequea('wa-link 401: vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.» y la ventana cerrada', (await p.innerText('#cn-err')) === 'Tu sesión ha caducado. Entra de nuevo.' && p.pops[0].isClosed()); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a);
      await ruta(p, 'POST', WAL, 200, {abrir: 'https://otro.example/api/v1/abrir/wa', vale: 'x.y.z'}); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error'); await p.waitForTimeout(150);
      chequea('wa-link da 200 pero `abrir` apunta a otro origen: «Ahora no se puede abrir WhatsApp desde aquí.», no se envía el formulario, ventana cerrada y no pregunta «¿Lo has enviado?»', (await aviso(p)) === 'Ahora no se puede abrir WhatsApp desde aquí.' && p.pops[0].isClosed() && !(await p.$('[data-accion=cn-enviado]')) && (await posts(/\/abrir\/wa$/)).length === 0); await p.context().close();
      p = await nueva(true); await entra(p); await abre(p, ID.a); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error');
      chequea('si el navegador no deja abrir la ventana: «Ahora no se puede abrir WhatsApp desde aquí.», no se pide ningún vale y no se pregunta «¿Lo has enviado?»', (await aviso(p)) === 'Ahora no se puede abrir WhatsApp desde aquí.' && (await posts(WAL)).length === 0 && !(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await p.evaluate(() => { const b = document.querySelector('[data-accion=cn-abre-wa]'); b.click(); b.click(); }); await p.waitForSelector('[data-accion=cn-enviado]');
      chequea('dos toques seguidos a «Abrir WhatsApp»: un solo vale y una sola ventana', (await posts(WAL)).length === 1 && (await p.evaluate(() => window.__abre.length)) === 1); await p.context().close();
      for (const [como, pon] of [['500', p => ruta(p, 'POST', WAL, 500, ERR('fallo'))], ['sin red', p => p.route(u => WAL.test(u.pathname), ro => ro.request().method() !== 'POST' ? ro.fallback() : ro.abort())]]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await pon(p); await toca(p); await p.waitForSelector('.pant-CN1 .cn-error');
        const sigue = !!(await p.$('[data-accion=cn-enviado]')); let ok = false;
        if (sigue) { await p.click('[data-accion=cn-enviado]'); ok = !!(await p.waitForSelector('.cn-ok').catch(() => null)); }
        chequea(`un segundo vale que falla (${como}) tras abrir WhatsApp: «Lo he enviado» sigue y confirma el envío ya abierto`, sigue && ok && (await posts(ENV)).length === 1, JSON.stringify([sigue, ok])); await p.context().close();
      }
    });
    await intenta('enviado redactado', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await cambia({id: ID.a, texto: 'Llámame al 612 345 678 hoy.'}); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.cn-ok');
      const v = await p.innerText('.pant-CN1');
      chequea('«Lo que enviaste» muestra lo que devuelve el servidor, redactado: [teléfono] sí, las cifras del teléfono no', /Llámame al \[teléfono\] hoy\./.test(v) && !/612|345 678/.test(v), v.slice(0, 160)); await p.context().close();
    });
    await intenta('enviado rechazado', async () => {
      let p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await ruta(p, 'POST', ENV, 500, ERR('fallo')); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-error');
      chequea('enviado 500: frase de fallo, NO consta como enviado (sigue en Hoy y pendiente en el servidor) y se puede reintentar', (await aviso(p)) === FALLO && !!(await p.$('[data-accion=cn-enviado]')) && !(await p.$('.cn-ok')));
      await p.unrouteAll({behavior: 'ignoreErrors'}); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.cn-ok');
      chequea('reintentarlo tras el fallo lo marca (una sola vez en el servidor)', (await posts(ENV)).length === 1); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await p.route(u => ENV.test(u.pathname), ro => ro.request().method() !== 'POST' ? ro.fallback() : ro.abort()); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-error');
      chequea('enviado sin red: «Sin conexión. Prueba otra vez cuando tengas red.» y no consta como enviado', (await aviso(p)) === SINRED && !(await p.$('.cn-ok')) && !!(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await ruta(p, 'POST', ENV, 200, {}); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-error');
      chequea('enviado 200 sin la forma del contrato: no se da por enviado', !(await p.$('.cn-ok')) && (await aviso(p)) === FALLO); await p.context().close();
      for (const [motivo, frase] of [['audio_sin_revisar', 'Audio por revisar. Se revisa y se envía desde la web.'], ['borrador_con_marca', 'El mensaje tiene un hueco entre corchetes sin rellenar. Complétalo o bórralo.'], ['recordatorio_propio', 'Nota para ti. No se envía.']]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await ruta(p, 'POST', ENV, 409, ERR('conflicto', motivo)); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-error');
        chequea(`enviado 409 ${motivo}: su frase, no consta como enviado y ya no se ofrece «Lo he enviado» ni enviar`, (await aviso(p)) === frase && !(await p.$('.cn-ok')) && !(await p.$('[data-accion=cn-enviado]')) && !(await p.$('[data-accion=cn-abre-wa]'))); await p.context().close();
      }
      p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', ENV, 409, ERR('conflicto', 'ya_resuelta')); await p.click('[data-accion=cn-enviado]');
      await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('enviado 409 ya_resuelta: se relee, «Esto ya no está pendiente aquí.» y vuelve a Hoy sin la tarjeta', /Esto ya no está pendiente aquí\./.test(await p.innerText('body')) && (await p.$$('.cn-tj')).length === 2); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p); const MAL = '<img src=x onerror="window.__xss=1">&amp;';
      await ruta(p, 'POST', ENV, 200, {id: ID.a, estado: 'enviada', enviado_en: '2026-11-30T09:23:01+01:00', texto_enviado: MAL}); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.cn-ok');
      const h = await p.evaluate(() => ({ok: document.querySelector('.cn-ok').textContent, imgs: document.querySelectorAll('img[src="x"], [onerror]').length, xss: window.__xss || 0, t: document.querySelector('.pant-CN1 .cn-msg p').textContent}));
      chequea('«Enviado a las 09:23.» con la hora tal como viene (Madrid) y lo enviado escapado: texto, sin nodos ni scripts', h.ok === 'Enviado a las 09:23.' && h.imgs === 0 && h.xss === 0 && h.t === MAL, JSON.stringify(h)); await p.context().close();
    });
    await intenta('editar anula el vale', async () => {
      const p = await nueva(); await entra(p); await abre(p, ID.a); await hastaVale(p);
      chequea('con el vale abierto no se ofrece cambiar el mensaje (primero se dice si se envió)', !(await p.$('.pant-CN1 .r7-enlace[data-ir]')));
      await p.evaluate(() => VETA.cn.detDe(Object.keys(VETA.cn.DET)[0]).vale = false); await p.evaluate(() => VETA.repinta());
      await p.click('.pant-CN1 .r7-enlace[data-ir]'); await p.waitForSelector('#a-msg'); await p.fill('#a-msg', 'Otro texto'); await p.click('[data-accion=cn-guarda]'); await p.waitForFunction(i => location.hash === '#/tarjeta/' + i, ID.a); await p.waitForSelector('.pant-CN1 .cn-msg');
      chequea('tras guardar otro mensaje hay que volver a abrir WhatsApp: el botón es «Abrir WhatsApp…» y ya no «Lo he enviado»', /Abrir WhatsApp con el mensaje/.test(await fijo(p)) && !(await p.$('[data-accion=cn-enviado]'))); await p.context().close();
    });
    chequea('sin errores de página en toda la fase 5', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// Fase 6: cerrar una tarjeta (estado), anotar el resultado, «¿Lo escribo siempre así?» (aprender) y «Veta ha hecho hoy» (veta-hoy y leido)
async function parteI(app, api) {
  const navegador = await chromium.launch(), errores = [], ID = api.ids;
  const cors = {'Access-Control-Allow-Origin': app.url};
  const reg = async () => (await fetchP(api.url + '/_prueba/registro')).json();
  const cambia = o => fetchP(api.url + '/_prueba/cambia', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(o)});
  const ERR = (codigo, motivo) => ({error: Object.assign({codigo, mensaje: 'x'}, motivo ? {motivo} : {})});
  const ruta = (p, met, re, status, cuerpo) => p.route(u => re.test(u.pathname), ro => ro.request().method() !== met ? ro.fallback()
    : ro.fulfill({status, contentType: 'application/json', headers: cors, body: JSON.stringify(cuerpo)}));
  const sinRed = (p, met, re) => p.route(u => re.test(u.pathname), ro => ro.request().method() !== met ? ro.fallback() : ro.abort());
  const EST = /\/estado$/, RES = /\/resultado$/, APR = /\/aprender$/, ENV = /\/enviado$/, LEI = /\/leido$/, VH = /\/veta-hoy$/;
  const FALLO = 'Algo ha fallado de nuestro lado. Prueba otra vez en un rato.', SINRED = 'Sin conexión. Prueba otra vez cuando tengas red.';
  const nueva = async () => { await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); return p; };
  const entra = async p => { await p.goto(`${app.url}/c/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agente@prueba.local'); await p.fill('#c-clave-e', 'prueba-1234');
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
  const PREGUNTA = '¿Lo escribo siempre así?', FILAS = '.pant-CN1 [data-r7-elige] .r7-fila-n';
  const textos = (p, sel) => p.$$eval(sel, l => l.map(x => x.textContent));
  try {
    // ---------- cerrar una tarjeta: POST estado, con los cuatro vocablos de la agente y sin «para mañana» ni «deshacer» ----------
    await intenta('cerrar', async () => {
      let p = await nueva(); await entra(p); await abre(p, ID.a);
      chequea('tarjeta pendiente con servidor: «Más» abre una hoja con SOLO las cuatro salidas (sin «Para mañana» ni «Deshacer»)', (await p.$$(MAS)).length === 1);
      await abreMas(p);
      const o = await ops(p);
      chequea('las cuatro salidas, tal como están decididas', JSON.stringify(o) === JSON.stringify(['Ya lo llevé por teléfono', 'Ya está resuelto', 'No hace falta', 'Veta se equivoca']), JSON.stringify(o));
      chequea('no se ofrece «Para mañana» ni «Deshacer» ni «Enséñale a Veta» (nada de eso está en el contrato)', !/mañana|luego|Deshacer|Enséñale/i.test(await p.innerText('#hoja')) && !/Deshacer/.test(await cuerpoTxt(p)));
      await elige(p, 'Ya lo llevé por teléfono'); await p.waitForSelector('.pant-CN1 .cn-ok');
      const e = await posts(EST), t = await p.innerText('.pant-CN1 .cn-ok');
      chequea('«Ya lo llevé por teléfono»: un POST estado con SOLO {estado: "hecha"} y Bearer; solo tras el 200 se dice «Resuelto · lo llevaste por teléfono»', e.length === 1 && e[0].cuerpo === '{"estado":"hecha"}' && e[0].bearer && t === 'Resuelto · lo llevaste por teléfono', JSON.stringify(e[0]) + t);
      chequea('tras cerrar no se ofrece deshacer, ni «Más», ni enviar; solo «Ir a Inicio»', !/Deshacer/.test(await cuerpoTxt(p)) && (await p.$$(MAS)).length === 0 && !(await p.$('[data-accion=cn-abre-wa]')) && /Ir a Inicio/.test(await p.innerText('.fijo')));
      await p.click('.fijo .r7-boton'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('y la tarjeta ya no está en Hoy', (await p.$$('.cn-tj')).length === 2 && !(await p.$(`[data-ir="tarjeta/${ID.a}"]`)));
      await p.context().close();
      for (const [texto, estado, linea] of [['Ya está resuelto', 'resuelto', 'Quitada · ya estaba resuelto'], ['No hace falta', 'no-hace-falta', 'Quitada · no hacía falta'], ['Veta se equivoca', 'mal', 'Anotado.']]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await abreMas(p); await elige(p, texto); await p.waitForSelector('.pant-CN1 .cn-ok');
        const q = await posts(EST);
        chequea(`«${texto}»: POST estado ${estado} y la línea «${linea}»`, q.length === 1 && q[0].cuerpo === JSON.stringify({estado}) && (await p.innerText('.pant-CN1 .cn-ok')) === linea); await p.context().close();
      }
      p = await nueva(); await entra(p); await abre(p, ID.a); await abreMas(p);
      await p.evaluate(() => { const b = document.querySelector('#hoja .op'); b.click(); b.click(); }); await p.waitForSelector('.pant-CN1 .cn-ok');
      chequea('dos toques seguidos: un solo POST estado', (await posts(EST)).length === 1); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await p.click('[data-accion=cn-abre-wa]'); await p.waitForSelector('[data-accion=cn-enviado]');
      chequea('con la ventana de WhatsApp abierta («¿Lo has enviado?») no se ofrece cerrarla por otro lado', (await p.$$(MAS)).length === 0); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.b); await abreMas(p); await elige(p, 'Ya lo llevé por teléfono'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado 409 audio_sin_revisar (de verdad, del servidor falso): «Antes de cerrarlo, revisa el audio en la web.», no se cierra y se puede intentar otra salida', (await aviso(p)) === 'Antes de cerrarlo, revisa el audio en la web.' && !(await p.$('.pant-CN1 .cn-ok')) && (await p.$$(MAS)).length === 1); await p.context().close();
    });
    await intenta('cerrar rechazado', async () => {
      const MALOS = [[409, ERR('conflicto', 'ya_resuelta'), 'ya_resuelta'], [409, ERR('conflicto', 'otro_motivo'), 'motivo desconocido'], [500, ERR('fallo'), '500'], [422, {error: {codigo: 'datos_mal', mensaje: 'x', campos: [{campo: 'estado', mensaje: 'x'}]}}, '422']];
      let p = await nueva(); await entra(p); await abre(p, ID.a); await p.evaluate(id => { VETA.cn.BORR[id] = {texto: 'lo que estaba tecleando'}; }, ID.a);
      await ruta(p, 'POST', EST, 500, ERR('fallo')); await abreMas(p); await elige(p, 'No hace falta'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado 500: frase de fallo, NO se cierra (no hay línea de cierre), no se pierde lo tecleado y se puede volver a intentar', (await aviso(p)) === FALLO && !(await p.$('.pant-CN1 .cn-ok')) && (await p.evaluate(id => (VETA.cn.BORR[id] || {}).texto, ID.a)) === 'lo que estaba tecleando' && (await p.$$(MAS)).length === 1);
      await p.unrouteAll({behavior: 'ignoreErrors'}); await abreMas(p); await elige(p, 'No hace falta'); await p.waitForSelector('.pant-CN1 .cn-ok');
      chequea('reintentarlo tras el fallo lo cierra (200: al servidor solo llega esa petición)', (await posts(EST)).length === 1 && (await p.innerText('.pant-CN1 .cn-ok')) === 'Quitada · no hacía falta'); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await sinRed(p, 'POST', EST); await abreMas(p); await elige(p, 'No hace falta'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado sin red: «Sin conexión. Prueba otra vez cuando tengas red.» y no se cierra', (await aviso(p)) === SINRED && !(await p.$('.pant-CN1 .cn-ok'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', EST, 422, MALOS[3][1]); await abreMas(p); await elige(p, 'No hace falta'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado 422: «Hay datos que no son válidos.», sin nombre de campo, y no se cierra', (await aviso(p)) === 'Hay datos que no son válidos.' && !(await p.$('.pant-CN1 .cn-ok'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', EST, 409, ERR('conflicto', 'ya_resuelta')); await abreMas(p); await elige(p, 'No hace falta');
      await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('estado 409 ya_resuelta: se relee, «Esto ya no está pendiente aquí.» y vuelve a Hoy sin la tarjeta', /Esto ya no está pendiente aquí\./.test(await cuerpoTxt(p)) && (await p.$$('.cn-tj')).length === 2); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', EST, 409, ERR('conflicto', 'otro_motivo')); await abreMas(p); await elige(p, 'No hace falta'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('estado 409 con motivo desconocido: «Esto ha cambiado. Míralo otra vez antes de seguir.» y no se cierra', (await aviso(p)) === 'Esto ha cambiado. Míralo otra vez antes de seguir.' && !(await p.$('.pant-CN1 .cn-ok'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', EST, 404, ERR('no_existe')); await abreMas(p); await elige(p, 'No hace falta');
      await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('estado 404: «Esto no está en tu lista.» y vuelve a Hoy sin la tarjeta', /Esto no está en tu lista\./.test(await cuerpoTxt(p)) && (await p.$$('.cn-tj')).length === 2); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', EST, 401, ERR('sin_sesion')); await abreMas(p); await elige(p, 'No hace falta'); await p.waitForSelector('#cn-err:not([hidden])', {timeout: 1500}).catch(() => null);
      chequea('estado 401: vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.»', (await p.innerText('#cn-err', {timeout: 500}).catch(() => null)) === 'Tu sesión ha caducado. Entra de nuevo.'); await p.context().close();
      for (const [cuerpo, nombre] of [[{}, '{}'], [{id: ID.a, estado: 'mal', actualizado: 'x'}, 'otro estado del pedido'], [{id: ID.b, estado: 'hecha'}, 'otra tarjeta']]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await ruta(p, 'POST', EST, 200, cuerpo); await abreMas(p); await elige(p, 'Ya lo llevé por teléfono'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
        chequea(`estado 200 que no confirma lo pedido (${nombre}): no se da por cerrado`, (await aviso(p)) === FALLO && !(await p.$('.pant-CN1 .cn-ok'))); await p.context().close();
      }
    });
    // ---------- el resultado de lo enviado ----------
    await intenta('resultado', async () => {
      let p = await nueva(); await entra(p); await enviada(p, ID.a);
      chequea('tras enviar se ofrece «¿Qué pasó?»; todavía no se ha llamado a resultado', /¿Qué pasó\?/.test(await p.innerText('.pant-CN1')) && (await posts(RES)).length === 0);
      await hojaRes(p);
      const t = await p.innerText('#hoja .hoja-t'), o = await ops(p);
      chequea('la hoja «¿Qué pasó con Clara Ventura?» (nombre tal como lo sirve el servidor) con sus cuatro respuestas', t === '¿Qué pasó con Clara Ventura?' && JSON.stringify(o) === JSON.stringify(['Respondió', 'Quedamos para una visita', 'Firmó la exclusiva', 'Nada todavía']), t + JSON.stringify(o));
      await elige(p, 'Nada todavía'); await p.waitForTimeout(200);
      chequea('«Nada todavía» no escribe nada en el servidor (el vocablo `none` queda fijo para siempre) ni afirma nada; la hoja se cierra y se puede anotar después', (await posts(RES)).length === 0 && !/Anotado/.test(await cuerpoTxt(p)) && !!(await p.$('[data-accion=cn-resultado]')));
      await hojaRes(p); await elige(p, 'Quedamos para una visita'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Anotado")');
      const r = await posts(RES);
      chequea('«Quedamos para una visita»: POST resultado {resultado: "visit"} con Bearer; solo tras el 200: «Anotado · visita con Clara Ventura»; ya no se ofrece anotar otra vez', r.length === 1 && r[0].cuerpo === '{"resultado":"visit"}' && r[0].bearer && /Anotado · visita con Clara Ventura/.test(await p.innerText('.pant-CN1')) && !(await p.$('[data-accion=cn-resultado]')) && /^Enviado a las/.test(await p.innerText('.pant-CN1 .cn-ok')));
      const un = await p.evaluate(() => ({s: VETA.adaptador.resultados('seller').map(x => x.valor), r: VETA.adaptador.resultados('referral').map(x => x.valor), v: VETA.adaptador.resultados('').map(x => x.valor), n: VETA.adaptador.lineaResultado('reply', '')}));
      { // nombre hostil: la hoja «¿Qué pasó con {nombre}?» lo pinta como texto, nunca como HTML
        const HOSTIL = '<img src=x onerror="window.__xss=1">';
        const q = await nueva(); await q.route(u => u.pathname === '/api/v1/hoy/' + ID.a, async ro => {
          if (ro.request().method() !== 'GET') return ro.fallback();
          const r = await ro.fetch(), j = await r.json(); j.nombre = HOSTIL; await ro.fulfill({response: r, json: j}); });
        await entra(q); await enviada(q, ID.a); await hojaRes(q);
        const t = await q.innerText('#hoja .hoja-t'), im = await q.$$('#hoja img'), x = await q.evaluate(() => window.__xss);
        chequea('nombre hostil (<img onerror>) en la hoja «¿Qué pasó con …?»: se ve como texto literal, sin elemento img ni script ejecutado', t === `¿Qué pasó con ${HOSTIL}?` && im.length === 0 && x === undefined, t); await q.context().close();
      }
      chequea('«Firmó la exclusiva» solo se ofrece a un vendedor (tipo seller); sin nombre del servidor la línea es solo «Anotado.»', JSON.stringify(un.s) === '["reply","visit","exclusive",null]' && JSON.stringify(un.r) === '["reply","visit",null]' && JSON.stringify(un.v) === '["reply","visit",null]' && un.n === 'Anotado.', JSON.stringify(un));
      await p.context().close();
      for (const [texto, valor, linea] of [['Respondió', 'reply', 'Anotado · Clara Ventura respondió'], ['Firmó la exclusiva', 'exclusive', 'Anotado · Clara Ventura firmó la exclusiva']]) {
        p = await nueva(); await entra(p); await enviada(p, ID.a); await hojaRes(p); await elige(p, texto); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Anotado")');
        const q = await posts(RES); chequea(`«${texto}»: POST resultado ${valor} y «${linea}»`, q.length === 1 && q[0].cuerpo === JSON.stringify({resultado: valor}) && (await p.innerText('.pant-CN1')).includes(linea)); await p.context().close();
      }
      const MALOS = [[409, ERR('conflicto', 'resultado_ya_registrado'), 'Ya hay otro resultado anotado.', true], [409, ERR('conflicto', 'no_enviada'), 'Esto todavía no consta como enviado.', true], [409, ERR('conflicto', 'ya_resuelta'), 'Esto ya no está pendiente.', true],
        [500, ERR('fallo'), FALLO, false], [404, ERR('no_existe'), 'Esto no está en tu lista.', false], [422, {error: {codigo: 'datos_mal', mensaje: 'x', campos: [{campo: 'resultado', mensaje: 'x'}]}}, 'Hay datos que no son válidos.', false]];
      for (const [st, cuerpo, frase, cierra] of MALOS) {
        p = await nueva(); await entra(p); await enviada(p, ID.a); await ruta(p, 'POST', RES, st, cuerpo); await hojaRes(p); await elige(p, 'Respondió'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
        chequea(`resultado ${st} ${(cuerpo.error.motivo || cuerpo.error.codigo)}: «${frase.slice(0, 36)}», NO consta como anotado y lo enviado sigue a la vista` + (cierra ? ', sin ofrecer anotar otra vez' : ', y se puede reintentar'),
          (await aviso(p)) === frase && !/Anotado/.test(await p.innerText('.pant-CN1')) && /^Enviado a las/.test(await p.innerText('.pant-CN1 .cn-ok')) && (!!(await p.$('[data-accion=cn-resultado]')) === !cierra), await aviso(p)); await p.context().close();
      }
      p = await nueva(); await entra(p); await enviada(p, ID.a); await sinRed(p, 'POST', RES); await hojaRes(p); await elige(p, 'Respondió'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('resultado sin red: «Sin conexión. Prueba otra vez cuando tengas red.», no consta y reintentable', (await aviso(p)) === SINRED && !/Anotado/.test(await p.innerText('.pant-CN1')) && !!(await p.$('[data-accion=cn-resultado]')));
      await p.unrouteAll({behavior: 'ignoreErrors'}); await hojaRes(p); await elige(p, 'Respondió'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Anotado")');
      chequea('reintentarlo anota (200) y desaparece el aviso de error', !(await p.$('.pant-CN1 .cn-error'))); await p.context().close();
      p = await nueva(); await entra(p); await enviada(p, ID.a); await ruta(p, 'POST', RES, 401, ERR('sin_sesion')); await hojaRes(p); await elige(p, 'Respondió'); await p.waitForSelector('#cn-err:not([hidden])', {timeout: 1500}).catch(() => null);
      chequea('resultado 401: vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.»', (await p.innerText('#cn-err', {timeout: 500}).catch(() => null)) === 'Tu sesión ha caducado. Entra de nuevo.'); await p.context().close();
      for (const [cuerpo, nombre] of [[{}, '{}'], [{id: ID.a, estado: 'enviada', resultado: 'none'}, 'otro resultado del pedido'], [{id: ID.a, estado: 'hecha', resultado: 'reply'}, 'estado que no es enviada']]) {
        p = await nueva(); await entra(p); await enviada(p, ID.a); await ruta(p, 'POST', RES, 200, cuerpo); await hojaRes(p); await elige(p, 'Respondió'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
        chequea(`resultado 200 que no confirma lo pedido (${nombre}): no consta como anotado`, (await aviso(p)) === FALLO && !/Anotado/.test(await p.innerText('.pant-CN1'))); await p.context().close();
      }
    });
    // ---------- «¿Lo escribo siempre así?»: solo se anota la petición; nada afirma que Veta ya lo haga ----------
    await intenta('aprender', async () => {
      let p = await nueva(); await entra(p); await abre(p, ID.a);
      chequea('sin haber cambiado el mensaje no se pregunta «¿Lo escribo siempre así?»', !/¿Lo escribo siempre así\?/.test(await p.innerText('.pant-CN1')) && (await posts(APR)).length === 0);
      await edita(p, 'Hola Clara, el jueves por la tarde te va bien?');
      const fs = await textos(p, FILAS);
      chequea('tras guardar un mensaje cambiado, en la tarjeta pendiente: «¿Lo escribo siempre así?» con «Sí, siempre», «Solo con Clara Ventura» y «Solo esta vez»; aún nada llamado ni afirmado', /¿Lo escribo siempre así\?/.test(await p.innerText('.pant-CN1')) && JSON.stringify(fs) === JSON.stringify(['Sí, siempre', 'Solo con Clara Ventura', 'Solo esta vez']) && (await posts(APR)).length === 0 && !/Anotado/.test(await p.innerText('.pant-CN1')), JSON.stringify(fs));
      await p.click('[data-r7-elige]:has-text("Solo esta vez")'); await p.waitForTimeout(250);
      chequea('«Solo esta vez»: no escribe nada en el servidor, ni confirma nada, y la pregunta se va', (await posts(APR)).length === 0 && !/Anotado|¿Lo escribo/.test(await p.innerText('.pant-CN1')));
      await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Otro texto para Clara'); await p.click('[data-r7-elige]:has-text("Sí, siempre")'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Anotado")');
      const a = await posts(APR), cuerpo = await p.innerText('.pant-CN1');
      chequea('«Sí, siempre»: POST aprender {alcance: "siempre"} con Bearer; con registrado:true la confirmación es exactamente «Anotado.» y no se pregunta otra vez', a.length === 1 && a[0].cuerpo === '{"alcance":"siempre"}' && a[0].bearer && (await p.innerText('.pant-CN1 .cn-ok')) === 'Anotado.' && !/¿Lo escribo/.test(cuerpo));
      chequea('la app no dice que Veta ya lo haya aprendido ni que lo vaya a hacer (nada de «Aprendido», «desde ahora», «siempre así» como hecho)', !/aprendid|desde ahora|lo haré|lo hará|ya lo hago|activ/i.test(cuerpo.replace(/¿Lo escribo siempre así\?/g, '')), cuerpo.slice(0, 200));
      await p.click('.pant-CN1 .r7-enlace[data-ir]'); await p.waitForSelector('#a-msg');
      await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Y un tercer texto'); await p.click('[data-r7-elige]:has-text("Solo con Clara Ventura")'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Anotado")');
      chequea('«Solo con Clara Ventura»: POST aprender {alcance: "solo_este_cliente"}', JSON.stringify((await posts(APR)).map(x => x.cuerpo)) === '["{\\"alcance\\":\\"solo_este_cliente\\"}"]'); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Cuarto texto'); await ruta(p, 'POST', APR, 200, {id: ID.a, alcance: 'siempre', registrado: false}); await p.click('[data-r7-elige]:has-text("Sí, siempre")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('aprender 200 con registrado:false (el servidor no lo anotó): NO se dice «Anotado.», frase de fallo y la pregunta sigue para reintentar', !/Anotado/.test(await p.innerText('.pant-CN1')) && (await aviso(p)) === FALLO && (await textos(p, FILAS)).length === 3); await p.context().close();
      for (const [cuerpo, nombre] of [[{id: ID.a, alcance: 'vez', registrado: true}, 'otro alcance'], [{id: ID.b, alcance: 'siempre', registrado: true}, 'otra tarjeta'], [{}, '{}']]) {
        p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Quinto texto'); await ruta(p, 'POST', APR, 200, cuerpo); await p.click('[data-r7-elige]:has-text("Sí, siempre")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
        chequea(`aprender 200 que no confirma lo pedido (${nombre}): no se dice «Anotado.»`, !/Anotado/.test(await p.innerText('.pant-CN1')) && (await aviso(p)) === FALLO); await p.context().close();
      }
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Sexto texto'); await ruta(p, 'POST', APR, 500, ERR('fallo')); await p.click('[data-r7-elige]:has-text("Sí, siempre")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('aprender 500: frase de fallo, no consta, el mensaje guardado sigue como estaba y la pregunta sigue para reintentar', (await aviso(p)) === FALLO && !/Anotado/.test(await p.innerText('.pant-CN1')) && (await textos(p, FILAS)).length === 3 && /Sexto texto/.test(await p.innerText('.pant-CN1')));
      await p.unrouteAll({behavior: 'ignoreErrors'}); await p.click('[data-r7-elige]:has-text("Sí, siempre")'); await p.waitForSelector('.pant-CN1 .cn-ok:has-text("Anotado")');
      chequea('reintentarlo tras el fallo lo anota (200: al servidor solo llega esa petición)', (await posts(APR)).length === 1); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Séptimo texto'); await sinRed(p, 'POST', APR); await p.click('[data-r7-elige]:has-text("Sí, siempre")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('aprender sin red: «Sin conexión. Prueba otra vez cuando tengas red.» y no consta', (await aviso(p)) === SINRED && !/Anotado/.test(await p.innerText('.pant-CN1'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Octavo texto'); await ruta(p, 'POST', APR, 409, ERR('conflicto')); await p.click('[data-r7-elige]:has-text("Sí, siempre")'); await p.waitForSelector('.pant-CN1 .cn-error', {timeout: 1500}).catch(() => null);
      chequea('aprender 409 (el contrato dice que no sale nunca): frase de fallo y la tarjeta NO se quita', (await aviso(p)) === FALLO && /#\/tarjeta\//.test(await p.evaluate(() => location.hash)) && !/Anotado/.test(await p.innerText('.pant-CN1'))); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Noveno texto'); await cambia({id: ID.a, estado: 'descartada'}); await ruta(p, 'POST', APR, 404, ERR('no_existe')); await p.click('[data-r7-elige]:has-text("Sí, siempre")');
      await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista');
      chequea('aprender 404: «Esto no está en tu lista.» y la tarjeta sale de Hoy', /Esto no está en tu lista\./.test(await cuerpoTxt(p)) && (await p.$$('.cn-tj')).length === 2); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Décimo texto'); await ruta(p, 'POST', APR, 401, ERR('sin_sesion')); await p.click('[data-r7-elige]:has-text("Sí, siempre")'); await p.waitForSelector('#cn-err:not([hidden])', {timeout: 1500}).catch(() => null);
      chequea('aprender 401: vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.»', (await p.innerText('#cn-err', {timeout: 500}).catch(() => null)) === 'Tu sesión ha caducado. Entra de nuevo.'); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Undécimo texto'); await p.click('[data-accion=cn-abre-wa]'); await p.waitForSelector('[data-accion=cn-enviado]'); await p.click('[data-accion=cn-enviado]'); await p.waitForSelector('.pant-CN1 .cn-ok');
      chequea('una tarjeta ya enviada no ofrece «¿Lo escribo siempre así?» (solo pendientes)', !/¿Lo escribo siempre así\?/.test(await p.innerText('.pant-CN1')) && (await posts(APR)).length === 0); await p.context().close();
      p = await nueva(); await entra(p); await abre(p, ID.a); await edita(p, 'Duodécimo texto'); await p.evaluate(id => { VETA.cn.DET[id].fase = 'nuevo'; }, ID.a); await p.evaluate(() => VETA.repinta()); await p.waitForSelector('.pant-CN1 .cn-msg');
      chequea('si la tarjeta se relee con el mismo mensaje, la pregunta sigue; si otro cambia el mensaje, se retira (ya no es «lo que cambiaste»)', (await textos(p, FILAS)).length === 3);
      await cambia({id: ID.a, texto: 'Alguien lo ha cambiado desde la web'}); await p.evaluate(id => { VETA.cn.DET[id].fase = 'nuevo'; }, ID.a); await p.evaluate(() => VETA.repinta()); await p.waitForFunction(() => /desde la web/.test(document.querySelector('.pant-CN1').innerText));
      chequea('…y tras el cambio ajeno la pregunta ya no está', (await textos(p, FILAS)).length === 0); await p.context().close();
    });
    // ---------- «Veta ha hecho hoy»: veta-hoy y leido; una clave ausente = la línea se calla ----------
    await intenta('veta-hoy y leido', async () => {
      const bloque = p => p.evaluate(() => { const g = [...document.querySelectorAll('.r7-grupo')].find(x => /Veta ha hecho hoy/.test(x.innerText)); return g ? g.innerText.replace(/\s+/g, ' ').trim() : null; });
      const con = async (vh, le, f) => { const p = await nueva(); if (vh) await ruta(p, 'GET', VH, vh[0], vh[1]); if (le) await ruta(p, 'GET', LEI, le[0], le[1]); await entra(p); await p.waitForTimeout(400); try { await f(p); } finally { await p.context().close(); } };
      await con(null, null, async p => {
        const b = await bloque(p), r = await reg();
        chequea('con el servidor falso (veta-hoy 3 y 5, leido 7): «Veta ha hecho hoy» con «Ya lo he cerrado yo 3», «Lo que vigilo por ti 5» y «He leído 7 chats hoy»; pedidas con Bearer', b === 'Veta ha hecho hoy Ya lo he cerrado yo 3 Lo que vigilo por ti 5 He leído 7 chats hoy' && r.filter(x => x.metodo === 'GET' && /\/(leido|veta-hoy)$/.test(x.ruta) && x.bearer).length === 2, String(b));
        chequea('no se pinta el nombre del canal (el contrato no decide su frase) ni identificadores, y la lista de Hoy sigue', !/Ventas|teléfono/.test(await cuerpoTxt(p)) && (await p.$$('.cn-tj')).length === 3);
        chequea('las filas no son tocables (no hay caso con cita que abrir: el contrato solo sirve la cifra)', (await p.$$('.r7-grupo .r7-fila-quieta')).length === 3 && (await p.$$('.r7-grupo button')).length === 0);
      });
      const CAN = [{nombre: 'Línea de Laura', hace: '2026-11-21T09:00:00+01:00'}];
      await con([200, {cerradas: 1, vigiladas: 0}], [200, {canales: CAN}], async p => {
        const b = await bloque(p);
        chequea('leido SIN la clave `hoy` (no hay lectura): no aparece ninguna línea «He leído» ni ningún número de chats; un 0 de veta-hoy que llega SÍ se pinta', b === 'Veta ha hecho hoy Ya lo he cerrado yo 1 Lo que vigilo por ti 0', String(b));
      });
      await con([200, {}], [200, {canales: []}], async p => chequea('veta-hoy sin claves y leido sin `hoy`: no hay bloque «Veta ha hecho hoy» ni cifra alguna', (await bloque(p)) === null && !/He leído|Ya lo he cerrado|vigilo/.test(await cuerpoTxt(p))));
      await con([200, {cerradas: 0}], [200, {canales: [], hoy: {chats: 0, audios: 0, porEscuchar: 0}}], async p => {
        const b = await bloque(p);
        chequea('un 0 que llega se pinta: «Ya lo he cerrado yo 0» y «He leído 0 chats hoy»; la clave `vigiladas` ausente se calla', b === 'Veta ha hecho hoy Ya lo he cerrado yo 0 He leído 0 chats hoy', String(b));
      });
      await con([200, {vigiladas: 2}], [200, {hoy: {chats: 1}}], async p => chequea('«He leído 1 chat hoy» en singular; solo la cifra que llega', (await bloque(p)) === 'Veta ha hecho hoy Lo que vigilo por ti 2 He leído 1 chat hoy', String(await bloque(p))));
      await con([200, {cerradas: '3', vigiladas: -1}], [200, {hoy: {chats: 2.5}}], async p => chequea('una cifra que no es un entero no negativo no se pinta (ni «NaN» ni «-1»)', (await bloque(p)) === null && !/NaN|-1|2\.5/.test(await cuerpoTxt(p))));
      await con([500, ERR('fallo')], [500, ERR('fallo')], async p => chequea('veta-hoy y leido con 500: no se pinta ninguna cifra, ni se afirma «nadie» o «0», ni se enseña error de esas rutas; la lista de Hoy sigue', (await bloque(p)) === null && (await p.$$('.cn-tj')).length === 3 && !/Algo ha fallado/.test(await cuerpoTxt(p))));
      const p = await nueva(); await sinRed(p, 'GET', VH); await entra(p); await p.waitForTimeout(400);
      chequea('veta-hoy sin red: lo que llegó de leido se pinta solo y no se afirma nada de lo otro', (await bloque(p)) === 'Veta ha hecho hoy He leído 7 chats hoy'); await p.context().close();
      const q = await nueva(); await ruta(q, 'GET', VH, 401, ERR('sin_sesion')); await q.goto(`${app.url}/c/index.html`); await q.waitForSelector('#c-correo'); await q.fill('#c-correo', 'agente@prueba.local'); await q.fill('#c-clave-e', 'prueba-1234'); await q.click('[data-accion=entrar]');
      await q.waitForSelector('#cn-err:not([hidden])', {timeout: 1500}).catch(() => null);
      chequea('veta-hoy 401: vuelve a Entrar con «Tu sesión ha caducado. Entra de nuevo.»', (await q.innerText('#cn-err', {timeout: 500}).catch(() => null)) === 'Tu sesión ha caducado. Entra de nuevo.'); await q.context().close();
      const r = await nueva(); await ruta(r, 'GET', VH, 200, {cerradas: 4, vigiladas: 1}); await entra(r); await r.waitForTimeout(300);
      await r.evaluate(() => { VETA.hoyRefresca = 80; }); await r.waitForTimeout(200); await ruta(r, 'GET', VH, 500, ERR('fallo')); await r.click('.r7-yo'); await r.waitForFunction(() => location.hash === '#/cuenta'); await r.goBack(); await r.waitForSelector('.cn-lista'); await r.waitForTimeout(500);
      chequea('si la relectura falla no se queda la cifra vieja a la vista (no se enseña un dato que ya no se sabe actual)', (await bloque(r)) === 'Veta ha hecho hoy He leído 7 chats hoy', String(await bloque(r))); await r.context().close();
    });
    chequea('sin errores de página en toda la fase 6', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// Fase 7: la regla «con servidor, nada que el servidor todavía no sirva; sin servidor, la maqueta igual». Testigos de que lo de la maqueta SE VE
// en modo maqueta (si no, «no está» en modo conectado no probaría nada) y de que con servidor no hay ni rastro, ni por pantalla ni por ruta ni por hoja.
async function parteJ(app, api) {
  const navegador = await chromium.launch(), errores = [], ID = api.ids;
  const nueva = async conServidor => { await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    if (conServidor) await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); return p; };
  // lo que cuenta como «ofrecido»: texto del DOM entero (visible o no), acciones y hojas tocables
  const rastro = p => p.evaluate(() => ({texto: document.documentElement.textContent, hojas: [...document.querySelectorAll('[data-hoja]')].map(e => e.dataset.hoja),
    acciones: [...document.querySelectorAll('[data-accion]')].map(e => e.dataset.accion), chat: !!document.querySelector('[data-chat],.burbujas,.burbuja')}));
  const vigilaHojas = p => p.evaluate(() => { if (window.__hojas) return; window.__hojas = []; const h = VETA.hoja; VETA.hoja = (id, d) => { window.__hojas.push(id); return h(id, d); }; });
  const hojasAbiertas = p => p.evaluate(() => window.__hojas || []);
  const reg = async () => (await fetchP(api.url + '/_prueba/registro')).json();
  const entra = async p => { await p.goto(`${app.url}/c/index.html`); await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agente@prueba.local'); await p.fill('#c-clave-e', 'prueba-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.cn-lista'); await vigilaHojas(p); };
  // el estado de la maqueta, como lo dejaría un usuario: la cola de Laura hecha (?momento=fin, el atajo de la propia maqueta) y Montse (dirección) preguntando por una operación suya
  const FIN = () => { VETA.modelo.momentoFin(); VETA.repinta(); }, PREGUNTA = () => { const o = VETA.dir.ops().find(x => x.lleva === 'laura'); VETA.dir.pregunta(o.id, '¿Cómo va?'); VETA.repinta(); };
  const VUELVE = async p => { await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.goBack(); await p.waitForSelector('.cn-lista'); await p.waitForTimeout(300); };
  const SALIDAS = ['hecha', 'resuelto', 'no-hace-falta', 'mal', 'para-manana'], RESULT = ['reply', 'visit', 'exclusive', 'none']; // los vocablos cerrados de hoy_estado.md
  const ABRE = async (p, id) => { await p.click(`[data-ir="tarjeta/${id}"]`); await p.waitForSelector('.pant-CN1 :is(.cn-cita,.cn-sin)'); };
  try {
    await intenta('maqueta', async () => {
      // dos estados que no coinciden (la pregunta de Montse cuenta como algo que te toca, y «Cerrar el día» solo sale con 0): cada uno con su página
      const p = await nueva(false); await p.goto(`${app.url}/c/index.html?momento=fin`); await p.click('[data-accion=idioma][data-l=es]'); await p.waitForFunction(() => location.hash === '#/entrar'); await p.click('[data-accion=papel][data-de=laura]'); await p.waitForFunction(() => location.hash === '#/inicio');
      await p.waitForSelector('[data-accion=cerrar-dia]');
      chequea('maqueta: el botón «Cerrar el día» se VE (cola hecha con ?momento=fin, el atajo de la propia maqueta) y su acción es cerrar-dia', await p.isVisible('[data-accion=cerrar-dia]') && /Cerrar el día/.test(await p.innerText('.fijo')));
      await p.context().close();
      const q = await nueva(false); await q.goto(`${app.url}/c/index.html`); await CAMINO(q); await q.evaluate(PREGUNTA); await q.waitForSelector('[data-hoja=r8-pregunta]');
      chequea('maqueta: la fila «Montse te pregunta» se VE (Montse pregunta por una operación de Laura, con el estado local de la maqueta) y abre r8-pregunta', await q.isVisible('[data-hoja=r8-pregunta]') && /Montse te pregunta/.test(await q.innerText('.pant')));
      await q.context().close();
    });
    await intenta('conectado', async () => {
      const p = await nueva(true); await entra(p); const sale = r => /Cerrar el día|te pregunta|Día cerrado/.test(r.texto) || r.acciones.includes('cerrar-dia') || r.hojas.includes('r8-pregunta');
      await p.evaluate(FIN); await VUELVE(p); const r1 = await rastro(p), est1 = await p.evaluate(() => VETA.r6.tocan('laura').quedan === 0 && VETA.modelo.cola('laura').length > 0);
      await p.evaluate(PREGUNTA); await VUELVE(p); const r = await rastro(p), est2 = await p.evaluate(() => VETA.A.preguntas('laura').length > 0);
      chequea('conectado: con la maqueta en el estado en que sale «Cerrar el día» (cola hecha), ni el botón ni su texto están en el DOM de Inicio (ni visibles ni ocultos)', est1 && !sale(r1), JSON.stringify({est1, a: r1.acciones, h: r1.hojas}));
      chequea('conectado: con Montse preguntando (estado de la maqueta), ni «Montse te pregunta» ni r8-pregunta están en el DOM de Inicio (ni visibles ni ocultos)', est2 && !sale(r), JSON.stringify({est2, a: r.acciones, h: r.hojas}));
      chequea('conectado: Inicio muestra la lista del servidor (3 tarjetas) y ningún botón fijo', (await p.$$('.cn-tj')).length === 3 && !(await p.$('.fijo .r7-boton')), String((await p.$$('.cn-tj')).length));
      // puntos 2 y 4: ninguna ruta de la maqueta (la tarjeta «hecha» con «Deshacer lo aprendido», el chat de origen…) se alcanza escribiéndola a mano
      const ids = await p.evaluate(() => VETA.modelo.cola('laura').map(c => c.id)), malas = [];
      for (const h of ids.map(i => 'toca/' + i).concat(ids.map(i => 'mensaje/' + i), ['toca', 'hoy', 'pregunta/montse', 'chat/x', 'cliente/marta', 'ficha/marta', 'visita/x', 'veta', 'dia', 'semana'])) {
        await p.evaluate(h => { location.hash = '#/' + h; }, h); await p.waitForTimeout(120);
        const q = await p.evaluate(() => { const t = document.querySelector('.pant') ? document.querySelector('.pant').textContent : ''; return {h: location.hash, d: !!document.querySelector('[data-accion=r6-desaprende],[data-accion=deshacer],[data-accion=no-lo-envie]'), t: /Deshacer|De dónde sale|conversación|Cerrar el día/.test(t)}; });
        if (q.h !== '#/inicio' || q.d || q.t) malas.push(h + ' → ' + JSON.stringify(q));
      }
      chequea('conectado: escribir a mano las rutas de la maqueta (toca/<id>, mensaje/<id>, pregunta, chat, cliente, ficha…) lleva a Inicio y no pinta «Deshacer lo aprendido», «Deshacer» ni la conversación', ids.length > 3 && malas.length === 0, malas.slice(0, 3).join(' | '));
      chequea('conectado: ninguna hoja de la maqueta (h01, h02, h03, r8-*, a-toca-mas…) se abrió en todo ese recorrido', (await hojasAbiertas(p)).length === 0, JSON.stringify(await hojasAbiertas(p)));
      await p.context().close();
    });
    await intenta('conectado-tarjeta', async () => {
      const p = await nueva(true); await entra(p); const HOJAS = ['cn-mas', 'cn-res'];
      // recorrido: Inicio, tarjeta, «Más» con su hoja y editor del mensaje: nada de la maqueta y ningún acceso a la conversación
      const malos = [], mira = async d => { const r = await rastro(p), raros = r.hojas.filter(h => !HOJAS.includes(h)), t = /Deshacer|De dónde sale|Ver la conversación|Ver el chat/i.test(r.texto), acc = r.acciones.filter(a => /desaprende|^deshacer$|no-lo-envie|cerrar-dia|^elige$/.test(a));
        if (raros.length || r.chat || t || acc.length) malos.push(JSON.stringify({d, raros, chat: r.chat, t, acc})); };
      await mira('inicio'); await ABRE(p, ID.a); await mira('tarjeta');
      await p.click('[data-hoja="cn-mas"]'); await p.waitForSelector('#hoja.on .op'); await mira('mas');
      const ofrecidas = await p.$$eval('#hoja .op .op-t', l => l.map(x => x.textContent));
      await p.evaluate(() => VETA.cierraHoja({foco: false})); await p.waitForTimeout(200);
      await p.click('.pant-CN1 .r7-enlace[data-ir]'); await p.waitForSelector('#a-msg'); await mira('editor');
      chequea('conectado: en Inicio, tarjeta, «Más» y editor no hay hoja de la maqueta, ni enlace al chat, ni burbujas, ni «De dónde sale», ni «Deshacer»', malos.length === 0, malos.slice(0, 2).join(' | '));
      // punto 3: los motivos de cierre ofrecidos son vocablos del contrato (ni uno más), y cada toque manda uno
      const ES = await p.evaluate(() => VETA.adaptador.ESTADOS.map(o => [o.texto, o.estado]));
      chequea('conectado: «Más» ofrece exactamente cuatro salidas y cada una es un vocablo de estado del contrato', JSON.stringify(ofrecidas) === JSON.stringify(ES.map(x => x[0])) && ES.length === 4 && ES.every(x => SALIDAS.includes(x[1])), JSON.stringify(ES));
      await p.context().close();
      const enviados = [];
      for (const [texto] of ES) {
        const q = await nueva(true); await entra(q); await ABRE(q, ID.a); await q.click('[data-hoja="cn-mas"]'); await q.waitForSelector('#hoja.on .op');
        await q.click(`#hoja .op:has(.op-t:text-is("${texto}"))`); await q.waitForSelector('.pant-CN1 .cn-ok');
        enviados.push(...(await reg()).filter(x => x.metodo === 'POST' && /\/estado$/.test(x.ruta)).map(x => JSON.parse(x.cuerpo).estado)); await q.context().close();
      }
      chequea('conectado: cada salida de «Más» envía un vocablo del contrato y los cuatro son distintos', enviados.length === 4 && enviados.every(v => SALIDAS.includes(v)) && new Set(enviados).size === 4, JSON.stringify(enviados));
      // resultado de lo enviado: las opciones de la hoja y lo que mandan
      const r = await nueva(true); await entra(r); await ABRE(r, ID.a); await r.click('[data-accion=cn-abre-wa]'); await r.waitForSelector('[data-accion=cn-enviado]'); await r.click('[data-accion=cn-enviado]'); await r.waitForSelector('.pant-CN1 .cn-ok');
      await r.click('[data-accion=cn-resultado]'); await r.waitForSelector('#hoja.on .op');
      const opsR = await r.$$eval('#hoja .op .op-t', l => l.map(x => x.textContent)), valores = await r.evaluate(() => ['seller', 'otro', undefined, null].map(t => VETA.adaptador.resultados(t).map(o => o.valor)));
      const plano = valores.flat().filter(v => v !== null);
      chequea('conectado: los resultados ofrecidos (con o sin vendedor) son vocablos del contrato (reply, visit, exclusive, none) y «Nada todavía» no manda nada', plano.length > 0 && plano.every(v => RESULT.includes(v)) && opsR.includes('Nada todavía') && opsR.length === 4 && valores.every(l => l.includes(null)), JSON.stringify({opsR, valores}));
      const mandados = [];
      for (const t of opsR.filter(x => x !== 'Nada todavía')) { const s = await nueva(true); await entra(s); await ABRE(s, ID.a); await s.click('[data-accion=cn-abre-wa]'); await s.waitForSelector('[data-accion=cn-enviado]'); await s.click('[data-accion=cn-enviado]'); await s.waitForSelector('.pant-CN1 .cn-ok');
        await s.click('[data-accion=cn-resultado]'); await s.waitForSelector('#hoja.on .op'); await s.click(`#hoja .op:has(.op-t:text-is("${t}"))`); await s.waitForTimeout(250);
        mandados.push(...(await reg()).filter(x => x.metodo === 'POST' && /\/resultado$/.test(x.ruta)).map(x => JSON.parse(x.cuerpo).resultado)); await s.context().close(); }
      chequea('conectado: cada resultado ofrecido que manda algo manda un vocablo del contrato', mandados.length === 3 && mandados.every(v => RESULT.includes(v)), JSON.stringify(mandados));
      chequea('conectado: enviar y anotar el resultado no abrieron más hojas que cn-mas y cn-res', (await hojasAbiertas(r)).every(h => HOJAS.includes(h)), JSON.stringify(await hojasAbiertas(r)));
      await r.context().close();
    });
    chequea('sin errores de página en toda la fase 7', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

const rastroC = p => p.evaluate(() => ({texto: document.documentElement.textContent, hojas: [...document.querySelectorAll('[data-hoja]')].map(e => e.dataset.hoja),
  acciones: [...document.querySelectorAll('[data-accion]')].map(e => e.dataset.accion), reinicio: [...document.querySelectorAll('[data-hoja=c-confirma]')].some(e => /reinicio/.test(e.outerHTML))}));
// K) fases C1 y C2 de Cuenta: con servidor la pantalla dice lo que sirve GET yo y no ofrece lo que el servidor no sirve. Cada punto, con su testigo en maqueta.
async function parteK(app, api) {
  const navegador = await chromium.launch(), errores = [], cors = {'Access-Control-Allow-Origin': app.url};
  const nueva = async conServidor => { await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'}); const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    if (conServidor) await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url); p.on('pageerror', e => errores.push('pageerror: ' + e.message)); await p.goto(`${app.url}/c/index.html`); return p; };
  const entra = async p => { await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agente@prueba.local'); await p.fill('#c-clave-e', 'prueba-1234');
    await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.r7-yo'); };
  const aCuenta = async (p, esperaSub = true) => { await p.click('.r7-yo'); await p.waitForFunction(() => location.hash === '#/cuenta'); await p.waitForSelector('[data-accion=cierra-sesion]'); if (esperaSub) await p.waitForSelector('.pant .r7-sub'); };
  const sub = async p => (await p.$('.pant .r7-sub')) ? (await p.innerText('.pant .r7-sub')) : '';
  const todo = p => p.evaluate(() => document.documentElement.textContent);
  // la cuenta conectada con lo que diga `yo` (el servidor falso sirve siempre al agente; los otros casos del contrato se fuerzan aquí)
  const conYo = async (yo, esperaSub) => { const p = await nueva(true); await entra(p); await p.route(u => u.pathname === '/api/v1/yo', ro => ro.fulfill({status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(yo)}));
    await p.evaluate(() => { VETA.sesionYo = null; }); await aCuenta(p, esperaSub); if (!esperaSub) await p.waitForTimeout(400); return p; };
  const maqueta = async () => { const m = await nueva(false); await CAMINO(m); await m.waitForSelector('.r7-yo'); await m.click('.r7-yo'); await m.waitForFunction(() => location.hash === '#/cuenta'); await m.waitForSelector('.pant .r7-sub'); return m; };
  try {
    // punto 1 · la cabecera es lo que sirve GET yo
    const p1 = await nueva(true); await entra(p1); await aCuenta(p1); const s1 = await sub(p1), t1 = await todo(p1);
    chequea('C1 punto 1 · con servidor (agente con oficina): la cabecera dice «Agente · oficina de Oficina de pruebas» y no hay ningún nombre fijo («Laura», «Martí») en la página', s1 === 'Agente · oficina de Oficina de pruebas' && !/Laura|Martí/.test(t1), JSON.stringify(s1));
    // punto 2 · «Cerrar sesión»: POST sesion/salir, borra el token, vuelve a Entrar; el token viejo da 401
    const tok = await p1.evaluate(() => sessionStorage.getItem('veta_api_v1')); // cada página nueva reinicia el servidor falso (y sus tokens): este bloque va antes de abrir otra
    const vivo = (await fetchP(api.url + '/api/v1/yo', {headers: {Authorization: 'Bearer ' + tok}})).status; // el token es bueno antes de salir (testigo)
    // se corta cualquier otra petición a la API: un 401 de Hoy también borra el token (sesionCaducada) y taparía a un «Cerrar sesión» que no lo borra
    await p1.route(u => /^\/api\/v1\//.test(u.pathname) && u.pathname !== '/api/v1/sesion/salir', ro => ro.abort());
    await p1.click('[data-accion=cierra-sesion]'); await p1.waitForFunction(() => location.hash === '#/entrar').catch(() => {}); await p1.waitForTimeout(200); // sin esperas que revienten: lo que falte lo dice la aserción
    const reg = (await (await fetchP(api.url + '/_prueba/registro')).json()), salir = reg.filter(x => x.metodo === 'POST' && /\/api\/v1\/sesion\/salir$/.test(x.ruta));
    const viejo = await fetchP(api.url + '/api/v1/yo', {headers: {Authorization: 'Bearer ' + tok}});
    chequea('C1 punto 2 · con servidor, «Cerrar sesión»: un POST sesion/salir con Bearer, vuelve a Entrar, no queda token guardado ni en memoria, y el token viejo da 401 sin_sesion', !!tok && vivo === 200 && salir.length === 1 && salir[0].bearer && (await p1.evaluate(() => location.hash)) === '#/entrar' && !!(await p1.$('#c-correo')) && (await p1.evaluate(() => sessionStorage.getItem('veta_api_v1'))) === null && !(await p1.evaluate(() => VETA.api.haySesion())) && viejo.status === 401 && (await viejo.json()).error.codigo === 'sin_sesion', JSON.stringify({vivo, salir: salir.length, v: viejo.status, hash: await p1.evaluate(() => location.hash), token: await p1.evaluate(() => sessionStorage.getItem('veta_api_v1')) !== null}));
    const dir = await conYo({nombre: null, papel: 'direccion', papeles: ['agente', 'direccion'], oficina: 'Demo Inmobiliaria BCN'});
    chequea('C1 punto 1 · papel dirección con oficina: «Dirección · oficina de Demo Inmobiliaria BCN» (la oficina tal cual llega)', (await sub(dir)) === 'Dirección · oficina de Demo Inmobiliaria BCN' && !/Laura|Martí/.test(await todo(dir)), JSON.stringify(await sub(dir)));
    const sinO = await conYo({nombre: null, papel: 'agente', papeles: ['agente']}), nulaO = await conYo({nombre: null, papel: 'agente', papeles: ['agente'], oficina: null});
    chequea('C1 punto 1 · sin oficina (clave ausente o null): solo «Agente», sin «oficina de» ni «null» ni «undefined»', (await sub(sinO)) === 'Agente' && (await sub(nulaO)) === 'Agente' && !/oficina de|null|undefined/.test(await sub(sinO) + await sub(nulaO)), JSON.stringify([await sub(sinO), await sub(nulaO)]));
    const dirSin = await conYo({nombre: null, papel: 'direccion', papeles: ['agente', 'direccion']}), raro = await conYo({nombre: null, papel: 'otro', papeles: ['otro'], oficina: 'X'}, false);
    chequea('C1 punto 1 · dirección sin oficina: «Dirección»; un papel que no conocemos no pinta cabecera (callar antes que inventar)', (await sub(dirSin)) === 'Dirección' && (await sub(raro)) === '', JSON.stringify([await sub(dirSin), await sub(raro)]));
    const m1 = await maqueta();
    chequea('C1 punto 1 · testigo en maqueta (sin base): la cabecera SÍ lleva el nombre fijo «Laura Martí · Agente · oficina de Gràcia» y ese nombre SÍ aparece en el DOM que se inspecciona', (await sub(m1)) === 'Laura Martí · Agente · oficina de Gràcia' && /Laura Martí/.test(await m1.evaluate(() => document.body.outerHTML)), JSON.stringify(await sub(m1)));
    // la regla «`nombre` con valor no se pinta»: con un nombre en `yo` la cabecera sigue siendo papel y oficina y el nombre no está en el DOM (el resto de casos pasan `nombre: null`)
    const conNombre = await conYo({nombre: 'Alguien', papel: 'agente', papeles: ['agente'], oficina: 'Demo Inmobiliaria BCN'}), domNombre = await conNombre.evaluate(() => document.body.outerHTML);
    chequea('C1 punto 1 · con `nombre: \'Alguien\'` en yo la cabecera sigue siendo «Agente · oficina de Demo Inmobiliaria BCN» y el nombre no está en el DOM (atributos incluidos)', (await sub(conNombre)) === 'Agente · oficina de Demo Inmobiliaria BCN' && !/Alguien/.test(domNombre), JSON.stringify(await sub(conNombre)));
    const m2 = await maqueta(), peticiones = []; m2.on('request', q => { if (/\/api\//.test(q.url())) peticiones.push(q.url()); });
    await m2.click('[data-accion=cierra-sesion]'); await m2.waitForFunction(() => location.hash === '#/entrar');
    chequea('C1 punto 2 · testigo en maqueta: «Cerrar sesión» SÍ está, sale a Entrar sin pedir nada a /api/', peticiones.length === 0 && (await m2.evaluate(() => location.hash)) === '#/entrar');
    // punto 3 · ni «Desconectar WhatsApp» ni «Deshacer» (ni siquiera con la bandera de «desconectado» puesta: no se pintan)
    const c3 = await nueva(true); await entra(c3); await aCuenta(c3); await c3.evaluate(() => VETA.c.desconecta()); await c3.waitForTimeout(300);
    const cr3 = await rastroC(c3), t3 = cr3.texto;
    chequea('C2 punto 3 · con servidor no se ofrece «Desconectar WhatsApp» ni «Deshacer» (ni «WhatsApp desconectado», ni la hoja c-confirma, ni «reconecta»), tampoco con la bandera puesta', !/Desconectar|Deshacer|WhatsApp desconectado/.test(t3) && !cr3.hojas.includes('c-confirma') && !cr3.acciones.includes('reconecta'), JSON.stringify({h: cr3.hojas, a: cr3.acciones}));
    const m3 = await maqueta(), v3 = await m3.innerText('.pant'), h3 = await rastroC(m3);
    await m3.evaluate(() => VETA.c.desconecta()); await m3.waitForSelector('[data-accion=reconecta]'); const d3 = await m3.innerText('.pant');
    chequea('C2 punto 3 · testigo en maqueta: «Desconectar WhatsApp» SÍ se ve (abre c-confirma) y, tras desconectar, salen «WhatsApp desconectado» y «Deshacer»', /Desconectar WhatsApp/.test(v3) && h3.hojas.includes('c-confirma') && /WhatsApp desconectado/.test(d3) && /Deshacer/.test(d3));
    // punto 4 · «Volver a empezar»
    const h4 = await rastroC(c3);
    chequea('C1 punto 4 · con servidor no se ofrece «Volver a empezar» ni la hoja de reinicio', !/Volver a empezar/.test(t3) && !h4.reinicio, JSON.stringify({hojas: h4.hojas, acciones: h4.acciones, reinicio: h4.reinicio}));
    chequea('C1 punto 4 · testigo en maqueta: «Volver a empezar» SÍ se ve y abre c-confirma de reinicio', /Volver a empezar/.test(v3) && h3.reinicio, JSON.stringify({hojas: h3.hojas, reinicio: h3.reinicio}));
    // punto 5 · «Chats que no leo» sin número (un «no sé» no es un 0)
    chequea('C1 punto 5 · con servidor ningún número junto a «Chats que no leo» (ni un 0): ni la fila ni su cifra salen de la pantalla', !/Chats que no leo/.test(t3) && !/Chats que no leo/.test(await c3.innerText('.pant')) && !/Chats que no leo\s*\d/.test(t3) && !/Chats que no leo\s*\d/.test(await c3.innerText('.pant')) && !(await c3.$$eval('.pant .r7-fila', l => l.some(f => /Chats que no leo/.test(f.textContent) && /\d/.test(f.textContent)))));
    chequea('C1 punto 5 · testigo en maqueta: «Chats que no leo» SÍ lleva su número (3)', /Chats que no leo\s*\n?\s*3\b/.test(v3), '');
    chequea('sin errores de página en toda la parte K', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// Fase 1 del hilo («Arnés», conexion/hilo/PLAN.md §2.1): GET chats/{chat} y GET chats/{chat}/mensajes del servidor falso, con la forma y los errores del servidor real. Sin app ni navegador.
async function parteL(api) {
  const lee = async (r, tok, o = {}) => { const x = await fetchP(api.url + '/api/v1/' + r, {headers: tok ? {Authorization: 'Bearer ' + tok} : {}, ...o}), crudo = await x.text(); let j = null; try { j = JSON.parse(crudo); } catch (e) { /* no es JSON */ } return {st: x.status, h: x.headers, crudo, j}; };
  const tok = (await (await fetchP(api.url + '/api/v1/sesion', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({correo: 'agente@prueba.local', contrasena: 'prueba-1234'})})).json()).token;
  const C = api.chats, ms = (c, q = '', t = tok) => lee(`chats/${c}/mensajes${q ? '?' + q : ''}`, t), cab = (c, t = tok) => lee(`chats/${c}`, t);
  const cod = x => x.st + ' ' + (x.j && x.j.error ? x.j.error.codigo : '?'), campos = x => (x.j && x.j.error && x.j.error.campos ? x.j.error.campos.map(c => c.campo) : []).join(',');
  const claves = o => JSON.stringify(Object.keys(o)), ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/, ID26 = /^[a-z2-7]{26}$/, CUR = /^[a-z2-7]{85}$/;
  const CLAVES_M = '["id","de","autor","fecha","tipo","texto","transcrito","omitido","borrado","marcado"]';
  const firma = x => [x.st, x.crudo, ...['content-type', 'cache-control', 'veta-api', 'content-length'].map(k => x.h.get(k))].join('|'); // el cuerpo y las cabeceras, byte a byte

  // la cabecera
  const ca = await cab(C.a), cb = await cab(C.b), cv = await cab(C.vacio);
  chequea('hilo · cabecera: 200 con chat, nombre, lleva, desde y hasta en ese orden; `lleva` null («aún no se sirve»); desde y hasta son ISO con zona y el primero es anterior al último', ca.st === 200 && claves(ca.j) === '["chat","nombre","lleva","desde","hasta"]' && ca.j.chat === C.a && ca.j.nombre === 'Clara Ventura' && ca.j.lleva === null && ISO.test(ca.j.desde) && ISO.test(ca.j.hasta) && ca.j.desde < ca.j.hasta, JSON.stringify(ca.j));
  chequea('hilo · cabecera, los dos lados: `nombre` null si el contacto no tiene nombre servible (testigo: otro chat sí lo trae) y chat vacío = desde y hasta null (testigo: los que tienen mensajes los traen)', cb.st === 200 && cb.j.nombre === null && ca.j.nombre !== null && cv.st === 200 && cv.j.desde === null && cv.j.hasta === null && ca.j.desde !== null && cb.j.desde !== null, JSON.stringify([cb.j, cv.j]));

  // los mensajes de un chat con casos a los dos lados
  const la = await ms(C.a), L = la.j.mensajes, lb = await ms(C.b), LB = lb.j.mensajes, ver = x => x.de === 'contacto';
  chequea('hilo · mensajes: 200 con chat, mensajes, anterior y siguiente; cada mensaje con sus diez claves SIEMPRE presentes y en orden, `id` de 26 y `fecha` ISO con zona', la.st === 200 && claves(la.j) === '["chat","mensajes","anterior","siguiente"]' && la.j.chat === C.a && L.length === 11 && L.every(x => claves(x) === CLAVES_M && ID26.test(x.id) && ISO.test(x.fecha)), claves(la.j) + ' ' + L.length);
  chequea('hilo · orden cronológico, el más antiguo primero (sin selector = el tramo más reciente: aquí el chat entero, que cabe)', L.every((x, i) => !i || L[i - 1].fecha <= x.fecha) && L[0].fecha === ca.j.desde && L[L.length - 1].fecha === ca.j.hasta);
  chequea('hilo · `de` solo contacto o agente, y salen los dos (testigo)', L.every(x => x.de === 'contacto' || x.de === 'agente') && L.some(ver) && L.some(x => x.de === 'agente'));
  chequea('hilo · `autor`: el nombre en los del contacto y null en los de la agente; si el contacto no tiene nombre servible, null también en los suyos (testigo: en A sí hay nombre)', L.filter(ver).every(x => x.autor === 'Clara Ventura') && L.filter(x => !ver(x)).every(x => x.autor === null) && LB.filter(ver).length > 0 && LB.every(x => x.autor === null));
  chequea('hilo · `texto` con «» pegadas (sin espacios dentro, sin comillas añadidas) y `null` SOLO en omitidos y borrados; salen los dos casos (testigo), también el marcador [teléfono] tal cual', L.every(x => x.texto === null ? x.omitido || x.borrado : /^«\S.*\S»$/s.test(x.texto) && !x.omitido && !x.borrado) && L.some(x => x.texto === null) && L.some(x => x.texto !== null) && L.some(x => /\[teléfono\]/.test(x.texto || '')));
  chequea('hilo · `transcrito` solo en audio con texto; `omitido` sin texto y no borrado; `borrado` es tipo otro y sin texto; salen los tres casos (testigo)', L.every(x => !x.transcrito || (x.tipo === 'audio' && x.texto !== null)) && L.every(x => !x.omitido || (x.texto === null && !x.borrado)) && L.every(x => !x.borrado || (x.tipo === 'otro' && x.texto === null)) &&
    L.some(x => x.transcrito) && L.some(x => x.omitido) && L.some(x => x.borrado) && L.some(x => x.tipo === 'audio' && x.omitido));
  chequea('hilo · sin `alrededor`, `marcado` es false en todos (y ninguno sale marcado)', L.every(x => x.marcado === false) && LB.every(x => x.marcado === false));
  const hoy = (await lee('hoy', tok)).j, ci = hoy.tarjetas[0].cita, ch = await cab(ci.chat), cm = await ms(ci.chat, 'alrededor=' + ci.mensaje + '&limite=3');
  chequea('hilo · el `chat` y el `mensaje` de la cita de Hoy sirven tal cual: la cabecera da 200 y `alrededor` marca ese mensaje y solo ese', ch.st === 200 && cm.st === 200 && cm.j.mensajes.filter(x => x.marcado).map(x => x.id).join() === ci.mensaje && cm.j.mensajes.length === 3 && cm.j.mensajes.filter(x => x.marcado)[0].texto === ci.texto, JSON.stringify(cm.j.mensajes.map(x => [x.id, x.marcado])));
  const vac = await ms(C.vacio);
  chequea('hilo · chat vacío: 200 con mensajes [] y anterior y siguiente null (testigo: el chat con mensajes sí trae lista)', vac.st === 200 && JSON.stringify(vac.j) === JSON.stringify({chat: C.vacio, mensajes: [], anterior: null, siguiente: null}) && L.length > 0);

  // el límite: 50 por defecto, 100 como máximo
  const g1 = await ms(C.grande), g100 = await ms(C.grande, 'limite=100'), g1m = await ms(C.grande, 'limite=1');
  chequea('hilo · `limite`: 50 por defecto y 100 como máximo (el chat largo tiene más de 100); con `limite=1` uno solo', g1.j.mensajes.length === 50 && g100.j.mensajes.length === 100 && g1m.j.mensajes.length === 1, [g1, g100, g1m].map(x => x.j.mensajes.length).join('/'));
  const l0 = await ms(C.grande, 'limite=0'), l101 = await ms(C.grande, 'limite=101'), lab = await ms(C.grande, 'limite=abc'), lvac = await ms(C.grande, 'limite='), l5 = await ms(C.grande, 'limite=5.0'), l5b = await ms(C.grande, 'limite=%205');
  chequea('hilo · `limite` fuera de rango (0 o 101), no numérico o vacío: 422 datos_mal con `campo` `query.limite`; testigo: 100 y 1 pasan', [l0, l101, lab, lvac].every(x => cod(x) === '422 datos_mal' && campos(x) === 'query.limite') && g100.st === 200 && g1m.st === 200, [l0, l101, lab, lvac].map(x => cod(x) + campos(x)).join(' | '));
  chequea('hilo · `limite` entero con forma laxa (`5.0`, ` 5`) vale como en el real; `1e1` y `50x` no (testigo de que el 422 no es de todo lo raro)', l5.st === 200 && l5.j.mensajes.length === 5 && l5b.st === 200 && l5b.j.mensajes.length === 5 && cod(await ms(C.grande, 'limite=1e1')) === '422 datos_mal' && cod(await ms(C.grande, 'limite=50x')) === '422 datos_mal');

  // los cursores: hacia atrás con `anterior` y hacia delante con `siguiente`, sin repetir ni saltar nada
  const atras = [g1.j]; let r = g1.j, vueltas = 0;
  while (r.anterior && vueltas++ < 9) { const x = await ms(C.grande, 'antes=' + r.anterior); atras.unshift(x.j); r = x.j; }
  const planoAtras = atras.flatMap(p => p.mensajes.map(x => x.id)), delante = [atras[0]]; r = atras[0]; vueltas = 0;
  while (r.siguiente && vueltas++ < 9) { const x = await ms(C.grande, 'despues=' + r.siguiente); delante.push(x.j); r = x.j; }
  const planoDelante = delante.flatMap(p => p.mensajes.map(x => x.id));
  chequea('hilo · cursores hacia atrás (`antes` con `anterior`): de lo reciente al primero, 130 mensajes distintos, el último tramo sin `anterior` y el reciente sin `siguiente`', planoAtras.length === 130 && new Set(planoAtras).size === 130 && atras[0].anterior === null && g1.j.siguiente === null && atras.length === 3, atras.map(p => p.mensajes.length).join('/'));
  chequea('hilo · cursores hacia delante (`despues` con `siguiente`): del primero al último, los MISMOS 130 en el mismo orden, el último tramo sin `siguiente`', planoDelante.join() === planoAtras.join() && delante[delante.length - 1].siguiente === null && delante.length === 3, delante.map(p => p.mensajes.length).join('/'));
  const curs = [...atras, ...delante].flatMap(p => [p.anterior, p.siguiente]).filter(Boolean).filter((c, i, a) => a.indexOf(c) === i);
  chequea('hilo · `anterior` y `siguiente` son cursores opacos de 85 a-z2-7 (todos distintos, sin el localizador del chat ni el de un mensaje a la vista)', curs.length >= 4 && new Set(curs).size === curs.length && curs.every(c => CUR.test(c) && !c.includes(C.grande.slice(0, 8)) && !planoAtras.some(id => c.includes(id.slice(0, 8)))), String(curs.length));
  const cMal = ['zzz', 'a'.repeat(85), g1.j.anterior.slice(0, -1) + (g1.j.anterior.slice(-1) === 'a' ? 'b' : 'a'), g1.j.anterior.slice(0, 40)];
  const malos = []; for (const c of cMal) { malos.push(await ms(C.a, 'antes=' + c)); malos.push(await ms(C.a, 'despues=' + c)); }
  chequea('hilo · cursor malo (ilegible, con la forma pero inventado, manipulado, truncado, o de otro chat): 422 datos_mal con `campo` `antes` o `despues`; testigo: el cursor bueno de ese chat da 200', malos.every((x, i) => cod(x) === '422 datos_mal' && campos(x) === (i % 2 ? 'despues' : 'antes')) && cod(await ms(C.grande, 'antes=' + g1.j.anterior)) === '200 ?' && cod(await ms(C.a, 'antes=' + g1.j.anterior)) === '422 datos_mal', malos.map(x => cod(x) + campos(x)).join(' | '));
  // el SELLO del cursor: los de arriba fallan por forma o por rango; estos tienen la posición DENTRO del rango y fallan solo si el sello no casa
  const AL = 'abcdefghijklmnopqrstuvwxyz234567', cambia = (c, i) => c.slice(0, i) + AL[(AL.indexOf(c[i]) + 1) % 32] + c.slice(i + 1);
  const cA = (await ms(C.a, 'alrededor=' + L[0].id + '&limite=2')).j.siguiente, cG = (await ms(C.grande, 'alrededor=' + planoAtras[5] + '&limite=3')).j, cB = (await ms(C.b, 'alrededor=' + LB[1].id + '&limite=1')).j.anterior;
  const ajenos = []; for (const [chat, c] of [[C.grande, cA], [C.b, cA], [C.a, cG.anterior], [C.a, cG.siguiente], [C.a, cB], [C.grande, cB]]) for (const sel of ['antes', 'despues']) ajenos.push([chat, sel, await ms(chat, sel + '=' + c)]);
  chequea('hilo · el cursor va ligado al chat: uno VÁLIDO de A (posición 1), de grande (4 y 6) o de B (1) metido en otro chat cuya posición cae dentro del rango da 422 datos_mal con `campo` `antes` o `despues`; testigos: cada uno en su propio chat da 200', ajenos.every(([, sel, x]) => cod(x) === '422 datos_mal' && campos(x) === sel) && [await ms(C.a, 'despues=' + cA), await ms(C.a, 'antes=' + cA), await ms(C.grande, 'antes=' + cG.anterior), await ms(C.grande, 'despues=' + cG.siguiente), await ms(C.b, 'antes=' + cB), await ms(C.b, 'despues=' + cB)].every(x => x.st === 200), ajenos.map(([, sel, x]) => cod(x) + campos(x)).join(' | '));
  const toc = []; for (const i of [7, 8, 46, 83]) for (const sel of ['antes', 'despues']) toc.push([i, sel, await ms(C.a, sel + '=' + cambia(cA, i))]);
  chequea('hilo · el cursor del propio chat con UN carácter cambiado (7 = posición, 8, 46 y 83 = dentro del sello; la posición sigue dentro del rango): 422 datos_mal con `campo` `antes` o `despues`; testigo: sin tocar, 200', toc.every(([, sel, x]) => cod(x) === '422 datos_mal' && campos(x) === sel) && cA.length === 85 && cambia(cA, 8) !== cA && (await ms(C.a, 'antes=' + cA)).st === 200 && (await ms(C.a, 'despues=' + cA)).st === 200, toc.map(([i, sel, x]) => i + sel[0] + ':' + cod(x)).join(' | '));
  chequea('hilo · el cursor se comprueba DESPUÉS del 404 del chat: cursor malo sobre un chat que no existe da 404 (no 422), así no sirve para sondear; testigo: sobre un chat propio da 422', cod(await ms('a'.repeat(26), 'antes=zzz')) === '404 no_existe' && cod(await ms(C.ajeno, 'antes=zzz')) === '404 no_existe' && cod(await ms(C.a, 'antes=zzz')) === '422 datos_mal');

  // dos selectores a la vez
  const dos = await ms(C.a, 'antes=x&despues=y'), tres = await ms(C.a, 'antes=x&despues=y&alrededor=' + L[0].id), vacios = await ms(C.a, 'antes=&despues='), alAnte = await ms(C.a, 'alrededor=' + L[0].id + '&antes=x');
  chequea('hilo · dos selectores a la vez (antes y despues, con alguno vacío, o alrededor con otro): 422 datos_mal con un `campo` por cada selector presente; testigo: cada uno solo, 200', [dos, tres, vacios, alAnte].every(x => x.st === 422 && x.j.error.codigo === 'datos_mal') && campos(dos) === 'antes,despues' && campos(tres) === 'antes,despues,alrededor' && campos(vacios) === 'antes,despues' && campos(alAnte) === 'antes,alrededor' && (await ms(C.grande, 'despues=' + atras[0].siguiente)).st === 200 && (await ms(C.a, 'alrededor=' + L[0].id)).st === 200, [dos, tres, vacios, alAnte].map(campos).join(' | '));
  chequea('hilo · `limite` malo y los dos selectores se comprueban ANTES del chat (422 aunque el chat no exista) y `limite` va antes que los selectores; testigo: con un chat que no existe y todo bien, 404', cod(await ms('a'.repeat(26), 'limite=0')) === '422 datos_mal' && cod(await ms('a'.repeat(26), 'antes=x&despues=y')) === '422 datos_mal' && campos(await ms(C.a, 'limite=0&antes=x&despues=y')) === 'query.limite' && cod(await ms('a'.repeat(26), 'limite=5')) === '404 no_existe');

  // `alrededor`
  const planoId = planoAtras, i60 = 60, al = await ms(C.grande, 'alrededor=' + planoId[i60] + '&limite=11'), al10 = await ms(C.grande, 'alrededor=' + planoId[i60] + '&limite=10');
  chequea('hilo · `alrededor`: el mensaje pedido sale `marcado` y es el único; con `limite=11` van 5 antes, el mensaje y 5 después (contiguos); con `limite=10`, 4 antes y 5 después', al.st === 200 && al.j.mensajes.map(x => x.id).join() === planoId.slice(i60 - 5, i60 + 6).join() && al.j.mensajes.filter(x => x.marcado).map(x => x.id).join() === planoId[i60] && al10.j.mensajes.map(x => x.id).join() === planoId.slice(i60 - 4, i60 + 6).join() && al.j.anterior !== null && al.j.siguiente !== null, al.j.mensajes.length + '/' + al10.j.mensajes.length);
  const alIni = await ms(C.grande, 'alrededor=' + planoId[0] + '&limite=11'), alFin = await ms(C.grande, 'alrededor=' + planoId[129] + '&limite=11');
  chequea('hilo · `alrededor` sin rebalanceo: cerca del primero o del último un lado se queda corto y el tramo trae MENOS de `limite` (6), con `anterior` null al principio y `siguiente` null al final; testigo: en el centro trae 11', alIni.j.mensajes.length === 6 && alIni.j.anterior === null && alIni.j.siguiente !== null && alFin.j.mensajes.length === 6 && alFin.j.siguiente === null && alFin.j.anterior !== null && al.j.mensajes.length === 11);
  const ajenoMsg = (await ms(C.grande)).j.mensajes[0].id, alMalos = [await ms(C.a, 'alrededor=' + 'a'.repeat(26)), await ms(C.a, 'alrededor=' + ajenoMsg), await ms(C.a, 'alrededor=zzz'), await ms(C.a, 'alrededor=')];
  chequea('hilo · `alrededor` que no designa nada (inexistente, de otro chat, mal formado o vacío): 404 no_existe; testigo: uno del propio chat da 200', alMalos.every(x => cod(x) === '404 no_existe') && (await ms(C.a, 'alrededor=' + L[3].id)).st === 200 && (await ms(C.grande, 'alrededor=' + ajenoMsg)).st === 200, alMalos.map(cod).join(' | '));

  // un chat ajeno o excluido es EXACTAMENTE igual que uno que no existe
  const no = [await cab('a'.repeat(26)), await cab('x'), await cab(C.ajeno), await cab(C.excluido), await ms('a'.repeat(26)), await ms(C.ajeno), await ms(C.excluido), await ms(C.a, 'alrededor=' + 'a'.repeat(26))];
  const f401 = await cab(C.a, ''), f404 = firma(no[0]);
  chequea('hilo · chat ajeno, excluido, inexistente o mal formado: 404 no_existe con el MISMO cuerpo y las mismas cabeceras, byte a byte, en la cabecera y en los mensajes (y igual al 404 de `alrededor`)', no.every(x => x.st === 404 && firma(x) === f404), no.map(firma).filter(f => f !== f404).join(' || '));
  chequea('hilo · testigo de la comparación byte a byte: un 401 NO tiene la misma firma que el 404, y el chat propio da 200, no 404', f404 !== firma(f401) && ca.st === 200 && (await cab(C.vacio)).st === 200);

  // sesión, método y fallos
  const s401 = [await cab(C.a, ''), await ms(C.a, '', 'malo'), await ms(C.a, 'limite=0', ''), await ms('a'.repeat(26), 'antes=x&despues=y', '')], pre = [await cab(C.a, 'pre_2fa_prueba'), await ms(C.a, '', 'pre_2fa_prueba')];
  chequea('hilo · sin sesión o con token malo: 401 sin_sesion (también con `limite` mal o dos selectores, que van después); testigo con token bueno: 200 y 422', s401.every(x => cod(x) === '401 sin_sesion') && ca.st === 200 && cod(await ms(C.a, 'limite=0')) === '422 datos_mal');
  chequea('hilo · el pre-token de quien no ha dado el segundo paso: 401 segundo_paso en las dos rutas, distinto de sin_sesion (testigo: el token malo da sin_sesion)', pre.every(x => cod(x) === '401 segundo_paso') && cod(s401[1]) === '401 sin_sesion');
  const p405 = [await lee(`chats/${C.a}`, tok, {method: 'POST'}), await lee(`chats/${C.a}/mensajes`, tok, {method: 'POST'})];
  chequea('hilo · POST a las dos rutas: 405 con el cuerpo de no_existe (como el real); testigo: GET da 200', p405.every(x => cod(x) === '405 no_existe') && ca.st === 200 && la.st === 200);
  const fz = [await cab(C.a + '?forzar=500'), await lee(`chats/${C.a}/mensajes?forzar=500`, tok), await lee(`chats/${C.a}?forzar=503`, tok), await lee(`chats/${C.a}/mensajes?forzar=503`, tok)];
  chequea('hilo · 500 y 503 forzables en las dos rutas: `fallo` con su estado; testigo: sin forzar, 200', cod(fz[0]) === '500 fallo' && cod(fz[1]) === '500 fallo' && cod(fz[2]) === '503 fallo' && cod(fz[3]) === '503 fallo' && ca.st === 200 && la.st === 200, fz.map(cod).join(' | '));
  const todas = [ca, la, cv, g1, no[0], no[2], dos, l0, s401[0], pre[0], p405[0], fz[0], fz[2], alMalos[0]];
  chequea('hilo · `Veta-API: 1` y `Cache-Control: no-store` en las respuestas, 200 y errores de toda clase (se comprueban en la respuesta, no se mandan)', todas.every(x => x.h.get('veta-api') === '1' && x.h.get('cache-control') === 'no-store') && todas.some(x => x.st === 200) && todas.some(x => x.st >= 400), todas.map(x => x.st + ':' + x.h.get('veta-api') + ':' + x.h.get('cache-control')).join(' '));
}

// Hilo, fase 2 («Capa de red», PLAN.md §2.2): VETA.api.chat(chat) y VETA.api.mensajes(chat, {limite, antes|despues|alrededor}). Sin pantalla: se llama con page.evaluate.
// OJO: lo que `borrado`, `transcrito` y `nombre` null hacen en el servidor REAL no está medido (la base sembrada no los tiene): estas reglas solo están probadas contra el servidor falso (ver LEEME.md).
// Casi todo el bloque sirve la página DESDE el propio servidor falso (mismo origen, para deformar respuestas con page.route). Pero `Veta-API` NO es legible entre orígenes sin
// Access-Control-Expose-Headers y el servidor real no lo pone: el último bloque corre la capa con la app y la API en orígenes distintos, como en producción (y el servidor falso tampoco lo expone).
async function parteM(app, api) {
  const navegador = await chromium.launch(), C = api.chats;
  try {
    await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'});
    const pg = await navegador.newPage(), pet = [];
    await pg.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    pg.on('request', r => { if (esApi(r)) pet.push({url: new URL(r.url()), cab: r.headers()}); });
    await pg.goto(`${api.url}/c/index.html`);
    // cada llamada devuelve lo que resolvió o el error normalizado
    const llama = (js, a) => pg.evaluate(async ([cuerpo, arg]) => { try { return {ok: await (new Function('VETA', 'arg', 'return (' + cuerpo + ')'))(VETA, arg)}; } catch (e) { return {err: e}; } }, [js, a]);
    const registro = async () => (await (await fetchP(api.url + '/_prueba/registro')).json()).filter(x => x.ruta.startsWith('/api/v1/chats/'));
    // `deforma`: una función que cambia la respuesta (cuerpo JSON y/o cabeceras) antes de que llegue a la página; null = tal cual. `forzar`: 500 o 503 del servidor falso
    let deforma = null, forzar = null;
    await pg.route(u => /\/api\/v1\/chats\//.test(u.pathname), async ruta => {
      if (forzar) { const u = new URL(ruta.request().url()); u.searchParams.set('forzar', forzar); return ruta.continue({url: u.toString()}); }
      if (!deforma) return ruta.continue();
      const res = await ruta.fetch(), cab = {...res.headers()}; delete cab['content-length'];
      const d = deforma({cuerpo: res.status() === 200 ? await res.json() : null, cab, estado: res.status()});
      await ruta.fulfill({status: d.estado === undefined ? res.status() : d.estado, headers: d.cab, body: d.crudo !== undefined ? d.crudo : JSON.stringify(d.cuerpo)});
    });
    const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const con = async (f, js, a) => { deforma = f; try { return await llama(js, a); } finally { deforma = null; } };
    const cod = r => r.err ? r.err.estado + ' ' + r.err.codigo : 'ok';
    const sinDatos = r => !!r.err && r.ok === undefined; // fallo: rechaza y no entrega nada
    const tal = e => e; // sin deformar: la respuesta tal cual, como testigo
    await llama("VETA.api.entrar('agente@prueba.local', 'prueba-1234')");
    const CH = (c = C.a) => `VETA.api.chat('${c}')`, MS = (c = C.a, o = '') => `VETA.api.mensajes('${c}'${o ? ', ' + o : ''})`;

    // lo bueno: datos
    const ca = await llama(CH()), cb = await llama(CH(C.b)), cv = await llama(CH(C.vacio));
    chequea('hilo (red) · chat(): con una respuesta buena entrega las cinco claves (`lleva` null) y el nombre; testigo: un chat sin nombre servible entrega nombre null, y uno sin mensajes, desde y hasta null',
      ca.ok && igual(Object.keys(ca.ok), ['chat', 'nombre', 'lleva', 'desde', 'hasta']) && ca.ok.chat === C.a && ca.ok.nombre === 'Clara Ventura' && ca.ok.lleva === null && cb.ok && cb.ok.nombre === null && cv.ok && cv.ok.desde === null && cv.ok.hasta === null, JSON.stringify([ca, cb, cv]));
    const la = await llama(MS()), L = la.ok ? la.ok.mensajes : [], lv = await llama(MS(C.vacio)), lg = await llama(MS(C.grande));
    chequea('hilo (red) · mensajes(): entrega chat, mensajes, anterior y siguiente; cada mensaje con sus diez claves, tal como los sirve el servidor; testigo: el tramo reciente de un chat largo trae 50 con `anterior`, y uno vacío, lista vacía con los dos cursores null',
      la.ok && igual(Object.keys(la.ok), ['chat', 'mensajes', 'anterior', 'siguiente']) && L.length === 11 && L.every(x => igual(Object.keys(x), ['id', 'de', 'autor', 'fecha', 'tipo', 'texto', 'transcrito', 'omitido', 'borrado', 'marcado'])) &&
      L.some(x => x.de === 'contacto' && x.autor === 'Clara Ventura') && L.some(x => x.de === 'agente' && x.autor === null) && L.some(x => x.texto === null && x.omitido) && L.some(x => x.borrado) && L.some(x => x.transcrito) &&
      lg.ok && lg.ok.mensajes.length === 50 && /^[a-z2-7]{85}$/.test(lg.ok.anterior) && lg.ok.siguiente === null && lv.ok && igual(lv.ok, {chat: C.vacio, mensajes: [], anterior: null, siguiente: null}), JSON.stringify([la.err, lg.err, lv.err]));

    // dos mensajes del MISMO minuto no son un desorden: el servidor real los sirve así (el orden dentro del minuto no es fiable) y la capa debe entregarlos
    const mb = await llama(MS(C.b)), Lb = mb.ok ? mb.ok.mensajes : [], mismoMinuto = Lb.filter((x, i) => i > 0 && x.fecha === Lb[i - 1].fecha);
    chequea('hilo (red) · mensajes(): un tramo con dos mensajes del mismo minuto (agente y contacto, misma `fecha`) SE ENTREGA con ambos; testigo: un tramo con las fechas en orden inverso («fuera de orden cronológico», abajo) sí es fallo',
      !!mb.ok && mb.ok.chat === C.b && mismoMinuto.length >= 1 && Lb.some(x => x.de === 'agente' && x.fecha === mismoMinuto[0].fecha) && Lb.some(x => x.de === 'contacto' && x.fecha === mismoMinuto[0].fecha), JSON.stringify([mb.err, Lb.map(x => x.fecha)]));

    // los selectores, con los nombres del servidor real
    const m3 = await llama(MS(C.grande, "{limite: 3}")), cur = m3.ok && m3.ok.anterior;
    const ant = await llama(MS(C.grande, "{limite: 3, antes: arg}"), cur), sig = await llama(MS(C.grande, "{limite: 3, despues: arg}"), ant.ok && ant.ok.siguiente);
    const alr = await llama(MS(C.grande, "{limite: 5, alrededor: arg}"), lg.ok.mensajes[10].id);
    const rg = await registro();
    chequea('hilo (red) · los selectores salen con los nombres del servidor real (`limite`, `antes`, `despues`, `alrededor`) y solo los pedidos; el ancla vuelve `marcado` y es el único; testigo: sin opciones no se manda ningún parámetro',
      ant.ok && sig.ok && alr.ok && rg.some(x => x.ruta === `/api/v1/chats/${C.a}/mensajes`) && rg.some(x => x.ruta === `/api/v1/chats/${C.grande}/mensajes?limite=3`) &&
      rg.some(x => x.ruta === `/api/v1/chats/${C.grande}/mensajes?limite=3&antes=${cur}`) && rg.some(x => x.ruta === `/api/v1/chats/${C.grande}/mensajes?limite=3&despues=${ant.ok.siguiente}`) &&
      rg.some(x => x.ruta === `/api/v1/chats/${C.grande}/mensajes?limite=5&alrededor=${lg.ok.mensajes[10].id}`) && alr.ok.mensajes.length === 5 && alr.ok.mensajes.filter(x => x.marcado).map(x => x.id).join() === lg.ok.mensajes[10].id &&
      L.every(x => x.marcado === false) && ant.ok.mensajes.length === 3, rg.map(x => x.ruta).join(' | '));
    chequea('hilo (red) · `Veta-API` y `no-store` NO se mandan en la petición (se comprueban en la respuesta); sí va el Bearer',
      pet.filter(x => /\/chats\//.test(x.url.pathname)).length >= 6 && pet.filter(x => /\/chats\//.test(x.url.pathname)).every(x => x.cab['veta-api'] === undefined && x.cab['cache-control'] !== 'no-store' && /^Bearer \S+$/.test(x.cab.authorization || '')) && pet.some(x => /\/chats\//.test(x.url.pathname)), String(pet.length));

    // clave de más o de menos: fallo con su código, sin datos; el testigo (sin deformar) entrega
    const mala = async (nombre, f, js) => { // cada deformación lleva su testigo en el mismo bloque: la MISMA llamada sin deformar sí se entrega
      const r = await con(f, js), t = await con(tal, js);
      chequea(`hilo (red) · ${nombre}: fallo {200, fallo} y NO se entrega nada; testigo: sin deformar, la misma llamada sí entrega`, sinDatos(r) && cod(r) === '200 fallo' && !!t.ok, JSON.stringify([r, t.err]).slice(0, 160)); return r;
    };
    const testigo = await con(tal, MS()), testigoC = await con(tal, CH());
    chequea('hilo (red) · testigo de las deformaciones: la respuesta sin tocar, pasando por el mismo desvío, SÍ se entrega (el fallo de abajo es por la deformación, no por el desvío)', testigo.ok && testigo.ok.mensajes.length === 11 && testigoC.ok && testigoC.ok.chat === C.a);
    await mala('clave desconocida en el tramo', d => ({...d, cuerpo: {...d.cuerpo, extra: 1}}), MS());
    await mala('clave desconocida en un mensaje', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map((m, i) => i === 3 ? {...m, lleva: 'x'} : m)}}), MS());
    await mala('falta una clave de un mensaje', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map((m, i) => { if (i !== 3) return m; const {marcado, ...r} = m; void marcado; return r; })}}), MS());
    await mala('clave desconocida en la cabecera', d => ({...d, cuerpo: {...d.cuerpo, telefono: '600000000'}}), CH());
    await mala('falta una clave de la cabecera', d => { const {hasta, ...r} = d.cuerpo; void hasta; return {...d, cuerpo: r}; }, CH());
    // valores fuera de lista
    await mala('`de` fuera de lista («sistema», en un mensaje con `autor` null para que ninguna otra regla lo atrape)', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map(m => m.de === 'agente' && m.texto !== null ? {...m, de: 'sistema'} : m)}}), MS());
    await mala('`tipo` fuera de lista («video»)', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map(m => m.tipo === 'imagen' ? {...m, tipo: 'video'} : m)}}), MS());
    await mala('un booleano que no lo es («omitido»: "no")', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map((m, i) => i === 2 ? {...m, omitido: 'no'} : m)}}), MS());
    await mala('`autor` con nombre en un mensaje de la agente', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map(m => m.de === 'agente' ? {...m, autor: 'Montse'} : m)}}), MS());
    await mala('`texto` null en un mensaje que no es omitido ni borrado', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map((m, i) => i === 0 ? {...m, texto: null} : m)}}), MS());
    await mala('`texto` sin las «» pegadas', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map((m, i) => i === 0 ? {...m, texto: 'hola'} : m)}}), MS());
    await mala('`fecha` que no es ISO de Madrid («Z»)', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map((m, i) => i === 0 ? {...m, fecha: '2026-11-20T10:05:00Z'} : m)}}), MS());
    await mala('mensajes fuera de orden cronológico', d => ({...d, cuerpo: {...d.cuerpo, mensajes: [...d.cuerpo.mensajes].reverse()}}), MS());
    await mala('un mensaje `marcado` sin haber pedido `alrededor`', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map((m, i) => i === 1 ? {...m, marcado: true} : m)}}), MS());
    await mala('`alrededor` pedido y marcado otro mensaje', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map(m => ({...m, marcado: m.id === lg.ok.mensajes[11].id}))}}), MS(C.grande, `{limite: 5, alrededor: '${lg.ok.mensajes[10].id}'}`));
    await mala('cursor que no es un cursor (no son 85 a-z2-7)', d => ({...d, cuerpo: {...d.cuerpo, anterior: 'abc'}}), MS(C.grande));
    await mala('`chat` de la respuesta distinto del pedido', d => ({...d, cuerpo: {...d.cuerpo, chat: C.b}}), MS());
    await mala('cabecera con `lleva` distinto de null (fase 1: «aún no se sirve»)', d => ({...d, cuerpo: {...d.cuerpo, lleva: 'Montse'}}), CH());
    await mala('cabecera con `desde` y `hasta` a medias', d => ({...d, cuerpo: {...d.cuerpo, hasta: null}}), CH());
    await mala('cuerpo que no es un objeto (una lista)', d => ({...d, crudo: '[]'}), MS());
    await mala('cuerpo que no es JSON', d => ({...d, crudo: '<html>ok</html>'}), CH());
    // el resto de la lista cerrada: cada regla con su deformación (la ÚNICA que la atrapa) y su testigo (la misma llamada sin deformar se entrega)
    const enMsg = (i, cambio) => d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map((x, j) => j === i ? {...x, ...cambio} : x)}}); // mensajes de `a`: 0 texto · 2 audio transcrito · 4 imagen omitida · 5 borrado · 6 audio omitido
    const cuerpo = cambio => d => ({...d, cuerpo: {...d.cuerpo, ...cambio}});
    const CUR = 'a'.repeat(85);
    await mala('`siguiente` con formato de cursor malo (el testigo trae `siguiente` null; `anterior` malo se prueba arriba)', cuerpo({siguiente: 'abc'}), MS(C.grande));
    await mala('`chat` de la CABECERA distinto del pedido (se pide uno y llega el de otro chat)', cuerpo({chat: C.b}), CH());
    await mala('ids de mensaje repetidos (el segundo con el id del primero)', d => ({...d, cuerpo: {...d.cuerpo, mensajes: d.cuerpo.mensajes.map((x, j) => j === 1 ? {...x, id: d.cuerpo.mensajes[0].id} : x)}}), MS());
    await mala('lista vacía con `anterior` que no es null', cuerpo({anterior: CUR}), MS(C.vacio));
    await mala('lista vacía con `siguiente` que no es null', cuerpo({siguiente: CUR}), MS(C.vacio));
    await mala('`transcrito` en un mensaje que no es audio (un texto)', enMsg(0, {transcrito: true}), MS());
    await mala('`transcrito` en un audio sin texto (omitido)', enMsg(6, {transcrito: true}), MS());
    await mala('`borrado` con tipo distinto de «otro» («texto»)', enMsg(5, {tipo: 'texto'}), MS());
    await mala('`borrado` y `omitido` a la vez', enMsg(5, {omitido: true}), MS());
    await mala('`texto` no null en un mensaje `omitido`', enMsg(4, {texto: '«hola»'}), MS());
    await mala('`texto` no null en un mensaje `borrado`', enMsg(5, {texto: '«hola»'}), MS());
    await mala('más mensajes que el `limite` pedido cuando es menor de 50 (4 con `limite` 3; el testigo trae 3 de 3)', d => ({...d, cuerpo: {...d.cuerpo, mensajes: [...d.cuerpo.mensajes, {...d.cuerpo.mensajes[d.cuerpo.mensajes.length - 1], id: 'a'.repeat(26)}]}}), MS(C.grande, '{limite: 3}'));
    await mala('`desde` posterior a `hasta` en la cabecera', d => ({...d, cuerpo: {...d.cuerpo, desde: d.cuerpo.hasta, hasta: d.cuerpo.desde}}), CH());
    await mala('`nombre` que no es string ni null (un número)', cuerpo({nombre: 42}), CH());
    await mala('`texto` sin la » final (con la « inicial)', enMsg(0, {texto: '«hola'}), MS());
    await mala('`id` de mensaje de 25 caracteres', enMsg(0, {id: 'a'.repeat(25)}), MS());
    await mala('`id` de mensaje con mayúsculas (26 caracteres, fuera de a-z2-7)', enMsg(0, {id: 'A'.repeat(26)}), MS());
    {
      const r = await con(d => ({...d, cuerpo: {...d.cuerpo, mensajes: [...lg.ok.mensajes, ...lg.ok.mensajes.slice(0, 1).map(m => ({...m, id: 'a'.repeat(26)}))]}}), MS(C.grande, '{limite: 50}'));
      chequea('hilo (red) · más mensajes que el `limite` (51 con `limite` 50): fallo {200, fallo}; testigo: 50 de 50 se entregan', sinDatos(r) && cod(r) === '200 fallo' && lg.ok.mensajes.length === 50 && ((await llama(MS(C.grande, '{limite: 50}'))).ok || {mensajes: []}).mensajes.length === 50, cod(r));
    }

    // las cabeceras de la respuesta
    const sinVeta = d => { const c = {...d.cab}; delete c['veta-api']; return {...d, cab: c}; };
    const veta2 = d => ({...d, cab: {...d.cab, 'veta-api': '2'}});
    const sinNoStore = d => ({...d, cab: {...d.cab, 'cache-control': 'max-age=60'}});
    const rv = [await con(veta2, MS()), await con(veta2, CH()), await con(sinNoStore, MS()), await con(sinNoStore, CH())];
    const sv = [await con(sinVeta, MS()), await con(sinVeta, CH())];
    chequea('hilo (red) · un `Veta-API` legible que no es «1», o un `Cache-Control` que no es no-store: fallo {200, fallo} sin datos, en las dos llamadas; testigo: con las dos cabeceras buenas se entrega',
      rv.every(r => sinDatos(r) && cod(r) === '200 fallo') && testigo.ok && testigoC.ok, rv.map(cod).join(' | '));
    chequea('hilo (red) · sin `Veta-API` (como llega entre orígenes: el navegador no deja leerla) pero con no-store SE ENTREGA; sin no-store no; testigo: «2» legible sí es fallo',
      sv.every(r => !!r.ok) && sv[0].ok.mensajes.length === 11 && sv[1].ok.chat === C.a && sinDatos(rv[2]) && sinDatos(rv[0]), sv.map(cod).join(' | '));
    const cn = await con(d => ({...d, cab: {...d.cab, 'cache-control': 'private, No-Store'}}), MS());
    chequea('hilo (red) · `no-store` se reconoce como directiva dentro de una lista y sin mirar mayúsculas («private, No-Store»); testigo: «max-age=60» no vale', cn.ok && cn.ok.mensajes.length === 11 && sinDatos(rv[2]));

    // sin caché: dos llamadas iguales = dos peticiones
    await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'}); await llama("VETA.api.entrar('agente@prueba.local', 'prueba-1234')");
    await llama(MS(C.grande, '{limite: 7}')); await llama(MS(C.grande, '{limite: 7}')); await llama(CH(C.b)); await llama(CH(C.b));
    const rc = await registro();
    chequea('hilo (red) · sin caché: dos llamadas iguales a mensajes() son dos peticiones, y dos a chat() también; testigo: una llamada distinta añade otra',
      rc.filter(x => x.ruta === `/api/v1/chats/${C.grande}/mensajes?limite=7`).length === 2 && rc.filter(x => x.ruta === `/api/v1/chats/${C.b}`).length === 2 && rc.length === 4 && (await llama(MS(C.grande, '{limite: 8}')), (await registro()).length === 5), rc.map(x => x.ruta).join(' | '));

    // errores: su codigo tal cual
    const e404 = [await llama(CH(C.ajeno)), await llama(CH(C.excluido)), await llama(MS(C.ajeno)), await llama(MS(C.a, `{alrededor: '${'a'.repeat(26)}'}`)), await llama(CH('a'.repeat(26)))];
    chequea('hilo (red) · 404: no_existe con su estado, también el de `alrededor` que no designa nada; testigo: el chat propio se entrega', e404.every(r => cod(r) === '404 no_existe' && r.ok === undefined) && (await llama(CH())).ok.chat === C.a, e404.map(cod).join(' | '));
    const e422 = [await llama(MS(C.grande, '{limite: 0}')), await llama(MS(C.grande, "{antes: 'x', despues: 'y'}")), await llama(MS(C.a, "{antes: 'zzz'}")), await llama(MS(C.a, "{despues: 'zzz'}"))];
    const cp = r => r.err && r.err.campos ? r.err.campos.map(c => c.campo).join(',') : '';
    chequea('hilo (red) · 422: datos_mal con sus `campos` (`query.limite`; `antes,despues`; `antes`; `despues`); testigo: el cursor bueno se acepta',
      e422.every(r => cod(r) === '422 datos_mal' && r.ok === undefined) && cp(e422[0]) === 'query.limite' && cp(e422[1]) === 'antes,despues' && cp(e422[2]) === 'antes' && cp(e422[3]) === 'despues' && (await llama(MS(C.grande, '{antes: arg}'), lg.ok.anterior)).ok, e422.map(cod).join(' | ') + ' ' + e422.map(cp).join('/'));
    forzar = '500'; const e500 = [await llama(CH()), await llama(MS())]; forzar = '503'; const e503 = [await llama(CH()), await llama(MS())]; forzar = null;
    chequea('hilo (red) · 500 y 503: `fallo` con su estado, en las dos llamadas; testigo: sin forzar se entrega', e500.every(r => cod(r) === '500 fallo' && r.ok === undefined) && e503.every(r => cod(r) === '503 fallo' && r.ok === undefined) && (await llama(MS())).ok, [...e500, ...e503].map(cod).join(' | '));
    const hayAntes = (await llama('VETA.api.haySesion()')).ok === true;
    const e401s = await con(d => ({...d, estado: 401, crudo: JSON.stringify({error: {codigo: 'segundo_paso', mensaje: 'x'}})}), CH());
    chequea('hilo (red) · 401 `segundo_paso` se entrega como tal (y cierra la sesión local); testigo: antes de él había sesión', hayAntes && cod(e401s) === '401 segundo_paso' && !(await llama('VETA.api.haySesion()')).ok);
    const e401 = [await llama(CH()), await llama(MS())];
    chequea('hilo (red) · sin sesión (token ya borrado): 401 sin_sesion en las dos llamadas; testigo: con sesión nueva se entrega', e401.every(r => cod(r) === '401 sin_sesion' && r.ok === undefined) && await (async () => { await llama("VETA.api.entrar('agente@prueba.local', 'prueba-1234')"); return !!(await llama(CH())).ok; })(), e401.map(cod).join(' | '));
    const sinCuerpo401 = await con(d => ({...d, estado: 401, crudo: ''}), MS());
    chequea('hilo (red) · un 401 sin cuerpo del contrato sale como sin_sesion; un 404 que no es del contrato (HTML) sale como fallo, no como «ya no está»', cod(sinCuerpo401) === '401 sin_sesion' && cod(await con(d => ({...d, estado: 404, crudo: '<html>no</html>'}), CH())) === '404 fallo');
    await llama("VETA.api.entrar('agente@prueba.local', 'prueba-1234')");
    await pg.close();

    // sin base: sin_api y ninguna petición (testigo: la página con base de arriba sí las hizo)
    const pm = await navegador.newPage(), peticiones = []; pm.on('request', r => { if (esApi(r)) peticiones.push(r.url()); });
    await pm.goto(`${app.url}/c/index.html`);
    const sa = await pm.evaluate(async c => { const o = []; for (const f of [() => VETA.api.chat(c), () => VETA.api.mensajes(c), () => VETA.api.mensajes(c, {limite: 5, alrededor: 'x'})]) { try { await f(); o.push({ok: true}); } catch (e) { o.push(e); } } return {o, activa: VETA.api.activa()}; }, C.a);
    chequea('hilo (red) · sin base (modo maqueta): chat() y mensajes() rechazan con {codigo: sin_api} y NO hacen ninguna petición a /api/; testigo: con base, las llamadas de arriba sí las hicieron',
      sa.activa === false && sa.o.length === 3 && sa.o.every(e => e && e.codigo === 'sin_api' && e.estado === 0) && peticiones.length === 0 && rc.length === 4 && pet.some(x => /\/chats\//.test(x.url.pathname)), JSON.stringify(sa) + ' ' + peticiones.length);

    // entre orígenes (la app en un puerto, la API en otro, como en producción): `Veta-API` no es legible porque el servidor no la expone (el real tampoco), `Cache-Control` sí
    const px = await navegador.newPage();
    await px.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    await px.goto(`${app.url}/c/index.html`);
    const cruza = js => px.evaluate(async cuerpo => { try { return {ok: await (new Function('VETA', 'return (' + cuerpo + ')'))(VETA)}; } catch (e) { return {err: e}; } }, js);
    await cruza("VETA.api.entrar('agente@prueba.local', 'prueba-1234')");
    const dir = await px.evaluate(async ([u, c]) => { const r = await fetch(u + '/api/v1/chats/' + c, {headers: {Authorization: 'Bearer ' + sessionStorage.getItem('veta_api_v1')}}); return {st: r.status, veta: r.headers.get('veta-api'), cc: r.headers.get('cache-control')}; }, [api.url, C.a]);
    const pi = await navegador.newPage(); // el mismo origen: la página servida por la propia API
    await pi.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    await pi.goto(`${api.url}/c/index.html`);
    await pi.evaluate(() => VETA.api.entrar('agente@prueba.local', 'prueba-1234'));
    const dirMismo = await pi.evaluate(async c => { const r = await fetch('/api/v1/chats/' + c, {headers: {Authorization: 'Bearer ' + sessionStorage.getItem('veta_api_v1')}}); return {st: r.status, veta: r.headers.get('veta-api'), cc: r.headers.get('cache-control')}; }, C.a);
    chequea('hilo (red) · entre orígenes `Veta-API` no se puede leer (null) aunque el servidor la mande, y `Cache-Control: no-store` sí; testigo: en el mismo origen sí se lee «1» (la condición de la prueba de abajo es real)',
      dir.st === 200 && dir.veta === null && dir.cc === 'no-store' && dirMismo.st === 200 && dirMismo.veta === '1' && dirMismo.cc === 'no-store', JSON.stringify([dir, dirMismo]));
    const g0 = await cruza(MS(C.grande)), anc = g0.ok ? g0.ok.mensajes[10].id : '';
    const xs = {cabecera: await cruza(CH()), reciente: await cruza(MS()), alrededor: await cruza(MS(C.grande, `{limite: 5, alrededor: '${anc}'}`)), limite: await cruza(MS(C.grande, '{limite: 3}')), antes: await cruza(MS(C.grande, `{antes: '${g0.ok && g0.ok.anterior}'}`))};
    chequea('hilo (red) · entre orígenes, sin `Veta-API` legible, las cinco llamadas buenas SE ENTREGAN (cabecera, tramo reciente, alrededor, limite, antes); testigo: un chat ajeno da su 404 por la misma vía',
      !!xs.cabecera.ok && xs.cabecera.ok.chat === C.a && !!xs.reciente.ok && xs.reciente.ok.mensajes.length === 11 && !!xs.alrededor.ok && xs.alrededor.ok.mensajes.filter(x => x.marcado).length === 1 && !!xs.limite.ok && xs.limite.ok.mensajes.length === 3 && !!xs.antes.ok && xs.antes.ok.mensajes.length === 50 &&
      cod(await cruza(CH(C.ajeno))) === '404 no_existe', Object.entries(xs).map(([k, r]) => k + ':' + cod(r)).join(' '));
    await px.close(); await pi.close();
  } finally { await navegador.close(); }
}

// Fase 3 del hilo, primera mitad («Pantalla», conexion/hilo/PLAN.md §2.3 y §3): #/chat/<chat> lee la cabecera y el tramo reciente y los pinta (c/js/pantallas/hilo.js). Sin cursores, sin `alrededor`, sin entrada desde Hoy.
// OJO, qué NO está medido en real (14 de 14 contra el servidor real el 1-dic-2026, chat con 50 mensajes): solo se vio `omitido` (2 de 50). `borrado`, `transcrito`, `nombre` null, `autor` null en un contacto y la lista vacía solo están probados aquí, contra el servidor falso
// (ver c/pruebas/LEEME.md); la fila 2 del REGISTRO sigue en «en conexión, simulación» (PLAN §1). Los rótulos «Audio», «Imagen», «Documento», «Transcrito», «Omitido» y «Borrado» son PROVISIONALES: no constan en hilo/PIDE.md, que no tiene sección de frases propuestas.
// El oráculo de lo que debe verse es la propia respuesta del servidor falso, leída con el token de la página; la hora la reescribe esta parte por su cuenta (no usa la de la app).
async function parteN(app, api) {
  const navegador = await chromium.launch(), errores = [], C = api.chats, MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const FALLO = 'Algo ha fallado de nuestro lado. Prueba otra vez en un rato.';
  // `deforma(cuerpo, ruta)`: cambia el JSON de 200 que llega a la página (la parte de `ruta` es 'cabecera' o 'mensajes'); `forzar`: 500|503 en las dos rutas; `lento`: ms de retraso
  const nueva = async (o = {}) => {
    await fetchP(api.url + '/_prueba/reiniciar', {method: 'POST'});
    const c = await navegador.newContext(), p = await c.newPage(); p.setDefaultTimeout(5000);
    p.vistas = []; p.pedidas = []; const pend = []; p.espera = () => Promise.all(pend);
    if (o.servidor !== false) await p.addInitScript(b => { window.VETA_API_BASE = b; }, api.url);
    p.on('pageerror', e => errores.push('pageerror: ' + e.message));
    p.on('request', r => { if (/\/api\/v1\/chats\//.test(new URL(r.url()).pathname)) p.pedidas.push(new URL(r.url())); });
    p.on('response', r => { const u = new URL(r.url()); if (/\/api\/v1\/chats\//.test(u.pathname)) pend.push(r.json().then(cuerpo => p.vistas.push({ruta: /\/mensajes$/.test(u.pathname) ? 'mensajes' : 'cabecera', estado: r.status(), cuerpo}), () => {})); });
    await p.route(u => /\/api\/v1\/chats\//.test(u.pathname), async ro => {
      const u = new URL(ro.request().url()); if (o.forzar) u.searchParams.set('forzar', o.forzar); if (o.lento) u.searchParams.set('lento', String(o.lento));
      if (!o.deforma) return ro.continue({url: u.toString()});
      const res = await ro.fetch({url: u.toString()}), cab = {...res.headers()}; delete cab['content-length'];
      const cuerpo = res.status() === 200 ? o.deforma(await res.json(), /\/mensajes$/.test(u.pathname) ? 'mensajes' : 'cabecera') : null;
      await ro.fulfill({status: res.status(), headers: cab, body: cuerpo ? JSON.stringify(cuerpo) : await res.text()});
    });
    await p.goto(`${app.url}/c/index.html`);
    if (o.servidor !== false) { await p.waitForSelector('#c-correo'); await p.fill('#c-correo', 'agente@prueba.local'); await p.fill('#c-clave-e', 'prueba-1234'); await p.click('[data-accion=entrar]'); await p.waitForFunction(() => location.hash === '#/inicio'); await p.waitForSelector('.r7-yo'); }
    return p;
  };
  const abre = async (p, chat) => { await p.evaluate(c => { location.hash = '#/chat/' + c; }, chat); await p.waitForSelector('.hl-hilo, .cn-estado:not([aria-busy=true])'); await p.espera(); };
  const filas = p => p.$$eval('.hl-hilo > .burbuja', l => l.map(b => { const t = q => { const n = b.querySelector(q); return n ? n.textContent : null; };
    return {lado: b.classList.contains('b-tu') ? 'agente' : b.classList.contains('b-otro') ? 'contacto' : '?', autor: t('.hl-autor'), texto: t('p'), rotulo: t('.hl-rotulo'), hora: t('.hl-hora')}; }));
  const oraculo = async (p, chat) => { const tok = await p.evaluate(() => sessionStorage.getItem('veta_api_v1')); return (await (await fetchP(`${api.url}/api/v1/chats/${chat}/mensajes`, {headers: {Authorization: 'Bearer ' + tok}})).json()); };
  const hora = iso => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d)/.exec(iso); return +m[3] + ' ' + MES3[+m[2] - 1] + ', ' + m[4]; };
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pantalla = p => p.innerText('.pant');
  try {
    const p = await nueva(); await abre(p, C.a);
    const orc = await oraculo(p, C.a), ms = orc.mensajes, dom = await filas(p), vistas = p.vistas, cab = vistas.find(v => v.ruta === 'cabecera');
    chequea('hilo (pantalla) · testigo: el instrumento ve el hilo (11 burbujas, la cabecera y el tramo llegaron con 200) y el servidor sirve las dos caras (contacto y agente) y mensajes distintos entre sí',
      ms.length === 11 && dom.length === 11 && !!cab && cab.estado === 200 && vistas.some(v => v.ruta === 'mensajes' && v.estado === 200) && ms.some(x => x.de === 'agente') && ms.some(x => x.de === 'contacto') && ms[0].texto !== ms[ms.length - 1].texto, JSON.stringify({dom: dom.length, ms: ms.length}));
    // el orden en que llegan y la burbuja según `de`
    chequea('hilo (pantalla) · los mensajes salen en el orden en que llegan y cada burbuja del lado que dice `de` (agente a la derecha .b-tu, contacto a la izquierda .b-otro)',
      igual(dom.map(f => [f.lado, f.texto, f.hora]), ms.map(x => [x.de, x.texto, hora(x.fecha)])) && dom[0].texto === ms[0].texto && dom[10].texto === ms[10].texto, JSON.stringify(dom.map(f => f.hora)));
    // `texto` tal cual
    chequea('hilo (pantalla) · `texto` se pinta TAL CUAL, con sus « » y sin envolverlo otra vez (testigo: llega con « » pegadas); un marcador como [teléfono] sale literal',
      ms.filter(x => x.texto !== null).every(x => /^«.*»$/.test(x.texto)) && dom.filter(f => f.texto !== null).every((f, i, l) => f.texto === ms.filter(x => x.texto !== null)[i].texto && !/^««|»»$/.test(f.texto)) &&
      dom[0].texto === '«Buenos días, vi el anuncio del piso de la calle Ejemplo.»' && dom[3].texto === '«Te escribo desde el [teléfono] de la oficina y quedamos.»', JSON.stringify(dom.map(f => f.texto)));
    // texto de un tercero (el contacto): se pinta como TEXTO, nunca como HTML. Se fuerza un servidor que manda marcas y entidades de verdad (el sembrado no las trae)
    const TRAMPA = '«Mira <b>x</b> &amp; <img src=x onerror="window.__xss=1"> y listo»', AUTOR_T = 'Clara <i>V</i> &amp; Co';
    const pe = await nueva({deforma: (d, r) => { if (r === 'mensajes') { d.mensajes[0].texto = TRAMPA; d.mensajes.forEach(x => { if (x.autor !== null) x.autor = AUTOR_T; }); } return d; }}); await abre(pe, C.a);
    const domE = await filas(pe), vE = pe.vistas.find(v => v.ruta === 'mensajes'), p0 = await pe.$eval('.hl-hilo p', e => e.innerHTML);
    chequea('hilo (pantalla) · el texto (y el autor) de un tercero con `<b>x</b>`, `&amp;` y una imagen con onerror se pinta como TEXTO LITERAL: el DOM trae esos caracteres tal cual, ningún elemento dentro de `.hl-hilo p` ni de `.hl-autor`, la entidad no se interpreta y no se ejecuta nada; testigo: lo que llegó SÍ trae las marcas, el HTML guardado las lleva escapadas y los demás textos salen igual',
      !!vE && vE.cuerpo.mensajes[0].texto === TRAMPA && vE.cuerpo.mensajes.filter(x => x.autor !== null).every(x => x.autor === AUTOR_T) && domE.length === 11 && domE[0].texto === TRAMPA && domE.filter(f => f.autor !== null).every(f => f.autor === AUTOR_T) &&
      (await pe.$$('.hl-hilo p *')).length === 0 && (await pe.$$('.hl-hilo .hl-autor *')).length === 0 && (await pe.$$('.hl-hilo b, .hl-hilo i, .hl-hilo img')).length === 0 && /&lt;b&gt;x&lt;\/b&gt; &amp;amp; &lt;img/.test(p0) &&
      (await pe.evaluate(() => window.__xss)) === undefined && igual(domE.slice(1).map(f => f.texto), dom.slice(1).map(f => f.texto)) && (await p.$$('.hl-hilo p *')).length === 0, JSON.stringify({p0, t: domE[0].texto}));
    // `texto: null` solo en omitidos y borrados, con su rótulo; el transcrito con el suyo y su texto
    const rot = dom.map(f => f.rotulo), nulos = ms.map((x, i) => x.texto === null ? i : -1).filter(i => i >= 0);
    chequea('hilo (pantalla) · `texto: null` (omitidos y borrado): burbuja sin texto y con su rótulo; el transcrito lleva su texto y su rótulo; el texto normal, ninguno',
      igual(nulos, [4, 5, 6, 7]) && nulos.every(i => dom[i].texto === null && !!dom[i].rotulo) && igual(rot, [null, null, 'Audio · Transcrito', null, 'Imagen · Omitido', 'Borrado', 'Audio · Omitido', 'Documento · Omitido', null, null, null]) &&
      dom[2].texto === ms[2].texto && ms[2].transcrito === true && ms.filter(x => x.transcrito).length === 1, JSON.stringify(rot));
    // `autor` solo si no es null
    const conAutor = ms.map(x => x.autor), pb = await nueva(); await abre(pb, C.b); const domB = await filas(pb), orcB = await oraculo(pb, C.b);
    chequea('hilo (pantalla) · `autor` solo si no es null: el contacto con nombre lo lleva en sus burbujas y las de la agente, ninguno; testigo: el chat de un contacto sin nombre (autor null en todos) no pinta ninguno ni la palabra «null»',
      igual(dom.map(f => f.autor), conAutor) && dom.filter(f => f.autor !== null).length === 6 && dom.filter(f => f.lado === 'agente').every(f => f.autor === null) && orcB.mensajes.every(x => x.autor === null) && domB.length === 4 && domB.every(f => f.autor === null) && !/null/.test(await pantalla(pb)), JSON.stringify({a: dom.map(f => f.autor), b: domB.map(f => f.autor)}));
    // la hora sin segundos: se fuerza un servidor que dé segundos de verdad (el real da :00)
    const ps = await nueva({deforma: (d, r) => { if (r === 'mensajes') d.mensajes.forEach(x => { x.fecha = x.fecha.replace(/:00\+0/, ':37+0'); }); return d; }}); await abre(ps, C.a);
    const domS = await filas(ps), vs = ps.vistas.find(v => v.ruta === 'mensajes');
    chequea('hilo (pantalla) · la hora sale sin segundos («20 nov, 10:05»); testigo: con un servidor que manda segundos (:37) la condición es real y la pantalla sigue sin ellos',
      !!vs && vs.cuerpo.mensajes.every(x => /:37\+0[12]:00$/.test(x.fecha)) && domS.length === 11 && domS.every((f, i) => f.hora === hora(ms[i].fecha)) && !/\d\d:\d\d:\d\d/.test(await pantalla(ps)) && !/\d\d:\d\d:\d\d/.test(await pantalla(p)) && dom[0].hora === '20 nov, 10:05', JSON.stringify(domS.map(f => f.hora)));
    // la cabecera con el nombre que llega
    chequea('hilo (pantalla) · la cabecera es el nombre que llega («Clara Ventura»); testigo: con nombre null (servicio sin nombre servible) la cabecera queda vacía, sin «null» ni nombre inventado',
      cab.cuerpo.nombre === 'Clara Ventura' && (await p.innerText('.cab-t')) === 'Clara Ventura' && (await pb.innerText('.cab-t')) === '' && !/null|undefined/.test(await pb.evaluate(() => document.querySelector('.cab').textContent)));
    // lista vacía (200): se dice que no hay mensajes y no se inventa nada
    const pv = await nueva(); await abre(pv, C.vacio); const tv = await pantalla(pv);
    chequea('hilo (pantalla) · lista vacía (200): «Aún no hay mensajes leídos de este contacto.» y ninguna burbuja; testigo: con mensajes (chat a) la frase no sale',
      (await oraculo(pv, C.vacio)).mensajes.length === 0 && tv.trim() === 'Aún no hay mensajes leídos de este contacto.' && (await pv.$$('.burbuja')).length === 0 && !/Aún no hay mensajes/.test(await pantalla(p)) && (await p.$$('.burbuja')).length === 11, JSON.stringify(tv));
    // dos llamadas, sin selectores (el tramo reciente)
    chequea('hilo (pantalla) · al abrir hace exactamente dos lecturas, la cabecera y el tramo reciente, este sin cursor, `alrededor` ni `limite`; testigo: las dos se hicieron',
      p.pedidas.length === 2 && p.pedidas.some(u => u.pathname === `/api/v1/chats/${C.a}` && u.search === '') && p.pedidas.some(u => u.pathname === `/api/v1/chats/${C.a}/mensajes` && u.search === ''), JSON.stringify(p.pedidas.map(u => u.pathname + u.search)));

    // ---- lo que no puede asomar (PLAN §3) ----
    const tp = await pantalla(p), html = await p.evaluate(() => document.querySelector('.pant').outerHTML), todo = await p.evaluate(() => document.body.outerHTML);
    chequea('hilo (pantalla) · sin responsable: `lleva` llega null y no sale ninguna línea de responsable ni «sin asignar» ni nada de «lleva»; testigo: lo que sí llega (nombre del contacto) está en la página',
      cab.cuerpo.lleva === null && !/sin asignar|asignad|responsable|\blleva\b|lo lleva|la lleva/i.test(tp + html) && /Clara Ventura/.test(tp), tp.slice(0, 80));
    chequea('hilo (pantalla) · ningún nombre del equipo ni de la cuenta: las burbujas de la agente no llevan autor y no sale «Laura», «Martí» ni el correo con el que se entró; testigo: el nombre del contacto sí sale en sus burbujas',
      dom.filter(f => f.lado === 'agente').length === 5 && dom.filter(f => f.lado === 'agente').every(f => f.autor === null) && dom.filter(f => f.lado === 'contacto' && f.autor === 'Clara Ventura').length === 6 && !/Laura|Martí|agente@prueba\.local/.test(tp + html));
    const pg = await nueva(); await abre(pg, C.grande); const tg = await pantalla(pg), ng = (await filas(pg)).length, vg = pg.vistas.find(v => v.ruta === 'mensajes');
    chequea('hilo (pantalla) · ningún «N de M» ni total ni hueco: con 50 mensajes de 130 (hay anteriores, llegó `anterior`) solo hay las 50 burbujas, ningún otro elemento en la lista y ni «de 130», ni «anteriores», ni «faltan», ni «…»; testigo: el tramo trae cursor y su texto lleva números',
      !!vg && vg.cuerpo.mensajes.length === 50 && typeof vg.cuerpo.anterior === 'string' && ng === 50 && (await pg.$$eval('.hl-hilo > *', l => l.every(x => x.classList.contains('burbuja')))) &&
      (() => { const sin = tg.replace(/Mensaje \d+ de la conversación larga\./g, ''); return !/\b\d+\s*(de|\/)\s*\d+\b/.test(sin) && !/130|anteriores|faltan|más mensajes|ver más|…/.test(sin); })() && /Mensaje 130 de la conversación larga\./.test(tg), tg.slice(0, 60));
    // la guarda general de PLAN §3 («número de página o total de mensajes»): fuera de las burbujas la pantalla no tiene NADA que decir cuando hay hilo; dentro, solo autor, texto, rótulo y hora
    const fuera = q => q.evaluate(() => { const c = document.querySelector('.pant-cuerpo').cloneNode(true); c.querySelectorAll('.burbuja').forEach(b => b.remove()); return {texto: c.textContent.replace(/\s+/g, ' ').trim(), atributos: c.querySelectorAll('[aria-label], [title], [alt], [data-n], [data-total]').length}; });
    const soloPartes = q => q.$$eval('.hl-hilo > .burbuja', l => l.length > 0 && l.every(b => [...b.children].every(h => h.matches('.hl-autor, p, .hl-rotulo, .hl-hora'))));
    const fp = await fuera(p), fg = await fuera(pg), fv = await fuera(pv);
    chequea('hilo (pantalla) · ningún total ni número suelto: con 11 mensajes y con 50 de 130 no hay fuera de las burbujas ni un texto ni un atributo con etiqueta, y cada burbuja trae solo autor, texto, rótulo y hora; testigo: con la lista vacía la misma medición SÍ ve su frase',
      fp.texto === '' && fg.texto === '' && fp.atributos === 0 && fg.atributos === 0 && (await soloPartes(p)) && (await soloPartes(pg)) && fv.texto === 'Aún no hay mensajes leídos de este contacto.', JSON.stringify({fp, fg, fv}));
    chequea('hilo (pantalla) · ninguna marca de «se redactó» y ningún «es tuyo»: nada de «redactado», «tuyo», «tu cartera» ni el «Tú ·» de la maqueta; testigo: el marcador [teléfono] llega y sale tal cual',
      /\[teléfono\]/.test(tp) && !/redact|tuyo|tuya|tu cartera|\bTú\b|\bmío\b/i.test(tp + html) && !/redact/i.test(await pb.evaluate(() => document.querySelector('.pant').outerHTML)));
    chequea('hilo (pantalla) · ningún identificador a la vista: ni el id de un mensaje ni el localizador del chat dentro de la pantalla; testigo: los ids existen y son de 26',
      ms.every(x => /^[a-z2-7]{26}$/.test(x.id)) && ms.every(x => !todo.includes(x.id)) && !html.includes(C.a));

    // ---- aislamiento entre sesiones (frontera 6 del backend: cada agente, su cartera): al salir y entrar no queda nada del hilo de la persona anterior ----
    // el servidor falso solo tiene una cuenta: la «otra cuenta» se simula con un servidor que, tras entrar de nuevo, sirve otro nombre y otros textos
    let cuenta = 1; const o2 = {deforma: (d, r) => { if (cuenta === 2) { if (r === 'cabecera') d.nombre = 'Otra Persona'; else d.mensajes.forEach((x, i) => { if (x.texto !== null) x.texto = '«Segunda cuenta ' + i + '»'; if (x.autor !== null) x.autor = 'Otra Persona'; }); } return d; }};
    const pa = await nueva(o2); await abre(pa, C.a);
    const antes = (await filas(pa)).length, nombre1 = await pa.innerText('.cab-t'), ped1 = pa.pedidas.length;
    await pa.evaluate(() => { location.hash = '#/inicio'; }); await pa.waitForSelector('.r7-yo');
    await pa.evaluate(c => { location.hash = '#/chat/' + c; }, C.a); await pa.waitForSelector('.hl-hilo');
    const repite = {burbujas: (await filas(pa)).length, pedidas: pa.pedidas.length, cargando: (await pa.$$('.cn-estado[aria-busy=true]')).length};
    chequea('hilo (pantalla) · testigo del aislamiento: dentro de la MISMA sesión un hilo ya leído se conserva (volver a él lo pinta en seguida y no vuelve a pedir nada)',
      antes === 11 && nombre1 === 'Clara Ventura' && ped1 === 2 && repite.burbujas === 11 && repite.pedidas === 2 && repite.cargando === 0, JSON.stringify({antes, nombre1, ped1, repite}));
    await pa.evaluate(() => { location.hash = '#/cuenta'; }); await pa.waitForSelector('[data-accion=cierra-sesion]'); await pa.click('[data-accion=cierra-sesion]'); await pa.waitForFunction(() => location.hash === '#/entrar'); await pa.waitForSelector('#c-correo');
    const tras1 = await pa.evaluate(() => ({burbujas: document.querySelectorAll('.burbuja').length, texto: document.body.innerText, html: document.body.outerHTML}));
    cuenta = 2; o2.lento = 1500;
    await pa.fill('#c-correo', 'agente@prueba.local'); await pa.fill('#c-clave-e', 'prueba-1234'); await pa.click('[data-accion=entrar]'); await pa.waitForFunction(() => location.hash === '#/inicio'); await pa.waitForSelector('.r7-yo');
    await pa.evaluate(c => { location.hash = '#/chat/' + c; }, C.a);
    const cargando2 = await pa.waitForSelector('.cn-estado[aria-busy=true]', {timeout: 1200}).then(() => true, () => false);
    const mientras = await pa.evaluate(() => ({burbujas: document.querySelectorAll('.burbuja').length, texto: document.body.innerText, html: document.body.outerHTML, cab: (document.querySelector('.cab-t') || {}).textContent}));
    const hasta = pa.pedidas.length; await pa.waitForSelector('.hl-hilo', {timeout: 5000}).catch(() => {}); await pa.espera();
    const dom2 = await filas(pa), txt2 = await pa.evaluate(() => document.body.innerText);
    chequea('hilo (pantalla) · al salir no queda hilo en la pantalla ni en el DOM; al entrar otra cuenta y abrir el mismo chat dice «Cargando…» sin ninguna burbuja ni nada de la anterior (ni «Clara Ventura» ni sus textos), lo vuelve a pedir y pinta lo de la nueva; testigo: lo de la nueva cuenta sí sale y lo anterior sí estaba antes de salir',
      antes === 11 && tras1.burbujas === 0 && !/Clara Ventura|Buenos días/.test(tras1.texto + tras1.html) &&
      cargando2 === true && mientras.burbujas === 0 && !/Clara Ventura|Buenos días|\[teléfono\]/.test(mientras.texto + mientras.html) && mientras.cab === '' && hasta === 4 &&
      dom2.length === 11 && dom2.every(f => f.texto === null || /^«Segunda cuenta \d+»$/.test(f.texto)) && (await pa.innerText('.cab-t')) === 'Otra Persona' && !/Clara Ventura|Buenos días/.test(txt2) && pa.pedidas.length === 4,
      JSON.stringify({antes, tras1: tras1.burbujas, cargando2, mientras: mientras.burbujas, cab: mientras.cab, hasta, n2: dom2.length, ped: pa.pedidas.length}));

    // ---- mientras carga y si falla: las frases de Hoy ----
    const pl = await nueva({lento: 1500}); await pl.evaluate(c => { location.hash = '#/chat/' + c; }, C.a); await pl.waitForSelector('.cn-estado[aria-busy=true]');
    const cargando = await pantalla(pl), burbujasMientras = (await pl.$$('.burbuja')).length; await pl.waitForSelector('.hl-hilo');
    chequea('hilo (pantalla) · mientras carga dice «Cargando…» y no pinta ningún mensaje; testigo: al llegar los datos, el hilo se pinta (11 burbujas) y «Cargando…» se va',
      cargando.trim() === 'Cargando…' && burbujasMientras === 0 && (await pl.$$('.burbuja')).length === 11 && !/Cargando/.test(await pantalla(pl)));
    const pf = await nueva({forzar: '503'}); await pf.evaluate(c => { location.hash = '#/chat/' + c; }, C.a); await pf.waitForSelector('.cn-estado[role=alert]');
    const tf = await pantalla(pf);
    chequea('hilo (pantalla) · si falla (503): la frase neutra de Hoy y «Probar otra vez», ni un mensaje pintado ni cabecera con nombre; testigo: sin fallo el hilo sí sale (arriba)',
      tf.includes(FALLO) && /Probar otra vez/.test(tf) && (await pf.$$('.burbuja')).length === 0 && !/Clara Ventura/.test(await pf.evaluate(() => document.body.innerText)), JSON.stringify(tf));

    // ---- en maqueta la ruta no existe ----
    const m = await nueva({servidor: false}); await CAMINO(m); await m.evaluate(c => { location.hash = '#/chat/' + c; }, C.a); await m.waitForTimeout(400);
    const rm = await m.evaluate(c => ({res: VETA.resuelve('chat/' + c), pant: !!(VETA.pantallas && VETA.pantallas.CN3), hash: location.hash, activa: VETA.api.activa()}), C.a);
    const rc = await p.evaluate(c => { const r = VETA.resuelve('chat/' + c); return {cod: r && r.def.cod, pant: !!VETA.pantallas.CN3, redir: VETA.redirige('chat/' + c)}; }, C.a);
    chequea('hilo (pantalla) · en maqueta (sin base) la ruta `chat/<chat>` no existe: no resuelve, no hay pantalla, no se pinta hilo y no se pide nada a /api/; testigo: con servidor la misma ruta resuelve a CN3 y se deja pasar',
      rm.activa === false && rm.res === null && rm.pant === false && (await m.$$('.hl-hilo')).length === 0 && m.pedidas.length === 0 && rc.cod === 'CN3' && rc.pant === true && rc.redir === 'chat/' + C.a, JSON.stringify({rm, rc}));
    const malas = await p.evaluate(c => ['chat/' + c + 'x', 'chat/' + c.slice(1), 'chat/' + c.slice(1) + '1', 'chat/' + c + '/mensajes', 'chat/', 'chat'].map(r => VETA.redirige(r)), C.a);
    chequea('hilo (pantalla) · con servidor solo pasa un localizador de 26 a-z2-7: uno de 27, de 25, con un 1, con cola o sin él van a Inicio; testigo: el bueno pasa',
      malas.every(r => r === 'inicio') && rc.redir === 'chat/' + C.a, JSON.stringify(malas));
    chequea('sin errores de página en toda la parte N', errores.length === 0, errores.slice(0, 3).join(' | '));
  } finally { await navegador.close(); }
}

// «todas bien» solo sale por aquí cuando `completo` es true: el guion llegó al final de TODAS sus partes (A..N) sin lanzar.
// Cualquier otra salida (límite global, HUMO_SOLO, excepción, autoprueba) imprime otra cosa.
let completo = false;
const informe = () => {
  console.log(filas.join('\n'));
  console.log(fallos ? `\nHUMO: ${fallos} comprobación(es) fallan.` : `\nHUMO: ${filas.length} comprobaciones, todas bien.`);
};
const informeIncompleto = s => { // sin «todas bien»; no hay fuente fiable del total de la corrida completa, así que solo las hechas
  const f = filas.filter(x => x.startsWith('FALLA'));
  if (f.length) console.log(f.join('\n'));
  console.log(`\nHUMO: INCOMPLETO: ${filas.length} comprobaciones hechas, límite global agotado (${s} s)` + (fallos ? `; ${fallos} FALLA` : ''));
};
const TOPE_S = Number(process.env.HUMO_TOPE_S) > 0 ? Number(process.env.HUMO_TOPE_S) : 600; // límite global; HUMO_TOPE_S lo cambia
setTimeout(() => { informeIncompleto(TOPE_S); process.exit(2); }, TOPE_S * 1000).unref(); // unref: no alarga una corrida buena

(async () => {
  const sApp = await arranca({puerto: 0}); // sirve la raíz del repo como estáticos (la app); la API falsa va aparte, en otro origen
  const sApi = await arranca({puerto: 0, origen: sApp.url});
  try {
    if (process.env.HUMO_AUTOPRUEBA === 'cuelgue') { // autoprueba del arnés: deja una conexión abierta a medias y comprueba que el proceso termina igual
      const sock = require('net').connect(sApp.puerto, '127.0.0.1'); sock.on('error', () => {});
      await new Promise(r => sock.on('connect', r)); sock.write('POST /_prueba/cambia HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n{"id":'); // petición activa a medias (cuerpo que no llega): ni está ociosa ni se cierra sola
      chequea('autoprueba: conexión colgada contra el servidor falso (el proceso debe terminar igualmente)', true);
    } else if (process.env.HUMO_AUTOPRUEBA === 'tope') { // autoprueba del tope: relanza el humo con un tope corto y exige rc 2, INCOMPLETO y ni rastro de «todas bien»
      const o = await new Promise(r => require('child_process').execFile(process.execPath, [__filename], {env: {...process.env, HUMO_AUTOPRUEBA: '', HUMO_TOPE_S: '3'}, timeout: 60000}, (e, so, se) => r({rc: e ? (e.code === undefined ? -1 : e.code) : 0, t: so + se})));
      chequea('autoprueba tope: con tope corto sale rc 2, dice INCOMPLETO y no dice «todas bien»', o.rc === 2 && /HUMO: INCOMPLETO: \d+ comprobaciones hechas/.test(o.t) && !/todas bien/.test(o.t), JSON.stringify({rc: o.rc, fin: o.t.slice(-200)}));
    } else {
    if (process.env.HUMO_SOLO === 'E') { await parteE(sApp, sApi); throw new Error('HUMO_SOLO=E: solo la fase 2 (para mutantes; no vale como humo)'); }
    if (process.env.HUMO_SOLO === 'J') { await parteJ(sApp, sApi); throw new Error('HUMO_SOLO=J: solo la fase 7 (para mutantes; no vale como humo)'); }
    if (process.env.HUMO_SOLO === 'L') { await parteL(sApi); throw new Error('HUMO_SOLO=L: solo el hilo, fase 1 (para mutantes; no vale como humo)'); }
    if (process.env.HUMO_SOLO === 'M') { await parteM(sApp, sApi); throw new Error('HUMO_SOLO=M: solo el hilo, fase 2 (para mutantes; no vale como humo)'); }
    if (process.env.HUMO_SOLO === 'N') { await parteN(sApp, sApi); throw new Error('HUMO_SOLO=N: solo el hilo, fase 3a (para mutantes; no vale como humo)'); }
    if (process.env.HUMO_SOLO === 'K') { await parteK(sApp, sApi); throw new Error('HUMO_SOLO=K: solo Cuenta C1/C2 (para mutantes; no vale como humo)'); }
    if (process.env.HUMO_SOLO === 'I') { await parteI(sApp, sApi); throw new Error('HUMO_SOLO=I: solo la fase 6 (para mutantes; no vale como humo)'); }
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
    await parteG(sApp, sApi);
    await parteH(sApp, sApi);
    await parteI(sApp, sApi);
    await parteJ(sApp, sApi);
    await parteK(sApp, sApi);
    await parteL(sApi);
    await parteM(sApp, sApi);
    await parteN(sApp, sApi);
    completo = true;
    }
  } catch (e) { chequea('el guion no debe lanzar', false, e && e.message); }
  finally {
    const auto = process.env.HUMO_AUTOPRUEBA; // la autoprueba no es el humo: no puede decir «todas bien»
    if (auto) { console.log(filas.join('\n')); console.log(`\nHUMO: autoprueba ${auto}: ${fallos ? 'FALLA' : 'bien'} (no es el humo completo)`); }
    else if (completo) informe(); // el informe sale ANTES de cerrar: un cierre que se cuelga no puede taparlo
    else { console.log(filas.join('\n')); console.log(`\nHUMO: INCOMPLETO: ${filas.length} comprobaciones hechas, el guion no llegó al final${fallos ? `; ${fallos} FALLA` : ''}`); }
    const rc = fallos ? 1 : (auto || completo ? 0 : 1);
    try { await Promise.race([Promise.allSettled([sApp.cierra(), sApi.cierra()]), new Promise(r => setTimeout(r, 6000))]); } catch (e) { /* el rc sale igual */ }
    process.exit(rc);
  }
})();
