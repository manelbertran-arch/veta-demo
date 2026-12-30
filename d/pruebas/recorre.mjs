// La prueba de las dos versiones: `node d/pruebas/recorre.mjs`. Tarda menos de un minuto.
// También por partes, para lanzarlas a la vez: `… recorre.mjs funcional`, `completa`, `idiomas`, `red` o `todo`.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { abreCasa } from './casa.mjs';
import textos from '../js/idiomas/textos.js';
import mientras from '../js/idiomas/mientras.js';
import { CAPACIDADES } from '../js/nucleo/capacidades.js';
import { atiende, reinicia, CENSO } from '../js/demo/real/servidor.js';

const pide = createRequire(import.meta.url);
let playwright;
try { playwright = pide('playwright'); } catch { playwright = pide(`${execSync('npm root -g').toString().trim()}/playwright`); }

const EXISTEN = ['POST sesion', 'POST sesion/salir', 'GET yo', 'GET hoy', 'GET hoy/*', 'GET leido', 'GET veta-hoy', 'GET clientes', 'GET clientes/*', 'GET chats/*', 'GET chats/*/mensajes', 'GET decisiones',
  'GET vigilo', 'POST vigilo/*/cerrar', 'GET clientes/*/historia', 'POST voz', 'GET clientes/*/informe', 'POST clientes/*/informe', 'GET reglas', 'GET reglas/*', 'GET aprendido', 'POST aprendido/*/olvidar', 'GET ensename', 'GET semana', 'PUT cuenta/nombre',
  'POST preguntas', 'GET visitas', 'POST visitas', 'POST visitas/leer', 'GET equipo', 'POST decisiones/*/asignar',
  'POST reglas/dictar', ...['confirmar', 'probar', 'activar', 'excepcion', 'parar', 'reanudar', 'peldano'].map((x) => `POST reglas/*/${x}`), 'GET reglas/*/evidencia', ...['confirmar', 'corregir', 'descartar'].map((x) => `POST reglas/dictadas/*/${x}`),
  ...['borrador', 'estado', 'resultado', 'wa-link', 'enviado', 'aprender', 'deshacer'].map((x) => `POST hoy/*/${x}`),
  'POST tareas/leer', 'POST tareas', 'GET tareas', 'POST tareas/*/cerrar',
  'GET pisos', 'POST pisos', 'GET pisos/*', 'PATCH pisos/*', 'GET pisos/*/propuestas', 'GET agenda', 'GET operaciones', 'POST operaciones/*/cerrar', 'GET operaciones/*/propuesta', 'GET cartera/*'].map((x) => new RegExp(`^${x.replace(/\*/g, '[^/]+')}$`));
const existe = (x) => EXISTEN.some((r) => r.test(x));
const FALTAN = CAPACIDADES.filter((x) => x.estado !== 'funciona');
const PARTE = process.argv[2];
const toca = (x) => !PARTE || PARTE === x;
const males = new Set();
const mal = (x) => males.add(x);
const bien = (x) => console.log('✓', x);
const cierto = (si, x) => si || mal(x);

// ── 1. Los textos ───────────────────────────────────────────────────────────────────────────
const codigo = [];
(function lee(d) {
  for (const x of readdirSync(new URL(d, import.meta.url), { withFileTypes: true }))
    if (x.isDirectory()) { if (!['demo', 'vendor', 'idiomas'].includes(x.name)) lee(`${d}${x.name}/`); } else codigo.push(readFileSync(new URL(d + x.name, import.meta.url), 'utf8'));
})('../js/');
const usadas = new Set();
for (const c of codigo) {
  for (const m of c.matchAll(/\bt\('([^']+)'/g)) usadas.add(m[1]);
  for (const m of c.matchAll(/\btn\('([^']+)'/g)) { usadas.add(`${m[1]}_1`); usadas.add(`${m[1]}_n`); }
}
for (const k of usadas) cierto(textos[k], `falta la frase ${k}`);
for (const [k, v] of Object.entries(textos)) cierto(v.length === 3 && v.every(Boolean), `la frase ${k} no está en los tres idiomas`);
for (const [k, v] of Object.entries(mientras)) cierto(textos[k] && v.length === 4 && v.every(Boolean) && CAPACIDADES.some((x) => x.id === v[0]), `la frase provisional ${k} está coja`);
for (const x of CAPACIDADES) cierto(x.que.length === 3 && x.que.every(Boolean) && (x.estado !== 'construir' || x.falta?.filter(Boolean).length === 3), `la capacidad ${x.id} está coja`);
// Del ensayo solo hay lo que la orden ha visto ya en marcha: ni callada ni «lo que habría hecho».
for (const [k, v] of Object.entries(textos)) if (k.startsWith('ensayo.')) cierto(!/silencio|silenci\b|quietly|habría|hauria|would have/i.test(v.join(' ')), `la frase ${k} promete un ensayo que no hay`);
// Los pisos tienen su propia hoja de estilo. El día que se enciendan, la página conectada la tiene que pedir: sin ella salen sin forma.
if (CAPACIDADES.some((x) => ['pisos', 'agenda', 'operaciones', 'operaciones_oficina'].includes(x.id) && x.estado === 'funciona'))
  cierto(readFileSync(new URL('../funcional/index.html', import.meta.url), 'utf8').includes('css/fotos.css'), 'la cartera está encendida y la página conectada no pide css/fotos.css');
bien(`${usadas.size} frases usadas, ${Object.keys(textos).length} escritas, en tres idiomas`);

// ── 2. Lo que se mira en cada pantalla ──────────────────────────────────────────────────────
const MIRA = () => {
  const fallos = [];
  const nums = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const sobre = (a, b) => { const o = a[3] ?? 1; return [0, 1, 2].map((i) => a[i] * o + b[i] * (1 - o)); };
  const luz = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const fondos = (e) => {
    const capas = [];
    let base = [[255, 255, 255]];
    for (let x = e; x; x = x.parentElement) {
      const s = getComputedStyle(x);
      const tonos = s.backgroundImage.includes('gradient') && !s.backgroundImage.includes('rgba') && s.backgroundImage.match(/rgb\([^)]+\)/g);
      if (tonos) { base = tonos.map(nums); break; }
      const c = nums(s.backgroundColor);
      if (c.length === 3) { base = [c]; break; }
      if (c[3] > 0) capas.push(c);
    }
    return base.map((b) => capas.reverse().reduce((f, c) => sobre(c, f), b));
  };
  const seVe = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('.solo-lector,.salta,[hidden]');
  if (document.documentElement.scrollWidth > innerWidth) fallos.push(`desborda ${document.documentElement.scrollWidth - innerWidth} px`);
  for (const e of document.querySelectorAll('#app *')) {
    if (e.closest('svg,canvas') || !seVe(e)) continue;
    const r = e.getBoundingClientRect();
    if (e.matches('button,a[href],input,textarea') && (r.width < 43.9 || r.height < 43.9)) fallos.push(`botón de ${Math.round(r.width)}×${Math.round(r.height)}: ${e.className || e.id} «${e.textContent.trim().slice(0, 30)}»`);
    if (r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.por-venir,.onda,.tira,.tramos,.galeria') && e.children.length === 0) fallos.push(`se sale: ${e.className || e.tagName}`);
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || e.closest(':disabled')) continue;
    const c = nums(getComputedStyle(e).color);
    const peor = Math.min(...fondos(e).map((f) => contraste(sobre(c, f), f)));
    if (peor < 4.5) fallos.push(`contraste ${peor.toFixed(2)}: «${e.textContent.trim().slice(0, 30)}»`);
    if (/undefined|null|NaN|\[object/.test(e.textContent) || /^[a-z_]+(\.[a-z_]+)+$/.test(e.textContent.trim())) fallos.push(`texto roto: ${e.textContent.slice(0, 40)}`);
  }
  return [...new Set(fallos)];
};

const casa = await abreCasa();
const nav = await playwright.chromium.launch();
const TAMANOS = [[390, 844], [1280, 900]];
const vistas = { n: 0 };
/** Espera a que acaben de pintarse las entradas y los cambios de color. */
const quieta = (p) => p.evaluate(async () => { const ya = () => new Promise((r) => requestAnimationFrame(r)); for (let i = 0; i < 3; i++) await ya(); await Promise.allSettled(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished)); await ya(); });

async function abre({ base, papel, tema, tamano, idioma = 'es', donde, api }) {
  const ctx = await nav.newContext({ viewport: { width: tamano[0], height: tamano[1] }, colorScheme: tema, reducedMotion: 'reduce' });
  await ctx.addInitScript((i) => { if (!localStorage.veta_d_pref) localStorage.veta_d_pref = JSON.stringify({ idioma: i, tema: 'auto' }); }, idioma);
  const p = await ctx.newPage();
  p.setDefaultTimeout(4000);
  p.on('pageerror', (e) => mal(`${donde}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && mal(`${donde}: ${m.text()}`));
  if (api) await p.route('**/api/v1/**', api);
  await p.goto(casa.url + base);
  await p.waitForSelector('.entrada');
  const mira = async (nombre) => { await quieta(p); vistas.n += 1; let malas = await p.evaluate(MIRA); if (malas.length) { await p.waitForTimeout(250); const otra = await p.evaluate(MIRA); malas = malas.filter((f) => otra.includes(f)); } // lo que solo sale a medio pintar no es un fallo
    for (const f of malas) mal(`${donde} · ${nombre}: ${f}`); };
  const ve = async (hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await mira(`#${hash}`); };
  await mira('entrada');
  if (!api) await p.locator('.puerta').nth(papel === 'direccion' ? 1 : 0).click();
  return { p, ctx, mira, ve };
}
const abreTodo = (p) => p.evaluate(() => { document.querySelectorAll('.vendra .enlace[aria-expanded=false],.falta-zona>button[aria-expanded=false]').forEach((b) => b.click()); });
/** Si una vuelta se rompe, se apunta dónde y siguen las demás. */
const sinCaer = (donde, hace) => hace().catch((e) => mal(`${donde}: ${e.message.split('\n').slice(0, 3).join(' ')} ${e.stack.match(/recorre\.mjs:\d+/)?.[0] || ''}`));
const senaladas = new Set();
const recoge = async (p) => { await abreTodo(p); await p.waitForTimeout(30); (await p.locator('[data-falta]').evaluateAll((xs) => xs.map((x) => x.dataset.falta))).forEach((x) => senaladas.add(x)); };

// ── 3. Las dos versiones, en los dos papeles, dos tamaños y dos temas ───────────────────────
const PANTALLAS = {
  funcional: { agente: ['hoy', 'clientes', 'cliente-marta', 'cliente-joan', 'chat-elena-elena5', 'veta', 'habla', 'cuenta', 'falta', 'falta-aprende', 'pisos', 'visitas', 'operaciones', 'alta', 'fichero'], direccion: ['hoy', 'operaciones', 'clientes', 'cliente-toni', 'chat-toni', 'veta', 'habla', 'cuenta', 'falta-propone'] },
  completa: { agente: ['hoy', 'pisos', 'visitas', 'operaciones', 'piso-sants', 'piso-albert', 'alta', 'alta-sants', 'apunta', 'apunta-piso-sants', 'apunta-cliente-sergi', 'empieza', 'fichero', 'cliente-oriol', 'clientes', 'cliente-marta', 'chat-elena-elena5', 'veta', 'habla', 'cuenta'], direccion: ['hoy', 'operaciones', 'clientes', 'cliente-toni', 'veta', 'habla', 'cuenta'] },
};
await Promise.all(Object.entries(PANTALLAS).flatMap(([version, papeles]) => Object.entries(papeles).flatMap(([papel, pantallas]) => TAMANOS.flatMap((tamano) => ['light', 'dark'].map((tema) => sinCaer(`${version} ${papel} ${tamano[0]} ${tema}`, async () => {
  const donde = `${version} ${papel} ${tamano[0]} ${tema}`;
  if (!toca(version)) return;
  const { p, ctx, ve, mira } = await abre({ base: version === 'funcional' ? 'funcional/' : '', papel, tema, tamano, donde });
  for (const x of pantallas) {
    await ve(x);
    if (version === 'funcional') { await recoge(p); await mira(`#${x} abierta`); }
  }
  if (papel === 'agente') {
    if (version === 'funcional') { await ve('cliente-pere'); await p.getByRole('button', { name: /resumen|resum|summary/i }).click(); await p.waitForSelector('.informe'); await mira('resumen'); await p.keyboard.press('Escape'); await p.waitForSelector('.hoja', { state: 'detached' }); }
    await ve('hoy');
    await p.click('.piedra-mas'); await p.waitForFunction(() => document.activeElement.classList.contains('hoja')); await mira('hoja'); if (version === 'funcional') await recoge(p);
    await p.keyboard.press('Escape'); await p.waitForSelector('.hoja', { state: 'detached' });
    await p.click('.piedra-otros button'); await mira('cambia');
    await p.fill('#borrador', 'Hola! Et truco avui a la tarda. Laura');
    await p.click('.piedra-dos .boton-principal');
    await p.click('.piedra-accion .boton-principal'); await mira('whatsapp');
    await p.click('.wa footer button'); await p.waitForSelector('.piedra-fase h3'); await mira('vuelta');
    await p.click('.piedra-dos .boton-principal'); await mira('aprende');
    await p.click('.piedra-lista button'); await p.waitForSelector('.aviso'); await mira('aviso');
    await p.click('.aviso button'); // Deshacer: el asunto vuelve
    await p.waitForSelector('.piedra-quien');
    for (let n = 0; n < 9 && !(await p.$('.piedra-fin')); n++) { await p.click('.piedra-otros button:nth-child(2)'); await p.waitForTimeout(60); }
    await p.waitForSelector('.piedra-fin'); await mira('fin del día');
  } else if (version === 'funcional') {
    await ve('hoy'); await p.click('.piedra-accion .boton-principal'); await p.waitForSelector('.opciones'); await mira('a quién'); await recoge(p);
    await p.click('.opciones button'); await p.waitForSelector('.aviso'); await mira('repartido');
  }
  if (version === 'completa') {
    await ve('veta'); await p.locator('.regla-fila button').first().click(); await mira('regla');
    await ve('habla');
    const n = await p.locator('.habla-ejemplos button').count();
    for (let i = 0; i < n; i++) {
      await p.locator('.habla-ejemplos button').nth(i).click();
      await p.waitForSelector('.fase-dicho'); await mira(`habla ${i}`);
      await p.evaluate(() => { location.hash = 'hoy'; }); await p.waitForTimeout(40); await p.evaluate(() => { location.hash = 'habla'; }); await p.waitForSelector('.habla-ejemplos');
    }
  }
  // Un caso sale una sola vez, y solo ensaya la orden que aún no trabaja.
  if (version === 'completa' && papel === 'agente') for (const [regla, n] of [['volver', 3], ['dossier', 0]]) {
    await ve(`regla-${regla}`);
    const frases = await p.locator('.casos > li > p:first-of-type').allInnerTexts();
    cierto(new Set(frases).size === frases.length, `${donde} · ${regla}: enseña dos veces el mismo caso`);
    cierto(await p.locator('.ensayo .casos > li').count() === n, `${donde} · ${regla}: el ensayo no enseña ${n} casos`);
  }
  const r = await p.evaluate(async (raiz) => ({ pedidas: [...(await import(`${raiz}js/nucleo/datos.js`)).pedidas], faltan: [...(await import(`${raiz}js/nucleo/texto.js`)).faltan] }), casa.url);
  for (const k of r.faltan) mal(`${donde}: falta la frase ${k}`);
  if (version === 'funcional') for (const x of r.pedidas) cierto(existe(x), `${donde}: ha pedido ${x}, que el servidor no tiene`);
  await ctx.close();
}))))));
if (toca('funcional') || toca('completa')) bien(`${vistas.n} vistas recorridas en las dos versiones: consola, desborde, contraste, botones y textos`);
if (toca('funcional')) for (const x of FALTAN) cierto(senaladas.has(x.id), `«${x.id}» no tiene marca en su sitio`);
if (toca('funcional')) bien(`${senaladas.size} marcas de puntos en su sitio`);

// ── 4. `#falta`, en los tres idiomas, y cada marca lleva a su línea ─────────────────────────
if (toca('idiomas')) await Promise.all(['es', 'ca', 'en'].map((idioma, i) => sinCaer(`funcional ${idioma}`, async () => {
  const donde = `funcional ${idioma}`;
  const { p, ctx, ve, mira } = await abre({ base: 'funcional/', papel: 'agente', tema: 'light', tamano: TAMANOS[0], idioma, donde });
  for (const x of ['hoy', 'clientes', 'cliente-marta', 'veta', 'habla', 'cuenta', 'falta']) { await ve(x); await abreTodo(p); await mira(`#${x} abierta`); }
  const lineas = await p.locator('[data-capacidad]').evaluateAll((xs) => xs.filter((x) => x.checkVisibility()).map((x) => [x.dataset.capacidad, x.querySelector('p').textContent, x.querySelector('em').textContent]));
  cierto(lineas.length === FALTAN.length, `${donde}: en #falta salen ${lineas.length}, no ${FALTAN.length}`);
  for (const x of FALTAN) cierto(lineas.some(([id, que, falta]) => id === x.id && que === x.que[i] && falta), `${donde}: no sale ${x.id}`);
  await p.evaluate(() => { location.hash = 'hoy'; });
  await p.click('[data-falta=aviso_manana]');
  await p.waitForSelector('#falta-aviso_manana.senalada');
  await ve('falta-entiendeZ5fsola');
  cierto(await p.locator('#falta-entiende_sola.senalada').isVisible(), `${donde}: la marca no lleva a su línea`);
  // Una prohibición reanudada todavía no prohíbe nada, y se dice hasta que se pone en marcha.
  // La que hay es de toda la oficina: la gobierna dirección.
  const jefa = await abre({ base: 'funcional/', papel: 'direccion', tema: 'light', tamano: TAMANOS[0], idioma, donde });
  const dice = async () => (await jefa.p.locator('.sin-prohibir').count()) ? jefa.p.locator('.sin-prohibir').innerText() : null;
  const pulsa = (k) => jefa.p.getByRole('button', { name: textos[k][i], exact: true }).click();
  const frase = textos['regla.sin_prohibir'][i];
  await jefa.ve('regla-herencia');
  cierto(await dice() === null, `${donde}: en marcha y dice que no prohíbe`);
  await pulsa('regla.para'); await jefa.p.getByRole('button', { name: textos['regla.vuelve'][i], exact: true }).waitFor();
  await jefa.p.waitForTimeout(350); // nadie pulsa antes; hasta entonces el aviso recién puesto se respeta
  await pulsa('regla.vuelve'); await jefa.p.locator('.sin-prohibir').waitFor();
  cierto(await jefa.p.locator('.aviso').filter({ hasText: textos['regla.parada.aviso'][i] }).count() === 0, `${donde}: ya reanudada, sigue diciendo que está parada`);
  cierto(await dice() === frase, `${donde}: reanudada y no dice «${frase}»`);
  await jefa.mira('reanudada');
  await pulsa('prueba.confirma'); await jefa.p.getByRole('button', { name: textos['regla.prueba'][i], exact: true }).waitFor();
  cierto(await dice() === frase, `${donde}: confirmada y no dice «${frase}»`);
  await pulsa('regla.prueba'); await jefa.p.getByRole('button', { name: textos['regla.activa'][i], exact: true }).waitFor();
  cierto(await dice() === frase, `${donde}: probada y no dice «${frase}»`);
  await pulsa('regla.activa'); await jefa.p.locator('.sin-prohibir').waitFor({ state: 'detached' });
  await jefa.ctx.close();
  await ctx.close();
})));
if (toca('idiomas')) bien(`${FALTAN.length} capacidades en #falta, en los tres idiomas`);

// ── 5. Con el servidor de verdad (aquí, el mismo contrato por la red) ───────────────────────
const porRed = new Set();
if (toca('red')) for (const papel of ['agente', 'direccion']) await sinCaer(`por la red, ${papel}`, async () => {
  reinicia();
  let sesion = null;
  const api = async (ruta) => {
    const q = ruta.request();
    const camino = q.url().split('/api/v1/')[1];
    porRed.add(`${q.method()} ${camino.split('?')[0]}`);
    const cuerpo = q.postDataJSON();
    try {
      const datos = camino === 'sesion' ? (sesion = atiende('POST', 'sesion', { papel }, { idioma: 'es' })) : camino.endsWith('wa-link') ? { abrir: casa.url, vale: 'x' } : atiende(q.method(), camino, cuerpo, { idioma: 'es', sesion });
      cierto(camino === 'sesion' || q.headers().authorization, `${camino} ha ido sin sesión`);
      await ruta.fulfill({ json: datos });
    } catch (e) { await ruta.fulfill({ status: 409, json: { error: { codigo: e.codigo, mensaje: e.message, motivo: e.motivo } } }); }
  };
  const donde = `por la red, ${papel}`;
  const { p, ctx, ve } = await abre({ base: 'funcional/?api', papel, tema: 'light', tamano: TAMANOS[0], donde, api });
  await p.fill('#correo', 'laura@ejemplo.test'); await p.fill('#contrasena', 'x'); await p.click('.acceso .boton-principal');
  await p.waitForSelector('.piedra-quien');
  for (const x of PANTALLAS.funcional[papel]) { await ve(x); await p.waitForTimeout(60); }
  await ve('hoy');
  if (papel === 'agente') {
    await p.waitForSelector('.piedra-otros button');
    await p.click('.piedra-otros button'); await p.fill('#borrador', 'Hola!'); await p.click('.piedra-dos .boton-principal');
    await p.waitForSelector('.piedra-otros button');
    await p.click('.piedra-otros button:nth-child(2)'); await p.waitForSelector('.aviso');
    await ve('clientes'); await p.click('.menu-pastilla button'); await ve('cuenta');
  }
  await p.locator('.cuenta-pie .boton').last().click().catch(() => {});
  await ctx.close();
});
// Al salir a WhatsApp se guarda lo que tenía delante; al decir «enviado» se manda eso, y solo si salió por el enlace.
if (toca('red')) await sinCaer('salir y volver', async () => {
  const donde = 'salir y volver';
  const RARO = ' Zm9v+/=\u00a0«1» '; // no se lee, no se recorta: vuelve igual
  for (const [caso, { primero, luego = 'otro', haz = async () => {}, sinTelefono, manda }] of Object.entries({
    'la app sigue abierta y Hoy se ha releído': { primero: RARO, manda: { visto_hasta: RARO } },
    'el teléfono cerró la app': { primero: RARO, haz: async ({ cierra }) => cierra(), manda: { visto_hasta: RARO } },
    'dijo que aún no y volvió a salir': { primero: RARO, luego: 'el nuevo', haz: async ({ p, sal, di }) => { await di('piedra.aun_no'); await sal(); }, manda: { visto_hasta: 'el nuevo' } },
    'el servidor no lo sabe': { primero: null, luego: 'el nuevo', manda: null },
    'un servidor de antes': { primero: undefined, luego: undefined, manda: null },
    'sin teléfono, copiado': { primero: RARO, sinTelefono: true, manda: null },
  })) {
    reinicia();
    let sesion = null, visto = primero, enviado, vales = 0;
    const con = (x) => x && (visto === undefined ? x : { ...x, visto_hasta: visto });
    const api = async (ruta) => {
      const q = ruta.request(), camino = q.url().split('/api/v1/')[1];
      if (camino.endsWith('/enviado')) enviado = q.postDataJSON();
      if (camino.endsWith('wa-link')) { vales += 1; return sinTelefono ? ruta.fulfill({ status: 409, json: { error: { codigo: 'conflicto', mensaje: 'x', motivo: 'sin_telefono' } } }) : ruta.fulfill({ json: { abrir: casa.url, vale: 'x' } }); }
      const d = camino === 'sesion' ? (sesion = atiende('POST', 'sesion', { papel: 'agente' }, { idioma: 'es' })) : atiende(q.method(), camino, q.postDataJSON(), { idioma: 'es', sesion });
      await ruta.fulfill({ json: d.tarjetas ? { ...d, tarjetas: d.tarjetas.map(con) } : d.toca ? { ...d, toca: con(d.toca) } : d });
    };
    const { p, ctx } = await abre({ base: 'funcional/?api', papel: 'agente', tema: 'light', tamano: TAMANOS[0], donde, api });
    if (sinTelefono) { p.removeAllListeners('console'); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); }
    const entra = async () => { await p.fill('#correo', 'laura@ejemplo.test'); await p.fill('#contrasena', 'x'); await p.click('.acceso .boton-principal'); await p.waitForSelector('.piedra-quien'); };
    const di = (k) => p.getByRole('button', { name: textos[k][0], exact: true }).click();
    const relee = async () => { const r = p.waitForResponse(/\/api\/v1\/hoy$/); await p.evaluate(async () => (await import(`${location.origin}/js/nucleo/datos.js`)).refresca('hoy')); await r; await quieta(p); };
    // La ventana de WhatsApp se queda abierta, como en el teléfono, y la segunda vez se usa la misma.
    const sal = async () => {
      const antes = vales;
      await di('piedra.abrir');
      for (let i = 0; vales === antes && i < 80; i++) await p.waitForTimeout(50);
      cierto(vales === antes + 1 && (sinTelefono || ctx.pages().length === 2), `${donde}, ${caso}: ${vales - antes} enlaces y ${ctx.pages().length} ventanas`);
    };
    const cierra = async () => { await p.evaluate(() => sessionStorage.clear()); await p.reload(); await entra(); };
    await entra();
    // La segunda de la lista: al volver tiene que seguir siendo ella la que está delante.
    await p.locator('.hoy-lista .fila-toca').first().click(); await quieta(p);
    const quien = await p.locator('.piedra-quien strong').innerText();
    await sal();
    if (sinTelefono) await di('piedra.copiar');
    await p.getByRole('button', { name: textos['piedra.si_enviado'][0], exact: true }).waitFor();
    visto = luego; await relee();
    await haz({ p, sal, di, cierra });
    cierto(await p.locator('.piedra-quien strong').innerText() === quien, `${donde}, ${caso}: al volver ya no está ${quien}`);
    await di('piedra.si_enviado');
    await p.locator('.aviso', { hasText: textos['piedra.enviado'][0] }).waitFor(); // no el «Copiado» de antes
    await p.evaluate(() => dispatchEvent(new Event('pagehide')));
    for (let i = 0; enviado === undefined && i < 40; i++) await p.waitForTimeout(50);
    cierto(JSON.stringify(enviado) === JSON.stringify(manda), `${donde}, ${caso}: manda ${JSON.stringify(enviado)} y tocaba ${JSON.stringify(manda)}`);
    cierto(await p.waitForFunction(() => !localStorage.veta_v_salidas).catch(() => false), `${donde}, ${caso}: ya enviado, sigue guardado`);
    cierto(vales > 0, `${donde}, ${caso}: no ha pasado por el enlace`);
    await ctx.close();
  }
  bien('al volver de WhatsApp manda lo que tenía delante al salir, aunque la app se cierre');
});
// Los dos contratos que salen con el servidor nuevo, simulados letra a letra: la pregunta de antes de guardar y la orden parada.
if (toca('red')) await sinCaer('la pregunta', async () => { // comparten el servidor simulado: una detrás de otra
  const donde = 'la pregunta';
  const FRASE = 'a los que pidan valoración, mándales el dossier al día siguiente';
  const LARGA = `¿Quieres que ${'prepare un mensaje diciendo que le enviarás el dossier y '.repeat(16)}nada más?`;
  const UNA = '¿Quieres que prepare un mensaje diciendo que le enviarás el dossier para quien pide una valoración, al día siguiente? Ojo: todavía no sé esperar días. Lo prepararé en cuanto me llegue su mensaje. ';
  reinicia();
  let sesion = null, preguntas = [UNA, UNA], niega = 0, sinPrueba = false;
  const mandado = [];
  const pone = (o) => ({ ...o, ...(o.prohibe ? { pregunta: null, si: null, no: null } : { pregunta: preguntas.shift(), si: 'Sí, prepáralo', no: 'No, no es eso' }) });
  const api = async (ruta) => {
    const q = ruta.request(), camino = q.url().split('/api/v1/')[1], c = q.postDataJSON();
    if (/^reglas\/dict/.test(camino)) mandado.push([camino.replace(/dictadas\/[^/]+/, 'dictadas/*'), c]);
    if (camino.endsWith('/confirmar') && camino.includes('dictadas') && niega-- > 0) return ruta.fulfill({ status: 409, json: { error: { codigo: 'conflicto', motivo: 'pregunta_no_vista', mensaje: 'x' } } });
    if (camino.endsWith('/probar') && sinPrueba) return ruta.fulfill({ status: 503, json: { error: { codigo: 'x', mensaje: 'x' } } });
    const d = camino === 'sesion' ? (sesion = atiende('POST', 'sesion', { papel: 'agente' }, { idioma: 'es' })) : atiende(q.method(), camino, c, { idioma: 'es', sesion });
    await ruta.fulfill({ json: /^reglas\/(dictar|dictadas\/[^/]+\/corregir)$/.test(camino) ? pone(d) : d });
  };
  const { p, ctx } = await abre({ base: 'funcional/?api', papel: 'agente', tema: 'light', tamano: TAMANOS[0], donde, api });
  p.removeAllListeners('console'); // los 409 y el 503 son parte del caso
  await p.fill('#correo', 'laura@ejemplo.test'); await p.fill('#contrasena', 'x'); await p.click('.acceso .boton-principal'); await p.waitForSelector('.piedra-quien');
  const abreOrden = async () => { await p.evaluate(() => { location.hash = '#hoy'; }); await quieta(p); await p.evaluate(() => { location.hash = '#habla'; }); await p.locator('.habla-tipos button', { hasText: textos['habla.abre.orden'][0] }).click(); };
  const dice = async (f) => { await p.fill('#habla', f); await p.keyboard.press('Enter'); await p.waitForSelector('.fase-dicho'); await quieta(p); };
  const botones = () => p.locator('.habla-acciones .boton').evaluateAll((xs) => xs.map((x) => [x.textContent.trim(), x.className, Math.round(x.getBoundingClientRect().width), !!x.querySelector('svg')]));
  await abreOrden(); await dice(FRASE);
  cierto(await p.locator('.habla-pregunta').evaluate((x) => x.textContent) === UNA, `${donde}: no enseña la pregunta tal cual`);
  cierto((await p.locator('.habla-caso').innerText()).includes('Solo haré esto. Si has pedido algo más, corrígelo.') && (await p.locator('.habla-frase').innerText()).includes(FRASE), `${donde}: falta la frase o la línea de debajo`);
  const [no, si] = await botones();
  cierto(no[0] === 'No, no es eso' && si[0] === 'Sí, prepáralo' && no[1] === si[1] && Math.abs(no[2] - si[2]) <= 1 && !no[3] && !si[3], `${donde}: los botones no pesan igual (${JSON.stringify([no, si])})`);
  cierto(!(await p.evaluate(() => document.activeElement?.closest('.habla-acciones'))), `${donde}: un botón viene marcado`);
  // No: se descarta, lo dice, y la frase queda para cambiarla y volver a dictarla.
  await p.locator('.habla-acciones .boton').first().click(); await p.waitForSelector('.fase-espera'); await quieta(p);
  cierto((await p.locator('.habla').innerText()).includes('No la he guardado. Esto no prohíbe nada: sigo como hasta ahora. Si querías otra cosa, cámbiala aquí y mándala otra vez.') && await p.inputValue('#habla') === FRASE, `${donde}: tras el no, no lo explica o pierde la frase`);
  cierto(JSON.stringify(mandado.map((x) => x[0])) === JSON.stringify(['reglas/dictar', 'reglas/dictadas/*/descartar']) && !mandado[1][1], `${donde}: tras el no manda ${JSON.stringify(mandado)}`);
  // Sí: vuelve la misma pregunta, con su espacio del final. Si ha cambiado, enseña la nueva y no contesta por ella.
  niega = 1; preguntas = [UNA, LARGA]; mandado.length = 0;
  await dice(`${FRASE} siempre`);
  await p.locator('.habla-acciones .boton').last().click();
  await p.waitForFunction(() => document.querySelector('.fase-dicho .habla-pregunta-larga')); await quieta(p);
  cierto(await p.locator('.habla-pregunta').evaluate((x) => x.textContent) === LARGA, `${donde}: no enseña entera la pregunta nueva`);
  await p.waitForTimeout(400);
  cierto(JSON.stringify(mandado) === JSON.stringify([['reglas/dictar', { texto: `${FRASE} siempre` }], ['reglas/dictadas/*/confirmar', { pregunta: UNA }], ['reglas/dictadas/*/corregir', { texto: `${FRASE} siempre` }]]), `${donde}: con la pregunta cambiada manda ${JSON.stringify(mandado).slice(0, 700)}`);
  await p.locator('.habla-cuerpo').evaluate((x) => x.scrollTo(0, x.scrollHeight));
  cierto(await p.evaluate(() => { const n = document.querySelector('.habla-caso .habla-nota').getBoundingClientRect(), b = document.querySelector('.habla-acciones .boton').getBoundingClientRect(); return n.bottom <= b.top && document.documentElement.scrollWidth <= innerWidth; }), `${donde}: con mil letras no se llega a leer el final`);
  sinPrueba = true; mandado.length = 0;
  await p.locator('.habla-acciones .boton').last().click();
  await p.waitForSelector('.fase-hecho');
  cierto(await p.locator('.habla-hecho h1').innerText() === 'Guardada. Todavía no está en marcha: falta probarla y activarla.', `${donde}: sin poder probarla no dice cómo queda`);
  cierto(mandado[0][1].pregunta === LARGA, `${donde}: no devuelve la pregunta entera`);
  // Un límite sigue como siempre y no manda pregunta.
  sinPrueba = false; mandado.length = 0;
  await abreOrden(); await dice('No mandes el dossier a quien pida valoración');
  cierto(!(await p.locator('.habla-pregunta').count()) && (await p.locator('.habla-caso h2').innerText()) === textos['habla.limite'][0], `${donde}: un límite no se dice como límite`);
  await p.locator('.habla-acciones .boton').last().click(); await p.waitForSelector('.fase-casos');
  cierto(mandado.at(-1)[0].endsWith('/confirmar') && !mandado.at(-1)[1], `${donde}: un límite manda pregunta (${JSON.stringify(mandado)})`);
  await ctx.close();
  bien('antes de guardar una orden, la pregunta entera, dos botones iguales y la misma pregunta de vuelta');
});
if (toca('red')) await sinCaer('la orden parada', async () => {
  const donde = 'la orden parada';
  const PARADA = { marca: ' ñ/+=«7» ', frase: 'La orden que preparó este mensaje está parada. Cambia el texto o descártalo.' };
  const no = (motivo) => ({ status: 409, json: { error: { codigo: 'conflicto', motivo, mensaje: 'x' } } });
  for (const [caso, haz] of Object.entries({
    'ya se sabía': async ({ p, di, hay, mandado, pon }) => {
      cierto(await hay(PARADA.frase) && !(await hay(textos['piedra.abrir'][0])) && !(await hay(textos['piedra.copiar'][0])), `${donde}: no lo dice, o deja sacarlo`);
      cierto(JSON.stringify(await p.locator('.piedra-fase button').allInnerTexts()) === JSON.stringify(['Cambiar el texto', 'Descartar', 'Ya lo he enviado']), `${donde}: no ofrece las tres salidas`);
      await di('piedra.parada.cambia'); cierto(await hay(PARADA.frase), `${donde}: al cambiarlo ya no se lee el aviso`);
      await di('piedra.guardar'); await p.waitForSelector('.aviso');
      cierto(!mandado.length && await p.locator('#borrador').count() === 1, `${donde}: guarda el mismo texto`);
      await p.fill('#borrador', 'Otro texto'); pon(null); await di('piedra.guardar'); await p.waitForSelector('.piedra-borrador'); await quieta(p);
      cierto(mandado[0]?.[1].orden_parada_vista === PARADA.marca, `${donde}: no devuelve la marca (${JSON.stringify(mandado)})`);
      cierto(await hay(textos['piedra.abrir'][0]) && !(await hay(PARADA.frase)), `${donde}: con el texto cambiado sigue parada`);
      cierto(!(await p.locator('.aviso').count()), `${donde}: guardado el texto nuevo, sigue diciendo que es el mismo`);
    },
    'la paran mientras escribe': async ({ p, di, hay, mandado, pon, falla }) => {
      await di('piedra.cambiar'); await p.fill('#borrador', 'Lo que he escrito yo');
      pon(PARADA); falla('borrador', 'orden_parada'); await di('piedra.guardar');
      await p.waitForSelector('.piedra-parada'); await quieta(p);
      cierto(await p.inputValue('#borrador') === 'Lo que he escrito yo' && !('orden_parada_vista' in mandado[0][1]), `${donde}: pierde lo escrito o manda una marca que no ha visto`);
      pon(null); await di('piedra.guardar'); await p.waitForSelector('.piedra-borrador');
      cierto(mandado[1]?.[1].orden_parada_vista === PARADA.marca, `${donde}: leída ya, no devuelve la marca`);
    },
    'la paran antes de abrir WhatsApp': async ({ p, di, hay, pon, falla }) => {
      pon(PARADA); falla('wa-link', 'orden_parada');
      const v = p.waitForEvent('popup').catch(() => null); await di('piedra.abrir'); await v;
      await p.waitForSelector('.piedra-parada'); await quieta(p);
      cierto(!(await hay(textos['piedra.abrir'][0])) && !(await p.evaluate(() => localStorage.veta_v_salidas)), `${donde}: sigue ofreciendo enviarlo`);
      await di('piedra.parada.descarta'); await p.waitForSelector('.aviso');
    },
    'dice que ya lo envió': async ({ p, di, mandado, pon }) => {
      await di('piedra.parada.enviado'); await p.waitForSelector('.aviso');
      cierto((await p.locator('.aviso').innerText()).includes('Queda como enviado. La orden que preparó este mensaje está parada.'), `${donde}: no dice cómo queda`);
      pon(null); await p.evaluate(() => dispatchEvent(new Event('pagehide'))); await p.waitForTimeout(200);
      cierto(mandado.at(-1)?.[0] === 'enviado', `${donde}: no lo apunta como enviado`);
    },
  })) {
    reinicia();
    let sesion = null, parada = /^(ya se|dice)/.test(caso) ? PARADA : null; const fallos = {}, mandado = [];
    const con = (x, i = 0) => x && { ...x, orden_parada: i ? null : parada };
    const api = async (ruta) => {
      const q = ruta.request(), camino = q.url().split('/api/v1/')[1], gesto = camino.split('/')[2];
      if (/^hoy\/.+\/(borrador|enviado|estado)$/.test(camino)) mandado.push([gesto, q.postDataJSON()]);
      if (fallos[gesto]) { const r = no(fallos[gesto]); delete fallos[gesto]; return ruta.fulfill(r); }
      const d = camino === 'sesion' ? (sesion = atiende('POST', 'sesion', { papel: 'agente' }, { idioma: 'es' })) : atiende(q.method(), /^hoy\/[^/]+$/.test(camino) && camino !== 'hoy/hecho' ? 'hoy' : camino, q.postDataJSON(), { idioma: 'es', sesion });
      await ruta.fulfill({ json: d.tarjetas ? (camino === 'hoy' ? { ...d, tarjetas: d.tarjetas.map(con) } : con(d.tarjetas[0])) : gesto === 'enviado' ? { ...d, aviso: parada && 'x' } : d });
    };
    const { p, ctx } = await abre({ base: 'funcional/?api', papel: 'agente', tema: 'light', tamano: TAMANOS[0], donde, api });
    p.removeAllListeners('console');
    await p.fill('#correo', 'laura@ejemplo.test'); await p.fill('#contrasena', 'x'); await p.click('.acceso .boton-principal'); await p.waitForSelector('.piedra-quien'); await quieta(p);
    await haz({ p, mandado, pon: (x) => { parada = x; }, falla: (g, m) => { fallos[g] = m; },
      di: (k) => p.getByRole('button', { name: textos[k][0], exact: true }).first().click(), hay: async (x) => (await p.locator('.piedra').innerText()).includes(x) });
    await ctx.close();
  }
  bien('un mensaje de una orden parada no sale: se cambia, se descarta o consta que ya se envió');
});
/** Enciende los pisos, las visitas y las operaciones antes de tiempo, con su hoja de estilo: la página conectada aún no la pide. */
async function enciendeCartera(ctx) {
  await ctx.route('**/js/nucleo/capacidades.js', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/(c\('(?:pisos|agenda|operaciones)', 'clientes', )'construir'/g, "$1'funciona'") }); });
  await ctx.route((x) => x.pathname.endsWith('/funcional/'), async (r) => { const res = await r.fetch(), hoy = await res.text(); await r.fulfill({ response: res, body: hoy.includes('fotos.css') ? hoy : hoy.replace(/(<link rel="stylesheet" href="[^"]*)pantallas\.css">/, '$&$1fotos.css">') }); });
}
// La cartera con la forma del servidor (pisos, fotos con sesión, agenda, operaciones): lo que no sabe llega vacío.
if (toca('red')) await sinCaer('la cartera', async () => {
  const donde = 'la cartera', FOTO = await readFile(new URL('../assets/pisos/gracia.webp', import.meta.url));
  reinicia();
  let sesion = null, vacia = false;
  const fotos = [], cliente = () => atiende('GET', 'clientes', null, { idioma: 'es', sesion }).clientes[0];
  const corto = (n, foto) => ({ id: `p/${n}`, nombre: `Calle Ficticia ${n}`, tipo: 'piso', zona: n % 2 ? 'Gràcia' : null, foto });
  const dentro = (dias) => new Date(Date.now() + dias * 864e5).toISOString();
  const lista = () => Array.from({ length: 45 }, (_, i) => ({
    ...corto(i + 1, i === 1 ? null : `f+${i + 1}`), rasgos: { hab: 3, metros: 82.5, terraza: true, ascensor: null, luz: false },
    estado: i === 1 ? 'sin_fotos' : i === 3 ? 'Falta la nota simple' : null, de: i === 2 ? null : { cliente: cliente().cliente, nombre: null },
    visita: i === 0 ? { fecha: dentro(1), cliente: 'x', nombre: null } : i === 2 ? { fecha: null, cliente: 'x', nombre: null } : null, interesa: i ? [] : [{ cliente: 'x', nombre: null }, { cliente: 'y', nombre: 'Berta Ficticia' }],
  }));
  const cita = (id, fecha, n) => ({ id, cliente: cliente().cliente, nombre: null, piso: corto(n, `f+${n}`), fecha, con: null, version: 1 });
  const venta = () => ({ id: 'o1', cliente: cliente().cliente, nombre: cliente().nombre, tipo: 'venta', paso: 4, piso: corto(1, 'f+1'), sigue: null, version: 2 });
  const DA = {
    pisos: () => ({ pisos: vacia ? [] : lista() }),
    'pisos/p%2F1': () => ({ ...lista()[0], interesa: [{ cliente: 'x', nombre: null, union: 'ux', cita: { texto: null, oculta: true, fecha: dentro(-3), mensaje: 'm', chat: 'c' } }], visitas: [cita('v1', dentro(1), 1)], operacion: venta(), fotos: ['f+1'], uniones_sin_frase: 1 }),
    'pisos/p%2F1/propuestas': () => [],
    agenda: () => ({ visitas: vacia ? [] : [cita('v1', dentro(1), 1), cita('v2', null, 5)], sin_contar: vacia ? [] : [cita('v3', dentro(-1), 6)] }),
    operaciones: () => ({ operaciones: vacia ? [] : [venta()] }),
  };
  const api = async (ruta) => {
    const q = ruta.request(), camino = q.url().split('/api/v1/')[1];
    if (camino.includes('/fotos/')) { fotos.push([camino, q.headers().authorization]); return ruta.fulfill({ body: FOTO, contentType: 'image/webp' }); }
    if (camino.startsWith('cartera/')) return ruta.fulfill({ json: { operacion: vacia ? null : venta(), visita: null } });
    if (DA[camino]) return ruta.fulfill({ json: DA[camino]() });
    await ruta.fulfill({ json: camino === 'sesion' ? (sesion = atiende('POST', 'sesion', { papel: 'agente' }, { idioma: 'es' })) : atiende(q.method(), camino, q.postDataJSON(), { idioma: 'es', sesion }) });
  };
  const { p, ctx } = await abre({ base: 'funcional/?api', papel: 'agente', tema: 'light', tamano: TAMANOS[0], donde, api });
  // Las tres se encienden a la vez: aquí se encienden antes de tiempo para verlas con datos de verdad.
  await enciendeCartera(ctx);
  await p.reload();
  await p.fill('#correo', 'laura@ejemplo.test'); await p.fill('#contrasena', 'x'); await p.click('.acceso .boton-principal'); await p.waitForSelector('.piedra-quien');
  const lee = async (hash) => { await p.evaluate((h) => { location.hash = h; }, `#${hash}`); await quieta(p); await p.waitForTimeout(150); return p.locator('#contenido').innerText(); };
  // Con la máquina ocupada una foto tarda más en llegar: se espera a que estén, no un rato fijo.
  const conBlob = () => p.waitForFunction(() => { const xs = [...document.querySelectorAll('#contenido .foto img')]; return xs.length > 0 && xs.every((x) => x.src.startsWith('blob:') && x.naturalWidth > 0); }).then(() => true, () => false);
  const sinLlegar = () => p.evaluate(() => JSON.stringify([...document.querySelectorAll('#contenido .foto img')].map((x, i) => [i, x.naturalWidth, Math.round(x.getBoundingClientRect().top)]).filter((x) => !x[1])));
  for (const x of ['hoy', 'pisos', 'visitas', 'operaciones', 'piso-p%2F1', `cliente-${encodeURIComponent(cliente().cliente)}`, 'clientes']) {
    const texto = await lee(x);
    cierto(!/sin_fotos|null|undefined|\[object/.test(texto), `${donde}: en #${x} se lee un código`);
    cierto(!/·\s*(\n|$)/.test(texto), `${donde}: en #${x} queda un punto suelto`);
    cierto(await p.locator('#contenido .foto').count() > 0 && await conBlob(), `${donde}: en #${x} no salen las fotos de verdad: ${await sinLlegar()}`);
  }
  let texto = await lee('piso-p%2F1');
  cierto(texto.includes(textos['une.sin_mensaje_1'][0]), `${donde}: no dice que falta una persona porque su mensaje ya no está`);
  cierto(texto.includes(textos['cita.oculta'][0]) && await p.locator('.une-separa').count() === 1, `${donde}: una frase que no se puede leer no se dice, o no deja separar`);
  texto = await lee('pisos');
  for (const x of ['piso.sin_fotos', 'visitas.falta_dia']) cierto(texto.includes(textos[x][0]), `${donde}: en #pisos falta «${textos[x][0]}»`);
  cierto(texto.includes('Falta la nota simple'), `${donde}: no dice lo que ella escribió que falta`);
  const pintados = await p.locator('.mosaico .piso').count();
  cierto(pintados === 40 && fotos.length < 40, `${donde}: de 45 pisos pinta ${pintados} de golpe y ha pedido ${fotos.length} fotos`);
  await p.locator('.mosaico .piso').nth(39).scrollIntoViewIfNeeded(); await p.waitForTimeout(250);
  cierto(await p.locator('.mosaico .piso').count() === 45, `${donde}: al bajar no salen los demás`);
  cierto(fotos.every(([ruta, llave]) => /^Bearer ./.test(llave || '') && /^pisos\/p%2F\d+\/fotos\/f%2B\d+$/.test(ruta)), `${donde}: alguna foto se pide sin la sesión o con mala dirección`);
  cierto(new Set(fotos.map((x) => x[0])).size === fotos.length, `${donde}: pide dos veces la misma foto`);
  cierto((await lee('visitas')).includes(textos['visitas.sin_contar'][0]), `${donde}: la visita sin contar no sale`);
  vacia = true; await p.evaluate(async () => (await import(`${location.origin}/js/nucleo/datos.js`)).refresca());
  for (const [x, clave] of [['pisos', 'pisos.nada'], ['operaciones', 'operaciones.nada']]) { texto = await lee(x); cierto(texto.includes(textos[clave][0]), `${donde}: #${x} vacío no lo dice`); }
  await p.evaluate(async () => (await import(`${location.origin}/js/nucleo/datos.js`)).olvidaTodo());
  cierto(await p.evaluate(async () => (await import(`${location.origin}/js/nucleo/datos.js`)).fotoGuardada('pisos/p%2F1/fotos/f%2B1')) === undefined, `${donde}: al salir se queda una foto`);
  await ctx.close();
  bien('la cartera con la forma del servidor: fotos con la sesión y por tandas, lo que falta dicho y nada de códigos');
});
// Y meter cosas en ella. El servidor de aquí es estricto como el de verdad: un campo de más o una versión vieja, y dice que no.
if (toca('red')) await sinCaer('meter en la cartera', async () => {
  const donde = 'meter en la cartera', FOTO = await readFile(new URL('../assets/pisos/gracia.webp', import.meta.url));
  reinicia();
  let sesion = null, fallo = null;
  const unidas = new Set(), llegan = [], ids = () => atiende('GET', 'clientes', null, { idioma: 'es', sesion }).clientes;
  const corto = (x) => ({ id: x.id, nombre: x.nombre, tipo: x.tipo, zona: null, foto: x.fotos[0] ?? null });
  const pisos = [{ id: 'p1', nombre: 'Calle Ficticia 1', tipo: 'piso', fotos: ['f1'], de: null, interesa: [], rasgos: { hab: 3, metros: 80, terraza: null, ascensor: null, luz: null } }];
  const enTero = (x) => ({ ...corto(x), rasgos: x.rasgos, estado: x.fotos.length ? null : 'sin_fotos', visita: null, de: x.de, interesa: x.interesa });
  const visitas = [], op = { id: 'o1', tipo: 'compra', paso: 2, sigue: null, version: 4 };
  const operacion = () => ({ ...op, cliente: ids()[0].cliente, nombre: ids()[0].nombre, piso: corto(pisos[0]) });
  const no = (codigo, motivo, status = 409) => ({ status, json: { error: { codigo, mensaje: 'No.', motivo } } });
  const DATOS = ['nombre', 'ref', 'zona', 'hab', 'metros', 'terraza', 'ascensor', 'luz'];
  const rasgos = (x) => Object.fromEntries(['hab', 'metros', 'terraza', 'ascensor', 'luz'].map((k) => [k, x[k] ?? null]));
  // [método, ruta, lo que tiene que venir, lo que puede venir, lo que hace]
  const HACE = [
    ['POST', /^pisos$/, ['direccion', 'tipo'], DATOS, (x) => { const n = { id: `p${pisos.length + 1}`, nombre: x.direccion, tipo: x.tipo, fotos: [], de: null, interesa: [], rasgos: rasgos(x) }; pisos.push(n); return enTero(n); }],
    ['PATCH', /^pisos\/(\w+)$/, [], [...DATOS, 'direccion', 'tipo', 'lleva'], (x, [id]) => { const n = pisos.find((y) => y.id === id); for (const k of ['hab', 'metros', 'terraza', 'ascensor', 'luz']) if (k in x) n.rasgos[k] = x[k]; return enTero(n); }],
    ['POST', /^pisos\/(\w+)\/uniones$/, ['cliente', 'mensaje', 'papel'], [], (x, [id]) => { unidas.add(`${x.cliente} ${x.papel}`); const u = { union: 'u1', papel: x.papel, cliente: x.cliente, nombre: 'Berta Ficticia', cita: { chat: 'c', mensaje: x.mensaje, texto: 'Es mi piso.', fecha: '2026-12-01T10:00:00Z' } }; const suyo = pisos.find((y) => y.id === id); if (x.papel === 'vende') suyo.de = u; else suyo.interesa = [...suyo.interesa, u]; return u; }],
    ['DELETE', /^pisos\/(\w+)\/uniones\/(\w+)$/, null, null, (_, [id]) => { pisos.find((y) => y.id === id).de = null; return { estado: 'separada' }; }],
    ['POST', /^agenda$/, ['cliente', 'piso', 'dia', 'hora'], ['con', 'mensaje'], (x) => { const v = { id: 'v1', cliente: x.cliente, nombre: ids()[0].nombre, piso: corto(pisos[0]), fecha: x.dia && `${x.dia}T${x.hora}:00+01:00`, con: null, version: 1 }; visitas.push(v); return v; }],
    ['PATCH', /^agenda\/(\w+)$/, ['version', 'dia', 'hora'], [], (x) => { const v = visitas[0]; if (x.version !== v.version) return no('conflicto', 'cita_cambiada'); Object.assign(v, { fecha: x.dia && `${x.dia}T${x.hora}:00+01:00`, version: v.version + 1 }); return v; }],
    ['POST', /^agenda\/(\w+)\/anular$/, ['version'], [], (x) => (x.version === visitas[0].version ? visitas.pop() : no('conflicto', 'cita_cambiada'))],
    ['POST', /^pisos\/(\w+)\/retirar$/, null, null, () => ({})],
    ['POST', /^operaciones$/, ['cliente', 'piso', 'tipo'], ['paso', 'sigue'], (x) => (unidas.has(`${x.cliente} ${x.tipo === 'venta' ? 'vende' : 'pregunta'}`) ? operacion() : no('conflicto', 'sin_union'))],
    ['POST', /^operaciones\/(\w+)\/paso$/, ['de', 'a', 'dia', 'version'], ['mensaje', 'sigue'], (x) => { if (x.version !== op.version) return no('conflicto', 'operacion_cambiada'); Object.assign(op, { paso: x.a, sigue: x.sigue, version: op.version + 1 }); return operacion(); }],
  ];
  const LEE = {
    pisos: () => ({ pisos: pisos.map(enTero) }), agenda: () => ({ visitas, sin_contar: [] }), operaciones: () => ({ operaciones: [operacion()] }),
  };
  const api = async (ruta) => {
    const q = ruta.request(), metodo = q.method(), camino = decodeURIComponent(q.url().split('/api/v1/')[1]), ok = (json) => ruta.fulfill(json?.status ? json : { json });
    if (metodo === 'GET' && camino.includes('/fotos/')) return ruta.fulfill({ body: FOTO, contentType: 'image/webp' });
    if (camino.startsWith('cartera/')) return ok({ operacion: null, visita: null });
    if (metodo === 'GET' && LEE[camino]) return ok(LEE[camino]());
    if (metodo === 'GET' && /^pisos\/\w+$/.test(camino)) { const x = pisos.find((y) => y.id === camino.slice(6)); return ok({ ...enTero(x), visitas, operacion: null, fotos: x.fotos, uniones_sin_frase: 0 }); }
    if (/\/propuestas$/.test(camino)) return ok([{ cliente: ids()[0].cliente, nombre: 'Berta Ficticia', cita: { chat: 'c', mensaje: 'm9', texto: 'Quiero vender el de calle Ficticia.', fecha: '2026-12-01T10:00:00Z' } }]);
    if (/^(pisos|agenda|operaciones)/.test(camino)) {
      const tipo = q.headers()['content-type'] || '', trozos = tipo.startsWith('multipart/'), cuerpo = trozos ? null : q.postDataJSON();
      llegan.push({ que: `${metodo} ${camino}`, cuerpo, campo: trozos && /name="(\w+)"/.exec(q.postDataBuffer().toString('latin1'))?.[1], clase: trozos && /Content-Type: (\S+)/i.exec(q.postDataBuffer().toString('latin1'))?.[1], llave: q.headers().authorization });
      if (fallo) { const f = fallo; fallo = null; return ruta.fulfill(f); }
      if (/\/fotos$/.test(camino)) { const x = pisos.find((y) => camino.startsWith(`pisos/${y.id}/`)); x.fotos.push(`f${x.id}${x.fotos.length}`); return ok({ id: x.fotos.at(-1) }); }
      if (camino.startsWith('pisos/fichero')) return ok({ nuevos: 2, actualizados: 1, errores: [], sin_referencia: 2, direccion_repetida: 0, columnas_ignoradas: ['Llaves'], de_mas: 1 });
      const [, molde, debe, puede, hace] = HACE.find(([m, r]) => m === metodo && r.test(camino)) || [];
      if (!hace) { mal(`${donde}: pide ${metodo} ${camino}, que no existe`); return ok(no('no_existe', null, 404)); }
      const claves = Object.keys(cuerpo || {});
      if (debe && (debe.some((k) => !claves.includes(k)) || claves.some((k) => !debe.includes(k) && !puede.includes(k)))) mal(`${donde}: ${metodo} ${camino} manda ${claves}`);
      return ok(hace(cuerpo, molde.exec(camino).slice(1)));
    }
    return ok(camino === 'sesion' ? (sesion = atiende('POST', 'sesion', { papel: 'agente' }, { idioma: 'es' })) : atiende(metodo, camino, q.postDataJSON(), { idioma: 'es', sesion }));
  };
  const { p, ctx } = await abre({ base: 'funcional/?api', papel: 'agente', tema: 'light', tamano: TAMANOS[0], donde, api });
  p.removeAllListeners('console'); // el navegador apunta como error cada 409 que aquí se provoca
  await enciendeCartera(ctx);
  await p.reload();
  await p.fill('#correo', 'laura@ejemplo.test'); await p.fill('#contrasena', 'x'); await p.click('.acceso .boton-principal'); await p.waitForSelector('.piedra-quien');
  const ve = async (x) => { await p.evaluate((h) => { location.hash = h; }, `#${x}`); await quieta(p); await p.waitForTimeout(100); };
  const ultima = (que) => llegan.filter((x) => x.que === que).at(-1);
  const espera = async (que, n = 1) => { for (let i = 0; i < 60 && llegan.filter((x) => x.que === que).length < n; i++) await p.waitForTimeout(150); cierto(llegan.filter((x) => x.que === que).length >= n, `${donde}: no llega ${que}`); return ultima(que); };
  const dice = async (clave) => { await p.waitForSelector('.aviso'); const x = await p.locator('.aviso').innerText(); cierto(x.includes(textos[clave][0]), `${donde}: dice «${x}» y no «${textos[clave][0]}»`); };
  const igual = (x, y, que) => cierto(JSON.stringify(x) === JSON.stringify(y), `${donde}: ${que} manda ${JSON.stringify(x)}`);

  // Un piso con su foto: la foto va después, ya convertida, y si falla se vuelve a intentar sin perderla.
  await ve('alta');
  await p.setInputFiles('.de-galeria', { name: 'una.webp', mimeType: 'image/webp', buffer: FOTO });
  await p.fill('#alta-calle', 'Calle Ficticia 2');
  await p.getByRole('radio', { name: textos['tipo.piso'][0], exact: true }).click();
  await p.locator('.piedra-accion .boton-principal').click();
  igual((await espera('POST pisos')).cuerpo.direccion, 'Calle Ficticia 2', 'un piso nuevo');
  const { cuerpo } = ultima('POST pisos');
  cierto(['hab', 'metros', 'terraza', 'ascensor', 'luz'].every((k) => (cuerpo[k] ?? null) === null), `${donde}: lo que no se ha tocado no va como «no consta»: ${JSON.stringify(cuerpo)}`);
  const foto = await espera('POST pisos/p2/fotos');
  cierto(foto.campo === 'foto' && /^image\/(webp|jpeg)$/.test(foto.clase) && /^Bearer ./.test(foto.llave), `${donde}: la foto llega mal: ${foto.campo} ${foto.clase}`);
  await ve('piso-p2');
  fallo = no('datos_mal', 'foto_ilegible', 422);
  await p.locator('.de-galeria').first().setInputFiles({ name: 'dos.webp', mimeType: 'image/webp', buffer: FOTO });
  await espera('POST pisos/p2/fotos', 2); await p.waitForSelector('.foto-estado button, button.foto-estado');
  await p.locator('.foto-estado button, button.foto-estado').first().click();
  await espera('POST pisos/p2/fotos', 3);
  cierto(pisos[1].fotos.length === 2, `${donde}: la foto que falló no se vuelve a subir`);

  // Al editar, si el servidor no dice la dirección, se ve el nombre y no se toca: el nombre que le da la oficina no es una calle.
  await ve('alta-p1');
  cierto(await p.locator('#alta-calle').count() === 0 && (await p.locator('.alta').innerText()).includes(pisos[0].nombre), `${donde}: al editar pone el nombre del piso como si fuera su dirección`);
  await p.getByRole('button', { name: textos['piso.terraza'][0] }).click(); await p.locator('.piedra-accion .boton-principal').click();
  igual((await espera('PATCH pisos/p1')).cuerpo, { terraza: true }, 'editar');

  // De quién es: con el mensaje de la propuesta. Deshacer la separa.
  await ve('piso-p1'); await p.locator('.une-propuesta').first().click();
  igual((await espera('POST pisos/p1/uniones')).cuerpo, { cliente: ids()[0].cliente, mensaje: 'm9', papel: 'vende' }, 'de quién es');
  await p.locator('.aviso button').click(); await espera('DELETE pisos/p1/uniones/u1');

  // Una visita: lo que se lee en el reloj. Si otra mano la ha cambiado, se dice y se vuelve a leer.
  await ve('apunta-piso-p1'); await p.locator('.cara').first().click(); await p.locator('.dias button').nth(1).click(); await p.locator('.horas button').nth(2).click(); await p.locator('.piedra-accion .boton-principal').click();
  const visita = (await espera('POST agenda')).cuerpo;
  cierto(visita.piso === 'p1' && /^\d{4}-\d\d-\d\d$/.test(visita.dia) && /^\d\d:\d\d$/.test(visita.hora), `${donde}: la visita va con ${JSON.stringify(visita)}`);
  await ve('visitas'); await p.locator('.visita-foto').first().click(); await p.waitForSelector('.visita-hoja');
  visitas[0].version = 7;
  await p.locator('.hoja').getByRole('button', { name: textos['visita.cambiar'][0] }).click(); await p.locator('.hoja .horas button').nth(5).click(); await p.locator('.hoja .boton-principal').click();
  igual((await espera('PATCH agenda/v1')).cuerpo.version, 1, 'cambiar la visita'); await dice('error.cita_cambiada');
  await p.waitForSelector('.hoja', { state: 'detached' }); await p.waitForTimeout(200);
  await p.locator('.visita-foto').first().click(); await p.locator('.hoja').getByRole('button', { name: textos['visita.cambiar'][0] }).click(); await p.locator('.hoja .horas button').nth(5).click(); await p.locator('.hoja .boton-principal').click();
  igual((await espera('PATCH agenda/v1', 2)).cuerpo.version, 7, 'cambiarla después de leerla'); await dice('visita.cambiada');

  // Mover una operación no se manda hasta que pasa el margen, y lleva la versión que se veía.
  await ve('operaciones'); await p.locator('.operacion').first().click(); await p.locator('.hoja .sigue').click(); await p.locator('.mueve .boton-principal').click();
  await p.waitForTimeout(300); cierto(!ultima('POST operaciones/o1/paso'), `${donde}: el paso se manda antes de poder deshacerlo`);
  op.version = 5;
  const paso = (await espera('POST operaciones/o1/paso')).cuerpo;
  cierto(paso.de === 2 && paso.a === 3 && paso.version === 4 && paso.sigue === null && /^\d{4}-\d\d-\d\d$/.test(paso.dia), `${donde}: el paso va con ${JSON.stringify(paso)}`);
  await dice('error.operacion_cambiada');
  cierto(await p.locator('.operacion').count() === 1 && op.paso === 2, `${donde}: enseña movida una operación que no se ha movido`);

  // Empezar una operación: a quien no está en el piso se le pide su frase, se le pone con ella y se sigue.
  await p.waitForSelector('.aviso', { state: 'detached' });
  await ve('empieza'); await p.locator('.cara').first().click(); await p.locator('.elige-pisos .piso').first().click();
  await p.locator('.empieza-tipo [role=radio]').nth(1).click(); await p.locator('.une-frase').first().click(); await p.locator('.piedra-accion .boton-principal').click();
  const suya = (await espera('POST pisos/p1/uniones', 2)).cuerpo;
  cierto(suya.papel === 'pregunta' && suya.cliente === ids()[0].cliente && !!suya.mensaje, `${donde}: la une con ${JSON.stringify(suya)}`);
  igual((await espera('POST operaciones')).cuerpo, { cliente: ids()[0].cliente, piso: 'p1', tipo: 'compra' }, 'empezar una operación'); await dice('operaciones.empezada');
  // Si la lista decía que sí estaba y el servidor dice que no, no se queda atascada: le pide la frase.
  unidas.clear(); await p.waitForFunction(() => location.hash === '#operaciones'); await quieta(p);
  await ve('empieza'); await p.locator('.cara').first().click(); await p.locator('.elige-pisos .piso').first().click(); await p.locator('.empieza-tipo [role=radio]').nth(1).click(); await p.locator('.piedra-accion .boton-principal').click();
  await espera('POST operaciones', 2); await p.waitForSelector('.une-frase'); await dice('error.sin_union');
  await p.locator('.une-frase').first().click(); await p.locator('.piedra-accion .boton-principal').click(); await espera('POST operaciones', 3); await p.waitForFunction(() => location.hash === '#operaciones');

  // Retirar: por qué no se puede lo dice el servidor, y no se confunde con lo de deshacer.
  for (const [i, motivo] of ['operacion_abierta', 'no_se_puede'].entries()) {
    await ve('alta-p1'); await p.locator('.alta-retira').click();
    fallo = no('conflicto', motivo); await espera('POST pisos/p1/retirar', i + 1);
    await p.waitForFunction((x) => document.querySelector('.aviso')?.innerText.includes(x), textos[`error.retirar.${motivo}`][0]).catch(() => mal(`${donde}: al no poder retirar (${motivo}) no dice por qué`));
    await p.waitForSelector('.aviso', { state: 'detached' });
  }

  // Un fichero va entero las dos veces: para mirarlo y para guardarlo. Lo que está mal se dice por su código; si no lo conozco, con la frase que venga.
  const CSV = { name: 'pisos.csv', mimeType: 'text/csv', buffer: Buffer.from('Dirección;Tipo\nCalle Ficticia 9;Piso\n') };
  await ve('fichero');
  fallo = { json: { nuevos: 0, actualizados: 0, errores: [{ linea: 2, columna: 'precio', motivo: 'Frase del servidor uno.', codigo: 'precio_fuera' }, { linea: 3, columna: 'ref', motivo: 'Frase del servidor dos.', codigo: 'uno_nuevo' }] } };
  await p.setInputFiles('.de-fichero', CSV); await p.waitForSelector('.trae-lineas');
  const lineas = await p.locator('.trae-lineas li').allInnerTexts();
  cierto(lineas[0].includes(textos['fichero.mal.precio_fuera'][0]) && !lineas[0].includes('servidor') && lineas[1].includes('Frase del servidor dos.'), `${donde}: lo que está mal en el fichero no se dice por su código: ${JSON.stringify(lineas)}`);
  for (const [motivo, frase] of [['falta_columna', textos['fichero.mal.falta_columna'][0]], ['otro_nuevo', 'No.']]) {
    fallo = no('datos_mal', motivo, 422); await p.setInputFiles('.de-fichero', CSV);
    await p.waitForFunction((x) => document.querySelector('.trae-mal')?.innerText === x, frase, { timeout: 5000 }).catch(() => mal(`${donde}: un fichero que no se lee (${motivo}) no dice «${frase}»`));
  }
  const antes = llegan.filter((x) => x.que === 'POST pisos/fichero/leer').length;
  await ve('fichero'); cierto(!await p.locator('.alta-aparte').count(), `${donde}: enseña el ejemplo con el servidor de verdad`);
  await p.setInputFiles('.de-fichero', CSV);
  igual((await espera('POST pisos/fichero/leer', antes + 1)).campo, 'fichero', 'el fichero'); await p.waitForSelector('.trae-cifras');
  igual(await p.locator('.trae-aviso').allInnerTexts(), [textos['fichero.sin_ref_n'][0].replace('{n}', 2), textos['fichero.no_uso'][0].replace('{cuales}', 'Llaves')], 'lo que avisa el servidor antes de guardar');
  cierto(!ultima('POST pisos/fichero'), `${donde}: guarda el fichero sin preguntar`);
  await p.locator('.piedra-accion .boton-principal').click(); igual((await espera('POST pisos/fichero')).campo, 'fichero', 'guardar el fichero');
  await ctx.close();
  bien('meter pisos, fotos, dueños, visitas, pasos y ficheros: con los campos justos, y si no se puede, se dice');
});
for (const x of porRed) cierto(existe(x), `por la red ha pedido ${x}, que el servidor no tiene`);
if (toca('red')) bien(`${porRed.size} peticiones distintas por la red, todas de rutas que existen`);

// ── 6. Con ?todo: las puertas que están a punto de abrirse, de punta a punta ────────────────
const espera = (p) => p.waitForTimeout(120);
if (toca('todo')) await Promise.all([sinCaer('todo, agente', async () => {
  const donde = 'todo, agente';
  const { p, ctx, ve, mira } = await abre({ base: 'funcional/?todo', papel: 'agente', tema: 'dark', tamano: TAMANOS[0], donde });
  // Se abren las que tienen ruta y ninguna más; las otras siguen con su punto en #falta.
  const puertas = await p.evaluate(async () => {
    const [{ RUTAS }, { puede }, { CAPACIDADES: xs }] = await Promise.all(['real', 'version', 'capacidades'].map((x) => import(`/js/nucleo/${x}.js`)));
    return xs.filter((x) => x.estado === 'conectar').map((x) => ({ id: x.id, abierta: puede(x.id), rutas: RUTAS.filter((r) => r[1] === x.id).map((r) => r[0]) }));
  });
  for (const x of puertas) cierto(x.abierta === x.rutas.some((r) => CENSO.includes(r)), `con ?todo, ${x.id} está ${x.abierta ? 'abierta y no tiene ruta' : 'cerrada y sí la tiene'}`);
  await ve('falta');
  for (const x of puertas) cierto((await p.locator(`.cosa-conectar[data-capacidad="${x.id}"]`).count()) === (x.abierta ? 0 : 1), `con ?todo, ${x.id} no está donde toca en #falta`);
  bien(`con ?todo se abren ${puertas.filter((x) => x.abierta).length} de ${puertas.length}; siguen por venir ${puertas.filter((x) => !x.abierta).map((x) => x.id).join(', ')}`);
  for (const x of ['hoy', 'clientes', 'cliente-jordi', 'veta', 'habla', 'cuenta', 'falta']) { await ve(x); await abreTodo(p); await mira(`#${x} abierta`); }
  await ve('hoy'); await p.click('.vigilo-toca'); await p.locator('.vigila .fila-toca').last().click(); await p.click('.vigila-acciones .boton-tinta'); await p.waitForSelector('.aviso'); await mira('vigilado');
  await ve('clientes'); await p.fill('#busca', '¿Quién habla de la hipoteca?'); await p.click('.pregunta-a-veta'); await p.waitForSelector('.respuesta .cita'); await mira('respuesta');
  await ve('habla'); await p.click('.habla-tipos button'); await p.click('.habla-ejemplos button'); await p.waitForSelector('.fase-dicho'); await mira('visita');
  await p.click('.habla-acciones .boton-principal'); await p.waitForSelector('.fase-hecho'); await mira('visita guardada');
  await ve('habla-ensename-mudanzaZ5ftraslado'); await p.click('.habla-ejemplos button'); await p.waitForSelector('.fase-dicho'); await p.click('.habla-acciones .boton-principal');
  await p.waitForSelector('.vara'); await mira('casos'); await p.click('.habla-acciones .boton-principal'); await p.waitForSelector('.fase-hecho'); await p.click('.habla-acciones .boton-principal');
  await p.waitForSelector('.escalera'); await mira('regla nueva');
  await p.click('.regla-activa .boton'); await p.waitForSelector('.casos .enlace'); await p.click('.casos .enlace');
  await p.waitForFunction(() => /v2/.test(location.hash)); await espera(p); await mira('excepción');
  for (let n = 0; n < 3; n++) { await p.click('.regla-activa .boton'); await espera(p); } // confirmar, probar y activar
  await p.waitForSelector('.regla-para'); await mira('excepción en marcha');
  await ctx.close();
}), sinCaer('todo, dirección', async () => {
  const { p, ctx, ve, mira } = await abre({ base: 'funcional/?todo', papel: 'direccion', tema: 'light', tamano: TAMANOS[0], donde: 'todo, dirección' });
  for (const x of ['hoy', 'clientes', 'veta', 'regla-hipoteca', 'habla', 'cuenta']) await ve(x);
  // Subir un escalón: con todos los casos a la vista. Si alguno no se puede leer, se dice y no se ofrece.
  await ve('regla-hipoteca'); cierto((await p.locator('.escalera .boton').count()) === 0 && (await p.locator('.escalera').innerText()).includes(textos['regla.siguiente.casos_ocultos'][0]), 'una orden con casos que no se pueden leer se deja subir');
  await ve('regla-venta'); await p.click('.escalera .boton-tinta'); await p.waitForSelector('.regla-vistos .cita'); await mira('los casos');
  await p.click('.regla-vistos .boton-tinta'); await p.waitForSelector('.aviso'); await p.waitForFunction((x) => document.querySelector('.escalera .ahora strong').textContent === x, textos['paso.3'][0]); await mira('subida');
  await ve('hoy'); await p.click('.piedra-accion .boton-principal'); await p.waitForSelector('.opciones'); await mira('a quién');
  await p.click('.opciones button'); await p.waitForSelector('.aviso'); await mira('repartido');
  await ctx.close();
})]);
if (toca('todo')) bien('las puertas a punto de abrirse, de punta a punta');

await nav.close();
casa.cierra();
if (males.size) { console.log(`\n✗ ${males.size} cosas mal:\n${[...males].map((x) => `  ${x}`).slice(0, 80).join('\n')}`); process.exit(1); }
console.log('\nTodo bien.');
