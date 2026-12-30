// La app conectada (`/v/funcional/`) contra el servidor DE VERDAD: base Postgres, API y un navegador.
// Por cada capacidad y cada papel compara lo que se lee en pantalla con lo que guarda la base.
//
//   VETA_SERVIDOR=<repo del servidor> DATABASE_URL=postgresql+psycopg://…<base de PRUEBAS> \
//   VETA_PYTHON=<python con sus dependencias> node d/pruebas/servidor.mjs [capacidad …]
//
// Cada pasada siembra una oficina inventada nueva (con `scripts/siembra_app.py` del servidor) y no borra nada: úsala solo con una base de pruebas.
// VETA_SIEMBRA permite usar otro programa de siembra.
// VETA_APP_DIR permite servir otra copia de `d/` (para comprobar que la prueba falla si se rompe algo) y
// VETA_FOTOS=<carpeta> guarda una foto de la pantalla en la que acaba cada comprobación.
// VETA_ASGI (y PYTHONPATH) permiten arrancar el mismo servidor con un oído de mentira, que oye lo que ponga el fichero
// VETA_OIDO (`!cae`: se cae; vacío: no entiende nada; sin fichero: no hay quien oiga). Sin ellos solo se prueba el oído que tenga.
// Para añadir una comprobación: una línea `prueba(capacidad, papel, async (p) => …)` al final.
import { createRequire } from 'node:module';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import textos from '../js/idiomas/textos.js';
import mientras from '../js/idiomas/mientras.js';
import { CAPACIDADES } from '../js/nucleo/capacidades.js';

const require_ = createRequire(import.meta.url);
let playwright;
try { playwright = require_('playwright'); } catch { playwright = require_(`${execSync('npm root -g').toString().trim()}/playwright`); }

const SERVIDOR = process.env.VETA_SERVIDOR;
if (!SERVIDOR || !process.env.DATABASE_URL) {
  console.error('Faltan VETA_SERVIDOR y DATABASE_URL (una base de pruebas). Mira la cabecera de este fichero.');
  process.exit(2);
}
const PY = process.env.VETA_PYTHON || 'python3';
const APP = process.env.VETA_APP_DIR || fileURLToPath(new URL('..', import.meta.url));
// El secreto con el que se firma lo que entra por el webhook: uno de usar y tirar por pasada.
const SECRETO = randomBytes(16).toString('hex');
const ENTORNO = { ...process.env, WHATSAPP_APP_SECRET: SECRETO, PYTHONPATH: [SERVIDOR, process.env.PYTHONPATH].filter(Boolean).join(':'), PYTHONDONTWRITEBYTECODE: '1', VETA_APP_DIR: APP,
  VETA_MEDIA_STORE_DIR: mkdtempSync(join(tmpdir(), 'veta-fotos-')) }; // las fotos que se suben, a una carpeta de usar y tirar: nunca al repositorio del servidor
const python = (...args) => execFileSync(PY, args, { cwd: SERVIDOR, env: ENTORNO, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 24 }).toString();
const siembra = (...args) => JSON.parse(python(process.env.VETA_SIEMBRA || join(SERVIDOR, 'scripts/siembra_app.py'), ...args).trim().split('\n').pop());

// ── El mundo: migraciones, siembra y servidor ────────────────────────────────────────────────
python('-m', 'alembic', 'upgrade', 'head');
const oficinaNueva = () => siembra(`p${Date.now().toString(36)}`);
let mundo = oficinaNueva();
const base = () => siembra('lee', mundo.org); // lo que la base guarda AHORA

const puerto = await new Promise((ya) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ya(port)); }); });
const diario = join(mkdtempSync(join(tmpdir(), 'veta-')), 'servidor.log');
const salida = openSync(diario, 'w');
const api = spawn(PY, ['-m', 'uvicorn', process.env.VETA_ASGI || 'apps.api.main:app', '--host', '127.0.0.1', '--port', String(puerto)], { cwd: SERVIDOR, env: ENTORNO, stdio: ['ignore', salida, salida] });
process.on('exit', () => api.kill());
const URL_APP = `http://127.0.0.1:${puerto}/v/funcional/`;
for (let i = 0; ; i++) {
  if (await fetch(URL_APP).then((r) => r.ok, () => false)) break;
  if (i > 150 || api.exitCode !== null) { console.error(readFileSync(diario, 'utf8').slice(-3000)); process.exit(2); }
  await new Promise((ya) => setTimeout(ya, 200));
}

/** Un mensaje que entra ahora para lo que no mira la entrada: lo apunta la siembra, sin pasar por el webhook. */
const llega = (nombre, texto) => siembra('llega', mundo.org, nombre, texto);
/** Un mensaje suyo que entra en directo por el webhook de WhatsApp, firmado como lo firma Meta. El 200 llega antes de leerlo. */
async function llegaEnDirecto(nombre, texto, segundo = Math.ceil) {
  const de = mundo.telefonos[nombre];
  const mensaje = { from: de, id: `wamid.${randomUUID()}`, timestamp: String(segundo(Date.now() / 1000)), type: 'text', text: { body: texto } };
  const valor = { messaging_product: 'whatsapp', metadata: { phone_number_id: mundo.canal }, contacts: [{ wa_id: de, profile: { name: nombre } }], messages: [mensaje] };
  const cuerpo = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: 'pruebas', changes: [{ field: 'messages', value: valor }] }] });
  const r = await fetch(new URL('/webhooks/whatsapp', URL_APP), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': `sha256=${createHmac('sha256', SECRETO).update(cuerpo).digest('hex')}` }, body: cuerpo });
  exige(r.status === 200, `el webhook ha contestado ${r.status}`);
}

/** ¿Le queda algo por contestar? Lo dice el servidor con la misma cuenta que enseña a dirección cuando nadie la lleva. */
const pendiente = (nombre) => python('-c', `
import sys, uuid
from apps.api.db import SessionLocal
from apps.api.services.decisiones_service import con_algo_pendiente
from scripts.siembra_app import contactos
org = uuid.UUID(sys.argv[1])
with SessionLocal() as db:
    print(con_algo_pendiente(db, org, contactos(db, org)[sys.argv[2]]))`, mundo.org, nombre).trim().split('\n').pop() === 'True';

// ── Utilidades ───────────────────────────────────────────────────────────────────────────────
/** La frase de la app tal como se lee: en castellano, salvo mientras una prueba cambia de idioma (0 es, 1 ca, 2 en). */
let lengua = 0;
const t = (clave, datos = {}) => Object.entries(datos).reduce((s, [k, v]) => s.replace(`{${k}}`, v), clave.startsWith('mientras.') ? mientras[clave.slice(9)][lengua + 1] : (textos[clave] || mientras[clave].slice(1))[lengua]);
const exige = (cierto, que) => { if (!cierto) throw new Error(que); };
const igual = (visto, hay, que) => exige(JSON.stringify(visto) === JSON.stringify(hay), `${que}\n      en pantalla: ${JSON.stringify(visto)}\n      en la base:  ${JSON.stringify(hay)}`);
const plano = (s) => s.replace(/\s+/g, ' ').trim();
const sinComillas = (s) => s.replace(/^«\s*|\s*»$/g, '');
const enMadrid = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' });
const elDia = (iso) => new RegExp(`\\b${Number(iso.slice(8, 10))} (${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept?', 'oct', 'nov', 'dic'][Number(iso.slice(5, 7)) - 1]})`);
const base32 = (s) => Buffer.from(s.replace(/./g, (c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).match(/.{8}/g).map((b) => parseInt(b, 2)));
const totp = (secreto) => {
  const paso = Buffer.alloc(8);
  paso.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = createHmac('sha1', base32(secreto)).update(paso).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
};

/** Lo que esta persona puede ver: lo suyo y lo que no lleva nadie. */
const seVe = (papel) => ([, c]) => c.duena === papel || c.duena === null;
const contactos = (papel, verdad = mundo) => Object.entries(verdad.contactos).filter(seVe(papel));
const promesasVivas = (papel) => contactos(papel).filter(([, c]) => c.duena === papel).flatMap(([nombre, c]) => c.promesas.filter((p) => p.estado === 'pending').map((p) => ({ nombre, texto: p.mensaje, fecha: p.fecha })));
const esperan = (papel) => contactos(papel).filter(([, c]) => c.mensajes.at(-1).de === 'contact').map(([nombre, c]) => ({ nombre, ...c.mensajes.at(-1) }));

/** Las sesiones que comparten las comprobaciones: una por papel, y aparte las que ven la cartera. */
const sesiones = {};
const entraEnCartera = async (papel) => (sesiones[`cartera ${papel}`] ||= await entra(papel, { cartera: true }));
/** Una espera que se pide antes de pulsar: si el pulsar falla, su rechazo no tumba la pasada (quien la aguarde lo recibe). */
const luego = (espera) => { espera.catch(() => {}); return espera; };

// ── El navegador ─────────────────────────────────────────────────────────────────────────────
const navegador = await playwright.chromium.launch({ channel: 'chromium', args: ['--use-fake-device-for-media-stream'] }); // con un micrófono que pita, y que hay que permitir
// Los pisos, las visitas y las operaciones: la app aún no los enseña. Aquí se encienden, y solo en el navegador de la prueba.
const CARTERA = ['pisos', 'agenda', 'operaciones', 'operaciones_oficina'];
const enciende = async (r) => {
  const res = await r.fetch();
  const antes = await res.text();
  await r.fulfill({ response: res, body: antes.replace(new RegExp(`(c\\('(?:${CARTERA.join('|')})', '\\w+', )'(?:construir|conectar)'`, 'g'), "$1'funciona'") });
};
/** Y con ellos su hoja de estilo, que la página conectada todavía no pide: `recorre.mjs` exige que la pida el día que se enciendan. */
const conSuHoja = async (r) => {
  const res = await r.fetch();
  const antes = await res.text();
  await r.fulfill({ response: res, body: antes.includes('fotos.css') ? antes : antes.replace(/(<link rel="stylesheet" href="[^"]*)pantallas\.css">/, '$&$1fotos.css">') });
};
async function entra(papel, { cartera = false } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid', serviceWorkers: 'block' });
  if (cartera) { await contexto.route('**/js/nucleo/capacidades.js', enciende); await contexto.route(URL_APP, conSuHoja); }
  const page = await contexto.newPage();
  const errores = [];
  let enVuelo = 0;
  page.on('console', (m) => m.type() === 'error' && errores.push(`consola: ${m.text()}`));
  page.on('pageerror', (e) => errores.push(`error: ${e.message}`));
  page.on('request', (r) => r.url().includes('/api/') && enVuelo++);
  page.on('requestfinished', (r) => r.url().includes('/api/') && enVuelo--);
  page.on('requestfailed', (r) => r.url().includes('/api/') && enVuelo--);
  page.on('response', (r) => r.status() >= 400 && errores.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`));

  const p = { papel, page, errores };
  /** Un «no» que la comprobación provoca a propósito: se quita de los errores, y solo ese. */
  p.esperaba = (status) => errores.splice(0, errores.length, ...errores.filter((e) => !e.startsWith(`${status} `) && !e.includes(`status of ${status}`)));
  /** Pulsa y espera a que el servidor conteste a esa petición (los gestos salen pasado un margen). */
  p.manda = async (boton, ruta, metodo = 'POST') => {
    const contesta = luego(page.waitForResponse((r) => r.request().method() === metodo && ruta.test(new URL(r.url()).pathname), { timeout: 20000 }));
    await boton.click({ timeout: 10000 }).catch((e) => { throw new Error(`no se ha podido pulsar ${boton}: ${e.message.split('\n')[0]}`); });
    const r = await contesta;
    await p.quieta();
    return r.status();
  };
  /** Lo que hay escrito en cada caso de una respuesta. */
  p.casos = () => page.locator('.respuesta .casos > li').evaluateAll((ls) => ls.map((li) => {
    const c = li.querySelector('.cita');
    return {
      nombre: li.querySelector('.caso-quien strong')?.textContent || null,
      texto: c ? c.querySelector('.cita-texto').textContent.trim() : null,
      oculta: !!li.querySelector('.cita-oculta'),
      linea: li.querySelector(':scope > p:not(.cita-oculta):not(.nota-pie)')?.textContent || '',
    };
  }));
  /** Dice algo en Habla, escribiéndolo, y espera a ver qué ha entendido. */
  p.dice = async (frase) => {
    await page.fill('#habla', frase);
    await page.press('#habla', 'Enter');
    await page.locator('.fase-dicho').waitFor();
    await p.quieta();
  };
  /** Habla desde cero, ya dicho qué es (dirección solo da órdenes y no tiene que decirlo). */
  p.habla = async (tipo) => {
    await p.va('hoy');
    await p.va('habla');
    if (await page.locator('.habla-tipos').count()) await page.getByRole('button', { name: new RegExp(t(`habla.abre.${tipo}`)) }).click();
    const elige = page.locator('.habla .elige').getByRole('radio', { name: t(`habla.tipo.${tipo}`), exact: true });
    if (await elige.count()) await elige.click();
  };
  p.foto = async (nombre) => {
    if (!process.env.VETA_FOTOS) return;
    await page.waitForTimeout(700); // que acaben de entrar las hojas y los botones
    await page.screenshot({ path: join(process.env.VETA_FOTOS, `${nombre}-${papel}.png`), fullPage: true });
  };
  p.texto = async (donde = 'body') => plano(await page.locator(donde).first().innerText());
  /** Espera a que no quede nada pidiéndose y mira que en la pantalla no haya nada que no deba. */
  p.quieta = async () => {
    for (let cero = 0, i = 0; cero < 4 && i < 200; i++) {
      await page.waitForTimeout(80);
      cero = enVuelo > 0 || (await page.locator('.esperando').count()) ? 0 : cero + 1;
    }
    const todo = await p.texto();
    for (const [que, mal] of [['un identificador interno', /\b[a-z2-7]{26}\b|[0-9a-f]{8}-[0-9a-f]{4}-|\([^()]*\b[0-9a-f]{12}\)/], ['un hueco sin rellenar', /\b(undefined|null|NaN)\b|\{\w+\}|\[object/], ['un euro que nadie ha escrito', /€/]]) exige(!mal.test(todo), `en pantalla hay ${que}: «${todo.match(mal)?.[0]}»`);
    for (const [nombre, c] of Object.entries(mundo.contactos).filter((x) => !seVe(papel)(x)))
      for (const ajeno of [nombre, ...c.mensajes.map((m) => m.texto).filter((x) => x.length > 15)]) exige(!todo.includes(ajeno), `se ve algo de otra cartera: «${ajeno}»`);
    return todo;
  };
  p.va = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); return p.quieta(); };
  /** La ficha, abierta como la abre una persona: desde la lista, tocando el nombre. */
  p.ficha = async (nombre) => {
    await p.va('hoy');
    await p.va('clientes');
    await page.getByRole('button', { name: new RegExp(nombre) }).first().click();
    await p.quieta();
    igual(await p.texto('.ficha-cara h1'), nombre, 'la ficha que se abre');
  };
  /** Las filas de «Lo vigilo yo», abiertas. */
  p.vigiladas = async () => {
    const pliegue = page.locator('.vigilo-toca[aria-expanded="false"]');
    if (await pliegue.count()) await pliegue.click();
    const filas = page.locator('li.vigila');
    const cerradas = filas.locator('.fila-toca[aria-expanded="false"]');
    while (await cerradas.count()) await cerradas.first().click({ timeout: 5000 });
    return filas.evaluateAll((ls) => ls.map((li) => {
      const c = li.querySelector('.cita');
      const texto = c?.querySelector('.cita-texto').textContent.trim();
      return { texto, pie: c?.querySelector('small')?.textContent || '', oculta: !!li.querySelector('.cita-oculta'), entera: li.innerText };
    }));
  };

  await page.goto(URL_APP);
  await page.fill('#correo', mundo.correo[papel]);
  await page.fill('#contrasena', mundo.clave);
  if (papel === 'direccion') {
    await page.click('.acceso-codigo');
    await page.fill('#codigo', totp(mundo.totp));
  }
  await page.click('.acceso button[type=submit]');
  await page.locator('.cabecera h1').first().waitFor();
  await p.quieta();
  return p;
}

// ── Las comprobaciones ───────────────────────────────────────────────────────────────────────
const PRUEBAS = [];
// Con el servidor que pregunta antes de guardar, los botones los nombra él; con el de antes, la app. El sí va siempre a la derecha.
const elBoton = (p, que) => (que === 'si' ? p.page.locator('.fase-dicho .habla-acciones .boton').last() : p.page.locator('.fase-dicho .habla-acciones .boton').first());
const veLaPregunta = async (p) => (await p.page.locator('.habla-pregunta').count()) > 0;
const entendida = (p) => p.page.locator('.entendido, .habla-pregunta').first().waitFor();
const prueba = (capacidad, papel, hace) => PRUEBAS.push({ capacidad, papel, hace });

/** La historia tal como se pinta: cada frase con su rótulo, y las visitas. */
async function historia(p, nombre) {
  await p.ficha(nombre);
  const mas = p.page.locator('.historia-mas button');
  if (await mas.count()) await mas.click();
  await p.quieta();
  igual(await p.page.locator('.historia h2').textContent(), t('ficha.historia'), 'el título');
  const dichos = await p.page.locator('.historia .dicho').evaluateAll((bs) => bs.map((b) => ({
    texto: [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim(),
    pie: b.querySelector('small').textContent,
  })));
  const todo = await p.texto('.historia');
  for (const lectura of ['Intención de venta', 'Primer mensaje', 'Promesa del', 'Resultado:']) exige(!todo.includes(lectura), `la historia enseña una lectura del servidor: «${lectura}»`);
  return { dichos, todo, visitas: await p.page.locator('.historia .visita strong').allTextContents() };
}

for (const papel of ['agente', 'direccion']) {
  prueba('historia', papel, async (p) => {
    const nombre = papel === 'agente' ? 'Aina Ficticia' : 'Dora Ficticia';
    const c = mundo.contactos[nombre];
    const h = await historia(p, nombre);
    igual(h.dichos.map((x) => x.texto), c.mensajes.map((m) => m.texto).reverse(), `los mensajes de ${nombre}, del más nuevo al más antiguo`);
    for (const promesa of c.promesas) {
      const x = h.dichos.find((d) => d.texto === promesa.mensaje);
      exige(x?.pie.includes(t('ficha.promesa')), `la promesa «${promesa.mensaje}» no va rotulada (pie: «${x?.pie}»)`);
    }
    igual(h.visitas.map(plano), c.visitas.map((v) => t('ficha.visita', { piso: v })), 'las visitas');
    return `${nombre}: ${h.dichos.length} mensajes, ${c.promesas.length} promesa(s), ${h.visitas.length} visita(s) · «${h.dichos.at(-1).texto}»`;
  });

  prueba('vigilo', papel, async (p) => {
    for (const x of promesasVivas(papel)) {
      await p.ficha(x.nombre);
      const fila = (await p.vigiladas()).find((f) => f.texto === x.texto);
      exige(fila && elDia(x.fecha).test(fila.pie), `falta en la ficha de ${x.nombre} la promesa «${x.texto}» con su fecha`);
    }
    for (const x of esperan(papel)) {
      const duena = mundo.contactos[x.nombre].duena;
      await p.ficha(x.nombre);
      const filas = await p.vigiladas();
      // Quien solo se despide no espera nada: su mensaje está en la historia y no entre lo pendiente.
      if (/^(Muy bien|Vale|Perfecto)/.test(x.texto)) exige(!filas.some((f) => f.texto === x.texto) && (await p.texto('.historia')).includes(x.texto), `«${x.texto}» de ${x.nombre} es una despedida: va en la historia, no entre lo pendiente`);
      else if (papel === 'direccion' && duena === null) await callada(p, x);
      else exige(filas.some((f) => f.texto === x.texto && elDia(x.fecha).test(f.pie)), `falta en la ficha de ${x.nombre} «${x.texto}» con su fecha`);
    }
    if (papel === 'agente') {
      await p.va('hoy');
      const enHoy = await p.vigiladas();
      const esperadas = [...promesasVivas(papel), ...esperan(papel)].map((x) => x.texto);
      exige(enHoy.length > 0, 'Hoy no enseña nada vigilado');
      for (const f of enHoy) exige(esperadas.includes(f.texto), `Hoy vigila algo que la base no dice: «${f.texto}»`);
      const tarjeta = await p.texto('.hoy-ahora');
      for (const f of enHoy) exige(!tarjeta.includes(f.texto), `«${f.texto}» sale en la tarjeta y otra vez abajo`);
    }
    // Cerrar de verdad: la agente dice que se cumplió; dirección, que ya no aplica.
    const [x] = promesasVivas(papel);
    const [boton, queda] = papel === 'agente' ? ['vigilo.hecho', 'kept'] : ['vigilo.no_aplica', 'cancelled'];
    await p.ficha(x.nombre);
    await p.vigiladas();
    const fila = p.page.locator('li.vigila', { hasText: x.texto });
    const contesta = luego(p.page.waitForResponse((r) => r.request().method() === 'POST' && /\/vigilo\/[^/]+\/cerrar$/.test(r.url()), { timeout: 15000 }));
    await fila.getByRole('button', { name: t(boton) }).click();
    exige((await contesta).status() === 200, 'cerrar no ha ido bien');
    await p.quieta();
    igual(base().contactos[x.nombre].promesas.find((q) => q.mensaje === x.texto).estado, queda, `el estado de la promesa de ${x.nombre}`);
    igual(await fila.count(), 0, 'la fila cerrada sigue en pantalla');
    return `${promesasVivas(papel).length} promesa(s) y ${esperan(papel).length} espera(s) con su frase y fecha · cerrada «${x.texto}» → ${queda}`;
  });

  prueba('ordenes', papel, async (p) => {
    await p.va('veta');
    const suyas = mundo.ordenes.filter((o) => o.duena === papel || o.oficina).map((o) => o.frase).sort();
    const vistas = (await p.page.locator('.regla-fila strong').allTextContents()).sort();
    igual(vistas, suyas, 'las órdenes de la lista');
    const todo = await p.texto();
    for (const o of mundo.ordenes) if (!suyas.includes(o.frase)) exige(!todo.includes(o.frase), `se ve la orden de otra persona: «${o.frase}»`);
    exige(todo.includes(t('reglas.nueva')), 'no ofrece pedir una orden nueva');
    for (const frase of suyas) {
      await p.va('veta');
      await p.page.locator('.regla-fila button', { hasText: frase }).click();
      await p.quieta();
      igual(await p.texto('.regla-frase h1'), `«${frase.replace(/[.]$/, '')}»`, 'la orden que se abre');
      exige(await veLaPregunta(p) || (await p.page.locator('.entendido dd').count()) >= 2, `«${frase}» no dice cuándo ni qué hace`);
      igual(await p.texto('.regla-estado'), t('regla.sin_activar'), `«${frase}» está confirmada y sin activar`);
      const mia = mundo.ordenes.find((o) => o.frase === frase).duena === papel;
      igual(await p.page.locator('.regla .boton').allTextContents(), mia ? [t('regla.prueba'), t('regla.para')] : [], `lo que se puede hacer con «${frase}»`);
      exige((await p.texto('.regla')).includes(t(mia ? 'regla.para.nota' : 'regla.de_oficina')), `«${frase}» no dice ${mia ? 'qué se para' : 'quién puede pararla'}`);
    }
    return suyas.map((f) => `«${f}»`).join(' + ');
  });

  prueba('avisos_semana', papel, async (p) => {
    await p.va('veta');
    const n = base().avisos_semana_pasada;
    const frase = t(`semana.avisos_${n === 0 ? 0 : n === 1 ? 1 : 'n'}`, { n });
    exige((await p.texto()).includes(frase), `no se lee «${frase}» (en la base hay ${n})`);
    return `«${frase}»`;
  });

  prueba('nombre', papel, async (p) => {
    const nombre = papel === 'agente' ? 'Noa Inventada' : 'Iria Inventada';
    await p.va('cuenta');
    await p.page.fill('#nombre', nombre);
    await p.page.click('form.campo button[type=submit]');
    await p.quieta();
    igual(base().nombres[papel], nombre, 'el nombre guardado');
    await p.page.reload(); // lo que se lee tras recargar viene de la sesión y del servidor
    await p.quieta();
    await p.va('cuenta');
    igual(await p.texto('.ficha-cara h1'), nombre, 'el nombre en la cuenta');
    igual(await p.page.inputValue('#nombre'), nombre, 'el nombre en el campo');
    return `«${nombre}» en users.nombre y en la cuenta`;
  });
}

prueba('historia', 'agente', async (p) => {
  // Con más mensajes de los que la app trae del chat, lo prometido y el primero siguen ahí, y lo dice.
  const c = mundo.contactos['Gil Ficticio'];
  const h = await historia(p, 'Gil Ficticio');
  igual(h.dichos.slice(-2).map((x) => x.texto), [c.mensajes[1].texto, c.mensajes[0].texto], 'la promesa y el primer mensaje');
  exige(h.dichos.at(-2).pie.includes(t('ficha.promesa')), 'la promesa antigua no va rotulada');
  exige(h.dichos.length < c.mensajes.length && (await p.texto()).includes(t('ficha.anteriores')), 'no avisa de que hay mensajes anteriores en el chat');
  return `Gil Ficticio: ${h.dichos.length} de ${c.mensajes.length}, con «${c.mensajes[0].texto}» y el aviso de que hay más`;
});

/** De quien no lleva nadie, dirección lee qué pasa, por qué no ve la frase y qué puede hacer. Nunca un hueco. */
async function callada(p, x) {
  const todo = await p.texto();
  exige(!todo.includes(x.texto), `se lee lo que escribió ${x.nombre}, que no lo lleva nadie: «${x.texto}»`);
  // La siembra lo pone en martes de la semana pasada: visto en lunes hace seis días, y de esta semana se dice «el martes».
  const hace = Math.round((Date.parse(enMadrid(new Date())) - Date.parse(x.fecha.slice(0, 10))) / 864e5);
  const cuando = hace < 7 ? new RegExp(`\\b${new Date(`${x.fecha.slice(0, 10)}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', timeZone: 'UTC' })}\\b`) : elDia(x.fecha);
  exige(todo.includes(t('cita.oculta')) && cuando.test(todo), `no dice por qué no se enseña, o desde cuándo espera ${x.nombre}`);
  exige(!/«\s*»|\bnull\b|undefined/.test(todo), 'hay un hueco donde iría la frase');
  igual(await p.page.getByRole('button', { name: t('decide.elige') }).count(), 1, 'el botón para dárselo a alguien');
}
prueba('sin_dueno', 'direccion', async (p) => {
  await p.va('hoy');
  const [primero] = esperan('direccion').filter((x) => mundo.contactos[x.nombre].duena === null).sort((a, b) => a.fecha.localeCompare(b.fecha));
  exige((await p.texto('.hoy-ahora')).includes(primero.nombre), `la primera decisión no es ${primero.nombre}`);
  await callada(p, primero);
  await p.page.locator('.hoy-ahora button.piedra-quien').first().click();
  await p.quieta();
  igual(await p.texto('.ficha-cara h1'), primero.nombre, 'la ficha que se abre');
  await callada(p, primero);
  igual(await p.page.getByRole('button', { name: t('mientras.ficha.chat'), exact: true }).count(), 0, 'botones para abrir un chat que no se lee');
  // Quien llegue al chat por su dirección encuentra lo mismo, y desde ahí se decide.
  const id = await p.page.evaluate(() => location.hash.split('-')[1]);
  await p.va(`chat-${id}`);
  await callada(p, { ...primero, fecha: primero.fecha }).catch((e) => { throw new Error(`en el chat: ${e.message}`); });
  await p.page.getByRole('button', { name: t('decide.elige') }).click();
  await p.quieta();
  exige((await p.texto('.hoy-ahora')).includes(primero.nombre), 'del chat no lleva a su decisión');
  return `${primero.nombre}: estado, fecha y por qué no se lee, en Hoy, en su ficha y en su chat`;
});

// ── Lo que se le pide ────────────────────────────────────────────────────────────────────────
/** La cartera propia: lo que el servidor mira al contestar una pregunta, también para dirección. */
const propios = (papel, verdad) => contactos(papel, verdad);
const diaMes = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const nombres = (filas) => [...new Set(filas.map((f) => f.nombre))].sort();

for (const papel of ['agente', 'direccion']) {
  prueba('pregunta', papel, async (p) => {
    const ahora = base();
    const pregunta = async (q) => {
      await p.va('hoy');
      await p.va('clientes');
      await p.page.fill('#busca', q);
      await p.page.click('.pregunta-a-veta');
      await p.page.locator('.respuesta').waitFor();
      await p.quieta();
      igual(await p.texto('.respuesta .nota-pie:last-child'), t('respuesta.nota'), 'de dónde ha mirado');
      return p.casos();
    };
    const escrito = (nombre, texto) => ahora.contactos[nombre].mensajes.some((m) => m.texto === texto);

    const venden = await pregunta('¿Quién quería vender?');
    await p.foto('pregunta-vender');
    igual(nombres(venden), propios(papel, ahora).filter(([, c]) => c.vende).map(([n]) => n).sort(), 'quién quería vender');
    for (const x of venden) {
      const escondida = papel === 'direccion' && ahora.contactos[x.nombre].duena === null;
      exige(escondida ? x.oculta : escrito(x.nombre, x.texto), `${x.nombre}: ${escondida ? 'su frase tiene que ir oculta' : `«${x.texto}» no es un mensaje suyo`}`);
    }

    const debidas = propios(papel, ahora).filter(([, c]) => c.duena === papel).flatMap(([nombre, c]) => c.promesas.filter((q) => q.estado === 'pending').map((q) => ({ nombre, ...q })));
    const prometido = await pregunta('¿Qué he prometido?');
    igual(prometido.map((x) => [x.nombre, x.texto]).sort(), debidas.map((q) => [q.nombre, q.mensaje]).sort(), 'lo prometido y sin cumplir');
    for (const x of prometido) exige(new RegExp(`^${t('respuesta.vencia', { dia: '\\d\\d/\\d\\d' })}$`).test(x.linea), `no dice cuándo vencía: «${x.linea}»`);

    // El ático solo lo nombra un cliente sin nadie: a dirección no le sale (no lee lo de nadie), y busca algo de lo suyo.
    let sueltas = await pregunta('¿Quién pregunta por el ático?');
    if (papel === 'direccion') {
      igual(sueltas, [], 'dirección encuentra por sus palabras a un cliente sin nadie');
      sueltas = await pregunta('¿Quién habla de mi tía?');
      igual(nombres(sueltas), ['Dora Ficticia'], 'lo que sí es de dirección');
    }
    exige(sueltas.length > 0, 'la búsqueda no trae nada');
    for (const x of sueltas) exige(x.oculta || escrito(x.nombre, x.texto), `${x.nombre}: «${x.texto}» no es un mensaje suyo`);
    igual(await p.texto('.respuesta h2'), t('respuesta.parecido'), 'el titular de una búsqueda no promete que responda');

    await pregunta('¿Qué reglas tengo?');
    igual([await p.texto('.respuesta h2'), await p.page.locator('.respuesta .casos > li').count()], [t('respuesta.reglas'), 0], 'las órdenes no se cuentan en códigos');

    // Las agentes también preguntan hablando; dirección habla solo para dar órdenes.
    if (papel === 'agente') {
      await p.habla('pregunta');
      await p.page.getByRole('button', { name: t('habla.ej.vender') }).click();
      await p.page.locator('.fase-dicho').waitFor();
      await p.quieta();
      igual(nombres(await p.casos()), nombres(venden), 'preguntado desde Habla');
    }
    return `venden: ${nombres(venden).join(', ')} · prometido sin cumplir: ${prometido.length} · ${papel === 'agente' ? '«ático»' : '«ático»: nada · «mi tía»'}: ${sueltas.length} frase(s)`;
  });
}

/** Cuenta una visita ya escrita la frase y guarda; devuelve lo que la base tiene de nuevo. */
/** `dueno`: de quién es el piso, si se dijo; entonces el resumen le espera en Hoy. */
async function guardaVisita(p, antes, dueno) {
  igual(base().actas.length, antes, 'antes de guardar no hay nada nuevo en la base');
  exige((await p.manda(p.page.getByRole('button', { name: t('habla.guarda'), exact: true }), /\/visitas$/)) === 200, 'guardar la visita no ha ido bien');
  const actas = base().actas;
  igual(actas.length, antes + 1, 'una visita más');
  igual(await p.texto('.habla-hecho h1'), dueno ? t('habla.visita.resumen', { nombre: dueno }) : t('habla.visita.lista'), 'no promete vigilar lo que no vigila');
  return actas.at(-1);
}
const VISITA = 'Vengo de ver el piso de Verdi. Le ha gustado la luz, pero le frena el baño. Le mando el plano el jueves';

for (const [papel, nombre] of [['agente', 'Aina Ficticia'], ['direccion', 'Dora Ficticia']]) {
  prueba('visita', papel, async (p) => {
    await p.ficha(nombre);
    await p.page.getByRole('button', { name: t('ficha.contar') }).click();
    await p.page.locator('#habla').waitFor();
    const antes = base().actas.length;
    await p.dice(VISITA);
    igual(await p.page.locator('.habla-caso h2').textContent(), t('habla.visita'), 'lo entiende como visita');
    const visto = await p.texto('.habla-caso');
    for (const x of [nombre, 'Le mando el plano el jueves', t('habla.visita.hecha')]) exige(visto.includes(x), `no enseña «${x}»`);
    exige(!visto.includes(t('habla.te_recuerdo', { dia: '' }).trim()), 'promete recordarlo, y no sabe');
    await p.page.fill('#piso', 'Verdi');
    await p.foto('visita-entendida');
    const a = await guardaVisita(p, antes);
    igual([a.contacto, a.inmueble, a.ocurrida, a.consentimiento, a.por, a.dictado], [nombre, 'Verdi', 'si', false, papel, VISITA], 'la visita guardada');

    await p.ficha(nombre);
    const titulos = (await p.page.locator('.historia .visita strong').allTextContents()).map(plano).sort();
    igual(titulos, base().actas.filter((x) => x.contacto === nombre).map((x) => t('ficha.visita', { piso: x.inmueble })).sort(), 'las visitas de la ficha, sin repetir ninguna');
    exige((await p.texto('.historia')).includes('Le mando el plano el jueves'), 'la ficha no enseña lo prometido en la visita');
    await p.foto('visita-ficha');
    return `${nombre}: «${a.inmueble}», ocurrida ${a.ocurrida}, sin consentimiento, en su ficha con lo prometido`;
  });
}

prueba('visita', 'agente', async (p) => {
  // Contada desde Habla, sin ficha: se dice de quién es, y que al final no se hizo.
  await p.habla('visita');
  const antes = base().actas.length;
  await p.dice('Al final Bru no vino a ver el ático.');
  exige((await p.texto('.habla-caso')).includes(t('habla.visita.nada')), 'no dice que no ha sacado nada');
  await p.page.fill('#piso', 'Ático');
  await p.page.selectOption('#quien', { label: 'Bru Ficticio' });
  await p.page.getByRole('radio', { name: t('habla.visita.no_hecha') }).click();
  igual([await p.page.inputValue('#piso'), await p.page.locator('#quien option:checked').textContent()], ['Ático', 'Bru Ficticio'], 'al decir que no se hizo no se pierde lo escrito');
  await p.foto('visita-suelta');
  const a = await guardaVisita(p, antes);
  igual([a.contacto, a.inmueble, a.ocurrida, a.consentimiento], ['Bru Ficticio', 'Ático', 'no', false], 'la visita guardada');
  await p.ficha('Bru Ficticio');
  igual((await p.page.locator('.historia .visita strong').allTextContents()).map(plano), [t('ficha.visita.no', { piso: 'Ático' })], 'en su ficha');
  return 'Bru Ficticio, elegido a mano: visita que no se hizo';
});

prueba('voz', 'agente', async (p) => {
  const { page } = p;
  const nota = () => p.texto('.habla-cuerpo > .habla-nota');
  const micro = page.getByRole('button', { name: t('habla.micro'), exact: true });
  /** Graba un momento y espera a que el servidor conteste; devuelve lo que ha contestado. */
  const graba = async () => {
    await micro.click();
    await page.locator('.fase-oye').waitFor();
    exige((await p.texto('.habla-cuerpo')).includes(t('habla.toca_al_acabar')), 'no dice cómo se acaba');
    await page.waitForTimeout(900);
    if (!graba.foto) { graba.foto = true; await p.foto('voz-oye'); }
    const contesta = luego(page.waitForResponse((r) => /\/voz$/.test(new URL(r.url()).pathname), { timeout: 20000 }));
    await page.getByRole('button', { name: t('habla.listo'), exact: true }).click();
    const r = await contesta;
    await page.locator('.fase-espera').waitFor();
    await p.quieta();
    return { status: r.status(), ...(await r.json()) };
  };
  /** Un «no»: se dice cuál, y se puede escribir ahí mismo. */
  const no = async (motivo) => {
    const r = await graba();
    p.esperaba(422);
    igual([r.status, r.error?.motivo], [422, motivo], 'lo que contesta');
    igual(await nota(), t(`error.${motivo}`), 'lo que se dice');
    exige(await page.locator('#habla').evaluate((x) => x === document.activeElement), `${motivo}: no deja escribirlo`);
  };

  // Sin permiso para el micrófono, se escribe.
  await p.habla('orden');
  await page.context().clearPermissions();
  await micro.click();
  await page.locator('.fase-espera').waitFor();
  await page.waitForFunction((x) => document.querySelector('.habla-cuerpo > .habla-nota')?.textContent === x, t('habla.sin_permiso'));
  exige(await page.locator('#habla').isVisible(), 'sin permiso no deja escribir');
  await page.context().grantPermissions(['microphone']);

  // Lo que el micrófono de aquí no puede provocar: se manda a mano, y cada «no» tiene su frase.
  const raros = await page.evaluate(async () => {
    const { token } = JSON.parse(sessionStorage.veta_v_sesion);
    const manda = async (x) => {
      const cuerpo = new FormData();
      cuerpo.append('audio', new Blob(x), 'voz');
      return (await (await fetch('/api/v1/voz', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: cuerpo })).json()).error?.motivo;
    };
    return [await manda([]), await manda(['esto no es una grabación']), await manda(['OggS', new Uint8Array(15 * 1024 * 1024)])];
  });
  p.esperaba(422);
  igual(raros, ['audio_vacio', 'formato_no_admitido', 'audio_grande'], 'los otros «no»');
  for (const x of [...raros, 'audio_ilegible']) exige(textos[`error.${x}`], `falta la frase de ${x}`);

  const oido = process.env.VETA_OIDO;
  if (!oido) { await no('sin_voz'); return 'sin permiso y sin oído: se dice y se escribe (falta un oído para probar lo demás)'; }
  const oye = (x) => (x == null ? rmSync(oido, { force: true }) : writeFileSync(oido, x));
  oye(null); await no('sin_voz'); await p.foto('voz-sin_voz');
  oye('!cae'); await no('voz_caida');
  oye(''); await no('no_se_entiende');
  oye('a'.repeat(2100)); await no('demasiado_largo');

  // Lo oído se enseña, se puede cambiar, y no hay ninguna orden hasta que se manda.
  const reglas = base().dictadas.length;
  oye('Cuando prometa algo y no llegue en dos días, déjame escrito un mensage');
  igual((await graba()).status, 200, 'pasarlo a texto');
  igual(await page.inputValue('#habla'), 'Cuando prometa algo y no llegue en dos días, déjame escrito un mensage', 'lo oído, escrito');
  igual(await nota(), t('habla.he_oido'), 'se pide mirarlo');
  igual(base().dictadas.length, reglas, 'lo oído todavía no es una orden');
  await p.foto('voz-oido');
  const cuerpos = [];
  page.on('request', (r) => r.url().endsWith('/reglas/dictar') && cuerpos.push(r.postDataJSON()));
  await p.dice('Cuando prometa algo y no llegue en dos días, déjame escrito un mensaje');
  igual(cuerpos.map((x) => [x.texto.endsWith('un mensaje'), typeof x.audio]), [[true, 'string']], 'va lo corregido, y que fue de viva voz');
  exige(await page.locator('.habla-pregunta').count() || await page.locator('.habla-caso h2').textContent() === t('habla.entendido'), 'no lo entiende como orden');
  igual(base().dictadas.length, reglas + 1, 'ahora sí hay una orden por confirmar');
  await p.foto('voz-entendida');

  // Si la grabación ya no vale, se dice, y mandarlo otra vez funciona.
  await p.habla('orden');
  oye('Cuando prometa algo y no llegue en tres días, déjame escrito un mensaje');
  await page.route('**/api/v1/voz', async (r) => { const de = await r.fetch(); await r.fulfill({ response: de, json: { ...(await de.json()), audio: 'v1.caducado' } }); });
  await graba();
  await page.press('#habla', 'Enter');
  await page.waitForFunction((x) => document.querySelector('.habla-cuerpo > .habla-nota')?.textContent === x, t('error.audio_no_vale'));
  p.esperaba(422);
  await page.press('#habla', 'Enter');
  await page.locator('.fase-dicho').waitFor();
  igual(cuerpos.slice(1).map((x) => typeof x.audio), ['string', 'undefined'], 'la segunda vez va sin la grabación');
  await page.unroute('**/api/v1/voz');

  // Una visita, de viva voz.
  await p.habla('visita');
  oye('Vengo de ver el piso de Verdi. Le ha gustado la luz');
  await graba();
  await page.press('#habla', 'Enter');
  await page.locator('.fase-dicho').waitFor();
  exige((await p.texto('.habla-caso')).includes(t('habla.visita')), 'la visita dicha no se entiende');

  // Cerrar a medias apaga el micrófono y no manda nada.
  await p.habla('orden');
  let mandadas = 0;
  page.on('request', (r) => r.url().endsWith('/voz') && mandadas++);
  await micro.click();
  await page.locator('.fase-oye').waitFor();
  await page.getByRole('button', { name: t('cerrar') }).click();
  await p.quieta();
  igual(mandadas, 0, 'cerrar a medias no manda la grabación');
  return 'sin permiso, cuatro «no» dichos, lo oído a la vista antes de usarse, y sin la grabación si caduca';
});

prueba('informe', 'agente', async (p) => {
  const [dueno, viene] = ['Gil Ficticio', 'Bru Ficticio'];
  const grupo = p.page.getByRole('heading', { name: t('informe.titulo') });
  const cuenta = async (frase, piso, dia) => {
    await p.habla('visita');
    const antes = base().actas.length;
    await p.dice(frase);
    await p.page.fill('#piso', piso);
    await p.page.selectOption('#quien', { label: viene });
    await p.page.selectOption('#dueno', { label: dueno });
    if (dia) await p.page.fill('#dia', dia);
    await p.foto(`informe-visita-${dia ? 'con' : 'sin'}-dia`);
    await guardaVisita(p, antes, dueno);
    await p.ficha(dueno);
  };
  const abre = async () => {
    await p.page.getByRole('button', { name: t('informe.ver') }).click();
    await p.page.locator('.informe-texto').waitFor();
    await p.quieta();
    return p.texto('.informe-texto');
  };
  await p.ficha(dueno);
  igual(await grupo.count(), 0, 'sin visitas a su piso, nada que resumir');

  // Con su día: el resumen lo dice, y se puede dejar en Hoy.
  const dia = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  await cuenta('Bru ha visto el ático. Le ha gustado la terraza', 'Ático', dia);
  exige((await p.texto('.historia')).includes(t('ficha.visita.suyo', { piso: 'Ático' })), 'en su ficha no pone que es su piso');
  await p.foto('informe-ficha');
  const escrito = await abre();
  for (const x of ['Ático', dia.split('-').reverse().join('/')]) exige(escrito.includes(x), `el resumen no dice «${x}»: ${escrito}`);
  igual(await p.page.locator('.informe').getByText(t('informe.sin_dia')).count(), 0, 'el día se dijo');
  await p.foto('informe-hoja');
  igual(await p.manda(p.page.getByRole('button', { name: t('informe.deja') }), /\/clientes\/[^/]+\/informe$/), 200, 'dejarlo en Hoy');
  igual(await p.page.evaluate(() => location.hash), '#hoy', 'lleva a Hoy');
  await p.foto('informe-hoy');
  await p.ficha(viene);
  exige((await p.texto('.historia')).includes(t('ficha.visita', { piso: 'Ático' })), 'en la ficha de quien la vio, la visita de siempre');

  // Contarla ya la dejó en Hoy: pedirla otra vez no hace dos, y pone por qué está ahí.
  const suyas = () => base().contactos[dueno].tarjetas.filter((x) => x.texto?.includes('Visitas registradas') && x.estado === 'suggested');
  igual(suyas().length, 1, 'un solo resumen por cliente');
  await p.va('hoy');
  const enHoy = async () => {
    for (let i = 0; i < 12 && !(await p.texto('.hoy-ahora')).includes(t('motivo.informe')); i++) {
      const otra = p.page.locator('.hoy-lista .fila-toca').nth(i);
      if (!(await otra.count())) break;
      await otra.click();
      await p.quieta();
    }
    return p.texto('.hoy-ahora');
  };
  const piedra = await enHoy();
  for (const x of [dueno, t('motivo.informe'), 'Ático']) exige(piedra.includes(x), `la tarjeta del resumen no dice «${x}»: ${piedra}`);
  await p.foto('informe-tarjeta');

  // Sin día y con alguien interesado: el resumen lo dice sin fecha y sin códigos.
  await cuenta('Bru ha visto el dúplex. Está muy interesado', 'Dúplex');
  exige((await p.texto('.historia')).includes(t('ficha.visita.contada')), 'pasa el día en que se contó por el de la visita');
  const otro = await abre();
  exige(otro.includes('Dúplex'), `falta la segunda visita: ${otro}`);
  exige(/- Dúplex/.test(otro), `le pone un día que nadie dijo: ${otro}`);
  exige(await p.page.locator('.informe').getByText(t('informe.sin_dia')).isVisible(), 'no avisa de que falta el día');
  exige(await p.page.getByRole('button', { name: t('informe.deja') }).isVisible(), 'no se puede dejar en Hoy');
  exige(await p.page.getByRole('button', { name: t('piedra.copiar') }).isVisible(), 'no se puede copiar');
  igual([suyas().length, suyas()[0].texto.includes('interés')], [1, true], 'la segunda visita pone al día la misma tarjeta');
  await p.foto('informe-copia');
  await p.va('hoy');
  igual(await p.page.locator('.informe').count(), 0, 'al cambiar de pantalla no se queda la hoja encima');
  return `${dueno}: «${escrito}» · una sola tarjeta en Hoy, al día, y sin fecha donde nadie la dijo`;
});

const EJEMPLO = 'Cuando alguien pida una valoración, prepárale el dossier';
const OTRA_FRASE = 'Cuando prometa algo y no llegue en dos días, déjame escrito un mensaje';
const VENDER = 'Cuando alguien quiera vender, déjame escrito un mensaje.';
for (const papel of ['agente', 'direccion']) {
  prueba('orden', papel, async (p) => {
    const reglas = () => base().ordenes.length;
    const intentos = () => base().dictadas.filter((d) => d.por === papel && d.estado).map((d) => [d.frase, d.estado]);
    const desde = intentos().length;
    const nuevos = () => intentos().slice(desde);
    const n = reglas();

    // Los ejemplos: solo lo que entiende y no tiene ya. La valoración la cubre una orden de la oficina.
    await p.habla('orden');
    igual(await p.page.locator('.habla-ejemplos button').allTextContents(), [OTRA_FRASE], 'los ejemplos, sin repetir una orden puesta');
    exige(!/toda la oficina/.test((await p.texto('.habla')).replace(t('habla.nota.direccion'), '')), 'promete una orden para toda la oficina');

    // Lo que no entiende entero lo dice y no lo guarda a medias; se cambia la frase o se elige de qué va.
    await p.dice('Que nadie escriba a un cliente después de las ocho');
    p.esperaba(422);
    const no = await p.texto('.habla-caso');
    for (const x of [t('mientras.habla.no_se_hacer'), t('mientras.habla.no_se_hacer.nota'), t('habla.de_que_va'), 'Vender']) exige(no.includes(x), `ante lo que no entiende no se lee «${x}»`);
    igual([nuevos(), reglas()], [[], n], 'no ha quedado nada por confirmar');
    await p.foto('orden-no_la_entiende');

    igual(await p.page.locator('.habla-acciones .boton-principal').allTextContents(), [t('habla.cambio_frase')], 'la acción principal');

    // Dictar no crea nada.
    await p.page.locator('.habla-temas button', { hasText: 'Vender' }).click();
    await entendida(p);
    await p.quieta();
    const entendido = await p.texto(await veLaPregunta(p) ? '.habla-pregunta' : '.entendido');
    exige(await veLaPregunta(p) ? /^¿Quieres que prepare un seguimiento .*vender.*\?/.test(entendido) : /^Cuando .*quiere vender Antes miro .* Entonces Preparar un seguimiento$/.test(entendido), `no enseña cómo la ha entendido: «${entendido}»`);
    igual([nuevos(), reglas()], [[[VENDER, 'pendiente_confirmacion']], n], 'dictada y sin crear');
    await p.foto('orden-entendida');

    // Cambiar la frase corrige la que había, no deja dos.
    // Con la pregunta delante, «No, no es eso» la descarta y deja la frase en la caja.
    const pregunto = await veLaPregunta(p);
    if (pregunto) igual(await p.manda(elBoton(p, 'no'), /\/descartar$/), 200, 'decir que no');
    else {
      await p.page.getByRole('button', { name: t('habla.no_es_eso') }).click();
      await p.page.getByRole('button', { name: t('habla.cambio_frase') }).click();
    }
    igual(await p.page.inputValue('#habla'), VENDER, 'la frase, lista para cambiarla');
    await p.dice(OTRA_FRASE);
    igual([nuevos(), reglas()], [[[VENDER, pregunto ? 'descartada' : 'corregida'], [OTRA_FRASE, 'pendiente_confirmacion']], n], 'la primera queda corregida');

    exige((await p.manda(elBoton(p, 'si'), /\/confirmar$/)) === 200, 'confirmar no ha ido bien');
    await p.page.locator('.fase-casos').waitFor();
    await p.page.getByRole('button', { name: t('habla.ahora_no') }).click();
    igual(await p.texto('.habla-hecho h1'), t('habla.guardada'), 'dice que queda guardada y sin poner en marcha');
    await p.foto('orden-guardada');
    const hecha = base().ordenes.filter((o) => o.frase.startsWith(OTRA_FRASE) && o.duena === papel);
    // El servidor guarda lo dictado desde la app como orden de quien la dicta, también si es dirección.
    igual([reglas(), hecha.length, hecha[0]?.oficina], [n + 1, 1, false], 'una regla más, suya');
    await p.page.getByRole('button', { name: t('habla.ver.regla') }).click();
    await p.quieta();
    igual([await p.texto('.regla-frase h1'), await p.texto('.regla-estado'), await p.page.locator('.regla .boton-tinta').allTextContents()], [`«${hecha[0].frase.replace(/[.]$/, '')}»`, t('regla.sin_activar'), [t('regla.prueba')]], 'la regla, con una sola cosa que hacer');
    await p.va('veta');
    igual((await p.page.locator('.regla-fila strong').allTextContents()).sort(), base().ordenes.filter((o) => o.duena === papel || o.oficina).map((o) => o.frase).sort(), 'la lista de órdenes');

    // Dejarla, con su botón o cerrando, la descarta.
    for (const [como, deja] of [['botón', () => elBoton(p, 'no')], ['aspa', () => p.page.locator('.habla header button')]]) {
      await p.habla('orden');
      await p.dice(EJEMPLO);
      await entendida(p);
      exige((await p.manda(deja(), /\/descartar$/)) === 200, `descartar (${como}) no ha ido bien`);
      igual(nuevos().at(-1), [EJEMPLO, 'descartada'], `dejada con el ${como}`);
    }
    igual(reglas(), n + 1, 'descartar no crea nada');
    return '422 explicado · dictada, corregida y confirmada (por activar, suya) · dos descartadas';
  });
}

// Manda el idioma elegido en la app, no el del navegador (que aquí va en castellano): se entiende y se contesta en él.
prueba('ordenes_idiomas', 'agente', async (p) => {
  const dice = [
    ['Castellano', 'es', [EJEMPLO, 'Alguien pide una valoración', 'Preparar el envío del dossier'], [OTRA_FRASE, 'Prometes algo a un cliente y en 2 días no consta que se haya cumplido']],
    ['Català', 'ca', ['Quan algú demani una valoració, prepara-li el dossier', 'Algú demana una valoració', 'Preparar l’enviament del dossier'], [textos['habla.ej.orden.promesa'][1], 'Promets una cosa a un client i en 2 dies no consta que s’hagi complert']],
    ['English', 'en', ['When someone asks for a valuation, prepare the dossier', 'Someone asks for a valuation', 'Prepare the dossier to be sent'], [textos['habla.ej.orden.promesa'][2], 'You promise a client something and after 2 days there’s no record it was done']],
  ];
  const mandados = new Set();
  const mira = async (r) => { if (r.url().includes('/api/v1/')) mandados.add((await r.allHeaders())['accept-language']); };
  const cambia = async (nombre) => { await p.va('cuenta'); await p.page.getByRole('radio', { name: nombre, exact: true }).click(); await p.quieta(); };
  try {
    for (const [i, [nombre, sigla, ...frases]] of dice.entries()) {
      await cambia(nombre);
      lengua = i;
      mandados.clear();
      p.page.on('request', mira);
      for (const [frase, ...espera] of frases) {
        await p.habla('orden');
        await p.dice(frase);
        const visto = await p.texto('.habla-caso');
        for (const x of await veLaPregunta(p) ? ['¿Quieres que ', 'Vols que ', 'Do you want me to '].slice(i, i + 1) : [t('habla.entendido'), ...espera]) exige(visto.includes(x), `${nombre}: ante «${frase}» no se lee «${x}» («${visto}»)`);
        exige(!/PROH|FORBIDS|(Cuando|Quan|When) (cuando|quan|when)/i.test(visto), `${nombre}: repite un rótulo o grita: «${visto}»`);
        if (frase === frases[0][0]) await p.foto(`idioma-${sigla}`);
        await p.manda(elBoton(p, 'no'), /\/descartar$/);
      }
      // Las órdenes que ya había también se leen en el idioma de la app.
      await p.va('veta');
      await p.page.locator('.regla-fila button', { hasText: 'dossier' }).first().click();
      await p.quieta();
      exige((await p.texto('.regla .entendido')).includes(frases[0][1]), `${nombre}: la orden guardada no se lee en su idioma`);
      // Y lo que no entiende, también lo dice en él.
      await p.habla('orden');
      await p.dice(['¿Y si llueve el martes?', 'I si plou dimarts?', 'What if it rains on Tuesday?'][i]);
      p.esperaba(422);
      exige((await p.texto('.habla-caso')).includes(t('mientras.habla.no_se_hacer')), `${nombre}: no dice que no la ha entendido`);
      p.page.off('request', mira);
      igual([...mandados], [sigla], `${nombre}: el idioma que va en las peticiones`);
    }
  } finally {
    p.page.off('request', mira);
    await cambia('Castellano');
    lengua = 0;
  }
  return 'valoración y promesa entendidas y contadas en castellano, català y English · cabecera es, ca, en con el navegador en castellano';
});

/** Los casos de una prueba, cotejados: cada uno con su persona y una frase suya que está en la base, con su día. */
async function casosDeVerdad(p, quienes) {
  const casos = await p.page.locator('.casos > li').evaluateAll((ls) => ls.map((li) => ({ nombre: li.querySelector('.caso-quien strong')?.textContent, texto: li.querySelector('.cita-texto')?.textContent.trim(), pie: li.querySelector('.cita small')?.textContent || '' })));
  igual([...new Set(casos.map((c) => c.nombre))].sort(), [...quienes].sort(), 'con quién habría saltado');
  for (const c of casos) {
    const m = mundo.contactos[c.nombre].mensajes.find((x) => x.texto === sinComillas(c.texto));
    exige(m, `la frase de ${c.nombre} no está en sus mensajes: «${c.texto}»`);
    exige(elDia(m.fecha).test(c.pie), `la frase de ${c.nombre} no lleva su día: «${c.pie}»`);
  }
  return casos.length;
}
const deVenta = Object.entries(mundo.contactos).filter(([, c]) => c.duena === 'agente' && c.vende).map(([nombre]) => nombre);
const estados = () => base().ordenes.filter((o) => o.duena === 'agente' && o.frase.startsWith('Cuando alguien quiera vender')).map((o) => o.estado).sort();

prueba('prueba', 'agente', async (p) => {
  exige(deVenta.length >= 2, 'hacen falta dos clientes suyos que quieran vender');
  await p.habla('orden');
  await p.dice('Que nadie escriba a un cliente después de las ocho');
  p.esperaba(422);
  await p.page.locator('.habla-temas button', { hasText: 'Vender' }).click();
  await entendida(p);
  await p.quieta();
  exige((await p.manda(elBoton(p, 'si'), /\/probar$/)) === 200, 'probar no ha ido bien');
  await p.page.locator('.fase-casos').waitFor();
  await p.quieta();
  const n = await casosDeVerdad(p, deVenta);
  igual(await p.texto('.habla-caso h2'), t('habla.casos_n', { n }), 'cuántas veces habría servido');
  await p.foto('prueba-casos');

  // Los números se ven y se cambian antes de encenderla; los que no cuadran no la encienden.
  const activa = p.page.getByRole('button', { name: t('habla.activa') });
  const pon = async (k, v) => p.page.fill(`#vara-${k}`, String(v));
  await pon('disparos_esperados', 3);
  await pon('aciertos_minimos', 9);
  igual(await p.manda(activa, /\/activar$/), 422, 'encenderla con números que no cuadran');
  p.esperaba(422);
  await p.page.getByText(t('error.numeros')).first().waitFor({ timeout: 4000 });
  exige(!estados().some((x) => x.startsWith('active')), 'se ha encendido con números que no cuadran');
  await p.va('hoy');

  // Desde su página: se prueba, se ve con quién y se enciende.
  await p.va('veta');
  await p.page.locator('.regla-fila button', { hasText: 'quiera vender' }).first().click();
  await p.quieta();
  await p.manda(p.page.getByRole('button', { name: t('regla.prueba') }), /\/probar$/);
  await casosDeVerdad(p, deVenta);
  igual(await p.page.locator('.regla .boton-tinta').allTextContents(), [t('regla.activa')], 'una sola cosa principal');
  await p.foto('prueba-regla');
  igual(await p.manda(p.page.getByRole('button', { name: t('regla.activa') }), /\/activar$/), 200, 'ponerla en marcha');
  igual([await p.page.locator('.regla-estado').count(), estados()], [0, ['active_supervised']], 'en marcha, también en la base');
  await p.foto('prueba-en_marcha');
  return `${n} casos con su frase y su día (${deVenta.join(', ')}) · 422 «${t('error.numeros')}» · en marcha`;
});

// Lo que no lleva quien mira se cuenta, y no se enseña: ni el nombre ni la frase.
prueba('prueba', 'direccion', async (p) => {
  await p.va('veta');
  await p.page.locator('.regla-fila button', { hasText: 'pida una valoración' }).first().click();
  await p.quieta();
  const contesta = luego(p.page.waitForResponse((r) => /\/probar$/.test(new URL(r.url()).pathname)));
  await p.page.getByRole('button', { name: t('regla.prueba') }).click();
  const d = await (await contesta).json();
  await p.quieta();
  exige(d.ocultos >= 1, 'hace falta un caso que no pueda ver');
  const todo = await p.texto('.regla');
  exige(todo.includes(d.ocultos === 1 ? t('casos.ocultos_1') : t('casos.ocultos_n', { n: d.ocultos })), 'no dice cuántos casos no puede enseñar');
  for (const [nombre, c] of Object.entries(mundo.contactos)) for (const x of [nombre, ...c.mensajes.map((m) => m.texto).filter((y) => y.length > 15)]) exige(!todo.includes(x), `dirección lee «${x}»`);
  igual(await p.page.locator('.regla .casos > li:not(:has(.cita-oculta)):not(:has(.cita-texto))').count(), 0, 'casos con un hueco');
  await p.foto('prueba-ocultos');
  return `${d.total} casos: ${d.ocultos} que no se enseñan, dichos en una frase`;
});

prueba('para', 'agente', async (p) => {
  await p.va('veta');
  const fila = p.page.locator('.regla-fila button', { hasText: 'quiera vender' });
  await fila.first().click();
  await p.quieta();
  igual(await p.page.locator('.regla-estado').count(), 0, 'está en marcha');
  await p.manda(p.page.getByRole('button', { name: t('regla.ver_casos') }), /\/probar$/);
  const fuera = deVenta.at(-1);
  igual(await p.manda(p.page.locator('.casos > li', { hasText: fuera }).first().getByRole('button', { name: t('regla.con_este') }), /\/excepcion$/), 200, 'dejar fuera un caso');
  igual(await p.texto('.regla-estado'), `${t('regla.por_confirmar')}. ${t('regla.por_confirmar.nota')}`, 'la versión nueva, sin confirmar');
  exige((await p.texto('.entendido')).includes(t('regla.excepto.cliente_1')), 'no dice que hay un cliente fuera');
  igual(estados(), ['active_supervised', 'proposed'], 'la de antes sigue mandando');
  await p.foto('para-sin_confirmar');
  igual(await p.manda(p.page.getByRole('button', { name: t('prueba.confirma') }), /\/confirmar$/), 200, 'confirmarla');
  igual(await p.manda(p.page.getByRole('button', { name: t('regla.prueba') }), /\/probar$/), 200, 'probarla');
  await casosDeVerdad(p, deVenta.filter((x) => x !== fuera));
  igual(await p.manda(p.page.getByRole('button', { name: t('regla.activa') }), /\/activar$/), 200, 'encenderla');

  // Pararla se puede deshacer; si no, se para entera: no vuelve la de antes.
  const para = p.page.getByRole('button', { name: t('regla.para'), exact: true });
  await para.click();
  await p.page.getByText(t('regla.parada.aviso')).first().waitFor({ timeout: 4000 });
  await p.foto('para-aviso');
  await p.page.getByRole('button', { name: t('deshacer') }).click();
  await p.quieta();
  igual(await p.page.locator('.regla-estado').count(), 0, 'deshecho, sigue en marcha');
  igual(await p.manda(para, /\/parar$/), 200, 'pararla');
  igual([await p.texto('.regla-estado'), await p.page.locator('.regla .boton').allTextContents()], [t('regla.parada'), [t('regla.vuelve')]], 'parada: solo cabe volver a ponerla');
  await p.va('hoy');
  await p.va('veta');
  igual([await fila.count(), (await fila.first().innerText()).includes(t('regla.parada'))], [1, true], 'en la lista, una sola vez y parada');
  return `sin ${fuera}: confirmada, probada y en marcha · parada entera`;
});

// Va detrás de `para`: parte de la orden que allí se para. Vuelve como versión nueva y pide los tres pasos.
prueba('reanuda', 'agente', async (p) => {
  await p.va('hoy');
  await p.va('veta');
  const fila = p.page.locator('.regla-fila button', { hasText: 'quiera vender' });
  await fila.first().click();
  await p.quieta();
  // Parar no cambia el estado de la versión en la base, solo la desactiva: se compara con lo de antes.
  const antes = estados();
  const conNueva = [...antes, 'proposed'].sort();
  const activas = (xs) => xs.filter((e) => e === 'active_supervised').length;
  igual(await p.manda(p.page.getByRole('button', { name: t('regla.vuelve') }), /\/reanudar$/), 200, 'reanudarla');
  igual(await p.texto('.regla-estado'), `${t('regla.por_confirmar')}. ${t('regla.por_confirmar.nota')}`, 'la versión nueva, sin confirmar');
  igual(estados(), conNueva, 'una versión nueva, propuesta, y las de antes como estaban');
  igual(await p.manda(p.page.getByRole('button', { name: t('prueba.confirma') }), /\/confirmar$/), 200, 'confirmarla');
  igual(await p.manda(p.page.getByRole('button', { name: t('regla.prueba') }), /\/probar$/), 200, 'probarla');
  igual(activas(estados()), activas(antes), 'probada y ya actúa sin encenderla');
  igual(await p.manda(p.page.getByRole('button', { name: t('regla.activa') }), /\/activar$/), 200, 'encenderla');
  igual(activas(estados()), activas(antes) + 1, 'encendida y la base no lo dice');
  // Se deja parada, como estaba: las comprobaciones de detrás cuentan con ello.
  igual(await p.manda(p.page.getByRole('button', { name: t('regla.para'), exact: true }), /\/parar$/), 200, 'volver a pararla');
  return 'parada, reanudada, confirmada, probada, en marcha y parada otra vez';
});

// Sube con los casos delante: sin ninguno, o con alguno que no puede leer, dice por qué y no lo ofrece.
prueba('escalon', 'direccion', async (p) => {
  const enciende = async (frase) => {
    await p.va('hoy');
    await p.va('veta');
    await p.page.locator('.regla-fila button', { hasText: frase }).first().click();
    await p.quieta();
    await p.manda(p.page.getByRole('button', { name: t('regla.prueba') }), /\/probar$/);
    igual(await p.manda(p.page.getByRole('button', { name: t('regla.activa') }), /\/activar$/), 200, `encender «${frase}»`);
  };
  const escalera = () => p.texto('.escalera');
  const paso = () => p.texto('.escalera .ahora strong');

  await p.habla('orden');
  await p.dice('Que nadie escriba a un cliente después de las ocho');
  p.esperaba(422);
  await p.page.locator('.habla-temas button', { hasText: t('tema.herencia_divorcio_cambio_vital').slice(1) }).click();
  await entendida(p);
  await p.quieta();
  await p.manda(elBoton(p, 'si'), /\/probar$/);
  await p.page.locator('.fase-casos').waitFor();
  exige(!(await p.texto('.habla-caso')).includes('Dora Ficticia'), 'a dirección, los casos van sin nombre');
  await enciende('hered');
  exige((await escalera()).includes(t('regla.siguiente.sin_casos')), 'sin casos, no dice que falta ver alguno');
  igual([await paso(), await p.page.locator('.escalera .boton').count()], [t('paso.2'), 0], 'sin casos no se sube');
  await p.foto('escalon-sin_casos');

  const suya = 'También hemos heredado un local de mi tía.';
  llega('Dora Ficticia', suya);
  await p.page.waitForTimeout(10.5e3); // lo que tarda en darse por viejo lo que ya se leyó
  await p.va('veta');
  await p.page.locator('.regla-fila button', { hasText: 'hered' }).first().click();
  await p.quieta();
  await p.page.locator('.escalera').getByRole('button', { name: t('decide.casos') }).click();
  await p.page.locator('.regla-vistos').waitFor();
  const hoja = await p.texto('.hoja');
  for (const x of [t('decide.pasaria', { paso: t('paso.3') }), t('regla.vistos_1'), suya]) exige(hoja.includes(x), `antes de subirla no se lee «${x}» («${hoja}»)`);
  exige(!hoja.includes('Dora'), 'el caso dice de quién es');
  await p.foto('escalon-casos');
  igual(await p.manda(p.page.locator('.hoja').getByRole('button', { name: t('regla.sube') }), /\/peldano$/), 200, 'subirla');
  igual(await paso(), t('paso.3'), 'el escalón en el que está');
  await p.foto('escalon-subida');

  // La de la oficina salta con un cliente que no lleva: se dice, sin decir quién, y no se sube.
  await enciende('pida una valoración');
  llega('Aina Ficticia', '¿Me podéis hacer una valoración del parking?');
  await p.page.waitForTimeout(10.5e3);
  await p.va('veta');
  await p.page.locator('.regla-fila button', { hasText: 'pida una valoración' }).first().click();
  await p.quieta();
  exige((await escalera()).includes(t('regla.siguiente.casos_ocultos')), `no dice por qué no se sube: «${await escalera()}»`);
  igual(await p.page.locator('.escalera .boton').count(), 0, 'no se ofrece subirla');
  await p.foto('escalon-casos_ocultos');
  return `sin casos no · con uno suyo, de «${t('paso.2')}» a «${t('paso.3')}» · con uno que no puede leer, no`;
});

// Lo que se repite sin una orden que lo lleve: pregunta con las frases delante, y con una idea que se entiende tal cual.
const REPITEN = {
  agente: ['intencion_venta_directa', 'Al final queremos vender nuestro piso este año.', '¿Cuánto tardaríais en vender mi casa? Quiero venderla ya.', 'Gil Ficticio'],
  direccion: ['menciona_hipoteca_carestia', 'La hipoteca se ha puesto por las nubes.', 'Con el euríbor así no llegamos.', 'Dora Ficticia'],
};
for (const [papel, [clase, una, otra, quien]] of Object.entries(REPITEN))
  prueba('ensena', papel, async (p) => {
    llega('Bru Ficticio', una);
    llega(quien, otra);
    await p.page.waitForTimeout(10.5e3); // lo leído vale diez segundos: al volver, se pide otra vez
    await p.va('hoy');
    await p.va('veta');
    const pregunta = p.page.locator('.pregunta');
    igual(await pregunta.count(), 1, 'cuántas cosas pregunta a la vez');
    await pregunta.locator('.enlace').click();
    // Suyo es lo que lleva; lo que no lleva nadie, dirección lo sabe y no lo lee: se cuenta en una frase.
    const lee = papel === 'direccion' ? (c) => c.duena === papel : () => true;
    const suyos = contactos(papel, base()).filter(([, c]) => lee(c));
    const dicho = await p.texto('.pregunta h2');
    const personas = ['', 'una', 'dos', 'tres', 'cuatro'].findIndex((n) => n && dicho.includes(` ${n} persona`));
    exige(personas > 1 && dicho.includes(t(`tema.${clase}`)), `no dice cuántas personas y de qué han hablado: «${dicho}»`);
    const casos = await pregunta.locator('.casos .cita-texto').allInnerTexts();
    for (const x of casos) exige(suyos.some(([, c]) => c.mensajes.some((m) => m.texto === plano(x))), `«${x}» no es un mensaje que pueda leer`);
    exige(casos.map(plano).includes(otra), 'no enseña lo último que le han dicho');
    for (const x of await pregunta.locator('.casos .cita small').allInnerTexts()) exige(/\d/.test(x), 'un caso no lleva su día');
    const ocultos = await pregunta.locator('.nota-pie').count();
    igual([casos.length < personas, papel === 'direccion'], [ocultos > 0, ocultos > 0], 'los que no enseña, dichos');
    if (papel === 'direccion') exige(!(await p.texto('.pregunta')).includes('Ficticia'), 'a dirección, los casos van sin nombre');
    await p.foto('ensena-pregunta');
    const idea = t('ensename.idea', { cuando: t(`cuando.${clase}`) });
    await pregunta.getByRole('button', { name: idea }).click();
    await p.page.locator('.fase-dicho').waitFor();
    await p.quieta();
    exige(await veLaPregunta(p) || await p.texto('.habla-caso h2') === t('habla.entendido'), 'la idea no se entiende como orden');
    await p.manda(elBoton(p, 'si'), /\/probar$/);
    exige(base().ordenes.some((o) => o.frase === idea && o.duena === papel), 'la orden no está en la base');
    await p.va('veta');
    igual(await pregunta.count(), 0, 'ya sabe qué hacer: deja de preguntarlo');
    return `${personas} persona(s), ${casos.length} frase(s) a la vista · «${idea}» en la base y deja de preguntar`;
  });

// Lo que no entendió queda apuntado: una vez cada frase, con su día y solo para quien la dijo.
prueba('orden', 'agente', async (p) => {
  const frase = 'Que nadie escriba a un cliente después de las ocho';
  for (let n = 0; n < 2; n++) { await p.habla('orden'); await p.dice(frase); p.esperaba(422); }
  await p.va('veta');
  const apuntadas = p.page.locator('.aprendido li', { hasText: frase });
  igual(await apuntadas.count(), 1, 'lo que no supo hacer, apuntado una vez');
  exige((await p.texto('.veta')).includes(t('sin_entender.titulo')) && (await apuntadas.innerText()).includes(new Date().toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long' })), 'no dice qué es ni de qué día');
  await p.foto('sin_entender');
  return `«${frase}» apuntada una vez, con su día`;
});

prueba('equipo', 'direccion', async (p) => {
  await p.va('hoy');
  const menu = (await p.page.locator('.menu-pastilla button').allInnerTexts()).map(plano);
  igual(menu, [t('menu.hoy'), t('menu.operaciones'), t('menu.clientes'), t('menu.veta')], 'el menú de dirección');
  // Los nombres salen solo al elegir a quién, sin cifras.
  await p.page.getByRole('button', { name: t('decide.elige') }).click();
  await p.page.locator('.opciones').waitFor();
  const n = base().nombres;
  const vistas = await p.page.locator('.opciones button').allInnerTexts();
  const titulos = await p.page.locator('.opciones button strong').allTextContents();
  const hay = Object.entries(n).filter(([papel, nombre]) => nombre || papel === 'direccion').map(([, nombre]) => nombre || t('equipo.tu'));
  igual([...titulos].sort(), [...hay].sort(), 'quién se puede elegir');
  const conNombre = titulos.filter((x) => x !== t('equipo.tu'));
  igual(conNombre, [...conNombre].sort((x, y) => x.localeCompare(y)), 'por orden alfabético');
  const sin = Object.entries(n).filter(([papel, nombre]) => !nombre && papel !== 'direccion').length;
  if (sin) exige((await p.texto('.hoja')).includes(t(`decide.sin_nombre_${sin === 1 ? 1 : 'n'}`, { n: sin }).split(' ').slice(-3).join(' ')), 'no dice cuántas personas no tienen nombre');
  for (const x of vistas) exige(!/\d/.test(x), `al elegir sale una cifra por persona: «${plano(x)}»`);
  exige(vistas.some((x) => x.includes(t('equipo.tu'))), 'no se señala quién mira');
  await p.foto('a_quien');
  await p.page.keyboard.press('Escape');
  return `${titulos.join(', ')}${sin ? ` y ${sin} sin nombre` : ''}`;
});

prueba('reparte', 'direccion', async (p) => {
  const sueltos = () => Object.entries(base().contactos).filter(([, c]) => c.duena === null).map(([x]) => x).sort();
  const antes = sueltos();
  exige(antes.length >= 2, 'hacen falta dos clientes sin nadie');
  const olga = base().nombres.otra;
  const elegir = async () => {
    await p.va('clientes');
    await p.va('hoy');
    const nombre = await p.texto('.hoy-ahora .piedra-quien strong');
    await p.page.getByRole('button', { name: t('decide.elige') }).click();
    await p.page.locator('.opciones').waitFor();
    return [nombre, p.page.locator('.opciones button', { hasText: olga })];
  };

  const [primero, aOlga] = await elegir();
  // La agente lo tiene abierto: es de nadie y lo ve. Cuando lo lleve otra, deja de verlo sin tener que salir de la app.
  const agente = sesiones.agente ||= await entra('agente');
  await agente.ficha(primero);
  const veia = await agente.texto();
  exige(veia.includes(primero), `la agente no ve a ${primero}`);
  await p.foto('reparte-a_quien');
  const dice = luego(p.page.getByText(t('decide.dado', { nombre: primero.split(' ')[0], a: olga.split(' ')[0] })).first().waitFor({ timeout: 4000 }));
  const enviado = luego(p.manda(aOlga, /\/asignar$/));
  await dice;
  exige((await enviado) === 200, 'repartir no ha ido bien');
  igual([base().contactos[primero].duena, sueltos()], ['otra', antes.filter((x) => x !== primero)], `${primero} queda con ${olga}`);
  await agente.page.waitForTimeout(10500); // lo que la app da por fresco
  await agente.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await agente.page.getByText(t('error.no_existe')).first().waitFor({ timeout: 5000 });
  await agente.quieta(); // la ficha, su historia y su chat se piden a la vez: los tres «no» tienen que haber llegado antes de descontarlos
  exige(!(await agente.texto()).includes(primero), `la agente sigue viendo a ${primero}`);
  agente.esperaba(404);
  await agente.va('hoy');
  await agente.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await agente.quieta();
  igual([...new Set(agente.errores)], [], 'lo que ya no es suyo no se vuelve a pedir');

  // Con la lista a la vista, alguien se lo da antes a otra persona: se dice, y no se pisa.
  const [segundo, tarde] = await elegir();
  const estado = await p.page.evaluate(async () => {
    const { token } = JSON.parse(sessionStorage.veta_v_sesion);
    const pide = async (ruta, cuerpo) => (await fetch(`/api/v1/${ruta}`, { method: cuerpo ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) })).json();
    const [d, e] = [await pide('decisiones'), await pide('equipo')];
    const primera = document.querySelector('.hoy-ahora .piedra-quien strong').textContent;
    return (await pide(`decisiones/${d.decisiones.find((x) => x.nombre === primera).asunto}/asignar`, { a: e.personas.find((x) => x.soy_yo).persona })).lleva ? 'dado' : 'no';
  });
  igual(estado, 'dado', 'la otra persona se lo ha quedado');
  exige((await p.manda(tarde, /\/asignar$/)) === 409, 'debía decir que ya lo lleva alguien');
  p.esperaba(409);
  exige((await p.texto()).includes(t('error.ya_tiene')), `no se lee «${t('error.ya_tiene')}»`);
  await p.foto('reparte-ya_tiene');
  igual(base().contactos[segundo].duena, 'direccion', 'no se ha pisado');
  await agente.page.reload(); // la agente vuelve a abrir la app: ya no guarda nada de quien ha cambiado de manos
  await agente.quieta();
  return `${primero} → ${olga} · ${segundo}: «${t('error.ya_tiene')}»`;
});

// Lo que deja para mañana no está hoy y mañana vuelve solo, con la app abierta. «Mañana» = lo dejado, un día atrás.
prueba('manana', 'agente', async (p) => {
  const { page } = p;
  let cola = [];
  let nombres = [];
  let dejada = null;
  page.on('response', async (r) => {
    if (!r.ok() || r.request().method() !== 'GET' || new URL(r.url()).pathname !== '/api/v1/hoy') return;
    const { tarjetas } = await r.json();
    cola = tarjetas.map((x) => x.id);
    nombres = tarjetas.map((x) => x.nombre || t('sin_nombre'));
  });
  page.on('request', (r) => {
    const m = r.method() === 'POST' && new URL(r.url()).pathname.match(/\/hoy\/([^/]+)\/estado$/);
    if (m) dejada = decodeURIComponent(m[1]);
  });
  /** Como quien vuelve a la app al rato: se vuelve a pedir lo que se ve, sin recargar la página. */
  const vuelve = async () => {
    await page.evaluate(() => { const reloj = Date.now; Date.now = () => reloj() + 3600e3; document.dispatchEvent(new Event('visibilitychange')); });
    await p.quieta();
  };
  const delante = async () => [await p.texto('.hoy-ahora .piedra-quien strong'), await p.texto('.hoy-ahora .piedra-borrador')];
  const boton = () => page.locator('.hoy-ahora').getByRole('button', { name: t('piedra.manana'), exact: true });
  const aparta = async () => igual(await p.manda(boton(), /\/hoy\/[^/]+\/estado$/), 200, 'dejarlo para mañana');

  await page.reload();
  await p.quieta();
  exige(cola.length > 0, 'Hoy no tiene ninguna tarjeta que dejar para mañana');
  const [antes, carta, deQuien] = [[...cola], await delante(), [...nombres].sort()];
  const sinElla = deQuien.toSpliced(deQuien.indexOf(carta[0]), 1); // alguien puede tener dos: falta una, no todas
  igual(await pintadas(p), deQuien, 'en pantalla, las tarjetas de la cola');
  await aparta();
  igual(dejada, antes[0], 'la tarjeta que se aparta');
  await vuelve();
  igual(cola, antes.slice(1), 'hoy ya no está');
  igual(await pintadas(p), sinElla, 'la apartada sigue pintada en la pantalla');
  exige(base().contactos[carta[0]].tarjetas.some((x) => x.estado === 'snoozed'), 'la base no la guarda como aplazada');

  siembra('ayer', mundo.org);
  await vuelve();
  igual(cola, antes, 'mañana vuelve a su sitio de la cola');
  igual(await delante(), carta, 'y se ve sin recargar');
  igual(await pintadas(p), deQuien, 'mañana vuelve a la pantalla');
  await aparta();
  await vuelve();
  igual(cola, antes.slice(1), 'devuelta, se puede volver a dejar para mañana');
  igual(await pintadas(p), sinElla, 'y vuelve a no estar en la pantalla');
  return `${carta[0]}: hoy no está, mañana vuelve sola y se puede volver a apartar (${antes.length} tarjetas)`;
});

/** De quién son las tarjetas pintadas en Hoy: la grande y las de «Después», sin lo vigilado ni lo hecho. */
const pintadas = async (p) => [...await p.page.locator('.hoy-ahora .piedra-quien strong').allTextContents(), ...await p.page.locator('.hoy-lista .tramo:not(.hecho) li.fila:not(.vigila) .fila-texto strong').allTextContents()].sort();

// Con la app abierta y delante empieza un día en Madrid: Hoy se pide solo, sin sondear y sin tirar lo que se escribe.
prueba('manana', 'agente', async () => {
  const p = await entra('agente'); // otra sesión: el reloj de mentira no se lo queda ninguna otra comprobación
  const { page } = p;
  try {
    let pedidas = 0;
    page.on('request', (r) => r.method() === 'GET' && new URL(r.url()).pathname === '/api/v1/hoy' && pedidas++);
    await page.clock.install({ time: Date.now() });
    await page.reload();
    await p.quieta();
    const delante = async () => [await p.texto('.hoy-ahora .piedra-quien strong'), await p.texto('.hoy-ahora .piedra-borrador')];
    const veces = async (quien) => (await pintadas(p)).filter((x) => x === quien).length; // alguien puede tener dos tarjetas
    const aparta = async () => {
      const [quien] = await delante();
      const habia = await veces(quien);
      igual(await p.manda(page.locator('.hoy-ahora').getByRole('button', { name: t('piedra.manana'), exact: true }), /\/hoy\/[^/]+\/estado$/), 200, 'dejarlo para mañana');
      await p.quieta();
      igual(await veces(quien), habia - 1, `la tarjeta apartada de ${quien} sigue en pantalla`);
      return [quien, habia];
    };
    /** Lo que falta, en el reloj de la app, para que en Madrid sea mañana. */
    const resto = () => page.evaluate(() => { const [h, m, s] = new Date().toLocaleTimeString('sv-SE', { timeZone: 'Europe/Madrid' }).split(':').map(Number); return (86400 - h * 3600 - m * 60 - s) * 1000; });
    const manana = async () => { await page.clock.fastForward((await resto()) + 2 * 3600e3); await p.quieta(); };
    /** Espera a que la tarjeta esté otra vez entre las pendientes; su nombre en lo ya hecho no vale. */
    const vuelta = async ([quien, habia]) => {
      for (let i = 0; i < 100 && (await veces(quien)) < habia; i++) await page.waitForTimeout(100);
      igual(await veces(quien), habia, `la tarjeta de ${quien} no ha vuelto a Hoy`);
    };

    const primera = await aparta();
    siembra('ayer', mundo.org);
    let antes = pedidas;
    await page.clock.fastForward(Math.min(600e3, (await resto()) / 2));
    await p.quieta();
    igual(pedidas, antes, 'sin cambiar de día, Hoy no se vuelve a pedir solo');
    await manana();
    await vuelta(primera);
    exige(pedidas > antes, 'al empezar el día no se ha pedido Hoy');

    const segunda = await aparta();
    const enLaMano = await delante();
    await page.getByRole('button', { name: t('piedra.cambiar') }).click();
    await page.locator('#borrador:focus').waitFor(); // la tarjeta le pone el cursor: antes de eso, lo escrito se le añade
    await page.fill('#borrador', 'Esto lo estoy escribiendo');
    siembra('ayer', mundo.org);
    antes = pedidas;
    await manana();
    await page.waitForTimeout(500);
    igual(pedidas, antes, 'mientras se escribe no se pide');
    igual(await page.inputValue('#borrador'), 'Esto lo estoy escribiendo', 'lo que se estaba escribiendo');
    await page.getByRole('button', { name: t('piedra.dejalo') }).click();
    await page.clock.fastForward(60e3);
    await vuelta(segunda);
    igual(await delante(), enLaMano, 'la tarjeta que se tenía en la mano sigue delante');
    exige(!p.errores.length, `errores del navegador: ${[...new Set(p.errores)].join(' · ')}`);
    return `con la app delante, al empezar el día vuelve ${primera[0]} sin tocar nada; escribiendo, espera y no se lleva lo escrito, y la tarjeta en la mano sigue delante`;
  } finally {
    await page.context().close();
  }
});

// Va delante de `aprendido`: ahí se le envía el mensaje a Aina y cambia lo que consta de quién la lleva.
prueba('llama', 'agente', async (p) => {
  const boton = () => p.page.getByRole('button', { name: t('ficha.llamar'), exact: true });
  await p.ficha('Gil Ficticio');
  igual(await boton().count(), 0, 'sin teléfono guardado no hay botón');
  // Con teléfono pero sin `puede_llamar: true` (no lo lleva, o un servidor que aún no lo dice), tampoco.
  for (const [caso, cambia] of [['dice que no puede', (f) => ({ ...f, puede_llamar: false })], ['no lo dice', ({ puede_llamar, ...f }) => f]]) {
    let tocadas = 0;
    await p.page.route('**/api/v1/clientes/*', async (ruta) => {
      const r = await ruta.fetch();
      const f = await r.json();
      if (f.nombre !== 'Aina Ficticia') return ruta.fulfill({ response: r });
      tocadas += f.puede_llamar === true ? 1 : 0; // lo que manda el servidor de verdad, antes de cambiarlo
      await ruta.fulfill({ response: r, json: cambia(f) });
    });
    await p.page.reload(); // lo ya leído se olvida: la ficha se pide de nuevo
    await p.page.locator('.cabecera h1, .ficha-cara').first().waitFor();
    await p.ficha('Aina Ficticia');
    exige(tocadas, 'el servidor no ha dicho que se pueda llamar a Aina');
    igual(await boton().count(), 0, `si el servidor ${caso} llamar, no hay botón`);
    await p.page.unroute('**/api/v1/clientes/*');
  }
  // Con una prohibición confirmada no hay botón, y la ficha dice por qué.
  await p.page.route('**/api/v1/clientes/*', async (ruta) => {
    const r = await ruta.fetch();
    const f = await r.json();
    await ruta.fulfill({ response: r, json: f.nombre === 'Aina Ficticia' ? { ...f, puede_llamar: false, llamada_prohibida: true } : f });
  });
  await p.page.reload();
  await p.page.locator('.cabecera h1, .ficha-cara').first().waitFor();
  await p.ficha('Aina Ficticia');
  igual(await boton().count(), 0, 'con la llamada prohibida no hay botón');
  igual(await p.page.locator('.llamada-prohibida').innerText(), t('ficha.llamar.prohibido'), 'la ficha dice por qué no se puede llamar');
  await p.page.unroute('**/api/v1/clientes/*');
  await p.page.reload();
  await p.page.locator('.cabecera h1, .ficha-cara').first().waitFor();
  await p.ficha('Aina Ficticia');
  const cuerpos = [];
  const apunta = (r) => r.url().includes('/api/v1/') && r.status() < 300 && cuerpos.push(r.text().catch(() => ''));
  const todas = p.page.context(); // el vale se cambia en una ventana aparte
  todas.on('response', apunta);
  const antes = p.page.url();
  const [vale, marcador] = await Promise.all([
    todas.waitForEvent('response', (r) => r.url().endsWith('/llamar')),
    todas.waitForEvent('response', (r) => r.url().endsWith('/abrir/llamada')),
    boton().click(),
  ]);
  igual([vale.status(), marcador.status()], [200, 303], 'el vale y el marcador');
  igual((await marcador.allHeaders()).location, 'tel:+34600000001', 'lo que se le pasa al marcador');
  await p.quieta();
  todas.off('response', apunta);
  igual(p.page.url(), antes, 'la ficha no se ha movido');
  igual(await p.texto('.ficha-cara h1'), 'Aina Ficticia', 'la ficha sigue ahí');
  exige(!(await Promise.all(cuerpos)).concat(await vale.text(), await p.texto()).some((x) => x.includes('600000001')), 'el número sale en un cuerpo o en la pantalla');
  await p.foto('llama');
  await p.page.waitForTimeout(4.5e3);
  igual(todas.pages().length, 1, 'no queda una ventana en blanco');
  // Con un toque de verdad, no con un cambio de dirección: después de llamar la app tiene que seguir respondiendo.
  await p.page.getByRole('button', { name: t('atras') }).first().click({ timeout: 5000 });
  await p.page.locator('.ficha-cara').waitFor({ state: 'detached', timeout: 5000 });
  return 'Aina: `tel:` por la cabecera, sin ventana de más y la app sigue respondiendo · Gil, sin teléfono, y sin `puede_llamar`: sin botón';
});

// Lo que corrige y envía ella queda apuntado con su frase; lo que envía tal cual, no. Con teléfono se abre WhatsApp; sin él, se copia.
// Va detrás de las que miran de quién es cada cliente: al enviar lo único pendiente de alguien, el servidor deja de contarlo como suyo y cambia lo que ven las demás.
prueba('aprendido', 'agente', async (p) => {
  const { page } = p;
  const lista = () => page.locator('.aprendido li', { hasText: t('aprendido.correccion') });
  const deBase = (nombre) => base().contactos[nombre].tarjetas.filter((x) => x.enviada);
  let abierto = '';
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  page.context().on('request', (r) => { if (/^https:\/\/wa\.me\//.test(r.url())) abierto = r.url(); }); // adónde manda el servidor, sin llegar a cargarlo
  const envia = async (nombre, cambio) => {
    await p.va('hoy');
    for (let i = 0; !(await p.texto('.hoy-ahora')).includes(nombre); i++) {
      exige(i < 12 && (await page.locator('.hoy-lista .fila-toca').count()), `no hay tarjeta de ${nombre}`);
      await page.locator('.hoy-lista .fila-toca').filter({ hasText: nombre }).first().click();
      await p.quieta();
    }
    if (cambio) {
      await page.getByRole('button', { name: t('piedra.cambiar') }).click();
      await page.fill('#borrador', cambio);
      igual(await p.manda(page.getByRole('button', { name: t('piedra.guardar') }), /\/borrador$/), 200, 'guardar el cambio');
    }
    const texto = await page.locator('.piedra-borrador').first().innerText();
    const ventana = luego(page.waitForEvent('popup'));
    const abre = await p.manda(page.getByRole('button', { name: t('piedra.abrir') }), /\/wa-link$/);
    if (abre === 409) {
      p.esperaba(409);
      await p.foto('aprendido-sin_telefono');
      exige((await p.texto('.hoy-ahora')).includes(t('piedra.sin_telefono')), 'no dice por qué no se abre WhatsApp');
      await page.getByRole('button', { name: t('piedra.copiar') }).click();
      igual(plano(await page.evaluate(() => navigator.clipboard.readText())), plano(texto), 'lo copiado');
    } else {
      for (let i = 0; !abierto && i < 50; i++) await page.waitForTimeout(100);
      exige(abierto && plano(new URL(abierto).searchParams.get('text')) === plano(texto), `WhatsApp no se abre con el mensaje: ${abierto}`);
      await (await ventana).close();
    }
    const si = page.getByRole('button', { name: t('piedra.si_enviado') });
    if (cambio) await si.click();
    igual(await p.manda(cambio ? page.getByRole('button', { name: t('aprende.vez') }) : si, /\/enviado$/), 200, 'marcarlo enviado');
    return abre;
  };
  await p.va('veta');
  igual(await lista().count(), 0, 'sin corregir nada, nada aprendido');
  igual(await envia('Aina Ficticia'), 200, 'con teléfono se abre WhatsApp');
  igual(deBase('Aina Ficticia').map((x) => x.corregida), [false], 'enviada tal cual, en la base');
  await p.va('veta');
  igual(await lista().count(), 0, 'enviar el mensaje tal cual no es corregirlo');

  const frase = '¡Hola! Te llamo esta tarde a las seis y lo vemos con calma.';
  igual(await envia('Gil Ficticio', frase), 409, 'sin teléfono no se abre');
  igual(deBase('Gil Ficticio').map((x) => [x.texto, x.corregida]), [[frase, true]], 'corregida y enviada, en la base');
  await p.va('veta');
  igual(await lista().count(), 1, 'una corrección, apuntada una vez');
  const fila = plano(await lista().innerText());
  exige(fila.includes(frase) && elDia(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })).test(fila), `no enseña su frase con su día: ${fila}`);
  await p.foto('aprendido');
  return `tal cual por WhatsApp: nada · corregido y copiado: «${frase}», con su día`;
});

// Va detrás de `aprendido`: olvida la corrección que allí quedó. El envío no se toca.
prueba('olvida', 'agente', async (p) => {
  const lista = () => p.page.locator('.aprendido li', { hasText: t('aprendido.correccion') });
  const enviadas = () => base().contactos['Gil Ficticio'].tarjetas.filter((x) => x.enviada).map((x) => x.texto);
  await p.va('hoy');
  await p.va('veta');
  igual(await lista().count(), 1, 'la corrección, antes de olvidarla');
  const antes = enviadas();
  igual(await p.manda(lista().getByRole('button', { name: t('aprendido.olvida') }), /\/olvidar$/), 200, 'olvidarla');
  igual(await lista().count(), 0, 'olvidada');
  await p.page.reload();
  await p.page.locator('.cabecera h1').first().waitFor();
  await p.va('hoy');
  await p.va('veta');
  igual(await lista().count(), 0, 'no vuelve al recargar');
  igual(enviadas(), antes, 'lo enviado, intacto en la base');
  return 'olvidada, no vuelve y lo enviado sigue';
});

// Una orden en marcha enseña lo que ha visto: primero nada, con desde cuándo mira; luego el caso, con su frase.
// Va con `ordenes`: ensayar de verdad (`ensaya`) sigue por construir.
prueba('ordenes', 'agente', async (p) => {
  await p.va('hoy');
  await p.va('habla');
  // Se espera al botón: si va detrás de otra comprobación, la pantalla puede tardar en pintarlo.
  await p.page.getByRole('button', { name: new RegExp(t('habla.abre.orden')) }).click();
  await p.dice('Que nadie escriba a un cliente después de las ocho');
  p.esperaba(422);
  await p.page.locator('.habla-temas button', { hasText: t('tema.mudanza_traslado').slice(1) }).click();
  await entendida(p);
  await p.quieta();
  await p.manda(elBoton(p, 'si'), /\/probar$/);
  const abre = async () => {
    await p.va('hoy');
    await p.va('veta');
    await p.page.locator('.regla-fila button', { hasText: 'mud' }).first().click();
    await p.quieta();
  };
  await abre();
  igual(await p.page.locator('.ensayo').count(), 0, 'sin poner en marcha no ensaya');
  await p.manda(p.page.getByRole('button', { name: t('regla.prueba') }), /\/probar$/);
  igual(await p.manda(p.page.getByRole('button', { name: t('regla.activa') }), /\/activar$/), 200, 'encenderla');
  await abre();
  const desde = t('ensayo.desde').split('{')[0];
  const vacio = await p.texto('.ensayo');
  for (const x of [t('ensayo.titulo'), desde, t('ensayo.ninguno'), t('ensayo.directo')]) exige(vacio.includes(x), `recién encendida no se lee «${x}» («${vacio}»)`);
  await p.foto('ensaya-sin_casos');

  const frase = 'Nos mudamos a Valencia por trabajo el mes que viene.';
  await llegaEnDirecto('Aina Ficticia', frase); // por el webhook: nadie apunta el caso a mano
  await p.page.waitForTimeout(10.5e3); // lo que tarda en darse por viejo lo que ya se leyó
  const contesta = luego(p.page.waitForResponse((r) => r.url().endsWith('/ensayo') && r.ok(), { timeout: 20000 }));
  await abre();
  const { hace } = await (await contesta).json();
  const visto = await p.texto('.ensayo');
  const enBase = base().contactos['Aina Ficticia'].mensajes.find((m) => m.texto === frase);
  exige(enBase, 'el mensaje que entró por el webhook no está en la base');
  for (const x of [desde, t('ensayo.directo'), t('ensayo.habria', { hace })]) exige(visto.includes(x), `no se lee «${x}» («${visto}»)`);
  exige(!visto.includes(t('ensayo.ninguno')), 'dice que no hay casos y los enseña');
  exige(!/en silencio|habría hecho/i.test(vacio + visto), `promete un ensayo que no hay: «${visto}»`);
  igual(await p.page.locator('.ensayo .casos > li').count(), 1, 'un caso');
  const caso = p.page.locator('.ensayo .casos > li');
  igual(await caso.locator('.caso-quien strong').textContent(), 'Aina Ficticia', 'de quién es el caso');
  igual((await caso.locator('.cita-texto').textContent()).trim(), frase, 'su frase');
  const pie = await caso.locator('.cita small').textContent();
  exige(elDia(enBase.fecha).test(pie), `no lleva la fecha del mensaje (${enBase.fecha}): «${pie}»`);
  await p.foto('ensaya-caso');
  return `sin casos, desde cuándo y que solo apunta en directo · entra por el webhook: Aina, «${frase}», ${pie} y «${hace}»`;
});

// El cliente escribe de uno en uno. Lo que ella tenía delante al salir a WhatsApp queda contestado; lo que él escribe
// mientras ella está fuera, no, aunque el teléfono cierre la app y Hoy traiga ya lo nuevo.
prueba('whatsapp', 'agente', async (p) => {
  const { page } = p, quien = 'Aina Ficticia';
  const pide = (ruta) => page.evaluate(async (x) => {
    const { token } = JSON.parse(sessionStorage.veta_v_sesion);
    return (await fetch(`/api/v1/${x}`, { headers: { Authorization: `Bearer ${token}` } })).json();
  }, ruta);
  const suTarjeta = async () => (await pide('hoy')).tarjetas.find((x) => x.nombre === quien && x.tipo !== 'recordatorio');
  /** Escribe por el webhook y espera a que VETA lo haya leído: la tarjeta trae otro `visto_hasta`. */
  const escribe = async (texto) => {
    const antes = (await suTarjeta())?.visto_hasta;
    await page.waitForTimeout(1100); // cada uno en su segundo, y nunca con fecha posterior a su llegada
    await llegaEnDirecto(quien, texto, Math.floor);
    for (let i = 0; i < 60; i++) {
      const x = await suTarjeta();
      if (x?.visto_hasta && x.visto_hasta !== antes) return x;
      await page.waitForTimeout(500);
    }
    throw new Error(`VETA no ha leído «${texto}»: ${JSON.stringify(await suTarjeta())}`);
  };
  const delante = async () => {
    await p.va('veta');
    await page.waitForTimeout(10.5e3); // lo leído vale diez segundos
    await p.va('hoy');
    if (!(await p.texto('.piedra-quien')).includes(quien)) await page.locator('.hoy-lista .fila-toca').filter({ hasText: quien }).first().click();
    await p.quieta();
  };
  const sale = async () => {
    const ventana = luego(page.waitForEvent('popup'));
    igual(await p.manda(page.getByRole('button', { name: t('piedra.abrir') }), /\/wa-link$/), 200, 'salir a WhatsApp');
    const v = await ventana;
    await v.waitForURL(/wa\.me|whatsapp/, { timeout: 10000 }).catch(() => {}); // que haya pasado por el enlace del servidor
    await v.close();
  };
  const enviado = async () => {
    const va = luego(page.waitForRequest((r) => /\/enviado$/.test(r.url()), { timeout: 20000 }));
    igual(await p.manda(page.getByRole('button', { name: t('piedra.si_enviado') }), /\/enviado$/), 200, 'marcarlo enviado');
    return (await va).postDataJSON()?.visto_hasta;
  };
  const espera = () => pendiente(quien);

  await escribe('Hola, ¿sigue disponible el piso?');
  const dos = await escribe('¿Se podría ver el sábado por la mañana?');
  igual(espera(), true, 'antes de contestar, espera');
  await delante();
  await p.foto('enviada-antes');
  await sale();
  igual(await enviado(), dos.visto_hasta, 'lo que tenía delante');
  igual(espera(), false, 'contestado todo lo que había leído');

  const otra = await escribe('Por cierto, quiero vender mi piso este año. ¿Me haríais una valoración?');
  await delante();
  await sale();
  const ultima = 'Ah, y otra cosa: ¿admite mascotas?';
  await escribe(ultima);
  await page.reload(); // el teléfono ha cerrado la app mientras escribía en WhatsApp
  await page.locator('.piedra-quien').waitFor();
  await p.quieta();
  igual([await p.texto('.piedra-quien strong'), await page.getByRole('button', { name: t('piedra.si_enviado') }).count()], [quien, 1], 'al volver le pregunta por ella');
  await p.foto('enviada-vuelta');
  igual(await enviado(), otra.visto_hasta, 'lo que tenía delante al salir, no lo que ha llegado después');
  igual(espera(), true, 'lo que escribió mientras ella estaba fuera sigue sin contestar');
  await p.ficha(quien);
  exige((await p.texto()).includes(ultima), 'la ficha no enseña lo que queda por contestar');
  await p.foto('enviada-queda');
  return 'dos mensajes seguidos: contestados · el que llega con ella en WhatsApp: pendiente, aunque se cierre la app';
});

// Lo cerrado hoy se puede deshacer: la tarjeta vuelve en la base; y si ya no se puede, se dice por qué y se relee.
prueba('hechas', 'agente', async (p) => {
  const { page } = p;
  await p.va('clientes');
  await p.va('hoy');
  const quien = await p.texto('.hoy-ahora .piedra-quien strong');
  const vivas = () => base().contactos[quien].tarjetas.filter((x) => x.estado === 'suggested').length;
  const habia = vivas();
  const cierra = async (gesto) => {
    const enHoja = gesto === 'piedra.hecho';
    if (enHoja) await page.locator('.hoy-ahora .piedra-mas').click();
    igual(await p.manda(enHoja ? page.locator('.opciones button').filter({ hasText: t(gesto) }) : page.locator('.hoy-ahora').getByRole('button', { name: t(gesto), exact: true }), /\/hoy\/[^/]+\/estado$/), 200, `cerrar con «${t(gesto)}»`);
  };
  const boton = () => page.locator('.tramo.hecho').getByRole('button', { name: `${t('deshacer')}: ${quien}`, exact: true }).first();
  const abre = async () => {
    const lista = page.locator('.tramo.hecho .hecho-toca[aria-expanded="false"]');
    if (await lista.count()) await lista.click();
    await boton().waitFor();
  };
  const enPantalla = async () => (await pintadas(p)).filter((x) => x === quien).length;
  const pintadasSuyas = await enPantalla();
  // Un botón que se ha quedado viejo: lo dejado para mañana ya es de ayer. El servidor dice que no, y la app lo dice.
  if ((await p.texto('.hoy-ahora .piedra-quien strong')) !== quien) await page.locator('.hoy-lista .tramo:not(.hecho) .fila-toca').filter({ hasText: quien }).first().click();
  await cierra('piedra.manana');
  await abre();
  siembra('ayer', mundo.org);
  igual(await p.manda(boton(), /\/hoy\/[^/]+\/deshacer$/), 409, 'deshacer lo de ayer');
  await page.getByText(t('error.no_es_de_hoy'), { exact: true }).waitFor();
  await p.quieta();
  p.esperaba(409);
  igual(await page.getByRole('button', { name: `${t('deshacer')}: ${quien}`, exact: true }).count(), 0, 'tras el no, la lista no se ha releído');
  for (const gesto of ['piedra.hecho', 'piedra.manana']) {
    await p.va('hoy');
    if ((await p.texto('.hoy-ahora .piedra-quien strong')) !== quien) await page.locator('.hoy-lista .tramo:not(.hecho) .fila-toca').filter({ hasText: quien }).first().click();
    await cierra(gesto);
    igual(vivas(), habia - 1, `${gesto}: la base no la ha cerrado`);
    await abre();
    await p.foto(`hechas-${gesto}`);
    igual(await p.manda(boton(), /\/hoy\/[^/]+\/deshacer$/), 200, `deshacer «${t(gesto)}»`);
    igual(vivas(), habia, `${gesto}: la base no la tiene otra vez pendiente`);
    igual(await enPantalla(), pintadasSuyas, 'la tarjeta no ha vuelto a la pantalla');
    igual(await page.getByRole('button', { name: `${t('deshacer')}: ${quien}`, exact: true }).count(), 0, 'sigue ofreciendo deshacer lo que ya está pendiente');
  }
  // «Ya no lo lleva nadie» solo sale tras una baja, y a esta pantalla no se llega así: la respuesta es la del
  // servidor, cambiando ese campo. La baja de verdad la prueban las pruebas del servidor.
  let campo;
  const ruta = /\/hoy\/[^/]+\/deshacer$/;
  await page.route(ruta, async (r) => {
    const de_verdad = await r.fetch();
    const cuerpo = await de_verdad.json();
    campo = cuerpo.sin_duena;
    await r.fulfill({ response: de_verdad, json: { ...cuerpo, sin_duena: true } });
  });
  await p.va('hoy');
  if ((await p.texto('.hoy-ahora .piedra-quien strong')) !== quien) await page.locator('.hoy-lista .tramo:not(.hecho) .fila-toca').filter({ hasText: quien }).first().click();
  await cierra('piedra.hecho');
  await abre();
  igual(await p.manda(boton(), ruta), 200, 'deshacer con aviso');
  await page.getByText(t('hoy.deshecho_sin_duena'), { exact: true }).waitFor();
  igual(campo, false, 'el servidor no dice que sigue teniendo quien lo lleve');
  await page.unroute(ruta);
  await p.foto('hechas-sin-duena');
  return `${quien}: «Hecho» y «para mañana» se deshacen en la base, lo de ayer contesta que ya no, y si no lo lleva nadie se dice`;
});

// «Recuérdame…»: el día lo lee el servidor y se enseña; sin día no se guarda; sin hora; el día que toca, lo primero en Hoy.
for (const papel of ['agente', 'direccion']) {
  prueba('recordatorio', papel, async (p) => {
    const { page } = p;
    const guarda = () => page.locator('.habla-acciones').getByRole('button', { name: t('habla.vale'), exact: true });
    // Recargar desde Hoy: es la pantalla que tiene cabecera.
    const recarga = async () => {
      await p.va('hoy');
      await page.reload();
      await page.locator('.cabecera h1').first().waitFor();
      await p.quieta();
    };
    const mios = () => base().recordatorios.filter((r) => r.papel === papel);
    const enUnDia = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    const idiomas = [['es', 'Recuérdame llamar a la gestoría', 'en tres días'], ['ca', 'Recorda’m trucar a la gestoria', 'd’aquí a tres dies'], ['en', 'Remind me to call the accountant', 'in three days']];
    try {
      for (const [i, [codigo, sin, plazo]] of idiomas.entries()) {
        lengua = i;
        await page.evaluate((c) => { localStorage.veta_d_pref = JSON.stringify({ idioma: c, tema: 'auto' }); }, codigo);
        await recarga();
        await p.habla('recordatorio');
        await p.dice(sin);
        igual(await p.texto('.habla-caso .habla-nota'), t('habla.recuerdo.que_dia'), `${codigo}: sin día, lo pide`);
        igual(await guarda().count(), 0, `${codigo}: sin día no se ofrece guardar`);
        await p.habla('recordatorio');
        await p.dice(`${sin} ${plazo}`);
        igual(await guarda().count(), 1, `${codigo}: con día se puede guardar`);
        const dicho = await p.texto('.habla-caso');
        exige(!/\d{1,2}:\d{2}/.test(dicho), `${codigo}: dice una hora que nadie ha puesto: «${dicho}»`);
      }
    } finally {
      lengua = 0;
      await page.evaluate(() => { localStorage.veta_d_pref = JSON.stringify({ idioma: 'es', tema: 'auto' }); });
      await recarga();
    }
    igual(mios(), [], 'entender no guarda nada');
    // El día leído sale puesto en su campo: si está mal leído se corrige ahí, y se guarda el corregido.
    await p.habla('recordatorio');
    await p.dice('Recuérdame revisar las llaves en tres días');
    igual(await page.inputValue('#recuerdo-dia'), enUnDia(3), 'el día leído, puesto en el campo');
    await page.fill('#recuerdo-dia', enUnDia(6));
    igual(await p.manda(guarda(), /\/api\/v1\/tareas$/), 200, 'guardarlo con el día corregido');
    igual(mios().map((r) => r.dia), [enUnDia(6)], 'se guarda el día corregido');
    await p.va('hoy');
    igual(await p.manda(page.getByRole('button', { name: `${t('recado.quita')}: Revisar las llaves` }), /\/tareas\/[^/]+\/cerrar$/), 200, 'quitarlo');
    // Se elige el día a mano, se guarda y la base lo tiene sin el «recuérdame».
    await p.habla('recordatorio');
    await p.dice('Recuérdame llamar a la gestoría');
    await page.fill('#recuerdo-dia', enUnDia(5));
    await p.foto('recordatorio-pide-dia');
    igual(await p.manda(guarda(), /\/api\/v1\/tareas$/), 200, 'guardarlo');
    igual(mios(), [{ papel, texto: 'Llamar a la gestoría', dia: enUnDia(5), cliente: null }], 'lo guardado');
    const hoy = () => page.locator('.tramo.recados').filter({ hasText: t('recado.hoy') });
    await p.va('hoy');
    igual(await hoy().count(), 0, 'antes de su día no sale en lo de hoy');
    await page.locator('.tramo.recados').filter({ hasText: t('recado.proximas') }).getByText('Llamar a la gestoría').waitFor();
    siembra('llega_el_dia', mundo.org);
    await recarga();
    await hoy().getByText('Llamar a la gestoría').waitFor();
    exige(await page.evaluate(() => document.querySelector('.recados').compareDocumentPosition(document.querySelector('.hoy-ahora')) & Node.DOCUMENT_POSITION_FOLLOWING), 'no sale lo primero');
    await p.foto('recordatorio-hoy');
    igual(await p.manda(hoy().getByRole('button', { name: `${t('recado.ya')}: Llamar a la gestoría` }), /\/tareas\/[^/]+\/cerrar$/), 200, 'marcarlo hecho');
    igual(await hoy().count(), 0, 'hecho, se va');
    igual(mios(), [], 'y la base ya no lo tiene');
    let enlazado = '';
    if (papel === 'agente') {
      // Con el nombre entero viene elegido el cliente; con un trozo se pregunta. Al guardar queda enlazado.
      await p.habla('recordatorio');
      await p.dice('Recuérdame llamar a Aina Ficticia mañana');
      igual(await page.locator('#recuerdo-quien option:checked').textContent(), 'Aina Ficticia', 'el nombre entero, elegido');
      await p.habla('recordatorio');
      await p.dice('Recuérdame llamar a Aina mañana');
      igual(await page.locator('#recuerdo-quien option:checked').textContent(), t('habla.recuerdo.elige'), 'con un trozo no pregunta de quién es');
      igual(await guarda().count(), 0, 'deja guardar sin decir de quién es');
      await p.foto('recordatorio-de-quien');
      await page.selectOption('#recuerdo-quien', { label: 'Aina Ficticia' });
      igual(await p.manda(guarda(), /\/api\/v1\/tareas$/), 200, 'guardar con cliente');
      igual(mios().map((r) => r.cliente), ['Aina Ficticia'], 'enlazado en la base');
      await p.va('hoy');
      const fila = page.locator('.recado').filter({ hasText: 'Llamar a Aina' });
      igual(await fila.locator('.recado-quien').textContent(), 'Aina Ficticia', 'de quién es');
      igual(await p.manda(fila.getByRole('button', { name: new RegExp(`^${t('recado.quita')}:`) }), /\/cerrar$/), 200, 'quitarlo');
      igual(mios(), [], 'quitado de la base');
      enlazado = ' · con el nombre entero viene elegido, con un trozo pregunta; enlazado y quitado';
    }
    return `pide el día y no dice hora en es, ca y en · no sale antes de su día; ese día, lo primero, y «Hecho» lo borra${enlazado}`;
  });
}

// Un cambio del estado común que cae entre que una pantalla se pinta y se suscribe no se pierde: se repinta.
prueba('ordenes_idiomas', 'agente', async (p) => {
  const visto = await p.page.evaluate(async () => {
    const { html, render } = await import('../js/vendor/preact-htm.js');
    const { usaEstado, cambia } = await import('../js/nucleo/estado.js');
    let tocado = false;
    const Sonda = () => {
      const estado = usaEstado();
      const pintado = estado.sonda || 'antes';
      if (!tocado) { tocado = true; cambia({ sonda: 'después' }); }
      return html`<i>${pintado}</i>`;
    };
    const caja = document.body.appendChild(document.createElement('div'));
    render(html`<${Sonda} />`, caja);
    await new Promise((ya) => setTimeout(ya, 500));
    const texto = caja.textContent;
    render(null, caja);
    caja.remove();
    return texto;
  });
  igual(visto, 'después', 'un cambio entre pintar y suscribirse se pierde');
  return 'lo que cambia entre pintar y suscribirse se repinta';
});

/** Qué orden ha preparado la tarjeta de alguien, con el nombre que le da la app («» si ninguna). Puede haber varias en marcha: lo dice la base. */
const laPreparo = (nombre) => python('-c', `
import sys, uuid
from sqlalchemy import select
from apps.api.db import SessionLocal
from apps.api.models.action import Action, ActionStatus
from apps.api.models.rule import Rule
from apps.api.routers.api_v1.reglas import localizador
from scripts.siembra_app import contactos
org = uuid.UUID(sys.argv[1])
with SessionLocal() as db:
    quien = contactos(db, org)[sys.argv[2]]
    suya = select(Rule.familia_id).join(Action, Action.regla_id == Rule.id).where(Action.org_id == org, Action.contact_id == quien, Action.status == ActionStatus.SUGGESTED)
    ultima = db.scalars(select(Rule.id).where(Rule.org_id == org, Rule.familia_id.in_(suya)).order_by(Rule.version.desc())).first()
    print('orden:' + (localizador(org, ultima) if ultima else ''))`, mundo.org, nombre).trim().split('\n').pop().replace('orden:', '');

// La orden que preparó un mensaje se para en otro teléfono mientras ella lo está cambiando: ni sale ni pierde lo escrito.
prueba('para', 'agente', async (p) => {
  const { page } = p;
  const pide = (ruta) => page.evaluate(async (x) => (await fetch(`/api/v1/${x}`, { headers: { Authorization: `Bearer ${JSON.parse(sessionStorage.veta_v_sesion).token}` } })).json(), ruta);
  const quien = deVenta[0], suya = async () => (await pide('hoy')).tarjetas.find((x) => x.nombre === quien && x.tipo !== 'recordatorio');
  if ((await pide('hoy')).tarjetas.some((x) => x.orden_parada === undefined)) return 'este servidor todavía no avisa de la orden parada';
  const enMarcha = async () => {
    await p.va('hoy');
    await p.va('veta');
    await page.locator('.regla-fila button', { hasText: 'quiera vender' }).first().click();
    await p.quieta();
    for (const [boton, ruta] of [['regla.vuelve', /\/reanudar$/], ['prueba.confirma', /\/confirmar$/], ['regla.prueba', /\/probar$/], ['regla.activa', /\/activar$/]])
      igual(await p.manda(page.getByRole('button', { name: t(boton) }), ruta), 200, t(boton));
  };
  const delante = async () => {
    await p.va('veta');
    await page.waitForTimeout(10.5e3); // lo leído vale diez segundos
    await p.va('hoy');
    if (!(await p.texto('.piedra-quien')).includes(quien)) await page.locator('.hoy-lista .fila-toca').filter({ hasText: quien }).first().click();
    await p.quieta();
  };
  const boton = (clave) => page.locator('.piedra').getByRole('button', { name: t(clave), exact: true });
  await enMarcha();
  // Escribe por el webhook con la orden en marcha: la tarjeta la prepara ella, nadie la une a mano.
  await page.waitForTimeout(1100);
  await llegaEnDirecto(quien, 'Al final quiero vender el piso este año. ¿Cómo lo hacemos?', Math.floor);
  let cual = '';
  for (let i = 0; !(cual = laPreparo(quien)) && i < 20; i++) await page.waitForTimeout(1000);
  exige(cual, `la orden en marcha no ha preparado nada para ${quien}`);
  const una = await suya();
  exige(una?.borrador_sello, `la tarjeta de ${quien} no se puede cambiar: ${JSON.stringify(una)}`);
  igual(una.orden_parada, null, 'con la orden en marcha no avisa');
  await delante();
  exige(await boton('piedra.abrir').count() || await boton('piedra.copiar').count(), 'con la orden en marcha no se puede enviar');
  // Si no la ha tocado, al parar la orden el servidor la rehace sin ella y no hay nada que frenar. Tocada, se queda como está y no sale.
  const cambiaPor = async (texto) => { await boton('piedra.cambiar').click(); await page.fill('#borrador', texto); };
  const antes = 'Hola, soy Laura. Te mando la valoración esta tarde.', mio = 'Hola, soy Laura. Te llamo mañana y lo vemos con calma.';
  await cambiaPor(antes);
  igual(await p.manda(boton('piedra.guardar'), /\/borrador$/), 200, 'cambiarla con la orden en marcha');
  await cambiaPor(mio);

  // La para quien puede: ella desde su otro teléfono o, si la orden es de la oficina, dirección.
  const pararla = (q) => q.page.getByRole('button', { name: t('regla.para'), exact: true });
  let otro = await entra('agente'), suyo = true;
  await otro.va(`regla-${cual}`);
  if (!(await pararla(otro).count())) {
    exige((await pide('reglas')).reglas.find((x) => x.regla === cual)?.oficina, 'su propia orden no la puede parar');
    await otro.page.context().close();
    otro = sesiones.direccion ||= await entra('direccion');
    suyo = false;
    await otro.va(`regla-${cual}`);
  }
  igual(await otro.manda(pararla(otro), /\/parar$/), 200, 'pararla');
  if (suyo) await otro.page.context().close();

  igual(await p.manda(boton('piedra.guardar'), /\/borrador$/), 409, 'guardar sin haber visto que está parada');
  p.esperaba(409);
  await page.locator('.piedra-parada').waitFor();
  igual([await p.texto('.piedra-parada'), await page.inputValue('#borrador'), (await suya()).borrador], [t('piedra.parada'), mio, antes], 'lo dice, no pierde lo escrito y no lo guarda');
  await p.foto('parada-cambia');
  await boton('piedra.dejalo').click();
  await p.quieta();
  igual([await boton('piedra.abrir').count(), await boton('piedra.copiar').count(), await boton('piedra.parada.cambia').count()], [0, 0, 1], 'no se puede sacar: solo cambiarlo');
  await p.foto('parada-lista');
  await boton('piedra.parada.cambia').click();
  await page.fill('#borrador', mio);
  igual(await p.manda(boton('piedra.guardar'), /\/borrador$/), 200, 'guardar habiéndolo leído');
  const luegoDe = await suya();
  igual([luegoDe.borrador, luegoDe.orden_parada, await page.locator('.piedra-parada').count()], [mio, null, 0], 'con su texto ya puede salir');
  exige(await boton('piedra.abrir').count() || await boton('piedra.copiar').count(), 'con su texto sigue sin poder enviarse');
  await p.foto('parada-suya');
  return `la para ${suyo ? 'ella en otro teléfono' : 'dirección'} mientras escribe a ${quien}: no se guarda ni sale hasta que lo lee, y no pierde lo escrito`;
});

// ── La cartera: pisos, visitas y operaciones ─────────────────────────────────────────────────
/** Lo que la base guarda de la cartera, con nombres en vez de números internos y las horas en el reloj de Madrid. */
const cartera = () => JSON.parse(python('-c', `
import json, sys, uuid
from zoneinfo import ZoneInfo
from sqlalchemy import select
from apps.api.db import SessionLocal
from apps.api.models import Message, Property, User
from apps.api.models.cita_visita import CitaVisita
from apps.api.models.operacion import Operacion, OperacionPaso
from apps.api.models.piso import PisoContacto, PisoFoto
from scripts.siembra_app import contactos
org = uuid.UUID(sys.argv[1])
with SessionLocal() as db:
    quien = {i: n for n, i in contactos(db, org).items()}
    papel = {u.id: u.email.split("-")[0] for u in db.scalars(select(User).where(User.org_id == org))}
    def todo(x):
        return list(db.scalars(select(x).where(x.org_id == org).order_by(x.created_at)))
    pisos = todo(Property)
    calle = {p.id: p.address for p in pisos}
    fotos, pasos = todo(PisoFoto), todo(OperacionPaso)
    dice = {m.id: m.normalized for m in db.scalars(select(Message).where(Message.id.in_([u.message_id for u in todo(PisoContacto)])))}
    print(json.dumps({
        "pisos": [{"direccion": p.address, "tipo": p.property_type, "hab": p.rooms, "metros": float(p.m2) if p.m2 is not None else None, "precio": float(p.price) if p.price is not None else None,
            "zona": p.zone, "terraza": p.terraza, "ascensor": p.ascensor, "luz": p.luz, "ref": p.ref, "lleva": papel.get(p.lleva_user_id), "retirado": p.retirado_en is not None,
            "fotos": sum(1 for f in fotos if f.property_id == p.id and f.borrada_en is None)} for p in pisos],
        "uniones": [{"piso": calle[u.property_id], "quien": quien[u.contact_id], "papel": u.papel, "frase": dice.get(u.message_id), "por": papel.get(u.unido_por), "separada": u.separado_en is not None} for u in todo(PisoContacto)],
        "citas": [{"piso": calle[v.property_id], "quien": quien[v.contact_id], "lleva": papel.get(v.user_id), "cuando": v.inicio and v.inicio.astimezone(ZoneInfo("Europe/Madrid")).strftime("%Y-%m-%d %H:%M"),
            "estado": str(v.estado), "version": v.version} for v in todo(CitaVisita)],
        "operaciones": [{"piso": calle[o.property_id], "quien": quien[o.contact_id], "tipo": o.tipo, "paso": o.paso, "sigue": o.sigue, "abierta": o.cerrada_en is None, "version": o.version,
            "pasos": [[x.de, x.a, x.dia.isoformat()] for x in pasos if x.operacion_id == o.id]} for o in todo(Operacion)],
    }, default=str))`, mundo.org).trim().split('\n').pop());
const enLaBase = (que, piso, quien) => cartera()[que].filter((x) => (que === 'pisos' ? x.direccion : x.piso) === piso && (!quien || x.quien === quien));
/** Otra mano con la misma sesión: habla con el servidor sin pasar por la app. */
const mano = async (p, metodo, ruta, cuerpo) => {
  const { token } = await p.page.evaluate(() => JSON.parse(sessionStorage.veta_v_sesion));
  const deFichero = cuerpo instanceof FormData;
  const r = await fetch(new URL(`/api/v1/${ruta}`, URL_APP), { method: metodo, headers: { Authorization: `Bearer ${token}`, ...(cuerpo && !deFichero && { 'Content-Type': 'application/json' }) }, body: deFichero ? cuerpo : cuerpo && JSON.stringify(cuerpo) });
  return { status: r.status, ...await r.json() };
};
const bien = (r, que) => { exige(r.status < 300, `${que}: ${JSON.stringify(r)}`); return r; };
let calles = 0;
/** Una calle que no ha salido en esta pasada: cada comprobación trae su piso. */
const calleNueva = () => `Calle Ficticia ${100 + (calles += 1)}`;
const pisoNuevo = async (p, direccion = calleNueva()) => ({ direccion, ...bien(await mano(p, 'POST', 'pisos', { direccion, tipo: 'piso' }), 'dar de alta un piso') });
const suLocalizador = async (p, nombre) => (await mano(p, 'GET', 'clientes?limite=50')).clientes.find((c) => c.nombre === nombre).cliente;
/** Une a alguien con un piso por una frase suya, sin pasar por la app. */
const poneEn = async (p, piso, nombre, papel, frase) => {
  const cliente = await suLocalizador(p, nombre);
  const { mensajes } = await mano(p, 'GET', `chats/${encodeURIComponent(cliente)}/mensajes?limite=100`);
  return bien(await mano(p, 'POST', `pisos/${encodeURIComponent(piso.id)}/uniones`, { cliente, papel, mensaje: (mensajes.find((m) => sinComillas(m.texto) === frase) || exige(false, `no encuentro «${frase}» en ${JSON.stringify(mensajes)}`)).id }), `unir a ${nombre}`);
};
const empiezaPorFuera = async (p, piso, nombre, tipo) => bien(await mano(p, 'POST', 'operaciones', { cliente: await suLocalizador(p, nombre), piso: piso.id, tipo }), `empezar la operación de ${nombre}`);
const relee = async (p) => { await p.page.reload(); await p.quieta(); }; // lo que se lee tras recargar viene del servidor
const abrePiso = async (p, piso) => { await p.va('hoy'); await p.va(`piso-${encodeURIComponent(piso.id)}`); };
const dice = async (p, frase) => { await p.page.locator('.aviso', { hasText: frase }).waitFor({ timeout: 10000 }).catch(async () => exige(false, `no dice «${frase}»; dice «${(await p.page.locator('.aviso').allInnerTexts()).join(' · ')}»`)); };
const deshaz = (p) => p.page.locator('.aviso button').click();
const guarda = (p) => p.page.locator('.piedra-accion .boton-principal');
const cara = (p, nombre) => p.page.locator('.cara', { hasText: nombre });
const FRASE = { aina: 'Hola, queremos vender el piso de la calle Inventada, ¿nos podéis hacer una valoración?', bru: 'Buenos días, ¿el ático de la plaza Imaginaria sigue disponible? Queremos visitarlo.' };
const JPEG = join(APP, 'assets/pisos/gracia.webp');

prueba('pisos', 'agente', async (p) => {
  const { page } = p;
  const titulo = 'Calle Inventada 7';
  await p.va('pisos');
  await page.getByRole('button', { name: t('pisos.anade') }).first().click();
  await page.setInputFiles('.de-galeria', JPEG);
  await page.fill('#alta-calle', titulo);
  await page.getByRole('radio', { name: t('tipo.piso'), exact: true }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: t('alta.mas') }).click();
  await page.fill('#alta-metros', '82');
  await page.getByRole('button', { name: t('piso.terraza') }).click();
  const sube = luego(page.waitForResponse((r) => /\/fotos$/.test(new URL(r.url()).pathname), { timeout: 20000 }));
  igual(await p.manda(guarda(p), /\/pisos$/), 200, 'dar de alta el piso');
  exige((await sube).ok(), `la foto no se guarda: ${(await sube).status()}`);
  await page.waitForFunction(() => /^#piso-/.test(location.hash));
  await p.quieta();
  const [suyo] = enLaBase('pisos', titulo);
  igual([suyo.tipo, suyo.hab, suyo.metros, suyo.terraza, suyo.ascensor, suyo.luz, suyo.lleva, suyo.fotos, suyo.retirado], ['piso', 3, 82, true, null, null, 'agente', 1, false], 'el piso guardado: lo que no se tocó no consta');
  await relee(p);
  await page.waitForFunction(() => { const x = document.querySelector('.galeria img'); return x?.src.startsWith('blob:') && x.naturalWidth > 0; }).catch(() => exige(false, 'la foto guardada no vuelve del servidor'));
  igual(await p.texto('.piso-pagina h1'), titulo, 'el nombre del piso');
  await p.foto('piso-alta');

  // Editar: también la calle, que la dice el servidor. Solo va lo tocado, y se deshace. (Leer la base tarda: primero se deshace.)
  const id = decodeURIComponent((await page.evaluate(() => location.hash)).slice('#piso-'.length));
  const calle = async (nueva) => {
    await page.getByRole('button', { name: t('alta.editar') }).click();
    await p.quieta();
    const antes = await page.inputValue('#alta-calle');
    await page.fill('#alta-calle', nueva);
    const cambia = luego(page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/pisos/')));
    igual(await p.manda(guarda(p), /\/pisos\/[^/]+$/, 'PATCH'), 200, 'cambiar la calle');
    igual((await cambia).postDataJSON(), { direccion: nueva }, 'solo se manda lo tocado');
    return antes;
  };
  igual(await calle('Calle Inventada 9'), titulo, 'la calle al editar');
  igual(await p.manda(page.locator('.aviso button'), /\/pisos\/[^/]+$/, 'PATCH'), 200, 'deshacer el cambio');
  igual(await calle('Calle Inventada 11'), titulo, 'deshacer devuelve la calle');
  igual(cartera().pisos.map((x) => x.direccion).filter((x) => x.startsWith('Calle Inventada')), ['Calle Inventada 11'], 'la calle cambiada');
  await calle(titulo);

  // De quién es: se propone a quien nombró la calle, con su frase; tocarla la une. Y se separa.
  await abrePiso(p, { id });
  igual((await page.locator('.une-propuesta .cita-texto').allTextContents()).map((x) => x.trim()), [FRASE.aina], 'a quién se propone');
  await p.foto('piso-propuesta');
  igual(await p.manda(page.locator('.une-propuesta').first(), /\/uniones$/), 200, 'unir a la propuesta');
  igual(enLaBase('uniones', titulo), [{ piso: titulo, quien: 'Aina Ficticia', papel: 'vende', frase: FRASE.aina, por: 'agente', separada: false }], 'la unión');
  igual(await p.manda(page.getByRole('button', { name: t('une.separar', { quien: 'Aina' }) }), /\/uniones\/[^/]+$/, 'DELETE'), 200, 'separar a la dueña');
  igual(enLaBase('uniones', titulo).map((x) => x.separada), [true], 'la unión, separada');
  // A quien le interesa, elegido a mano y con su frase; también se separa.
  await page.getByRole('button', { name: t('une.a_quien') }).click();
  await cara(p, 'Bru').click();
  igual(await p.manda(page.locator('.une-frase', { hasText: FRASE.bru }), /\/uniones$/), 200, 'unir a quien le interesa');
  igual(enLaBase('uniones', titulo, 'Bru Ficticio').map((x) => [x.papel, x.frase, x.separada]), [['pregunta', FRASE.bru, false]], 'a quién le interesa');
  igual(await p.manda(page.getByRole('button', { name: t('une.separar', { quien: 'Bru' }) }), /\/uniones\/[^/]+$/, 'DELETE'), 200, 'separar a quien le interesaba');
  igual(enLaBase('uniones', titulo, 'Bru Ficticio').map((x) => x.separada), [true], 'a quien le interesaba, separado');
  return `«${titulo}» con su foto, su calle cambiada y devuelta, ${enLaBase('uniones', titulo).length} personas unidas con su frase y separadas`;
});

prueba('pisos', 'agente', async (p) => {
  const { page } = p;
  const [una, dos] = [calleNueva(), calleNueva()];
  const mete = async (texto) => {
    const lee = luego(page.waitForResponse((r) => /\/pisos\/fichero\/leer$/.test(r.url())));
    await page.setInputFiles('.de-fichero', { name: 'pisos.csv', mimeType: 'text/csv', buffer: Buffer.from(texto) });
    await lee;
    await p.quieta();
    return (await page.locator('.trae-cifras b').allInnerTexts()).map(Number);
  };
  const trae = async () => { igual(await p.manda(guarda(p), /\/pisos\/fichero$/), 200, 'guardar el fichero'); await page.waitForFunction(() => location.hash === '#pisos'); };
  const conRef = `Referencia;Dirección;Tipo;Metros;Terraza\nF-1;${una};Piso;1.082,5;sí\nF-2;${dos};Ático;;no\n`;
  await p.va('fichero');
  // Lo que está mal se dice por su código, en su línea y en su idioma. No se guarda nada.
  await mete(`Referencia;Dirección;Tipo;Habitaciones;Metros;Precio;Terraza\nF-1;${una};Piso;99;3;0;quizá\nF-1;;Piso;tres;80;;sí\nF-3;${dos};Piso;;;;;de más\n`);
  const lineas = (await page.locator('.trae-lineas li').allInnerTexts()).map(plano);
  igual(lineas.length, 3, 'las líneas mal');
  for (const [n, ...codigos] of [[0, 'habitaciones_fuera', 'metros_fuera', 'precio_fuera', 'no_es_si_o_no'], [1, 'falta_dato', 'numero_no_claro', 'ref_repetida'], [2, 'sobran_celdas']])
    for (const x of codigos) exige(lineas[n].includes(t(`fichero.mal.${x}`)), `la línea ${n + 2} no dice «${t(`fichero.mal.${x}`)}»: ${lineas[n]}`);
  await p.foto('fichero-mal');
  for (const [texto, motivo] of [['PK\u0003\u0004', 'es_excel'], ['Tipo;Zona\nPiso;Norte\n', 'falta_columna'], ['Dirección;Tipo\n"Calle;Piso\n', 'comillas'], ['Dirección;Tipo\n', 'solo_cabecera'], ['Dirección;Tipo;Tipus\nA;B;C\n', 'columna_repetida'], [' \n', 'fichero_vacio'], ['Dirección;Tipo\nCalle de la Uni\uFFFDn 3;Piso\n', 'codificacion'], [`Dirección;Tipo\n${'Calle;Piso\n'.repeat(2001)}`, 'demasiadas_lineas']]) {
    await mete(texto);
    igual(await p.texto('.trae-mal'), t(`fichero.mal.${motivo}`), `un fichero que no se puede leer (${motivo})`);
    p.esperaba(422);
  }
  igual([enLaBase('pisos', una).length, enLaBase('pisos', dos).length], [0, 0], 'con líneas mal no se guarda nada');

  // Con referencias: entran dos, y el mismo fichero otra vez los cambia, no los repite.
  igual(await mete(conRef), [2, 0], 'lo que entra');
  igual(await page.locator('.trae-aviso').count(), 0, 'con referencias no avisa de nada');
  igual(enLaBase('pisos', una).length, 0, 'mirarlo no lo guarda');
  await trae();
  igual(enLaBase('pisos', una).map((x) => [x.ref, x.metros, x.terraza, x.ascensor, x.lleva]), [['F-1', 1082.5, true, null, 'agente']], 'el primero del fichero');
  await p.va('fichero');
  igual(await mete(conRef.replace('1.082,5', '90')), [0, 2], 'el mismo fichero otra vez');
  await trae();
  igual([enLaBase('pisos', una).map((x) => x.metros), enLaBase('pisos', dos).length], [[90], 1], 'repetirlo cambia los que hay');
  // Sin referencias el servidor no puede saberlo: entran otra vez. Se dice antes, no después.
  const suelto = calleNueva();
  for (const n of [1, 2]) {
    await p.va('fichero');
    // La segunda vez ya hay uno en esa dirección: se dice eso, que es lo que importa. Y siempre, la columna que no se usa.
    const entran = await mete(`Dirección;Tipo;Llaves\n${suelto};Piso;sí\n`);
    igual([entran, (await page.locator('.trae-aviso').allInnerTexts()).map(plano)], [[1, 0], [t(n === 1 ? 'fichero.sin_ref_1' : 'fichero.repetida_1'), t('fichero.no_uso').replace('{cuales}', 'Llaves')]], 'sin referencias, lo avisa');
    if (n === 1) await p.foto('fichero-sin-referencias');
    await trae();
    igual(enLaBase('pisos', suelto).length, n, 'lo que ha dicho que entraba');
  }
  // El tipo que trae el fichero es uno de los botones de siempre.
  await page.locator('.piso', { hasText: dos }).first().click();
  await p.quieta();
  await page.getByRole('button', { name: t('alta.editar') }).click();
  await p.quieta();
  igual((await page.locator('.alta-tipos [aria-checked=true]').allInnerTexts()).map(plano), [t('tipo.atico')], 'el tipo que trae el fichero');
  return `3 líneas mal dichas por su código, 8 ficheros que no se leen, 2 pisos que entran y al repetir cambian; sin referencias avisa de que se repiten, y de la columna que sobra`;
});

prueba('pisos', 'agente', async (p) => {
  const { page } = p;
  const retira = page.locator('.alta-retira');
  const enLaLista = async (piso) => { await p.va('pisos'); return page.locator('.mosaico .piso', { hasText: piso.direccion }).count(); };
  const abreAlta = async (piso) => { await p.va('hoy'); await p.va(`alta-${encodeURIComponent(piso.id)}`); };
  // Sin operación: se retira, y dentro del margen se puede deshacer.
  const libre = await pisoNuevo(p);
  await relee(p);
  await abreAlta(libre);
  await retira.click();
  await deshaz(p);
  await page.waitForTimeout(7000);
  igual([enLaBase('pisos', libre.direccion)[0].retirado, await enLaLista(libre)], [false, 1], 'deshacer no lo retira');
  await abreAlta(libre);
  igual(await p.manda(retira, /\/retirar$/), 200, 'retirarlo');
  igual([enLaBase('pisos', libre.direccion)[0].retirado, await enLaLista(libre)], [true, 0], 'el piso retirado');
  // Con una operación a la vista ni se intenta. Si alguien la abre mientras tanto, lo dice el servidor.
  const suyo = await pisoNuevo(p);
  await poneEn(p, suyo, 'Aina Ficticia', 'vende', FRASE.aina);
  await relee(p);
  await abreAlta(suyo);
  await empiezaPorFuera(p, suyo, 'Aina Ficticia', 'venta');
  igual(await p.manda(retira, /\/retirar$/), 409, 'retirar un piso con una operación recién abierta');
  await dice(p, t('error.retirar.operacion_abierta'));
  await p.foto('retirar-con-operacion');
  p.esperaba(409);
  igual([enLaBase('pisos', suyo.direccion)[0].retirado, await enLaLista(suyo)], [false, 1], 'el piso con operación sigue ahí');
  await abreAlta(suyo);
  let pide = 0;
  page.on('request', (r) => { if (/\/retirar$/.test(r.url())) pide += 1; });
  await retira.click();
  await dice(p, t('error.retirar.operacion_abierta'));
  await page.waitForTimeout(6500);
  igual(pide, 0, 'sabiendo que tiene una operación, no se pide');
  // La operación es de otra persona y no la ve: se dice que no se puede, y no por qué.
  const otra = await entraEnCartera('otra');
  const deNadie = calleNueva();
  const direccion = await entraEnCartera('direccion');
  const csv = new FormData();
  csv.append('fichero', new Blob([`Dirección;Tipo\n${deNadie};Piso\n`], { type: 'text/csv' }), 'pisos.csv');
  bien(await mano(direccion, 'POST', 'pisos/fichero', csv), 'dirección sube un piso que no lleva nadie');
  const suelto = { direccion: deNadie, ...(await mano(otra, 'GET', 'pisos')).pisos.find((x) => x.nombre === deNadie) };
  await poneEn(otra, suelto, 'Ciro Ficticio', 'vende', 'Me quiero mudar este año y vender mi casa.');
  await empiezaPorFuera(otra, suelto, 'Ciro Ficticio', 'venta');
  await relee(p);
  await abrePiso(p, suelto); // la pasada mira aquí que no se vea ni su nombre ni su frase
  igual([await page.locator('.camino-toca-paso').count(), await page.locator('.une-ya').count()], [0, 0], 'lo de otra persona no asoma en el piso');
  await abreAlta(suelto);
  igual(await p.manda(retira, /\/retirar$/), 409, 'retirar un piso con una operación que no ve');
  await dice(p, t('error.retirar.no_se_puede'));
  await p.foto('retirar-no-se-puede');
  p.esperaba(409);
  igual(enLaBase('pisos', deNadie)[0].retirado, false, 'el piso de otra operación sigue ahí');
  // Y al revés: la otra agente no ve los pisos que lleva esta, ni con su enlace.
  await relee(otra);
  igual(await (async () => { await otra.va('pisos'); return (await otra.page.locator('.mosaico .piso strong').allTextContents()).filter((x) => x === suyo.direccion).length; })(), 0, 'un piso de la agente en la lista de otra');
  await abrePiso(otra, suyo);
  exige(!(await otra.texto()).includes(suyo.direccion), 'con el enlace, otra agente ve el piso');
  exige((await otra.texto()).includes(t('error.no_existe')), 'con el enlace de un piso ajeno no dice que no es suyo');
  igual((await mano(otra, 'GET', `pisos/${encodeURIComponent(suyo.id)}`)).status, 404, 'el piso ajeno, pedido a mano');
  otra.esperaba(404);
  igual([...otra.errores, ...direccion.errores], [], 'errores en los otros navegadores');
  return 'sin operación se retira y se deshace; con una, dice por qué; con una ajena, solo que no se puede; otra agente no lo ve ni con su enlace';
});

prueba('agenda', 'agente', async (p) => {
  const { page } = p;
  const piso = await pisoNuevo(p);
  const manana = enMadrid(new Date(Date.now() + 864e5));
  const cita = (n = 0) => enLaBase('citas', piso.direccion)[n];
  const deBase = (x) => [x.quien, x.lleva, x.cuando, x.estado];
  await relee(p);
  // Con día: lo que se toca en el reloj es lo que queda, en hora de Madrid.
  await p.va('apunta');
  await cara(p, 'Bru').click();
  await page.locator('.elige-pisos .piso', { hasText: piso.direccion }).click();
  await page.locator('.dias button').nth(1).click();
  await page.locator('.horas button', { hasText: /^17$/ }).click();
  await page.locator('.cuartos button', { hasText: '17:45' }).click();
  await p.foto('apunta-cuando');
  igual(await p.manda(guarda(p), /\/agenda$/), 200, 'apuntar la visita');
  igual(deBase(cita()), ['Bru Ficticio', 'agente', `${manana} 17:45`, 'prevista'], 'la visita apuntada');
  await relee(p);
  await p.va('visitas');
  const suya = page.locator('.visita-foto', { hasText: piso.direccion });
  igual(await suya.locator('.visita-hora').first().innerText(), '17:45', 'la hora que se lee');
  // Cambiarla: va el día y la hora, y nunca con quién.
  const cambia = async (h) => {
    await suya.first().click();
    const abre = page.locator('.hoja').getByRole('button', { name: t('visita.cambiar') });
    if (await abre.count()) await abre.click();
    await page.locator('.hoja .horas button', { hasText: new RegExp(`^${h}$`) }).click();
    const pedida = luego(page.waitForRequest((r) => r.method() === 'PATCH'));
    const status = await p.manda(page.locator('.hoja .boton-principal'), /\/agenda\/[^/]+$/, 'PATCH');
    return [status, (await pedida).postDataJSON()];
  };
  igual(await cambia(11), [200, { version: 1, dia: manana, hora: '11:45' }], 'cambiar la hora');
  igual([deBase(cita())[2], cita().version], [`${manana} 11:45`, 2], 'la hora cambiada');
  // Otra mano la cambia mientras se mira: no se pisa, se dice y se enseña cómo ha quedado.
  const { visitas } = await mano(p, 'GET', 'agenda');
  const v = visitas.find((x) => x.piso.nombre === piso.direccion);
  bien(await mano(p, 'PATCH', `agenda/${encodeURIComponent(v.id)}`, { version: v.version, dia: manana, hora: '09:15' }), 'cambiarla desde otro sitio');
  igual((await cambia(18))[0], 409, 'cambiar lo que ya ha cambiado');
  await dice(p, t('error.cita_cambiada'));
  p.esperaba(409);
  await p.quieta();
  igual([deBase(cita())[2], await suya.locator('.visita-hora').first().innerText()], [`${manana} 09:15`, '09:15'], 'manda lo que puso la otra mano');
  // Anular: dentro del margen se deshace; pasado, queda anulada.
  const anula = async () => { await suya.first().click(); return page.locator('.hoja').getByRole('button', { name: t('visita.anular') }); };
  await (await anula()).click();
  await deshaz(p);
  await page.waitForTimeout(7000);
  igual([cita().estado, await suya.count()], ['prevista', 1], 'deshacer no la anula');
  igual(await p.manda(await anula(), /\/anular$/), 200, 'anular la visita');
  igual([cita().estado, await suya.count()], ['anulada', 0], 'la visita anulada');
  // Sin día: se apunta igual, y se dice que falta. Deshacer la anula. (Leer la base tarda: primero se deshace.)
  const sinDia = async () => {
    await p.va('hoy');
    await p.va(`apunta-piso-${encodeURIComponent(piso.id)}`);
    await cara(p, 'Bru').click();
    await page.locator('.sin-saber').click();
    igual(await p.manda(guarda(p), /\/agenda$/), 200, 'apuntar sin día');
  };
  await sinDia();
  igual(await p.manda(page.locator('.aviso button'), /\/anular$/), 200, 'deshacer la visita apuntada');
  await sinDia();
  igual(enLaBase('citas', piso.direccion).slice(1).map(deBase), [['Bru Ficticio', 'agente', null, 'anulada'], ['Bru Ficticio', 'agente', null, 'prevista']], 'la deshecha y la que queda sin día');
  exige((await p.texto()).includes(t('visitas.sin_dia')), 'no dice que falta el día');
  await p.foto('visita-sin-dia');
  return `${manana} a las 17:45, luego a las 11:45; otra mano la pone a las 09:15 y no se pisa; anulada. Otras dos sin día, una deshecha`;
});

prueba('operaciones', 'agente', async (p) => {
  const { page } = p;
  const piso = await pisoNuevo(p);
  const base_ = (quien) => enLaBase('operaciones', piso.direccion, quien);
  const hoy = enMadrid(new Date());
  const foto = new FormData();
  foto.append('foto', new Blob([readFileSync(JPEG)], { type: 'image/webp' }), 'una.webp');
  bien(await mano(p, 'POST', `pisos/${encodeURIComponent(piso.id)}/fotos`, foto), 'subir una foto');
  await poneEn(p, piso, 'Aina Ficticia', 'vende', FRASE.aina);
  await relee(p);
  const empieza = async (quien) => {
    await p.va('hoy');
    await p.va('empieza');
    await cara(p, quien).click();
    await page.locator('.elige-pisos .piso', { hasText: piso.direccion }).click();
    await p.quieta();
  };
  // Quien ya está en el piso: se sabe que vende y no se pregunta nada más.
  await empieza('Aina');
  igual([await page.locator('.une-frase').count(), await page.locator('.empieza-tipo [aria-checked=true]').innerText().then(plano)], [0, t('operaciones.vende')], 'quien ya está unida');
  igual(await p.manda(guarda(p), /\/operaciones$/), 200, 'empezar su venta');
  igual(base_('Aina Ficticia').map((x) => [x.tipo, x.paso, x.abierta, x.version]), [['venta', 1, true, 1]], 'la venta empezada');
  // Quien no está: elige dónde lo dice ahí mismo, y con eso se le une y se empieza.
  await empieza('Bru');
  igual(await p.texto('.apunta-pregunta'), t('une.cual', { quien: 'Bru' }), 'a quien no está unido se le pide su frase');
  await p.foto('empieza-frase');
  await page.locator('.une-frase', { hasText: FRASE.bru }).click();
  await p.foto('empieza-frase-elegida');
  const une = luego(page.waitForResponse((r) => /\/uniones$/.test(r.url())));
  igual(await p.manda(guarda(p), /\/operaciones$/), 200, 'empezar su compra');
  igual((await une).status(), 200, 'unirle con su frase');
  igual([enLaBase('uniones', piso.direccion, 'Bru Ficticio').map((x) => [x.papel, x.frase]), base_('Bru Ficticio').map((x) => [x.tipo, x.paso])], [[['pregunta', FRASE.bru]], [['compra', 1]]], 'la unión y la compra');
  // Otra vez lo mismo: ya la tiene.
  await empieza('Aina');
  igual(await p.manda(guarda(p), /\/operaciones$/), 409, 'empezarla dos veces');
  await dice(p, t('error.ya_abierta'));
  p.esperaba(409);
  igual(base_('Aina Ficticia').length, 1, 'sigue habiendo una');

  // En Hoy, su tarjeta lleva la foto del piso: el servidor dice de qué cliente es.
  await relee(p);
  await p.va('hoy');
  const tarjetas = (await mano(p, 'GET', 'hoy')).tarjetas;
  const deEllos = tarjetas.filter((x) => ['Aina Ficticia', 'Bru Ficticio'].includes(x.nombre));
  exige(deEllos.length > 0 && deEllos.every((x) => x.cliente), `las tarjetas de Hoy no dicen de qué cliente son: ${JSON.stringify(tarjetas.map((x) => [x.nombre, !!x.cliente]))}`);
  await page.waitForFunction(() => { const xs = [...document.querySelectorAll('.piedra-foto img, .asunto img')]; return xs.length > 0 && xs.every((x) => x.src.startsWith('blob:') && x.naturalWidth > 0); }, null, { timeout: 8000 }).catch(() => exige(false, 'en Hoy no sale la foto del piso'));
  await p.foto('hoy-con-foto');

  // Moverla: espera a que pase el margen. Deshacer dentro de él no manda nada.
  const abre = async () => { await abrePiso(p, piso); };
  const pasa = async (n) => { await page.locator('.camino-toca-paso button').nth(n - 1).click(); await page.locator('.mueve').waitFor(); return page.locator('.mueve .boton-principal'); };
  const paso = () => page.locator('.camino-toca-paso button').evaluateAll((xs) => xs.findIndex((x) => x.getAttribute('aria-current') === 'step') + 1);
  await abre();
  await (await pasa(2)).click();
  await deshaz(p);
  await page.waitForTimeout(7000);
  igual([base_('Aina Ficticia')[0].paso, base_('Aina Ficticia')[0].version, await paso()], [1, 1, 1], 'deshacer la deja donde estaba');
  const mueve = await pasa(2);
  await page.locator('.mueve-falta button').first().click();
  igual(await p.manda(mueve, /\/paso$/), 200, 'moverla');
  const movida = base_('Aina Ficticia')[0];
  igual([movida.paso, movida.sigue, movida.version, movida.pasos.at(-1), await paso()], [2, t('falta_para.dia'), 2, [1, 2, hoy], 2], 'la venta movida, con su día y lo que falta');
  await p.foto('operacion-movida');
  // Otra mano la mueve mientras se mira: no se pisa, se dice y se ve dónde está.
  const { operaciones } = await mano(p, 'GET', 'operaciones');
  const o = operaciones.find((x) => x.piso.nombre === piso.direccion && x.tipo === 'venta');
  bien(await mano(p, 'POST', `operaciones/${encodeURIComponent(o.id)}/paso`, { de: 2, a: 4, dia: hoy, version: o.version }), 'moverla desde otro sitio');
  const boton = await pasa(3);
  const contesta = luego(page.waitForResponse((r) => /\/paso$/.test(r.url()), { timeout: 20000 }));
  igual(await p.manda(boton, /\/paso$/), 409, 'mover lo que ya se ha movido');
  const { motivo } = (await (await contesta).json()).error;
  exige(['operacion_cambiada', 'paso_cambiado'].includes(motivo), `el motivo es «${motivo}»`);
  await dice(p, t(`error.${motivo}`));
  p.esperaba(409);
  await p.quieta();
  igual([base_('Aina Ficticia')[0].paso, await paso()], [4, 4], 'manda lo que puso la otra mano');
  // Cerrarla: firmada solo desde el último paso; la que no sigue, desde cualquiera. Sale de la lista y no se borra.
  const enHoja = (k) => page.locator('.hoja').getByRole('button', { name: t(k), exact: true });
  const cierra = async (k) => { await page.locator('.camino-toca-paso .ahora').click(); await page.locator('.hoja .camino-toca-paso').waitFor(); igual(await enHoja('cierra.firmada').count(), k === 'firmada' ? 1 : 0, 'solo se firma desde la firma'); await enHoja(`cierra.${k}`).click(); return enHoja(`cierra.si.${k}`); };
  igual(await (async () => { const b = await cierra('caida'); await p.foto('operacion-cerrar'); await b.click(); await deshaz(p); await page.waitForTimeout(7000); return [base_('Aina Ficticia')[0].abierta, await paso()]; })(), [true, 4], 'deshacer el cierre la deja abierta');
  igual(await p.manda(await pasa(5), /\/paso$/), 200, 'llevarla a la firma');
  igual(await p.manda(await cierra('firmada'), /\/cerrar$/), 200, 'firmarla');
  await p.quieta();
  igual([base_('Aina Ficticia').map((x) => [x.paso, x.abierta]), (await mano(p, 'GET', 'operaciones')).operaciones.filter((x) => x.piso.nombre === piso.direccion && x.tipo === 'venta').length, await paso()], [[[5, false]], 0, 1], 'firmada: queda en la base, cerrada; en el piso ya solo se ve la compra de Bru, que empieza');
  // La compra de Bru no tiene ninguna visita contada: no se propone nada, y cae desde el primer paso.
  await p.va('operaciones');
  await page.locator('.operacion', { hasText: 'Bru' }).filter({ hasText: piso.direccion }).first().click().catch(() => page.locator('.operacion', { hasText: 'Bru' }).first().click());
  await page.locator('.hoja .camino-toca-paso').waitFor();
  igual(await page.locator('.operacion-propone').count(), 0, 'sin visita no se propone nada');
  // Una visita suya ya pasó y espera a que se cuente: al contarla se cierra esa, y la compra propone pasar a visitas.
  const ayer = enMadrid(new Date(Date.now() - 864e5));
  const { clientes } = await mano(p, 'GET', 'clientes');
  bien(await mano(p, 'POST', 'agenda', { piso: piso.id, cliente: clientes.find((x) => x.nombre === 'Bru Ficticio').cliente, dia: ayer, hora: '17:00' }), 'apuntar la visita de ayer');
  await relee(p);
  await p.va('visitas');
  const sinContar = page.locator('.visita-foto', { hasText: piso.direccion });
  await sinContar.click();
  await page.locator('#habla').waitFor();
  const actas = base().actas.length;
  await p.dice('Le ha gustado la luz, pero le frena el baño.');
  const visto = await p.texto('.habla-caso');
  for (const x of [piso.direccion, 'Bru Ficticio']) exige(visto.includes(x), `al contar la apuntada no enseña «${x}»`);
  igual([await page.locator('#piso').count(), await page.inputValue('#dia')], [0, ayer], 'el piso ya se sabe, y el día viene puesto');
  await p.foto('visita-apuntada');
  const acta = await guardaVisita(p, actas);
  igual([acta.contacto, acta.inmueble, acta.ocurrida, enLaBase('citas', piso.direccion).map((x) => x.estado)], ['Bru Ficticio', piso.direccion, 'si', ['hecha']], 'contada: cierra la apuntada');
  await p.va('visitas');
  await p.quieta();
  igual(await sinContar.count(), 0, 'la contada ya no espera');
  await p.va('operaciones');
  await page.locator('.operacion', { hasText: 'Bru' }).first().click();
  const propone = page.locator('.operacion-propone');
  await propone.waitFor();
  await p.foto('operacion-propone');
  await propone.click();
  igual(await p.manda(page.locator('.mueve .boton-principal'), /\/paso$/), 200, 'aceptar lo que propone');
  igual(base_('Bru Ficticio').map((x) => x.paso), [2], 'la compra pasa a visitas');
  await p.quieta();
  await page.locator('.operacion', { hasText: 'Bru' }).first().click();
  await page.locator('.hoja .camino-toca-paso').waitFor();
  await enHoja('cierra.caida').click();
  igual(await p.manda(enHoja('cierra.si.caida'), /\/cerrar$/), 200, 'cerrar la que no sigue');
  await p.quieta();
  igual([base_('Bru Ficticio').map((x) => x.abierta), await page.locator('.operacion', { hasText: 'Bru' }).count()], [[false], 0], 'la que no sigue, cerrada y fuera');
  return `Aina vende (unida) y Bru compra (su frase, ahí mismo) en ${piso.direccion}; la foto sale en Hoy; movida, deshecha y sin pisar a otra mano (${motivo}); la visita contada propone el paso; una firmada y otra que no sigue, cerradas`;
});

prueba('operaciones_oficina', 'direccion', async (p) => {
  const agente = await entraEnCartera('agente');
  const piso = await pisoNuevo(agente);
  await poneEn(agente, piso, 'Aina Ficticia', 'vende', FRASE.aina);
  await empiezaPorFuera(agente, piso, 'Aina Ficticia', 'venta');
  await pisoNuevo(agente); // uno sin venta apuntada
  await relee(p);
  await p.va('operaciones');
  const { pisos, operaciones } = cartera();
  const vivos = pisos.filter((x) => !x.retirado);
  const suyo = (d) => Math.max(0, ...operaciones.filter((o) => o.piso === d && o.tipo === 'venta' && o.abierta).map((o) => o.paso));
  const camino = [1, 2, 3, 4, 5].map((n) => vivos.filter((x) => suyo(x.direccion) === n).length);
  igual((await p.page.locator('.camino b').allTextContents()).map(Number), camino, 'cuántas ventas van por cada paso');
  const sin = vivos.filter((x) => !suyo(x.direccion)).length;
  const todo = await p.texto();
  exige(todo.includes(t(`operaciones.sin_${sin === 1 ? 1 : 'n'}`, { n: sin })), `no dice que ${sin} no tienen venta apuntada`);
  igual((await mano(p, 'GET', 'operaciones')).parados, null, 'lo que no puede salir todavía no se sabe');
  exige(!todo.includes(t('operaciones.parados')) && !/ningun[oa]? piso parado|ninguno/i.test(todo), 'dice algo de los pisos que no pueden salir, y no se sabe');
  for (const x of ['Aina', 'Bru', 'Gil', 'Ciro', 'Olga', base().nombres.agente, ...pisos.map((y) => y.direccion)].filter(Boolean)) exige(!todo.includes(x), `dirección lee «${x}»`);
  igual(await p.page.locator('.camino-toca-paso, .operacion, .piso').count(), 0, 'dirección no puede mover nada ni ve de quién es');
  igual(agente.errores, [], 'errores en el navegador de la agente');
  return `${camino.join(' · ')} por paso y ${sin} sin venta, sin un solo nombre`;
});

// ── La pasada ────────────────────────────────────────────────────────────────────────────────
const solo = process.argv.slice(2);
// Un servidor de antes de la cartera no tiene sus rutas (contesta 404, y no «falta la sesión»): no se prueba y se dice. Pedida por su nombre, falla.
const tieneCartera = (await fetch(new URL('/api/v1/operaciones', URL_APP))).status !== 404;
if (!tieneCartera && !solo.length) console.log(`– ${CARTERA.join(', ')}: este servidor no tiene esas rutas y no se prueban`);
let mal = 0;
let usada = false; // las de siempre reparten clientes y olvidan a alguno: la cartera empieza con otra oficina, recién sembrada
for (const { capacidad, papel, hace } of PRUEBAS) {
  if (solo.length && !solo.includes(capacidad)) continue;
  const deCartera = CARTERA.includes(capacidad);
  if (deCartera && !tieneCartera && !solo.length) continue;
  let p;
  try {
    if (deCartera && usada) mundo = oficinaNueva();
    usada = !deCartera;
    exige(!deCartera || tieneCartera, 'este servidor no tiene las rutas de la cartera');
    p = deCartera ? await entraEnCartera(papel) : sesiones[papel] ||= await entra(papel);
    exige(deCartera || CAPACIDADES.find((c) => c.id === capacidad)?.estado === 'funciona', 'no está marcada como «funciona»');
    const que = await hace(p);
    if (process.env.VETA_FOTOS) await p.page.screenshot({ path: join(process.env.VETA_FOTOS, `${capacidad}-${papel}.png`), fullPage: true });
    exige(!p.errores.length, `errores del navegador: ${[...new Set(p.errores)].join(' · ')}`);
    console.log(`✓ ${capacidad} · ${papel} — ${que}`);
  } catch (e) {
    mal++;
    console.log(`✗ ${capacidad} · ${papel} — ${e.message.split('\nCall log')[0]}${/waiting for .*/.exec(e.message)?.[0].replace(/^/, ' ') || ''}${p?.errores.length ? `\n      navegador: ${[...new Set(p.errores)].join(' · ')}` : ''}`);
  }
  if (p) p.errores.length = 0;
}
await navegador.close();
api.kill();
console.log(mal ? `\n${mal} comprobación(es) mal. Registro del servidor: ${diario}` : '\nTodo bien: lo que se ve es lo que guarda la base.');
process.exit(mal ? 1 : 0);
