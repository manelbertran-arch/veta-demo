#!/usr/bin/env node
/* Servidor FALSO del API v1 de Veta (arnés de pruebas, fase 0 de la conexión de Hoy).
   Imita NUESTRA LECTURA del contrato de `app_frontend/conexion/hoy_agente/PIDE.md` §5 ter y §6 (backend @ 3dc4b8c6).
   No es el servidor real: no demuestra nada del backend. Solo módulos de serie de Node.

   Uso:   node c/pruebas/servidor_falso.js [puerto] [--origen=http://localhost:8080] [--raiz=<carpeta>]
          puerto 0 o sin puerto = uno libre. Sirve también los estáticos de la raíz del repo (para app y API en
          orígenes distintos se arranca dos veces, en dos puertos, y a la API se le da --origen = el de la app).
   Cuenta de pruebas:  agente@prueba.local / prueba-1234    (sinalta@prueba.local / prueba-1234 → 401 segundo_paso)
   Forzar un error:    ?forzar=401|404|409|422|500|503 en la URL, o cabecera X-Forzar. Con &motivo=<motivo> se pone el `motivo`.
   401 no contractual: ?forzar=401&crudo=html|vacio|detail (cuerpo HTML, vacío o {"detail":..}, sin `error`).
   Respuesta lenta:    ?lento=<ms> (máx. 5000) retrasa la respuesta de cualquier ruta /api/v1/ (para carreras).
   El hilo (fase 1 «Arnés» de conexion/hilo/PLAN.md): GET chats/{chat} y GET chats/{chat}/mensajes?limite&antes|despues|alrededor, con la forma de chats.md y chats_mensajes.md COMPARADA con
   el servidor real (clientes.py, 1-dic-2026); donde el papel y el real difieren manda el real. Pre-token de segundo paso (SIN CONTRATO): `Bearer pre_2fa_prueba` → 401 segundo_paso en estas rutas.
   Extras de prueba (NO son del contrato):  POST /_prueba/reiniciar · GET /_prueba/registro · GET /_prueba/pega/wa · POST /_prueba/cambia {id, texto?, estado?, sin_telefono?} · POST /_prueba/fraccion {on}
   Lo que el contrato no da va marcado `// SIN CONTRATO`. `cita` = la del servidor real: {texto « », fecha ISO con zona, mensaje, chat} o null. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const CTYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8'};
const sha = t => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
// marca de redacción, entera o truncada (hoy_borrador.md: `[teléfono]`, `[correo]`, `[dirección]`, `[teléfono…`). Distingue mayúsculas y tilde: `[Teléfono]` y `[telefono]` NO son marcas (texto de la agente).
const SELLO_MAL = /\[(teléfono|correo|dirección|cuenta)\]?/; // `cuenta`: SIN CONTRATO (el contrato no la nombra)
const TEL = /\d{3}[ .]?\d{3}[ .]?\d{3}/g, redacta = x => String(x).replace(TEL, '[teléfono]'); // SIN CONTRATO: la forma de «dato» que se redacta (aquí, un teléfono)

// ---- los datos: tres tarjetas inventadas, once claves, sin euros ----
const ID = {a: 'k3j5q7m2x4v6b2n4c6d2f4g6h2', b: 'p2q3r4s5t6u7a2b3c4d5e6f7g2', c: 'm7n6b5v4c3x2z7l6k5j4h3g2f4'};
const TEXTO_A = 'Hola Clara, te escribo por el piso de la calle Ejemplo. ¿Te va bien verlo el jueves por la tarde?';
const TEXTO_B = 'Hola Oriol, he escuchado tu audio. Te confirmo los detalles del piso en cuanto los tenga.';
const TEXTO_C = 'Hola Berta, ¿cómo va todo? Quedamos en hablar esta semana del piso.';
const semilla = () => [
  {id: ID.a, orden: 1, tipo: 'seller', nombre: 'Clara Ventura', motivo: 'Señal fresca (últimos 7 días)', estado: 'pendiente',
    cita: {texto: '«¿Sigue disponible el piso de la calle Ejemplo? Me interesa verlo.»', fecha: '2026-11-27T18:42:00+01:00', mensaje: 'x7k2m4q6v5b3n2c4x6z7l5k3j2', chat: 'h3f5d7b2n4m6q2w5e3r7t4y6u2'}, // `cita` como la sirve el real: {texto con « », fecha ISO con zona, mensaje, chat} o null, clave siempre presente (valores inventados)
    borrador: TEXTO_A, borrador_integro: true, borrador_sello: sha(TEXTO_A), audio_revisado: null, _crudo: TEXTO_A},
  {id: ID.b, orden: 2, tipo: 'revisar_audio', nombre: 'Oriol Sala', motivo: 'Seguimiento', estado: 'pendiente',
    cita: {texto: '«Te dejo un audio con lo que necesitamos.»', fecha: '2026-11-26T10:05:00+01:00', mensaje: 'b4n7v2c6x5z3l7k2j5h4g6f3d2', chat: 'j6k3l5m2n4b7v3c5x2z6a4s7d3'},
    borrador: TEXTO_B, borrador_integro: true, borrador_sello: sha(TEXTO_B), audio_revisado: false, _crudo: TEXTO_B},
  {id: ID.c, orden: 3, tipo: 'seller', nombre: 'Berta Roca', motivo: null, estado: 'pendiente',
    cita: null, borrador: TEXTO_C, borrador_integro: true, borrador_sello: null, audio_revisado: null, _crudo: TEXTO_C}
];
const CLAVES = ['id', 'orden', 'tipo', 'nombre', 'motivo', 'estado', 'cita', 'borrador', 'borrador_integro', 'borrador_sello', 'audio_revisado'];
const tarjeta = t => Object.fromEntries(CLAVES.map(k => [k, t[k]]));
const FRAC = {on: true}; // `actualizado` y `enviado_en` llevan microsegundos como el real (`13:07:00.939164+01:00`); la fracción es opcional para la app: /_prueba/fraccion {on:false} la quita
const madrid = (d = new Date(), frac = FRAC.on) => { // ISO con desplazamiento de Madrid
  const p = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'medium'}).format(d).replace(' ', 'T') + (frac ? '.' + String(d.getMilliseconds()).padStart(3, '0') + '164' : '');
  const off = Math.round((new Date(d.toLocaleString('en-US', {timeZone: 'Europe/Madrid'})) - new Date(d.toLocaleString('en-US', {timeZone: 'UTC'}))) / 36e5);
  return p + (off < 0 ? '-' : '+') + String(Math.abs(off)).padStart(2, '0') + ':00';
};
const iso = d => madrid(d, false);

// ---- el hilo: seis chats inventados (A y B son los de `cita.chat` de las tarjetas); orden cronológico, claves de chats_mensajes.md ----
const ALFA = 'abcdefghijklmnopqrstuvwxyz234567';
const b32 = buf => [...Buffer.from(buf)].map(x => x.toString(2).padStart(8, '0')).join('').match(/.{1,5}/g).map(g => ALFA[parseInt(g.padEnd(5, '0'), 2)]).join('');
const deb32 = s => Buffer.from([...s].map(c => ALFA.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g).map(g => parseInt(g, 2)));
const loc = t => b32(crypto.createHash('sha256').update(t).digest()).slice(0, 26); // localizador opaco de 26 a-z2-7
const CHAT = {a: 'h3f5d7b2n4m6q2w5e3r7t4y6u2', b: 'j6k3l5m2n4b7v3c5x2z6a4s7d3', grande: loc('hilo-grande'), vacio: loc('hilo-vacio'), ajeno: loc('hilo-ajeno'), excluido: loc('hilo-excluido')};
const MSG_A = 'x7k2m4q6v5b3n2c4x6z7l5k3j2', MSG_B = 'b4n7v2c6x5z3l7k2j5h4g6f3d2'; // `cita.mensaje` de las tarjetas A y B
const PRE_TOKEN = 'pre_2fa_prueba'; // SIN CONTRATO: el pre-token de quien aún no ha dado el segundo paso (el real lo distingue por su reclamo `etapa`)
const m = (de, fecha, tipo, texto, x = {}) => ({de, fecha, tipo, texto: texto === null ? null : `«${texto}»`, transcrito: false, omitido: false, borrado: false, ...x});
const HILOS = (() => {
  const grande = Array.from({length: 130}, (_, i) => { const f = new Date(Date.UTC(2026, 9, 1, 7, 0) + i * 6 * 36e5), c = i % 2 === 0; // 1-oct → 2-nov: cruza el cambio de hora
    return i % 25 === 3 ? m('contacto', iso(f), 'imagen', null, {omitido: true}) : m(c ? 'contacto' : 'agente', iso(f), 'texto', `Mensaje ${i + 1} de la conversación larga.`); });
  const hilos = {
    [CHAT.a]: {nombre: 'Clara Ventura', mensajes: [
      m('contacto', '2026-11-20T10:05:00+01:00', 'texto', 'Buenos días, vi el anuncio del piso de la calle Ejemplo.'),
      m('agente', '2026-11-20T10:12:00+01:00', 'texto', 'Hola Clara, claro. ¿Cuándo te va bien que te llame?'),
      m('contacto', '2026-11-20T10:20:00+01:00', 'audio', 'Mañana por la tarde me va mejor, a partir de las cinco.', {transcrito: true}),
      m('agente', '2026-11-21T17:30:00+01:00', 'texto', 'Te escribo desde el [teléfono] de la oficina y quedamos.'),
      m('contacto', '2026-11-22T09:00:00+01:00', 'imagen', null, {omitido: true}),
      m('contacto', '2026-11-22T09:03:00+01:00', 'otro', null, {borrado: true}),
      m('agente', '2026-11-22T12:40:00+01:00', 'audio', null, {omitido: true}),
      m('agente', '2026-11-23T11:00:00+01:00', 'documento', null, {omitido: true}),
      m('contacto', '2026-11-24T19:15:00+01:00', 'texto', 'Gracias. ¿Y el jueves por la tarde podría verlo?'),
      m('contacto', '2026-11-27T18:42:00+01:00', 'texto', '¿Sigue disponible el piso de la calle Ejemplo? Me interesa verlo.', {id: MSG_A}),
      m('agente', '2026-11-27T19:02:00+01:00', 'texto', 'Sí, sigue disponible. Te propongo el jueves a las 18:00.')]},
    [CHAT.b]: {nombre: null, mensajes: [ // contacto sin nombre servible: `autor` null también en sus mensajes
      m('contacto', '2026-11-25T16:00:00+01:00', 'texto', 'Hola, soy yo otra vez.'),
      m('contacto', '2026-11-26T10:05:00+01:00', 'audio', 'Te dejo un audio con lo que necesitamos.', {transcrito: true, id: MSG_B}),
      m('agente', '2026-11-26T10:30:00+01:00', 'texto', 'He escuchado tu audio. Te confirmo los detalles en cuanto los tenga.'),
      m('contacto', '2026-11-26T10:30:00+01:00', 'texto', 'Perfecto, quedo a la espera.')]}, // mismo minuto que el anterior: el orden dentro del minuto no es fiable
    [CHAT.grande]: {nombre: 'Berta Roca', mensajes: grande},
    [CHAT.vacio]: {nombre: 'Marta Soler', mensajes: []},
    [CHAT.ajeno]: {nombre: 'Persona Ajena', ajeno: true, mensajes: [m('contacto', '2026-11-20T10:00:00+01:00', 'texto', 'Esto es de otra agente.')]},
    [CHAT.excluido]: {nombre: 'Persona Excluida', excluido: true, mensajes: [m('contacto', '2026-11-20T10:00:00+01:00', 'texto', 'Este contacto no se lee.')]}};
  for (const [c, h] of Object.entries(hilos)) h.mensajes.forEach((x, i) => { x.id = x.id || loc(`${c}:${i}`); });
  return hilos;
})();
// cursor opaco de 85 a-z2-7 (53 bytes: versión, posición y sello ligado al chat); nada legible, nada de otro chat
const SECRETO = crypto.randomBytes(32), sello = (chat, pos) => crypto.createHmac('sha384', SECRETO).update(`${chat}|${pos}`).digest();
const cursor = (chat, pos) => { const b = Buffer.alloc(5); b[0] = 1; b.writeUInt32BE(pos, 1); return b32(Buffer.concat([b, sello(chat, pos)])); };
const abreCursor = (chat, c, n) => { if (!/^[a-z2-7]{85}$/.test(c)) return null; const b = deb32(c); if (b32(b) !== c || b[0] !== 1) return null; const pos = b.readUInt32BE(1);
  return pos < n && crypto.timingSafeEqual(b.subarray(5), sello(chat, pos)) ? pos : null; };
const VOCAB_ESTADO = ['hecha', 'para-manana', 'mal', 'no-hace-falta', 'resuelto'], VOCAB_RES = ['reply', 'visit', 'exclusive', 'none'], ALCANCES = ['siempre', 'solo_este_cliente', 'vez'];
const MENSAJE_422 = 'El cuerpo no es un JSON válido.';

function arranca({puerto = 0, origen = '', raiz = path.resolve(__dirname, '..', '..')} = {}) {
  let tarjetas, tokens, vales, registro;
  const reinicia = () => { FRAC.on = true; tarjetas = semilla(); tokens = new Set(); vales = new Map(); registro = []; };
  reinicia();

  const srv = http.createServer((req, res) => {
    const chunks = []; let tam = 0;
    req.on('data', c => { tam += c.length; if (tam < 1e6) chunks.push(c); });
    req.on('end', () => {
      try { atiende(req, res, Buffer.concat(chunks).toString('utf8')); }
      catch (e) { console.error('servidor_falso:', e); if (!res.headersSent) { res.statusCode = 500; res.end('error'); } }
    });
  });

  function cabeceras(req, res) {
    const o = req.headers.origin;
    if (origen && o === origen) { // origen EXACTO configurable; sin él, ningún origen cruzado
      res.setHeader('Access-Control-Allow-Origin', origen);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Forzar');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    res.setHeader('Vary', 'Origin');
  }
  function json(req, res, status, cuerpo) {
    cabeceras(req, res);
    res.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Veta-API': '1'}); // SIN CONTRATO: Veta-API/no-store en TODA respuesta (el contrato solo lo declara en algunas rutas)
    res.end(JSON.stringify(cuerpo));
  }
  const error = (req, res, status, codigo, extra = {}) => json(req, res, status, {error: Object.assign({codigo, mensaje: 'Mensaje del servidor (la app no lo pinta).'}, extra)}); // SIN CONTRATO: texto de `mensaje`
  const E401 = (q, r) => error(q, r, 401, 'sin_sesion'), E404 = (q, r) => error(q, r, 404, 'no_existe');
  const E409 = (q, r, motivo) => error(q, r, 409, 'conflicto', motivo ? {motivo} : {});
  const E422 = (q, r, motivo, campos) => error(q, r, 422, 'datos_mal', Object.assign(motivo ? {motivo} : {}, campos ? {campos} : {}));
  const html = (req, res, status, texto) => { cabeceras(req, res); res.writeHead(status, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'}); res.end(`<!doctype html><meta charset="utf-8"><p>${texto}</p>`); };

  // cuerpo: devuelve {ok, valor} o {malo: true} (declara JSON y no lo es) o {vacio: true}
  function cuerpoJson(req, texto) {
    if (!texto.trim()) return {vacio: true};
    if (!/application\/json/i.test(req.headers['content-type'] || '')) return {vacio: true}; // sin application/json cuenta como «sin cuerpo»
    try { return {valor: JSON.parse(texto)}; }
    catch (e) { const m = /position (\d+)/.exec(e.message); return {malo: true, pos: m ? m[1] : '0'}; }
  }
  const E422json = (q, r, pos) => E422(q, r, null, [{campo: String(pos), mensaje: MENSAJE_422}]);
  const sesion = req => { const m = /^Bearer (\S+)$/.exec(req.headers.authorization || ''); return m && tokens.has(m[1]) ? m[1] : null; };
  const esObj = v => v && typeof v === 'object' && !Array.isArray(v);

  function atiende(req, res, texto, demorada) {
    const url = new URL(req.url, 'http://x'); let ruta = url.pathname;
    if (req.method === 'OPTIONS') { cabeceras(req, res); res.writeHead(204); return res.end(); }
    if (ruta.startsWith('/_prueba/')) return extras(req, res, ruta, texto);
    if (!ruta.startsWith('/api/v1/')) return estatico(req, res, ruta);
    const lento = Number(url.searchParams.get('lento')) || 0; // respuesta lenta: se atiende de verdad pasado el plazo
    if (lento > 0 && !demorada) return void setTimeout(() => { try { atiende(req, res, texto, true); } catch (e) { if (!res.headersSent) { res.statusCode = 500; res.end('error'); } } }, Math.min(lento, 5000));
    registro.push({metodo: req.method, ruta: ruta + url.search, bearer: !!req.headers.authorization, tipo: req.headers['content-type'] || null, cuerpo: texto.slice(0, 500)});
    ruta = ruta.slice('/api/v1/'.length).replace(/\/$/, '');
    // modo para forzar errores (a cualquier ruta, antes de mirar nada más)
    const f = url.searchParams.get('forzar') || req.headers['x-forzar'], motivo = url.searchParams.get('motivo') || undefined;
    if (f) {
      const crudo = f === '401' && url.searchParams.get('crudo'); // 401 sin el cuerpo del contrato (p. ej. un proxy o un fallo del servidor)
      if (crudo === 'html') return html(req, res, 401, 'No autorizado.');
      if (crudo === 'vacio') { cabeceras(req, res); res.writeHead(401, {'Cache-Control': 'no-store'}); return res.end(); }
      if (crudo === 'detail') return json(req, res, 401, {detail: 'Not authenticated'});
      if (ruta === 'abrir/wa') return f === '409' ? html(req, res, 409, 'No se puede abrir.') : f === '500' ? html(req, res, 500, 'Fallo.') : html(req, res, 404, 'No encontrado.');
      if (f === '401') return E401(req, res);
      if (f === '404') return E404(req, res);
      if (f === '409') return E409(req, res, motivo);
      if (f === '422') return E422(req, res, motivo, motivo ? undefined : [{campo: 'estado', mensaje: 'Valor no admitido.'}]);
      if (f === '500') return error(req, res, 500, 'fallo');
      if (f === '503') return error(req, res, 503, 'fallo'); // base caída (sesion.md): 503 `fallo` en POST sesion, GET yo y rutas con token; no es sesión caducada
    }
    const M = req.method;
    if (ruta === 'sesion' && M === 'POST') return entrar(req, res, texto);
    if (ruta === 'abrir/wa') return M === 'POST' ? abrir(req, res, texto) : html(req, res, 404, 'No encontrado.');
    const tok = sesion(req);
    let m;
    if (ruta === 'yo' && M === 'GET') return tok ? json(req, res, 200, YO) : E401(req, res);
    if (ruta === 'sesion/salir' && M === 'POST') { if (!tok) return E401(req, res); tokens.clear(); vales.clear(); return json(req, res, 200, {cerrada: true}); }
    if (ruta === 'hoy' && M === 'GET') {
      if (!tok) return E401(req, res);
      const vivas = tarjetas.filter(t => t.estado === 'pendiente');
      return json(req, res, 200, {actualizado: madrid(), hay_mas: false, tarjetas: vivas.map(tarjeta)});
    }
    if (ruta === 'leido' && M === 'GET' && url.searchParams.get('caso') === 'sin_hoy') return tok ? json(req, res, 200, {canales: []}) : E401(req, res); // leido.md:6: `hoy` es opcional (sin lectura de hoy llega solo `canales`)
    if (ruta === 'leido' && M === 'GET') return tok ? json(req, res, 200, {canales: [{nombre: 'Ventas [teléfono]', hace: madrid(new Date(Date.now() - 36e5), false)}], hoy: {chats: 7, audios: 2, porEscuchar: 1}}) : E401(req, res); // SIN CONTRATO: valores; la forma es la de leido.md:6
    if (ruta === 'veta-hoy' && M === 'GET') return tok ? json(req, res, 200, {cerradas: 3, vigiladas: 5}) : E401(req, res); // SIN CONTRATO: los valores (la forma es la de veta_hoy.md:7)
    if ((m = /^hoy\/([^/]+)(?:\/(borrador|estado|resultado|wa-link|enviado|aprender))?$/.exec(ruta))) return tarjetaRuta(req, res, texto, tok, m[1], m[2] || '');
    if ((m = /^chats\/([^/]+)(\/mensajes)?$/.exec(ruta))) return chatRuta(req, res, url, tok, m[1], !!m[2]);
    return E404(req, res); // 404 y 405 dan no_existe
  }

  const YO = {nombre: null, papel: 'agente', papeles: ['agente'], oficina: 'Oficina de pruebas'}; // SIN CONTRATO: tipo de `oficina` y de `papeles` (en PIDE solo se nombran las cuatro claves)

  function entrar(req, res, texto) {
    const c = cuerpoJson(req, texto);
    if (c.malo) return E422json(req, res, c.pos);
    const b = esObj(c.valor) ? c.valor : {}, campos = [];
    for (const k of ['correo', 'contrasena']) if (typeof b[k] !== 'string' || !b[k]) campos.push({campo: k, mensaje: b[k] === undefined ? 'Falta este dato.' : 'Dato no válido.'}); // SIN CONTRATO: `mensaje` de estos dos campos (se copia el de borrador)
    if (campos.length) return E422(req, res, null, campos);
    if (b.contrasena !== 'prueba-1234') return E401(req, res); // credencial mala: mismo cuerpo que cualquier fallo
    if (b.correo === 'direccion@prueba.local') { // dirección con alta: exige `codigo_2fa`; sin él o con uno malo (cualquier cadena), el MISMO 401 sin_sesion que una contraseña mala
      if (b.codigo_2fa !== '123456') return E401(req, res);
      const token = 'tok_' + crypto.randomBytes(24).toString('hex'); tokens.add(token);
      return json(req, res, 200, {token, yo: Object.assign({}, YO, {papel: 'direccion', papeles: ['agente', 'direccion']})});
    }
    if (b.correo === 'sinalta@prueba.local') return error(req, res, 401, 'segundo_paso');
    if (b.correo !== 'agente@prueba.local') return E401(req, res);
    const token = 'tok_' + crypto.randomBytes(24).toString('hex'); // SIN CONTRATO: formato del token (opaco para la app)
    tokens.add(token);
    json(req, res, 200, {token, yo: YO});
  }

  function tarjetaRuta(req, res, texto, tok, id, sub) {
    const M = req.method;
    if ((sub === '' && M !== 'GET') || (sub !== '' && M !== 'POST')) return E404(req, res);
    let c = null;
    if (['borrador', 'estado', 'resultado', 'wa-link', 'aprender'].includes(sub)) {
      c = cuerpoJson(req, texto);
      if (c.malo) return E422json(req, res, c.pos); // antes que el 401 y que el 404
    }
    if (!tok) return E401(req, res);
    const t = /^[a-z2-7]{26}$/.test(id) ? tarjetas.find(x => x.id === id) : null;
    const b = c && esObj(c.valor) ? c.valor : {};
    if (sub === 'borrador') { // la validación de forma (paso 3) va antes del 404 (paso 4)
      const campos = [];
      for (const k of ['texto', 'sello']) {
        const v = b[k], max = k === 'texto' ? 20000 : 128;
        if (v === undefined) campos.push({campo: k, mensaje: 'Falta este dato.'});
        else if (typeof v !== 'string') campos.push({campo: k, mensaje: 'Dato no válido.'});
        else if (v.length > max) campos.push({campo: k, mensaje: 'Es demasiado largo.'});
      }
      if (campos.length) return E422(req, res, null, campos);
    }
    if (!t) return E404(req, res);
    const suya = t.estado === 'pendiente';
    switch (sub) {
      case '': return suya ? json(req, res, 200, tarjeta(t)) : E409(req, res); // resuelta o aplazada: 409 sin motivo
      case 'borrador': {
        if (!suya || !t.borrador_sello) return E409(req, res, 'no_editable');
        if (b.sello !== t.borrador_sello) return E409(req, res, t.borrador_integro ? 'borrador_cambiado' : 'borrador_con_datos');
        if (SELLO_MAL.test(b.texto)) return E422(req, res, 'borrador_con_marca');
        if (!b.texto.trim()) return E422(req, res, 'borrador_vacio');
        if (b.texto.length > 4096) return E422(req, res, 'borrador_largo');
        // un teléfono tecleado se guarda, pero el borrador vuelve a servirse redactado y ya no es íntegro (hoy_borrador.md: «un texto con un teléfono tecleado se guarda, pero vuelve `false`»)
        const tel = redacta(b.texto) !== b.texto;
        t._crudo = b.texto; t.borrador = redacta(b.texto); t.borrador_integro = !tel;
        t.borrador_sello = tel ? null : sha(b.texto); // SIN CONTRATO: el sello del 200 cuando el texto guardado ya no es íntegro (aquí null: «no nulo solo si íntegro»)
        return json(req, res, 200, {id: t.id, borrador_integro: t.borrador_integro, borrador_sello: t.borrador_sello});
      }
      case 'estado': {
        if (!esObj(c.valor) || !VOCAB_ESTADO.includes(b.estado)) return E422(req, res, null, [{campo: 'estado', mensaje: 'Valor no admitido.'}]);
        const nuevo = b.estado === 'para-manana' ? 'aplazada' : b.estado;
        if (t.estado === nuevo) { t.actualizado = t.actualizado || madrid(); return json(req, res, 200, {id: t.id, estado: b.estado, actualizado: t.actualizado}); } // repetir lo ya aplicado: 200 con el MISMO `actualizado` (hoy_estado.md, «Idempotencia»)
        if (t.estado !== 'pendiente' && t.estado !== 'aplazada') return E409(req, res, 'ya_resuelta');
        if (t.audio_revisado === false) return E409(req, res, 'audio_sin_revisar');
        t.estado = nuevo; t.actualizado = madrid();
        return json(req, res, 200, {id: t.id, estado: b.estado, actualizado: t.actualizado});
      }
      case 'resultado': {
        if (!esObj(c.valor) || !VOCAB_RES.includes(b.resultado)) return E422(req, res, null, [{campo: 'resultado', mensaje: 'Valor no admitido.'}]);
        if (t.estado === 'pendiente' || t.estado === 'aplazada') return E409(req, res, 'no_enviada');
        if (t.estado !== 'enviada') return E409(req, res, 'ya_resuelta');
        if (t.resultado && t.resultado !== b.resultado) return E409(req, res, 'resultado_ya_registrado');
        if (!t.resultado) { t.resultado = b.resultado; t.res_actualizado = madrid(); } // repetir el mismo resultado: 200 con el MISMO `actualizado`
        return json(req, res, 200, {id: t.id, estado: 'enviada', resultado: t.resultado, actualizado: t.res_actualizado});
      }
      case 'wa-link': {
        if (c.vacio || typeof b.sello !== 'string' || !b.sello || b.sello.length > 128) return E422(req, res, 'sello_ausente');
        if (t.tipo === 'recordatorio') return E409(req, res, 'recordatorio_propio');
        if (t.estado !== 'pendiente' && t.estado !== 'aplazada') return E409(req, res, 'ya_resuelta');
        if (!t.borrador_sello) return E409(req, res, 'no_enviable');
        if (b.sello !== t.borrador_sello) return E409(req, res, t.borrador_integro ? 'borrador_cambiado' : 'borrador_con_datos');
        if (SELLO_MAL.test(t._crudo)) return E409(req, res, 'borrador_con_marca');
        if (t.audio_revisado === false) return E409(req, res, 'audio_sin_revisar');
        if (t.sin_telefono) return E409(req, res, 'sin_telefono'); // diagnóstico del backend (1-dic-2026): tras la guarda de audio, contacto sin teléfono (`/_prueba/cambia {sin_telefono:true}`)
        const vale = 'fake.' + Buffer.from(JSON.stringify({id: t.id, sello: b.sello, exp: Date.now() + 6e4})).toString('base64url') + '.' + crypto.randomBytes(8).toString('hex'); // SIN CONTRATO: contenido del vale (es un JWT opaco para la app)
        vales.set(vale, {id: t.id, exp: Date.now() + 6e4});
        return json(req, res, 200, {abrir: '/api/v1/abrir/wa', vale});
      }
      case 'enviado': {
        if (t.estado === 'enviada') return json(req, res, 200, {id: t.id, estado: 'enviada', enviado_en: t.enviado_en, texto_enviado: redacta(t._crudo)});
        if (t.estado !== 'pendiente' && t.estado !== 'aplazada') return E409(req, res, 'ya_resuelta');
        if (t.tipo === 'recordatorio') return E409(req, res, 'recordatorio_propio');
        if (SELLO_MAL.test(t._crudo)) return E409(req, res, 'borrador_con_marca');
        if (t.audio_revisado === false) return E409(req, res, 'audio_sin_revisar');
        t.estado = 'enviada'; t.enviado_en = madrid();
        return json(req, res, 200, {id: t.id, estado: 'enviada', enviado_en: t.enviado_en, texto_enviado: redacta(t._crudo)});
      }
      case 'aprender': {
        if (!esObj(c.valor) || !ALCANCES.includes(b.alcance)) return E422(req, res, null, [{campo: 'alcance', mensaje: 'Valor no admitido.'}]); // SIN CONTRATO: `mensaje` del 422 de aprender
        return json(req, res, 200, {id: t.id, alcance: b.alcance, registrado: b.alcance !== 'vez'});
      }
    }
  }

  // El hilo. Orden de comprobación del servidor REAL (clientes.py): método (405) → sesión (401) → `limite` y selectores (422) → chat (404) → cursor (422) → `alrededor` (404).
  function chatRuta(req, res, url, tok, chat, conMensajes) {
    if (req.method !== 'GET') return error(req, res, 405, 'no_existe'); // el real da 405 con el cuerpo de no_existe
    if (req.headers.authorization === 'Bearer ' + PRE_TOKEN) return error(req, res, 401, 'segundo_paso');
    if (!tok) return E401(req, res);
    const q = url.searchParams, pedidos = ['antes', 'despues', 'alrededor'].filter(n => q.has(n)); let lim = 50;
    if (conMensajes && q.has('limite')) { // como pydantic: «5.0», «+5», «05» y « 5 » valen; el último `limite` manda; vacío o «1e1» no son enteros
      const v = q.getAll('limite').pop(), n = /^\s*[+-]?\d+(\.0*)?\s*$/.test(v) ? Number(v.trim()) : null;
      if (n === null) return E422(req, res, null, [{campo: 'query.limite', mensaje: 'Tiene que ser un número entero.'}]);
      if (n < 1 || n > 100) return E422(req, res, null, [{campo: 'query.limite', mensaje: 'Dato no válido.'}]);
      lim = n;
    }
    if (conMensajes && pedidos.length > 1) return E422(req, res, null, pedidos.map(campo => ({campo, mensaje: 'Pide solo uno de antes, despues o alrededor.'}))); // también con valor vacío, antes de mirar el chat
    const h = /^[a-z2-7]{26}$/.test(chat) ? HILOS[chat] : null;
    if (!h || h.ajeno || h.excluido) return E404(req, res); // inexistente, mal formado, ajeno y excluido: el MISMO cuerpo (ni un byte distinto)
    const ms = h.mensajes, n = ms.length, fechas = ms.map(x => x.fecha);
    if (!conMensajes) return json(req, res, 200, {chat, nombre: h.nombre, lleva: null, desde: fechas[0] || null, hasta: fechas[n - 1] || null}); // `lleva` null = «aún no se sirve»
    let desde = Math.max(0, n - lim), hasta = n, ancla = -1;
    if (pedidos[0] === 'antes' || pedidos[0] === 'despues') {
      const c = q.getAll(pedidos[0]).pop(), pos = abreCursor(chat, c, n);
      if (pos === null) return E422(req, res, null, [{campo: pedidos[0], mensaje: 'Cursor no válido.'}]);
      if (pedidos[0] === 'antes') { hasta = pos; desde = Math.max(0, pos - lim); } else { desde = pos + 1; hasta = Math.min(n, desde + lim); }
    } else if (pedidos[0] === 'alrededor') {
      const id = q.getAll('alrededor').pop(); ancla = ms.findIndex(x => x.id === id);
      if (ancla < 0) return E404(req, res); // no es un mensaje de ESTE chat: el mismo 404
      const k = Math.floor((lim - 1) / 2); desde = Math.max(0, ancla - k); hasta = Math.min(n, ancla + 1 + (lim - 1 - k)); // sin rebalanceo: un lado corto da menos de `limite`
    }
    const tramo = ms.slice(desde, hasta).map((x, i) => ({id: x.id, de: x.de, autor: x.de === 'contacto' ? h.nombre : null, fecha: x.fecha, tipo: x.tipo, texto: x.texto,
      transcrito: x.transcrito, omitido: x.omitido, borrado: x.borrado, marcado: desde + i === ancla}));
    json(req, res, 200, {chat, mensajes: tramo, anterior: tramo.length && desde > 0 ? cursor(chat, desde) : null, siguiente: tramo.length && hasta < n ? cursor(chat, hasta - 1) : null});
  }

  function abrir(req, res, texto) { // formulario: un solo campo `vale`; 303 a una URL local de pega, NUNCA a wa.me
    const p = new URLSearchParams(texto), vs = p.getAll('vale');
    const v = vs.length === 1 && [...p.keys()].length <= 8 ? vales.get(vs[0]) : null;
    if (!/application\/x-www-form-urlencoded/i.test(req.headers['content-type'] || '') || !v || v.exp < Date.now()) return html(req, res, 404, 'No encontrado.');
    cabeceras(req, res);
    res.writeHead(303, {Location: `http://${req.headers.host}/_prueba/pega/wa?id=${v.id}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'});
    res.end();
  }

  function extras(req, res, ruta, texto) {
    if (ruta === '/_prueba/reiniciar' && req.method === 'POST') { reinicia(); return json(req, res, 200, {ok: true}); }
    if (ruta === '/_prueba/registro') return json(req, res, 200, registro);
    if (ruta === '/_prueba/cambia' && req.method === 'POST') { // otra persona (la web) cambia la tarjeta a espaldas de la app: {id, texto?, estado?}
      const b = JSON.parse(texto || '{}'), t = tarjetas.find(x => x.id === b.id); if (!t) return E404(req, res);
      if (typeof b.texto === 'string') { t._crudo = b.texto; t.borrador = redacta(b.texto); t.borrador_integro = t.borrador === b.texto; t.borrador_sello = t.borrador_integro ? sha(b.texto) : null; }
      if (typeof b.estado === 'string') t.estado = b.estado;
      if (typeof b.sin_telefono === 'boolean') t.sin_telefono = b.sin_telefono;
      return json(req, res, 200, {ok: true});
    }
    if (ruta === '/_prueba/fraccion' && req.method === 'POST') { FRAC.on = JSON.parse(texto || '{}').on !== false; return json(req, res, 200, {ok: true, on: FRAC.on}); }
    if (ruta === '/_prueba/pega/wa') return html(req, res, 200, 'Aquí iría WhatsApp (página de pega del servidor falso).');
    return E404(req, res);
  }

  function estatico(req, res, ruta) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; return res.end(); }
    let p = path.join(raiz, decodeURIComponent(ruta));
    if (!p.startsWith(raiz)) { res.statusCode = 403; return res.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    fs.readFile(p, (e, d) => {
      if (e) { res.statusCode = 404; return res.end('no existe'); }
      res.writeHead(200, {'Content-Type': CTYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
      res.end(req.method === 'HEAD' ? undefined : d);
    });
  }

  return new Promise(ok => srv.listen(puerto, '127.0.0.1', () => ok({
    url: `http://127.0.0.1:${srv.address().port}`, puerto: srv.address().port, ids: ID, chats: CHAT, mensajeA: MSG_A, reinicia, cierra: () => new Promise(r => { // corta las conexiones vivas y nunca espera más de 5 s
      const t = setTimeout(r, 5000); srv.close(() => { clearTimeout(t); r(); });
      if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections();
    })
  })));
}

module.exports = {arranca};

if (require.main === module) {
  const a = process.argv.slice(2), opc = n => (a.find(x => x.startsWith('--' + n + '=')) || '').split('=').slice(1).join('=');
  const puerto = Number(a.find(x => /^\d+$/.test(x)) || 0);
  arranca({puerto, origen: opc('origen'), raiz: opc('raiz') || undefined}).then(s => console.log(`servidor_falso en ${s.url}  (API: ${s.url}/api/v1/ · origen CORS: ${opc('origen') || 'ninguno'})`));
}
