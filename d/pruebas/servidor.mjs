// La app conectada (`/v/funcional/`) contra el servidor DE VERDAD: base Postgres, API y un navegador.
// Por cada capacidad y cada papel compara lo que se lee en pantalla con lo que guarda la base.
//
//   VETA_SERVIDOR=<repo del servidor> DATABASE_URL=postgresql+psycopg://…<base de PRUEBAS> \
//   VETA_PYTHON=<python con sus dependencias> node d/pruebas/servidor.mjs [capacidad …]
//
// Cada pasada siembra una oficina inventada nueva (con `scripts/siembra_app.py` del servidor) y no borra nada: úsala solo con una base de pruebas.
// VETA_APP_DIR permite servir otra copia de `d/` (para comprobar que la prueba falla si se rompe algo) y
// VETA_FOTOS=<carpeta> guarda una foto de la pantalla en la que acaba cada comprobación.
// Para añadir una comprobación: una línea `prueba(capacidad, papel, async (p) => …)` al final.
import { createRequire } from 'node:module';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtempSync, openSync, readFileSync } from 'node:fs';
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
const ENTORNO = { ...process.env, PYTHONPATH: SERVIDOR, PYTHONDONTWRITEBYTECODE: '1', VETA_APP_DIR: APP };
const python = (...args) => execFileSync(PY, args, { cwd: SERVIDOR, env: ENTORNO, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 24 }).toString();
const siembra = (...args) => JSON.parse(python(join(SERVIDOR, 'scripts/siembra_app.py'), ...args).trim().split('\n').pop());

// ── El mundo: migraciones, siembra y servidor ────────────────────────────────────────────────
python('-m', 'alembic', 'upgrade', 'head');
const mundo = siembra(`p${Date.now().toString(36)}`);
const base = () => siembra('lee', mundo.org); // lo que la base guarda AHORA

const puerto = await new Promise((ya) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ya(port)); }); });
const diario = join(mkdtempSync(join(tmpdir(), 'veta-')), 'servidor.log');
const salida = openSync(diario, 'w');
const api = spawn(PY, ['-m', 'uvicorn', 'apps.api.main:app', '--host', '127.0.0.1', '--port', String(puerto)], { cwd: SERVIDOR, env: ENTORNO, stdio: ['ignore', salida, salida] });
process.on('exit', () => api.kill());
const URL_APP = `http://127.0.0.1:${puerto}/v/funcional/`;
for (let i = 0; ; i++) {
  if (await fetch(URL_APP).then((r) => r.ok, () => false)) break;
  if (i > 150 || api.exitCode !== null) { console.error(readFileSync(diario, 'utf8').slice(-3000)); process.exit(2); }
  await new Promise((ya) => setTimeout(ya, 200));
}

// ── Utilidades ───────────────────────────────────────────────────────────────────────────────
/** La frase de la app tal como se lee en castellano. */
const t = (clave, datos = {}) => Object.entries(datos).reduce((s, [k, v]) => s.replace(`{${k}}`, v), (textos[clave] || mientras[clave].slice(1))[0]);
const exige = (cierto, que) => { if (!cierto) throw new Error(que); };
const igual = (visto, hay, que) => exige(JSON.stringify(visto) === JSON.stringify(hay), `${que}\n      en pantalla: ${JSON.stringify(visto)}\n      en la base:  ${JSON.stringify(hay)}`);
const plano = (s) => s.replace(/\s+/g, ' ').trim();
const sinComillas = (s) => s.replace(/^«\s*|\s*»$/g, '');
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

// ── El navegador ─────────────────────────────────────────────────────────────────────────────
const navegador = await playwright.chromium.launch();
async function entra(papel) {
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid', serviceWorkers: 'block' });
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
  p.texto = async (donde = 'body') => plano(await page.locator(donde).first().innerText());
  /** Espera a que no quede nada pidiéndose y mira que en la pantalla no haya nada que no deba. */
  p.quieta = async () => {
    for (let cero = 0, i = 0; cero < 4 && i < 200; i++) {
      await page.waitForTimeout(80);
      cero = enVuelo > 0 || (await page.locator('.esperando').count()) ? 0 : cero + 1;
    }
    const todo = await p.texto();
    for (const [que, mal] of [['un identificador interno', /\b[a-z2-7]{26}\b|[0-9a-f]{8}-[0-9a-f]{4}-/], ['un hueco sin rellenar', /\b(undefined|null|NaN)\b|\{\w+\}|\[object/], ['un euro que nadie ha escrito', /€/]]) exige(!mal.test(todo), `en pantalla hay ${que}: «${todo.match(mal)?.[0]}»`);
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
    const filas = page.locator('li.vigila');
    const cerradas = filas.locator('.fila-toca[aria-expanded="false"]');
    while (await cerradas.count()) await cerradas.first().click({ timeout: 5000 });
    return filas.evaluateAll((ls) => ls.map((li) => {
      const c = li.querySelector('.cita');
      const texto = c && [...c.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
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
      if (papel === 'direccion' && duena === null) exige(filas.some((f) => f.oculta) && !filas.some((f) => f.texto === x.texto), `${x.nombre} no lo lleva nadie: la frase tiene que ir oculta`);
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
    const contesta = p.page.waitForResponse((r) => r.request().method() === 'POST' && /\/vigilo\/[^/]+\/cerrar$/.test(r.url()), { timeout: 15000 });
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
    exige(!todo.includes(t('reglas.nueva')), 'ofrece pedir una orden nueva, y todavía no puede');
    for (const frase of suyas) {
      await p.va('veta');
      await p.page.locator('.regla-fila button', { hasText: frase }).click();
      await p.quieta();
      igual(await p.texto('.regla-frase h1'), `«${frase.replace(/[.]$/, '')}»`, 'la orden que se abre');
      exige((await p.page.locator('.entendido dd').count()) >= 2, `«${frase}» no dice cuándo ni qué hace`);
      igual(await p.texto('.regla-estado'), t('regla.sin_activar'), `«${frase}» está confirmada y sin activar`);
      igual(await p.page.locator('.regla .boton').count(), 0, 'botones de la orden que el servidor todavía no admite');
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

prueba('sin_dueno', 'direccion', async (p) => {
  await p.va('hoy');
  const [primero] = esperan('direccion').filter((x) => mundo.contactos[x.nombre].duena === null).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const todo = await p.texto();
  exige(todo.includes(primero.nombre) && todo.includes(primero.texto) && elDia(primero.fecha).test(todo), `la decisión de ${primero.nombre} no trae su frase «${primero.texto}» y su fecha`);
  await p.page.getByRole('button', { name: t('decide.lee') }).first().click();
  exige((await p.quieta()).includes(primero.texto), 'el botón no abre su chat');
  return `${primero.nombre}: «${primero.texto}» y su chat`;
});

// ── La pasada ────────────────────────────────────────────────────────────────────────────────
const solo = process.argv.slice(2);
const sesiones = {};
let mal = 0;
for (const { capacidad, papel, hace } of PRUEBAS) {
  if (solo.length && !solo.includes(capacidad)) continue;
  let p;
  try {
    p = sesiones[papel] ||= await entra(papel);
    exige(CAPACIDADES.find((c) => c.id === capacidad)?.estado === 'funciona', 'no está marcada como «funciona»');
    const que = await hace(p);
    if (process.env.VETA_FOTOS) await p.page.screenshot({ path: join(process.env.VETA_FOTOS, `${capacidad}-${papel}.png`), fullPage: true });
    exige(!p.errores.length, `errores del navegador: ${[...new Set(p.errores)].join(' · ')}`);
    console.log(`✓ ${capacidad} · ${papel} — ${que}`);
  } catch (e) {
    mal++;
    console.log(`✗ ${capacidad} · ${papel} — ${e.message.split('\nCall log')[0]}${p?.errores.length ? `\n      navegador: ${[...new Set(p.errores)].join(' · ')}` : ''}`);
  }
  if (p) p.errores.length = 0;
}
await navegador.close();
api.kill();
console.log(mal ? `\n${mal} comprobación(es) mal. Registro del servidor: ${diario}` : '\nTodo bien: lo que se ve es lo que guarda la base.');
process.exit(mal ? 1 : 0);
