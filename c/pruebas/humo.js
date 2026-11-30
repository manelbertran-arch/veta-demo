#!/usr/bin/env node
/* Humo de la fase 0 (conexión de Hoy). Uso: node c/pruebas/humo.js   (sale 0 si todo pasa, 1 si algo falla)
   A) la app SIN API_BASE llega a Hoy de la maqueta, pinta tarjetas, no pide nada a /api/ y no da errores de consola.
   B) el servidor falso (sin app) cumple lo que las fases siguientes necesitan: sesión → hoy → 401 → errores forzados.
   Solo módulos de serie y Playwright global; sin npm install. No toca nada fuera de c/pruebas/. */
'use strict';
const {arranca} = require('./servidor_falso.js');
const {chromium} = require('playwright');

const filas = []; let fallos = 0;
const chequea = (nombre, ok, detalle = '') => { filas.push(`${ok ? 'OK ' : 'FALLA'} ${nombre}${detalle ? ' · ' + detalle : ''}`); if (!ok) fallos++; };
const ONCE = ['id', 'orden', 'tipo', 'nombre', 'motivo', 'estado', 'cita', 'borrador', 'borrador_integro', 'borrador_sello', 'audio_revisado'];

async function parteA(base) {
  const navegador = await chromium.launch(), peticionesApi = [], errores = [];
  try {
    const pg = await navegador.newPage();
    pg.on('request', r => { if (/\/api\//.test(new URL(r.url()).pathname)) peticionesApi.push(r.method() + ' ' + r.url()); });
    pg.on('pageerror', e => errores.push('pageerror: ' + e.message));
    pg.on('console', m => { if (m.type() === 'error') errores.push('console.error: ' + m.text()); });
    pg.on('requestfailed', r => errores.push('requestfailed: ' + r.url()));
    pg.on('response', r => { if (r.status() >= 400) errores.push(`HTTP ${r.status()}: ${r.url()}`); });
    await pg.goto(`${base}/c/index.html`);
    // camino a Hoy de la agente: portada → «Castellano» → «Soy agente» → #/inicio (Hoy)
    await pg.click('[data-accion=idioma][data-l=es]');
    await pg.waitForFunction(() => location.hash === '#/entrar');
    await pg.click('[data-accion=papel][data-de=laura]');
    await pg.waitForFunction(() => location.hash === '#/inicio');
    await pg.waitForSelector('article.hy-tj');
    const n = await pg.$$eval('article.hy-tj', e => e.length);
    const saludo = await pg.innerText('.r7-hola-t'), frase = await pg.innerText('.r7-hola-f');
    const sinApiBase = await pg.evaluate(() => typeof window.API_BASE === 'undefined' && !(window.VETA && VETA.API_BASE));
    chequea('app sin API_BASE: llega a Hoy (#/inicio) y pinta tarjetas', n > 0, `${n} tarjetas · «${saludo}» · «${frase}»`);
    chequea('app sin API_BASE: no está definido API_BASE', sinApiBase);
    chequea('app sin API_BASE: ninguna petición a /api/', peticionesApi.length === 0, peticionesApi.join(' | '));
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

(async () => {
  const sApp = await arranca({puerto: 0}); // sirve la raíz del repo como estáticos (la app); la API falsa va aparte, en otro origen
  const sApi = await arranca({puerto: 0, origen: sApp.url});
  try {
    await parteA(sApp.url);
    // CORS con origen exacto: se comprueba aquí, con el servidor que sí lo tiene configurado
    let r = await fetch(sApi.url + '/api/v1/hoy', {method: 'OPTIONS', headers: {Origin: sApp.url, 'Access-Control-Request-Method': 'GET'}});
    chequea('OPTIONS con origen exacto: lo permite; con otro, no', r.headers.get('access-control-allow-origin') === sApp.url && !(await fetch(sApi.url + '/api/v1/hoy', {method: 'OPTIONS', headers: {Origin: 'http://otro.test'}})).headers.get('access-control-allow-origin'));
    await parteB(sApi);
  } catch (e) { chequea('el guion no debe lanzar', false, e && e.message); }
  finally { await sApp.cierra(); await sApi.cierra(); }
  console.log(filas.join('\n'));
  console.log(fallos ? `\nHUMO: ${fallos} comprobación(es) fallan.` : `\nHUMO: ${filas.length} comprobaciones, todas bien.`);
  process.exit(fallos ? 1 : 0);
})();
