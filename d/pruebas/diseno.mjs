// Lo que tiene que verse y notarse en un móvil, medido en el navegador: `node d/pruebas/diseno.mjs`.
// Cada apartado se puede lanzar solo: `… diseno.mjs 1 4`.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { abreCasa } from './casa.mjs';
import textos from '../js/idiomas/textos.js';

const pide = createRequire(import.meta.url);
let playwright;
try { playwright = pide('playwright'); } catch { playwright = pide(`${execSync('npm root -g').toString().trim()}/playwright`); }

const T = (k) => textos[k][0];
const casa = await abreCasa();
const nav = await playwright.chromium.launch();
const VERSIONES = [['completa', ''], ['funcional', 'funcional/']];
const CORTAS = [[390, 664], [360, 640]];
const SOLO = process.argv.slice(2);
let fallos = 0;

async function abre(base, { papel = 'agente', tamano = CORTAS[0], tema = 'light' } = {}) {
  const ctx = await nav.newContext({ viewport: { width: tamano[0], height: tamano[1] }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, colorScheme: tema, reducedMotion: 'reduce', locale: 'es-ES' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror', (e) => { fallos += 1; console.log(`  ✗ error en la página: ${e.message}`); });
  await p.goto(casa.url + base);
  await p.locator('.puerta').nth(papel === 'direccion' ? 1 : 0).click();
  await p.waitForSelector('.piedra, .vacio');
  await p.waitForTimeout(250);
  const va = async (hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(350); };
  return { p, ctx, va };
}

async function apartado(n, titulo, hace) {
  if (SOLO.length && !SOLO.includes(String(n))) return;
  const malas = [];
  const cierto = (si, que) => { if (!si) malas.push(que); };
  try { await hace(cierto); } catch (e) { malas.push(e.message.split('\n').slice(0, 4).join(' ¦ ')); }
  if (malas.length) { fallos += malas.length; console.log(`✗ ${n}. ${titulo}`); [...new Set(malas)].slice(0, 12).forEach((x) => console.log(`    ${x}`)); }
  else console.log(`✓ ${n}. ${titulo}`);
}

/** Cuántas líneas del mensaje se leen de verdad (nada encima, dentro de la pantalla) y si el botón está libre. */
const LEIBLE = (dentro) => {
  const texto = document.querySelector(`${dentro} .piedra-borrador`);
  const boton = document.querySelector(`${dentro} .piedra-accion .boton`);
  if (!texto || !boton) return null;
  const caja = texto.getBoundingClientRect();
  const alto = parseFloat(getComputedStyle(texto).lineHeight);
  const total = Math.round(caja.height / alto);
  const es = (x, y, e) => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); };
  let leidas = 0;
  for (let i = 0; i < total; i++) {
    const y = caja.top + alto * i;
    if ([y + 4, y + alto - 4].every((yy) => yy < innerHeight && [caja.left + 6, caja.left + caja.width * 0.5, caja.right - 12].every((x) => es(x, yy, texto)))) leidas += 1;
  }
  const b = boton.getBoundingClientRect();
  const libre = [[b.left + b.width / 2, b.top + 4], [b.left + b.width / 2, b.bottom - 4], [b.left + 24, b.top + b.height / 2], [b.right - 24, b.top + b.height / 2]].every(([x, y]) => es(x, y, boton));
  const choca = [...document.querySelectorAll('.menu-pastilla, .menu-micro')].some((m) => { const r = m.getBoundingClientRect(); return r.top < b.bottom && r.bottom > b.top && r.left < b.right && r.right > b.left; });
  return { total, leidas, libre: libre && !choca };
};

await apartado(1, 'con poca altura se leen cuatro líneas del mensaje, y el botón libre', async (cierto) => {
  for (const [version, base] of VERSIONES) for (const tamano of CORTAS) {
    const { p, ctx, va } = await abre(base, { tamano });
    const donde = `${version} ${tamano.join('×')}`;
    const mira = async (nombre, dentro) => {
      const m = await p.evaluate(LEIBLE, dentro);
      cierto(m, `${donde} ${nombre}: no hay mensaje`);
      if (!m) return;
      cierto(m.leidas >= Math.min(4, m.total), `${donde} ${nombre}: se leen ${m.leidas} líneas de ${m.total}`);
      cierto(m.libre, `${donde} ${nombre}: el botón queda tapado`);
    };
    await mira('Hoy', '.hoy-ahora');
    for (const quien of ['marta', 'elena', 'pere']) {
      await va(`cliente-${quien}`);
      await p.evaluate(() => scrollTo(0, 0));
      await p.waitForSelector('.ficha-toca .piedra-borrador');
      await mira(`ficha de ${quien}`, '.ficha-toca');
    }
    await ctx.close();
  }
});

await apartado(2, 'al cerrar una tarjeta, la siguiente se ve entera por arriba y con el foco en su titular', async (cierto) => {
  for (const [version, base] of VERSIONES) for (const gesto of ['piedra.manana', 'piedra.hecho', 'piedra.mal']) {
    const { p, ctx } = await abre(base);
    const antes = await p.locator('.hoy-ahora .piedra-quien strong').textContent();
    if (gesto !== 'piedra.manana') { await p.click('.hoy-ahora .piedra-mas'); await p.locator('.opciones button', { hasText: T(gesto) }).click(); }
    // En la funcional «Hoy no» se llama «Apartar»: se pulsa por su sitio, el penúltimo.
    else await p.locator('.hoy-ahora .piedra-otros button:nth-last-child(2)').click();
    await p.waitForFunction((a) => document.querySelector('.hoy-ahora .piedra-quien strong')?.textContent !== a, antes);
    await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const nombre = document.querySelector('.hoy-ahora .piedra-quien strong');
      const titular = document.querySelector('.hoy-ahora h2, .hoy-ahora .piedra-porque');
      const visible = (e) => { const c = e.getBoundingClientRect(); const h = document.elementFromPoint(c.left + 6, c.top + c.height / 2); return c.top >= 0 && c.bottom <= innerHeight && !!h && (h === e || e.contains(h)); };
      return { nombre: visible(nombre), titular: visible(titular), foco: document.activeElement === titular, donde: Math.round(titular.getBoundingClientRect().top) };
    });
    const d = `${version} «${T(gesto)}»`;
    cierto(r.nombre, `${d}: el nombre no está a la vista`);
    cierto(r.titular, `${d}: el titular no está a la vista (a ${r.donde} px)`);
    cierto(r.foco, `${d}: el foco no está en el titular`);
    await ctx.close();
  }
});

await apartado(3, 'dirección: sin chats ajenos, sin aprendido ajeno, sin equipo, y la regla con sus casos', async (cierto) => {
  const AGENTE = ['Marta Puig', 'Elena Vives', 'Pere Soler', 'Jordi Ferrer', 'Laia Casas', 'Joan Serra'];
  for (const [version, base] of VERSIONES) {
    const { p, ctx, va } = await abre(base, { papel: 'direccion' });
    const limpia = async (donde) => {
      const texto = await p.locator('#contenido').innerText();
      cierto(!texto.includes(T('cita.verla')), `${version} ${donde}: sale «${T('cita.verla')}»`);
      cierto(!texto.includes(T('aprendido.titulo')), `${version} ${donde}: sale «${T('aprendido.titulo')}»`);
    };
    const menu = (await p.locator('.menu-pastilla button span').allInnerTexts()).join(' · ');
    cierto(menu === 'Hoy · Ventas · Clientes · Veta', `${version}: el menú dice «${menu}»`);
    await limpia('Hoy');

    // Cada decisión, una a una; la de subir una regla lleva sus casos encima del botón.
    let subidas = 0;
    const filas = await p.locator('.hoy-lista .tramo :is(.fila-toca,.asunto)').count();
    for (let i = -1; i < filas; i++) {
      if (i >= 0) { await p.locator('.hoy-lista .tramo :is(.fila-toca,.asunto)').nth(i).click(); await p.waitForTimeout(400); }
      await limpia(`Hoy, decisión ${i + 2}`);
      if (await p.locator('.hoy-ahora .escalon').count()) {
        subidas += 1;
        const c = await p.evaluate(() => {
          const boton = document.querySelector('.hoy-ahora .piedra-accion .boton');
          return [...document.querySelectorAll('.hoy-ahora .cita')].filter((x) => x.compareDocumentPosition(boton) & Node.DOCUMENT_POSITION_FOLLOWING && /«|\S{8}/.test(x.textContent) && x.querySelector('small')?.textContent.trim()).length;
        });
        cierto(c >= 2, `${version}: «${T('decide.sube')}» tiene ${c} casos con frase y fecha encima`);
      }
    }
    if (version === 'completa') cierto(subidas === 1, `${version}: no sale la decisión de subir la regla`);

    await va('veta');
    await limpia('Veta');
    const reglas = await p.locator('.regla-fila button').count();
    for (let i = 0; i < reglas; i++) {
      await va('veta');
      await p.locator('.regla-fila button').nth(i).click();
      await p.waitForSelector('.regla-frase');
      if (await p.locator('.regla-activa .boton').count()) { await p.locator('.regla-activa .boton').first().click(); await p.waitForTimeout(250); }
      await limpia(`regla ${i + 1}`);
      cierto(!(await p.locator('.casos .caso-quien').count()), `${version} regla ${i + 1}: los casos dicen de quién son`);
    }

    await va('clientes');
    const nombres = await p.locator('.clientes .fila strong').allInnerTexts();
    cierto(nombres.includes('Toni Ribas'), `${version}: en Clientes no sale quien no lleva nadie`);
    for (const n of nombres) cierto(!AGENTE.includes(n), `${version}: en Clientes de dirección sale ${n}, que lo lleva otra persona`);

    await va('cuenta');
    cierto((await p.locator('#contenido').innerText()).includes('frases que la explican'), `${version}: Cuenta no dice qué frases se ven`);
    for (const x of ['equipo', 'persona-marc']) { await va(x); cierto(await p.locator('.pagina.hoy').count(), `${version}: #${x} sigue enseñando algo por persona`); }

    await ctx.close();

    // Los nombres salen solo al dar un cliente a alguien: en orden alfabético y sin cifras.
    const otra = await abre(base, { papel: 'direccion' });
    await otra.p.locator('.hoy-ahora .piedra-accion .boton, .hoy-ahora .piedra-otros button').filter({ hasText: new RegExp(`${T('decide.elige')}|${T('decide.otra')}`) }).first().click();
    await otra.p.waitForSelector('.opciones');
    const quienes = await otra.p.locator('.opciones strong').allInnerTexts();
    cierto(quienes.length >= 2 && quienes.join() === [...quienes].sort((a, b) => a.localeCompare(b)).join(), `${version}: los nombres salen como ${quienes.join(', ')}`);
    cierto(!/\d/.test((await otra.p.locator('.opciones').innerText())), `${version}: hay cifras junto a los nombres`);
    await otra.ctx.close();
  }
});

await apartado(4, 'lo que pregunta Veta: la idea entra ya dictada y sus casos dicen lo que afirma', async (cierto) => {
  // En la funcional la pregunta aún está por conectar: se prueba con la puerta abierta.
  for (const [version, base] of [['completa', ''], ['funcional', 'funcional/?todo']]) {
    const { p, ctx, va } = await abre(base);
    await va('veta');
    const ideas = await p.locator('.pregunta-ideas button').count();
    cierto(ideas > 0, `${version}: la pregunta no trae ideas`);
    if (version === 'completa') {
      await p.click('.pregunta .enlace');
      const casos = await p.locator('.pregunta .casos .cita').allInnerTexts();
      cierto(casos.length === 3, `${version}: la pregunta habla de tres personas y enseña ${casos.length}`);
      for (const c of casos) cierto(/again|volver a ver|verlo otra vez|tornar a veure|tornar-lo a veure|segunda visita|segona visita/i.test(c), `${version}: este caso no pide volver a ver nada: ${c.split('\n')[0]}`);
    }
    for (let i = 0; i < ideas; i++) {
      await va('veta');
      const idea = await p.locator('.pregunta-ideas button').nth(i).innerText();
      await p.locator('.pregunta-ideas button').nth(i).click();
      const bien = await p.waitForSelector('.fase-dicho', { timeout: 3000 }).then(() => p.locator('.habla-caso h2').first().innerText()).catch(() => 'nada dictado');
      cierto(bien === T('habla.entendido') || bien === T('habla.limite') || /^¿Quieres que, .+\?$/.test(bien), `${version}: «${idea}» acaba en «${bien}»`);
      await va('hoy');
    }
    await ctx.close();
  }
});

await apartado(5, 'preguntar en Clientes no afirma de más ni dice que no hay nadie', async (cierto) => {
  for (const [version, base] of VERSIONES) {
    const { p, ctx, va } = await abre(base);
    await va('clientes');
    await p.fill('#busca', 'quién busca piso en Gràcia');
    await p.waitForTimeout(200);
    cierto(!(await p.locator('.clientes .vacio').count()), `${version}: mientras preguntas dice «${T('clientes.nadie')}»`);
    await p.press('#busca', 'Enter');
    await p.waitForSelector('.respuesta h2');
    const titular = await p.locator('.respuesta h2').innerText();
    const casos = await p.locator('.respuesta .casos li').allInnerTexts();
    const todas = casos.every((c) => /busc/i.test(c) && /gr[aà]cia/i.test(c));
    cierto(todas || /lo más parecido/i.test(titular) || (!casos.length && !/\d|persona/i.test(titular)), `${version}: dice «${titular}» y ${casos.filter((c) => !/gr[aà]cia/i.test(c)).length} de ${casos.length} frases ni nombran Gràcia`);
    await ctx.close();
  }
});

await apartado(6, 'con la letra al doble no se corta nada', async (cierto) => {
  for (const [version, base] of VERSIONES) for (const tamano of [[390, 844], [360, 640]]) {
    const { p, ctx, va } = await abre(base, { tamano });
    const letra = () => p.locator('.hoy-ahora .piedra-borrador').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    const normal = await letra();
    await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await p.waitForTimeout(200);
    cierto((await letra()) >= normal * 1.8, `${version}: la letra no sigue el tamaño elegido en el teléfono (${normal} → ${await letra()})`);
    await va('veta');
    const regla = await p.locator('.regla-fila button').first().count();
    if (regla) await p.locator('.regla-fila button').first().click();
    const conRegla = regla ? await p.evaluate(() => location.hash.slice(1)) : null;
    for (const x of ['hoy', 'clientes', 'cliente-marta', 'veta', conRegla, 'cuenta', 'habla', ...(version === 'funcional' ? ['falta'] : ['pisos', 'visitas', 'operaciones', 'piso-sants', 'cliente-oriol', 'alta', 'alta-sants', 'apunta', 'apunta-cliente-sergi', 'empieza', 'fichero'])].filter(Boolean)) {
      await va(x);
      const malas = await p.evaluate(() => {
        const r = [];
        const ancho = innerWidth;
        if (document.documentElement.scrollWidth > ancho) r.push(`desborda a lo ancho (${document.documentElement.scrollWidth} px)`);
        for (const e of document.querySelectorAll('h1, h2, h3, button, .menu span, .cita, .piedra-borrador, p, strong, em, dt, dd, label, time')) {
          const c = e.getBoundingClientRect();
          // Lo que solo oye el lector de pantalla mide 1 px a propósito: ahí no hay nada que cortar.
          if (c.width <= 1 || !e.checkVisibility() || e.closest('.ensancha, .avisos, .salta, svg')) continue;
          const nombre = `${e.tagName.toLowerCase()} «${e.textContent.trim().slice(0, 30)}»`;
          // Lo que va en una tira se desliza con el dedo: que siga más allá del borde es lo suyo.
          if (!e.closest('.tira, .tramos') && (c.right > ancho + 1 || c.left < -1)) r.push(`se sale de la pantalla: ${nombre}`);
          const s = getComputedStyle(e);
          if (s.textOverflow !== 'ellipsis' && !s.webkitLineClamp?.match(/\d/) && !e.matches('button.cita, .redondo') && e.scrollWidth > e.clientWidth + 2 && e.clientWidth && s.display !== 'inline') r.push(`no cabe a lo ancho: ${nombre}`);
        }
        for (const b of document.querySelectorAll('.menu-pastilla button')) {
          const c = b.getBoundingClientRect();
          const pastilla = b.parentElement.getBoundingClientRect();
          for (const h of b.children) { const d = h.getBoundingClientRect(); if (d.top < Math.max(c.top, pastilla.top) - 1 || d.bottom > Math.min(c.bottom, pastilla.bottom) + 1 || d.left < c.left - 1 || d.right > c.right + 1) r.push(`el menú corta «${b.textContent.trim()}»`); }
        }
        return r;
      });
      for (const m of malas) cierto(false, `${version} ${tamano[0]} #${x}: ${m}`);
    }
    await ctx.close();
  }
});

await apartado(7, 'el foco va al título de cada pantalla y el aviso no estorba', async (cierto) => {
  const choca = () => {
    const a = document.querySelector('.aviso');
    if (!a) return 'no hay aviso';
    const x = a.getBoundingClientRect();
    return [...document.querySelectorAll('.piedra-accion .boton')].some((b) => { const y = b.getBoundingClientRect(); return y.top < x.bottom && y.bottom > x.top; }) ? 'encima' : 'libre';
  };
  for (const [version, base] of VERSIONES) for (const tamano of CORTAS) {
    const { p, ctx, va } = await abre(base, { tamano });
    for (const x of ['clientes', 'cliente-marta', 'veta', 'cuenta', 'chat-elena-elena5', 'cliente-elena', 'hoy']) {
      await va(x);
      const foco = await p.evaluate(() => `${document.activeElement.tagName}`);
      cierto(foco === 'H1' || (x.startsWith('chat') && foco !== 'BODY'), `${version} #${x}: el foco está en ${foco}`);
    }
    // El aviso, en cualquier punto de la ficha en que esté el botón, no le cae encima.
    await va('cliente-marta');
    await p.waitForSelector('.ficha-toca .piedra-accion');
    await p.click('.ficha-toca .piedra-mas');
    await p.locator('.opciones button', { hasText: T('piedra.copiar') }).click();
    await p.waitForSelector('.aviso');
    for (const hueco of [null, 96, 150, 210, 300]) {
      if (hueco !== null) await p.evaluate((h) => { const b = document.querySelector('.ficha-toca .piedra-accion .boton'); scrollBy(0, b.getBoundingClientRect().bottom - (innerHeight - h)); }, hueco);
      await p.waitForTimeout(120);
      const r = await p.evaluate(choca);
      cierto(r === 'libre', `${version} ${tamano.join('×')} ficha, botón a ${hueco ?? '—'} px del borde: aviso ${r}`);
    }
    await va('veta');
    cierto(!(await p.locator('.aviso').count()), `${version}: el aviso sigue ahí al cambiar de pantalla`);
    await va('hoy');
    await p.click('.hoy-ahora .piedra-mas');
    await p.locator('.opciones button', { hasText: T('piedra.hecho') }).click();
    await p.waitForSelector('.aviso');
    await p.waitForTimeout(500);
    const r = await p.evaluate(choca);
    cierto(r === 'libre', `${version} ${tamano.join('×')} Hoy, tras «${T('piedra.hecho')}»: aviso ${r}`);
    await ctx.close();
  }
});

await apartado(8, 'lo que vigila no es lo que te toca, y el oro señala lo hecho', async (cierto) => {
  const { p, ctx, va } = await abre('funcional/');
  await p.click('.vigilo-toca');
  const vigila = await p.locator('.hoy-lista .tramo', { has: p.locator('h2', { hasText: T('vigilo.titulo') }) }).innerText();
  cierto(!/espera tu respuesta/i.test(vigila), 'funcional: quien espera tu respuesta sale en «Lo vigilo yo»');
  cierto(/espera tu respuesta/i.test(await p.locator('.hoy-lista').innerText()), 'funcional: quien espera tu respuesta ha desaparecido de Hoy');
  cierto(!/aquí te diré/i.test(await p.locator('.hoy-ahora').innerText()), 'funcional: la tarjeta lleva el hueco de lo que aún no hace');
  await va('veta');
  cierto(!(await p.locator('.losa-cuentas .boton-principal').count()), 'funcional: el botón principal lleva a lo que falta');
  await ctx.close();
  const completa = await abre('');
  await completa.va('veta');
  const semana = await completa.p.locator('#contenido .losa h2').first().innerText();
  cierto(!/\bhice\b/i.test(semana), `completa: la cifra de la semana se la atribuye («${semana}»)`);
  await completa.ctx.close();
});

await apartado(9, 'al cambiar un mensaje, lo que escribes sustituye al texto; no se le suma', async (cierto) => {
  const { p, ctx } = await abre('');
  await p.waitForSelector('.hoy-ahora .piedra-otros button');
  // Se selecciona todo en cuanto el campo existe, antes de que se pinte: el cursor ya no puede moverse después.
  const queda = await p.evaluate(async (cambiar) => {
    [...document.querySelectorAll('.hoy-ahora .piedra-otros button')].find((x) => x.textContent.trim() === cambiar).click();
    let campo;
    for (let i = 0; i < 50 && !(campo = document.querySelector('#borrador')); i++) await Promise.resolve();
    if (!campo) return 'no hay campo';
    campo.focus();
    campo.select();
    await new Promise((r) => { setTimeout(r, 200); });
    document.execCommand('insertText', false, 'Texto nuevo');
    return campo.value;
  }, T('piedra.cambiar'));
  cierto(queda === 'Texto nuevo', `el campo se queda con «${queda.slice(0, 60)}…» (${queda.length} letras)`);
  await ctx.close();
});

await apartado(10, 'pisos, visitas y operaciones: se ven, cuadran entre sí y no dicen quién lleva qué', async (cierto) => {
  const { p, ctx, va } = await abre('', { tamano: [390, 844] });
  const sinFoto = () => p.evaluate(async () => {
    const xs = [...document.querySelectorAll('.foto img')];
    for (const x of xs) x.loading = 'eager';
    await Promise.all(xs.map((x) => x.decode().catch(() => {})));
    return [xs.length, xs.filter((x) => !x.naturalWidth).map((x) => x.getAttribute('src'))];
  });
  for (const x of ['hoy', 'pisos', 'visitas', 'operaciones', 'clientes', 'cliente-sergi', 'piso-olla']) {
    await va(x);
    const [n, rotas] = await sinFoto();
    cierto(n > 0, `#${x}: no hay ninguna foto`);
    cierto(!rotas.length, `#${x}: fotos rotas ${rotas.join(', ')}`);
  }
  // Se llega con el dedo: la pestaña y, dentro, las otras dos.
  await va('hoy');
  await p.locator('.menu-pastilla button', { hasText: T('menu.pisos') }).click();
  for (const x of ['visitas', 'operaciones', 'pisos']) {
    await p.locator('.tramos button', { hasText: T(`cartera.${x}`) }).click();
    await p.waitForTimeout(250);
    cierto((await p.evaluate(() => location.hash)) === `#${x}`, `el tramo ${x} no lleva a su pantalla`);
    cierto((await p.locator('.menu-pastilla [aria-current]').innerText()).trim() === T('menu.pisos'), `en #${x} no se marca su pestaña`);
  }
  // La visita de Hoy es la primera de la agenda, y al tocar un día solo salen las suyas.
  await va('hoy');
  const deHoy = await p.locator('.hoy .visita-hora').first().innerText();
  await va('visitas');
  cierto((await p.locator('.agenda .visita-hora').first().innerText()) === deHoy, 'la visita de Hoy no es la primera de la agenda');
  const todas = await p.locator('.agenda .visita-foto').count();
  await p.locator('.dias .con-visita').first().click();
  await p.waitForTimeout(200);
  const unDia = await p.locator('.agenda .visita-foto').count();
  cierto(unDia > 0 && unDia < todas, `al tocar un día salen ${unDia} de ${todas}`);
  await p.locator('.dias button:not(.con-visita)').first().click();
  cierto((await p.locator('.libre').count()) === 1, 'un día sin visitas no lo dice');
  // El camino cuenta lo mismo que enseñan los estantes, y nadie sale dos veces.
  await va('operaciones');
  const cuentas = (await p.locator('.camino b').allInnerTexts()).map(Number).reduce((a, b) => a + b, 0);
  const nombres = [...await p.locator('.operacion-pie strong').allInnerTexts(), ...await p.locator('.firma .foto-pie em').allInnerTexts()];
  cierto(cuentas === nombres.length, `el camino cuenta ${cuentas} y se ven ${nombres.length}`);
  cierto(new Set(nombres).size === nombres.length, 'una operación sale dos veces');
  await ctx.close();
  // Dirección ve cuántas y qué falta; ni quién las lleva ni la agenda de nadie.
  const d = await abre('', { papel: 'direccion', tamano: [390, 844] });
  for (const x of ['hoy', 'operaciones']) {
    await d.va(x);
    const texto = await d.p.locator('#contenido').innerText();
    if (x === 'operaciones') for (const n of ['Laura', 'Anna', 'David', 'Marc', 'Oriol', 'Sergi', 'Pere']) cierto(!texto.includes(n), `dirección #${x}: sale ${n}`);
  }
  for (const x of ['visitas', 'pisos', 'piso-olla']) { await d.va(x); cierto(await d.p.locator('.pagina.hoy').count(), `dirección abre #${x}`); }
  await d.ctx.close();
});

// La forma que dará el servidor: lo que no sabe llega vacío, y vacío no es «ninguno».
const COMO_EL_SERVIDOR = `
  const lee = (ruta) => RUTAS.find((r) => r[1] === ruta);
  const cambia = (ruta, f) => { const r = lee(ruta); const antes = r[2]; r[2] = (...x) => f(structuredClone(antes(...x))); };
  cambia('pisos', (d) => ({ pisos: d.pisos.map((p) => ({ ...p, estado: 'sin_fotos', visita: null })) }));
  cambia('agenda', (d) => { const [v, ...resto] = d.visitas; return { visitas: resto.map((x) => ({ ...x, con: null })), sin_contar: [{ ...v, fecha: new Date(Date.now() - 864e5).toISOString(), con: null }] }; });
  cambia('operaciones', (d) => (d.camino ? { camino: d.camino, sin_operacion: 4, parados: null } : { operaciones: d.operaciones.map((o) => ({ ...o, sigue: null })) }));
  cambia('cartera/:id', (d) => ({ ...d, operacion: d.operacion && { ...d.operacion, sigue: null } }));
  return { RUTAS };`;
await apartado(11, 'lo que el servidor no sabe no rompe la pantalla ni se da por hecho', async (cierto) => {
  await nav.contexts().reduce((x, c) => x.then(() => c.close()), Promise.resolve());
  const abreAsi = async (papel) => {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', locale: 'es-ES' });
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => cierto(false, `${papel}: ${e.message}`));
    await p.route('**/js/demo/cartera.js', async (r) => {
      const res = await r.fetch();
      const texto = await res.text();
      cierto(texto.includes('  return { RUTAS };'), 'no encuentro dónde cambiar la cartera');
      await r.fulfill({ response: res, body: texto.replace('  return { RUTAS };', COMO_EL_SERVIDOR) });
    });
    await p.goto(casa.url);
    await p.locator('.puerta').nth(papel === 'direccion' ? 1 : 0).click();
    await p.waitForSelector('.piedra, .vacio');
    const lee = async (hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(350); return p.locator('#contenido').innerText(); };
    return { p, ctx, lee };
  };
  const a = await abreAsi('agente');
  for (const x of ['hoy', 'pisos', 'visitas', 'operaciones', 'cliente-oriol', 'cliente-laia']) {
    const texto = await a.lee(x);
    cierto(!/sin_fotos|null|undefined/.test(texto), `#${x}: se lee un código`);
    cierto(!/·\s*(\n|$)/.test(texto), `#${x}: queda un punto suelto`);
  }
  cierto((await a.lee('pisos')).includes(T('piso.sin_fotos')), 'pisos: no dice que faltan las fotos');
  cierto((await a.lee('visitas')).includes(T('visitas.sin_contar')), 'visitas: la que nadie ha contado desaparece');
  await a.p.locator('.tramo', { has: a.p.locator('h2', { hasText: T('visitas.sin_contar') }) }).locator('.visita-foto').click();
  await a.p.waitForTimeout(300);
  cierto((await a.p.evaluate(() => location.hash)).startsWith('#habla'), 'tocar la que falta por contar no lleva a contarla');
  await a.ctx.close();
  const d = await abreAsi('direccion');
  await d.p.locator('.menu-pastilla button', { hasText: T('menu.operaciones') }).click();
  await d.p.waitForTimeout(350);
  const ventas = await d.p.locator('#contenido').innerText();
  cierto(ventas.includes('4 pisos'), 'dirección: no dice cuántos pisos están sin apuntar');
  cierto(!ventas.includes(T('operaciones.parados')), 'dirección: con lo que no sabe pinta «No pueden salir»');
  await d.ctx.close();
});

// Leer una prohibición como orden hace justo lo contrario de lo que han pedido.
const PROHIBEN = [
  'A los que pidan valoración no les mandes el dossier', 'Nunca mandes el dossier a quien pida valoración', 'A ninguno de los que pidan valoración le mandes el dossier',
  'A ningún cliente nuevo que pida valoración le mandes el dossier', 'Cuando pidan valoración, el dossier a nadie', 'Cuando alguien pida valoración, olvídate del dossier',
  'A los que pidan valoración, nada de mandarles el dossier', 'Olvidaos de mandar el dossier a los que pidan valoración', 'Se acabó lo de mandar el dossier cuando pidan valoración',
  'Suspende el envío del dossier a quien pida valoración', 'Cuando pidan valoración, cancela el envío del dossier', 'Deja de mandar el dossier a los que pidan valoración',
  'Después de cada visita no le mandes el resumen al propietario', 'Cuando alguien no conteste, no me lo recuerdes', 'No escribas a nadie los domingos', 'Que nadie escriba a un cliente después de las nueve',
  'A qui demani valoració no li enviïs el dossier', 'Mai enviïs el dossier a qui demani valoració', 'Oblida’t d’enviar el dossier quan demanin valoració', 'Deixa d’enviar el dossier a qui demani valoració', 'No em recordis els que no contesten',
  'Never send the dossier to anyone who asks for a valuation', 'Don’t send the dossier when someone asks for a valuation', 'Stop sending the dossier to people asking for a valuation', 'Forget the dossier when someone asks for a valuation',
];
/** Prohíben de otra manera. Da igual si lo entiende o pregunta: lo que no puede es leer una orden. */
const NUNCA_ORDEN = [
  'Cuando pidan valoración, mándale el folleto en lugar del dossier', 'Cuando pidan valoración, quita el dossier', 'Cuando pidan valoración, ningún dossier: mándale la ficha', 'Cuando pidan valoración, sin dossier', 'Cuando pidan valoración, pasa del dossier',
  'Se terminó lo de mandar el dossier cuando pidan valoración', 'Páralo ya, eso de mandar el dossier a los que piden valoración', 'Prohibido mandar el dossier a los que pidan valoración', 'No hace falta que mandes el dossier a los que pidan valoración',
  'Quan demanin valoració, sense dossier', 'When they ask for a valuation, no dossier', 'When someone asks for a valuation, call them instead of sending the dossier',
];
const MANDAN = [
  'Cuando pidan valoración, no dejes de mandarles el dossier', 'Que no se te olvide mandar el dossier a los que pidan valoración', 'Cuando acabe una visita, mándale el resumen al propietario', 'Si un comprador lleva una semana sin contestar, avísame', 'A los que pidan valoración, el dossier',
  'Cuando alguien pida una valoración, prepárale el dossier.', 'Si alguien no me contesta en tres días, recuérdamelo', 'Si un cliente no escribe en una semana, recuérdamelo', 'Si nadie contesta en tres días, avísame', 'Si alguien deja de contestar, recuérdamelo',
  'Si un cliente cancela una visita, avísame', 'Cuando mandes el dossier y no contesten, recuérdamelo', 'Cuando pidan valoración y no les haya mandado el dossier, mándaselo', 'Si alguien quiere volver a ver un piso, proponle dos horarios',
  'Quan algú demani una valoració, prepara-li el dossier', 'Si algú no em contesta en tres dies, recorda-m’ho', 'If someone doesn’t reply in three days, remind me', 'If they don’t send a reply after the visit, remind me',
];
await apartado(12, 'lo que se prohíbe no se lee al revés, ni lo que se manda se toma por prohibido', async (cierto) => {
  const { intencion, interpreta } = await import('../js/demo/entiende.js');
  for (const f of PROHIBEN) cierto(intencion(f) === 'orden' && interpreta(f)?.prohibe === true, `no se lee como prohibición: «${f}»`);
  for (const f of MANDAN) cierto(intencion(f) === 'orden' && !!interpreta(f) && !interpreta(f).prohibe, `no se lee como orden: «${f}»`);
  for (const f of NUNCA_ORDEN) cierto(!interpreta(f) || interpreta(f).prohibe, `se lee como orden: «${f}»`);
  const { leeDia } = await import('../js/demo/recados.js');
  for (const f of ['llamar a Marta, el jueves no puede', 'el jueves los García no pueden, buscar otro día', 'cualquier día menos el jueves', 'trucar a la Marta, dijous no pot']) cierto(!leeDia(f).dia, `apunta el día que dicen que no: «${f}»`);
  cierto(!!leeDia('llamar a Marta el jueves').dia, 'un día claro se pregunta');
  const { p, ctx, va } = await abre('');
  await va('habla');
  await p.fill('#habla', PROHIBEN[0]);
  await p.press('#habla', 'Enter');
  await p.waitForSelector('.fase-dicho');
  const leido = await p.locator('#contenido, main').first().innerText();
  cierto(leido.includes(T('habla.limite')) && !/deja escrito/i.test(leido), 'en la pantalla no dice que es un límite');
  if (process.env.VETA_FOTOS) await p.screenshot({ path: `${process.env.VETA_FOTOS}/limite.png` });
  await ctx.close();
});

await apartado(13, 'antes de guardar una orden pregunta entero lo que hará, con su plazo, y las dos respuestas pesan igual', async (cierto) => {
  const { interpreta } = await import('../js/demo/entiende.js');
  for (const f of MANDAN) {
    const [es, ca, en] = Object.values(interpreta(f)?.pregunta?.__l || {});
    cierto(/^¿Quieres que, .+\?$/.test(es) && /^Vols que, .+\?$/.test(ca) && /, do you want me to .+\?$/.test(en), `sin pregunta en los tres idiomas: «${f}»`);
  }
  // El plazo que dice es el que lee: ni se calla ni se inventa.
  for (const [f, es] of [
    ['A los que pidan valoración, mándales el dossier al día siguiente', '¿Quieres que, cuando alguien pida una valoración, te deje escrito el mensaje con el dossier al día siguiente?'],
    ['Si alguien no me contesta en tres días, recuérdamelo', '¿Quieres que, cuando alguien lleve 3 días sin contestar, te lo ponga en Hoy con un mensaje escrito?'],
    ['Quan passin set dies sense resposta, avisa’m', '¿Quieres que, cuando alguien lleve 7 días sin contestar, te lo ponga en Hoy con un mensaje escrito?'],
    ['Quan algú demani una valoració, envia-li un missatge al cap de dues hores', '¿Quieres que, cuando alguien pida una valoración, te deje escrito el mensaje a las 2 horas?'],
    ['Si alguien quiere volver a ver un piso, proponle dos horas', '¿Quieres que, cuando alguien quiera volver a ver un piso, te prepare dos horarios para proponer?'],
    ['A los dos días de una visita, escríbele', '¿Quieres que, después de cada visita, te deje escrito el mensaje a los 2 días?'],
  ]) cierto(interpreta(f)?.pregunta?.__l.es === es, `«${f}» pregunta «${interpreta(f)?.pregunta?.__l.es}»`);
  for (const f of PROHIBEN) cierto(!interpreta(f)?.pregunta, `pregunta un límite: «${f}»`);
  const { p, ctx, va } = await abre('');
  const reglas = async () => { await va('veta'); return p.locator('.regla-fila').count(); };
  const antes = await reglas();
  const dicta = async () => { await va('habla'); await p.fill('#habla', MANDAN[1]); await p.press('#habla', 'Enter'); await p.waitForSelector('.fase-dicho .habla-pregunta'); };
  await dicta();
  const clases = await p.locator('.habla-acciones .boton').evaluateAll((xs) => xs.map((x) => x.className));
  cierto(clases.length === 2 && clases[0] === clases[1], `un botón pesa más que el otro (${clases})`);
  await p.locator('.habla-acciones .boton').first().click();
  await p.waitForSelector('.fase-espera');
  cierto(await p.inputValue('#habla') === MANDAN[1] && (await p.locator('.habla').innerText()).includes(T('habla.pregunta.no')), 'tras el no se pierde la frase o no se explica');
  cierto(await reglas() === antes, 'decir que no crea una orden');
  await dicta();
  await p.locator('.habla-acciones .boton').last().click();
  await p.waitForSelector('.fase-casos');
  cierto(await reglas() === antes + 1, 'decir que sí no la guarda');
  // Una orden parada frena el mensaje que había escrito, y solo ese.
  await va('regla-informe');
  await p.locator('.regla-para .boton').click();
  const seguro = p.locator('.hoja .boton');
  if (await seguro.count()) await seguro.first().click();
  await va('cliente-pere');
  cierto((await p.locator('.piedra').innerText()).includes(T('piedra.parada')) && !(await p.getByRole('button', { name: T('piedra.abrir') }).count()), 'el mensaje de una orden parada todavía se puede enviar');
  await va('cliente-marta');
  cierto(!!(await p.getByRole('button', { name: T('piedra.abrir') }).count()), 'frena un mensaje que no es de esa orden');
  await ctx.close();
});

// ── Meter pisos, visitas y operaciones ──────────────────────────────────────────────────────
const FOTO = (x) => fileURLToPath(new URL(`../assets/pisos/${x}.webp`, import.meta.url));
const hash = (p) => p.evaluate(() => location.hash);
const pideA = (p, ruta) => p.evaluate(async (r) => (await import(`${location.origin}/js/nucleo/datos.js`)).pide('GET', r), ruta);
/** Lo que se toca mide 44 px, lo que se lee 13, y nada se sale ni con la letra al doble. */
const seToca = async (p, cierto, donde) => {
  for (const letra of ['', '200%']) {
    await p.evaluate((x) => { document.documentElement.style.fontSize = x; }, letra);
    await p.waitForTimeout(120);
    const malas = await p.evaluate(() => {
      const r = [];
      if (document.documentElement.scrollWidth > innerWidth) r.push(`desborda ${document.documentElement.scrollWidth - innerWidth} px`);
      for (const e of document.querySelectorAll('main *, .hoja *')) {
        if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('.solo-lector, svg, [hidden]')) continue;
        const c = e.getBoundingClientRect();
        const quien = `«${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30)}»`;
        if (e.matches('button, input') && (c.width < 43.9 || c.height < 43.9)) r.push(`${quien} mide ${Math.round(c.width)}×${Math.round(c.height)}`);
        if ([...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.95) r.push(`${quien} va a ${getComputedStyle(e).fontSize}`);
        if (e.matches('h1, h2, button, strong, em, b, p') && !e.closest('.tira, .tramos, .galeria') && (c.right > innerWidth + 1 || c.left < -1)) r.push(`${quien} se sale`);
        if (e.matches('h1, h2, button, strong, p') && !e.matches('.redondo') && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 2) r.push(`${quien} no cabe`);
      }
      return r;
    });
    for (const m of malas) cierto(false, `${donde}${letra && ' al doble'}: ${m}`);
  }
  await p.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await p.waitForTimeout(80);
};

await apartado(14, 'un piso se mete con su foto, la dirección y dos toques; lo que no se toca no consta', async (cierto) => {
  const { p, ctx, va } = await abre('', { tamano: [390, 844] });
  await va('pisos');
  const antes = await p.locator('.mosaico .piso').count();
  await p.locator('.cabecera').getByRole('button', { name: T('pisos.anade') }).click();
  await p.waitForSelector('.alta');
  cierto(await p.locator('.alta-camara').isVisible(), 'no empieza por la foto');
  cierto(await p.locator('.alta input[type=text]').count() === 1, 'pide escribir más de una cosa antes de saber qué es');
  await p.setInputFiles('.de-galeria', [FOTO('gracia'), FOTO('sants')]);
  await p.waitForSelector('.alta-tira .foto');
  await p.locator('.piedra-accion .boton').click();
  cierto(await p.evaluate(() => document.activeElement.id) === 'alta-calle', 'sin dirección, el botón no lleva a ponerla');
  await p.fill('#alta-calle', 'Carrer Fictici 7');
  await p.getByRole('radio', { name: T('tipo.atico') }).click();
  await p.getByRole('button', { name: T('alta.mas') }).click();
  await p.getByRole('button', { name: T('piso.terraza') }).click();
  await p.getByRole('button', { name: T('piso.ascensor') }).click();
  await p.getByRole('button', { name: T('piso.ascensor') }).click();
  await seToca(p, cierto, 'piso nuevo');
  await p.locator('.piedra-accion .boton-principal').click();
  await p.waitForSelector('.piso-pagina');
  const id = (await hash(p)).slice(6);
  await p.waitForFunction(async (x) => (await (await import(`${location.origin}/js/nucleo/datos.js`)).pide('GET', `pisos/${x}`)).fotos.length === 2, id);
  const hecho = await pideA(p, `pisos/${id}`);
  cierto(hecho.nombre === 'Carrer Fictici 7' && hecho.tipo === 'ático' && hecho.rasgos.hab === 1 && hecho.rasgos.terraza === true, `no guarda lo que se ha tocado: ${JSON.stringify(hecho.rasgos)}`);
  cierto(hecho.rasgos.ascensor == null && hecho.rasgos.luz == null && hecho.rasgos.metros == null, 'lo que nadie ha dicho se guarda como un no');
  await va('pisos');
  cierto(await p.locator('.mosaico .piso').count() === antes + 1, 'el piso nuevo no sale en Pisos');
  // Deshacer lo devuelve a la pantalla con todo puesto.
  await va('alta');
  await p.fill('#alta-calle', 'Carrer Fictici 9');
  await p.getByRole('radio', { name: T('tipo.local'), exact: true }).click();
  cierto(!(await p.getByRole('button', { name: T('piso.terraza') }).count()), 'a un local le pregunta por la terraza');
  await p.locator('.piedra-accion .boton-principal').click();
  await p.waitForSelector('.piso-pagina');
  await p.locator('.aviso button').click();
  await p.waitForSelector('.alta');
  cierto(await p.inputValue('#alta-calle') === 'Carrer Fictici 9', 'al deshacer se pierde lo que había puesto');
  await va('pisos');
  cierto(await p.locator('.mosaico .piso').count() === antes + 1, 'deshacer no quita el piso');
  // Una foto de móvil llega tumbada y enorme: sale derecha, pequeña y sin decir dónde se hizo.
  const foto = await p.evaluate(async () => {
    const lienzo = Object.assign(document.createElement('canvas'), { width: 3000, height: 1500 });
    const c = lienzo.getContext('2d');
    c.fillStyle = '#c00'; c.fillRect(0, 0, 1500, 1500); c.fillStyle = '#00c'; c.fillRect(1500, 0, 1500, 1500);
    const jpg = new Uint8Array(await (await new Promise((r) => lienzo.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());
    const exif = [0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
    const { prepara } = await import(`${location.origin}/js/nucleo/fotos.js`);
    const lista = await prepara(new File([jpg.slice(0, 2), new Uint8Array(exif), jpg.slice(2)], 'movil.jpg', { type: 'image/jpeg' }));
    const img = await createImageBitmap(lista);
    const mira = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d');
    mira.drawImage(img, 0, 0);
    return { ancho: img.width, alto: img.height, arriba: [...mira.getImageData(img.width / 2, 40, 1, 1).data], tipo: lista.type, peso: lista.size, exif: new TextDecoder('latin1').decode(await lista.arrayBuffer()).includes('Exif') };
  });
  cierto(foto.alto > foto.ancho && foto.arriba[0] > 150 && foto.arriba[2] < 80, `la foto sale tumbada (${foto.ancho}×${foto.alto}, ${foto.arriba})`);
  cierto(Math.max(foto.ancho, foto.alto) <= 2048 && foto.peso <= 3 * 1024 * 1024 && /webp|jpeg/.test(foto.tipo) && !foto.exif, `la foto no va lista para subir: ${JSON.stringify(foto)}`);
  await ctx.close();
  const d = await abre('', { papel: 'direccion', tamano: [390, 844] });
  for (const x of ['alta', 'alta-sants']) { await d.va(x); cierto(!(await d.p.locator('.alta').count()), `dirección abre #${x}`); }
  await d.va('operaciones');
  cierto(!(await d.p.locator('.cabecera-mas').count()), 'dirección tiene el «+»');
  await d.ctx.close();
});

await apartado(15, 'la ficha del piso: las fotos se pasan, se añaden, se quitan y se deshace; se edita y se retira', async (cierto) => {
  const { p, ctx, va } = await abre('', { tamano: [390, 844] });
  const cuantas = () => p.locator('.galeria > .foto').count();
  await va('piso-sants');
  const antes = await cuantas();
  cierto(antes > 1, 'no hay más de una foto que pasar');
  await p.locator('.galeria').evaluate((e) => e.scrollTo(e.clientWidth, 0));
  await p.waitForTimeout(200);
  cierto((await p.locator('.galeria-cuenta').innerText()).startsWith('2'), 'al pasar la foto no cambia la cuenta');
  const segunda = await p.locator('.galeria img').nth(1).getAttribute('src');
  const estan = () => p.locator('.galeria img').evaluateAll((xs) => xs.map((x) => x.getAttribute('src')));
  await p.getByRole('button', { name: T('foto.quitar') }).click();
  await p.waitForTimeout(150);
  cierto(!(await estan()).includes(segunda) && await cuantas() === antes - 1, 'no quita la foto que se está mirando');
  await p.locator('.aviso button').click();
  await p.waitForTimeout(150);
  cierto((await estan()).includes(segunda), 'deshacer no devuelve la foto');
  await p.setInputFiles('.de-camara', FOTO('local'));
  await p.waitForFunction((n) => document.querySelectorAll('.galeria > .foto').length === n, antes + 1);
  await seToca(p, cierto, 'ficha del piso');
  // Sin fotos, lo primero es hacer una.
  await va('piso-albert');
  await p.locator('.portada .alta-camara').click();
  cierto(await p.locator('.hoja .opciones button').count() === 2, 'no ofrece hacerla o elegirla');
  await p.keyboard.press('Escape');
  await p.setInputFiles('.de-galeria', FOTO('local'));
  await p.waitForSelector('.galeria > .foto');
  // Editar trae lo que hay y solo cambia lo que se toca.
  const previo = await pideA(p, 'pisos/sants');
  await va('piso-sants');
  await p.locator('.ficha-gestos').getByRole('button', { name: T('alta.editar') }).click();
  await p.waitForSelector('.alta');
  cierto(await p.inputValue('#alta-metros') === String(previo.rasgos.metros), 'editar no trae los metros');
  await p.getByRole('button', { name: T('piso.luz') }).click();
  await p.locator('.piedra-accion .boton').click();
  await p.waitForSelector('.piso-pagina');
  const luego = await pideA(p, 'pisos/sants');
  cierto(luego.rasgos.luz === true && luego.rasgos.metros === previo.rasgos.metros && luego.nombre === previo.nombre, 'editar cambia más de lo que se ha tocado');
  await p.locator('.aviso button').click();
  await p.waitForTimeout(150);
  cierto((await pideA(p, 'pisos/sants')).rasgos.luz == null, 'deshacer no quita el cambio');
  // Cero habitaciones es un estudio, y no es lo mismo que no saberlo.
  await va('alta-sants');
  const menos = p.getByRole('button', { name: T('alta.menos') }), pone = () => p.locator('.pon-numero b').innerText();
  for (let i = 0; i < previo.rasgos.hab; i++) await menos.click();
  cierto((await pone()).startsWith('0') && await p.locator('.alta-linea', { hasText: T('piso.estudio') }).count() === 1, 'a cero habitaciones no lo llama estudio');
  await p.locator('.piedra-accion .boton').click();
  await p.waitForSelector('.piso-pagina');
  cierto((await pideA(p, 'pisos/sants')).rasgos.hab === 0 && (await p.locator('.rasgos').innerText()).includes(T('piso.estudio')), 'un estudio no se guarda o no se dice');
  await va('alta-sants');
  await menos.click();
  cierto((await pone()).startsWith('–') && await menos.isDisabled(), 'por debajo de cero no queda sin apuntar');
  await va('piso-sants');
  // Con una operación abierta no se retira; sin ella, sí, y se puede deshacer.
  await va('alta-sants');
  await p.locator('.alta-aparte').click();
  cierto((await p.locator('.aviso').innerText()).includes(T('error.retirar.operacion_abierta')) && await p.locator('.alta').count() === 1, 'retira un piso con una operación abierta');
  await va('alta');
  await p.fill('#alta-calle', 'Carrer Fictici 3');
  await p.getByRole('radio', { name: T('tipo.casa') }).click();
  await p.locator('.piedra-accion .boton-principal').click();
  await p.waitForSelector('.piso-pagina');
  const id = (await hash(p)).slice(6);
  await va(`alta-${id}`);
  await p.locator('.alta-aparte').click();
  await p.waitForSelector('.mosaico');
  cierto(!(await p.locator('.mosaico').innerText()).includes('Fictici 3'), 'el piso retirado sigue en Pisos');
  await p.locator('.aviso button').click();
  await p.waitForTimeout(150);
  cierto((await p.locator('.mosaico').innerText()).includes('Fictici 3'), 'deshacer no devuelve el piso');
  await ctx.close();
});

await apartado(16, 'una visita se apunta con una cara, una foto, un día y una hora; se cambia, se anula y se deshace', async (cierto) => {
  const { p, ctx, va } = await abre('', { tamano: [390, 844] });
  const visitas = async () => (await pideA(p, 'agenda')).visitas;
  const antes = await visitas();
  const boton = p.locator('.piedra-accion .boton');
  await va('visitas');
  await p.locator('.cabecera').getByRole('button', { name: T('visitas.anade') }).click();
  await p.waitForSelector('.apunta .cara');
  await seToca(p, cierto, 'visita, quién');
  await p.locator('.cara', { hasText: 'Pere' }).click();
  cierto(!(await p.locator('.elige-pisos').innerText()).includes('Olla'), 'a quien lo vende le ofrece ver su propio piso');
  await seToca(p, cierto, 'visita, qué piso');
  await p.locator('.elige-pisos .piso', { hasText: 'Sants' }).click();
  await p.locator('.dias button').nth(3).click();
  // Un día sin hora no se guarda.
  cierto((await boton.innerText()).trim() === T('apunta.falta_hora'), 'con el día y sin la hora no dice que falta');
  await boton.click();
  cierto((await visitas()).length === antes.length, 'guarda un día sin hora');
  await p.locator('.horas button', { hasText: /^11$/ }).click();
  await p.locator('.cuartos button', { hasText: '11:15' }).click();
  await seToca(p, cierto, 'visita, cuándo');
  await boton.click();
  await p.waitForSelector('.agenda');
  const nueva = (await visitas()).find((v) => !antes.some((x) => x.id === v.id));
  const reloj = nueva && new Date(nueva.fecha).toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' });
  const dia = await p.evaluate(async () => (await import(`${location.origin}/js/nucleo/texto.js`)).claveEn(3));
  cierto(reloj === `${dia} 11:15:00` && nueva.cliente === 'pere' && nueva.piso.id === 'sants', `apunta otra cosa: ${reloj}`);
  // Desde el cliente ya viene puesto, y no saber el día vale.
  await va('cliente-nuria');
  await p.locator('.ficha-gestos').getByRole('button', { name: T('apunta.corto') }).click();
  await p.waitForSelector('.apunta .elige-pisos');
  cierto((await p.locator('.hueco').first().innerText()).includes('Núria'), 'desde el cliente vuelve a preguntar quién');
  await p.locator('.elige-pisos .piso').first().click();
  await p.locator('.sin-saber').click();
  await boton.click();
  await p.waitForSelector('.ficha .visita-foto');
  cierto((await p.locator('.ficha .visita-foto').innerText()).includes(T('visitas.sin_dia')), 'sin día no se ve en su ficha');
  // Y desde el piso.
  await va('piso-poblenou');
  await p.locator('.ficha-gestos').getByRole('button', { name: T('apunta.corto') }).click();
  await p.waitForSelector('.apunta .cara');
  cierto((await p.locator('.hueco').nth(1).innerText()).includes('Poblenou'), 'desde el piso vuelve a preguntar cuál');
  // Cambiarla y anularla, desde ella misma.
  await va('visitas');
  await p.locator('.agenda .visita-foto', { hasText: 'Pere' }).click();
  await p.locator('.hoja .boton-principal').click();
  await seToca(p, cierto, 'cambiar la visita');
  await p.locator('.hoja .dias button').nth(5).click();
  await p.locator('.hoja .boton-principal').click();
  await p.waitForSelector('.hoja', { state: 'detached' });
  const esa = async () => (await visitas()).find((v) => v.id === nueva.id);
  cierto((await esa()).fecha !== nueva.fecha, 'no cambia el día');
  await p.locator('.aviso button').click();
  await p.waitForTimeout(150);
  cierto((await esa()).fecha === nueva.fecha, 'deshacer no devuelve el día');
  await p.locator('.agenda .visita-foto', { hasText: 'Pere' }).click();
  await p.locator('.hoja .alta-aparte').click();
  await p.waitForTimeout(150);
  cierto(!(await p.locator('.agenda .visita-foto', { hasText: 'Pere' }).count()), 'la anulada sigue ahí');
  await p.locator('.aviso button').click();
  await p.waitForTimeout(150);
  cierto(await p.locator('.agenda .visita-foto', { hasText: 'Pere' }).count() === 1, 'deshacer no la devuelve');
  await ctx.close();
  const d = await abre('', { papel: 'direccion', tamano: [390, 844] });
  await d.va('apunta'); cierto(!(await d.p.locator('.apunta').count()), 'dirección apunta visitas');
  await d.va('cliente-toni'); cierto(!(await d.p.locator('.ficha-gestos').getByRole('button', { name: T('apunta.corto') }).count()), 'dirección tiene «Visita» en un cliente');
  await d.ctx.close();
});

await apartado(17, 'de quién es y a quién le interesa: se propone con su frase, un toque une y se deshace', async (cierto) => {
  const { p, ctx, va } = await abre('', { tamano: [390, 844] });
  const piso = (id) => pideA(p, `pisos/${id}`);
  await va('piso-verdi');
  cierto(!(await piso('verdi')).interesa.length, 'une a alguien sin que nadie lo toque');
  const propuesta = p.locator('.une-propuesta');
  cierto(await propuesta.count() === 1 && (await propuesta.innerText()).includes('calle Verdi'), 'no propone a quien habla de esa calle, con su frase');
  await seToca(p, cierto, 'la gente del piso');
  await propuesta.click();
  await p.waitForSelector('.une-propuesta', { state: 'detached' });
  const [una] = (await piso('verdi')).interesa;
  cierto(una?.cliente === 'nuria' && una.cita.texto.includes('Verdi'), 'al tocarla no queda unida con su frase');
  await p.locator('.aviso button').click();
  await p.waitForSelector('.une-propuesta');
  cierto(!(await piso('verdi')).interesa.length, 'deshacer no la separa');
  // Sin dueño, primero se pregunta de quién es; quien habla de otra calle del barrio no sale.
  await va('alta');
  await p.fill('#alta-calle', 'Carrer Escorial 40');
  await p.getByRole('radio', { name: T('tipo.piso'), exact: true }).click();
  await p.locator('.piedra-accion .boton-principal').click();
  await p.waitForSelector('.une-propuesta');
  const id = (await hash(p)).slice(6);
  cierto((await p.locator('.une').first().innerText()).includes(T('une.de_quien')) && await p.locator('.une').first().locator('.une-propuesta').count() === 1, 'sin dueño no pregunta primero de quién es');
  await propuesta.click();
  await p.waitForSelector('.une-ya');
  cierto((await piso(id)).de?.cliente === 'ramon', 'no queda como dueño');
  // A quien no sale propuesto se le une con una frase suya.
  await p.locator('.une').last().locator('.une-otra').click();
  await p.locator('.hoja .cara', { hasText: 'Laia' }).click();
  await p.waitForSelector('.une-frase');
  const frase = (await p.locator('.une-frase .cita-texto').first().innerText()).trim();
  await seToca(p, cierto, 'elegir su frase');
  await p.locator('.une-frase').first().click();
  await p.waitForSelector('.une-ya + .une-ya, .une:last-child .une-ya');
  cierto((await piso(id)).interesa[0]?.cita.texto === frase, 'une sin la frase que se ha tocado');
  await p.locator('.une').last().locator('.une-separa').click();
  await p.waitForTimeout(150);
  cierto(!(await piso(id)).interesa.length, 'no se puede separar después');
  await ctx.close();
});

await apartado(18, 'mover una operación: se toca el paso, se dice el día y qué falta, y se deshace; empezar una', async (cierto) => {
  const { p, ctx, va } = await abre('', { tamano: [390, 844] });
  const de = async (quien) => (await pideA(p, 'operaciones')).operaciones.find((o) => o.cliente === quien);
  await va('operaciones');
  await p.locator('.operacion').first().click();
  await p.waitForSelector('.hoja .camino-toca-paso .sigue');
  await seToca(p, cierto, 'una operación');
  const antes = (await pideA(p, 'operaciones')).operaciones;
  await p.locator('.hoja .camino-toca-paso .sigue').click();
  await p.waitForSelector('.mueve');
  cierto(JSON.stringify((await pideA(p, 'operaciones')).operaciones) === JSON.stringify(antes), 'se mueve sin confirmar el día');
  const dias = p.locator('.mueve .dias button');
  cierto(await dias.count() === 14 && (await dias.last().getAttribute('aria-pressed')) === 'true', 'no viene puesto hoy, o deja elegir un día que aún no ha llegado');
  await seToca(p, cierto, 'mover una operación');
  await p.locator('.mueve-falta button').nth(1).click();
  await p.locator('.mueve .boton-principal').click();
  await p.waitForTimeout(200);
  const movida = (await pideA(p, 'operaciones')).operaciones.find((o) => { const a = antes.find((x) => x.id === o.id); return a.paso !== o.paso; });
  cierto(movida && movida.paso === antes.find((x) => x.id === movida.id).paso + 1 && movida.sigue === T('falta_para.nota'), 'no pasa al paso siguiente con lo que falta');
  await p.locator('.aviso button').click();
  await p.waitForTimeout(200);
  cierto(JSON.stringify((await pideA(p, 'operaciones')).operaciones) === JSON.stringify(antes), 'deshacer no la deja como estaba');
  // Desde la ficha del piso y la del cliente, el mismo camino. Atrás también se puede.
  for (const x of ['piso-verdi', 'cliente-oriol']) { await va(x); cierto(await p.locator('.camino-toca-paso button').count() === 5, `en ${x} el camino no se toca`); }
  await p.locator('.camino-toca-paso button').nth(3).click();
  await p.locator('.mueve .boton-principal').click();
  await p.waitForFunction(() => document.querySelector('.camino-toca-paso button:nth-child(4)').getAttribute('aria-current') === 'step');
  cierto((await de('oriol')).paso === 4, 'no deja volver un paso atrás');
  // Empezar una: si el piso es suyo, ya se sabe que vende.
  await va('operaciones');
  await p.locator('.cabecera button.anade, .cabecera [aria-label="' + T('operaciones.anade') + '"]').first().click();
  await p.locator('.cara', { hasText: 'Ramon' }).click();
  await p.locator('.elige-pisos .piso', { hasText: 'Torrent' }).click();
  // Ramon aún no está en ese piso: antes de empezar dice dónde lo ha dicho, sin salir de aquí.
  await p.locator('.une-frase').first().waitFor();
  await seToca(p, cierto, 'elegir su frase');
  cierto((await p.locator('.apunta-pregunta').innerText()) === T('une.cual').replace('{quien}', 'Ramon') && (await p.locator('.piedra-accion').innerText()).trim() === T('empieza.falta_frase'), 'a quien no está en el piso no se le pide su frase');
  await p.locator('.piedra-accion .boton').click();
  cierto(!await de('ramon') && await p.locator('.une-frase').count() > 0, 'empieza una operación sin su frase');
  await p.locator('.une-frase').first().click();
  cierto(await p.locator('.une-frase[aria-pressed=true]').count() === 1, 'no se ve qué frase se ha elegido');
  // Si cambia lo que hace, la frase de antes ya no dice eso: se vuelve a pedir.
  await p.locator('.hueco').nth(2).click();
  await p.locator('.empieza-tipo [role=radio]').first().waitFor();
  await seToca(p, cierto, 'empezar una operación');
  await p.locator('.empieza-tipo [role=radio]').nth(0).click();
  await p.locator('.une-frase').first().waitFor();
  cierto(await p.locator('.une-frase[aria-pressed=true]').count() === 0, 'la frase de que compra vale para decir que vende');
  await p.locator('.hueco').nth(2).click();
  await p.locator('.empieza-tipo [role=radio]').nth(1).click();
  await p.locator('.une-frase').first().click();
  await p.locator('.piedra-accion .boton-principal').click();
  await p.waitForFunction(() => location.hash === '#operaciones');
  cierto((await de('ramon'))?.tipo === 'compra' && (await de('ramon')).paso === 1, 'la operación nueva no queda, o no empieza por el principio');
  cierto((await pideA(p, 'pisos/olla')).interesa.some((y) => y.cliente === 'ramon'), 'empezar la operación no le pone en el piso');
  await ctx.close();
  const d = await abre('', { papel: 'direccion', tamano: [390, 844] });
  await d.va('operaciones');
  cierto(!await d.p.locator('.camino-toca-paso, [aria-label="' + T('operaciones.anade') + '"]').count(), 'dirección puede mover operaciones');
  await d.ctx.close();
});

await apartado(20, 'cerrar una operación: firmada solo desde la firma; si no sigue, sale de la lista; se deshace. La visita hecha se propone', async (cierto) => {
  const { p, ctx, va } = await abre('', { tamano: [390, 844] });
  const lista = async () => (await pideA(p, 'operaciones')).operaciones;
  const abreLa = async (quien) => { await va('operaciones'); await p.locator('.operacion', { hasText: quien }).first().click(); await p.waitForSelector('.hoja .camino-toca-paso'); };
  const boton = (k) => p.locator('.hoja').getByRole('button', { name: T(k), exact: true });
  const antes = await lista(), elena = antes.find((o) => o.cliente === 'elena'), oriol = antes.find((o) => o.cliente === 'oriol');
  cierto(oriol.paso === 5 && elena.paso === 2, 'los ejemplos ya no son los de esta prueba');
  await abreLa('Elena');
  cierto(await boton('cierra.firmada').count() === 0 && await p.locator('.operacion-propone').count() === 0, 'ofrece firmar antes de la firma, o propone visitas a quien ya va por ahí');
  await boton('cierra.caida').click();
  await p.waitForSelector('.mueve');
  await seToca(p, cierto, 'cerrar una operación');
  cierto((await lista()).length === antes.length, 'se cierra sin confirmar el día');
  await boton('cierra.si.caida').click();
  await p.waitForTimeout(200);
  cierto(!(await lista()).some((o) => o.cliente === 'elena') && !await p.locator('.operacion', { hasText: 'Elena' }).count(), 'cerrada, sigue saliendo');
  await p.locator('.aviso button').click();
  await p.waitForTimeout(200);
  cierto(JSON.stringify(await lista()) === JSON.stringify(antes) && await p.locator('.operacion', { hasText: 'Elena' }).count() > 0, 'deshacer no la devuelve');
  // Desde la ficha: tocar el paso donde está abre la operación, y ahí se firma. El piso y la persona se quedan.
  await va('cliente-oriol');
  await p.locator('.camino-toca-paso .ahora').click();
  await boton('cierra.firmada').click();
  await boton('cierra.si.firmada').click();
  await p.waitForFunction(() => !document.querySelector('.camino-toca-paso'));
  cierto(!(await lista()).some((o) => o.id === oriol.id) && (await p.locator('.aviso').innerText()).includes(T('cierra.hecho.firmada')), 'firmada, sigue abierta o no lo dice');
  cierto((await pideA(p, 'pisos')).pisos.some((x) => x.id === oriol.piso.id), 'al firmar desaparece el piso');
  // Con una visita contada y en el primer paso, se propone pasar; mover sigue siendo cosa suya.
  const nueva = await p.evaluate(async () => { const { pide } = await import('/js/nucleo/datos.js'); return pide('POST', 'operaciones', { cliente: 'elena', piso: (await pide('GET', 'pisos')).pisos.find((x) => x.interesa.some((y) => y.cliente === 'elena') && x.nombre.includes('Gervasi')).id, tipo: 'compra' }).catch((e) => e.motivo); });
  if (nueva === 'ya_abierta') await p.evaluate(async (o) => { const { pide } = await import('/js/nucleo/datos.js'); return pide('POST', `operaciones/${o.id}/paso`, { de: o.paso, a: 1, dia: new Date().toISOString().slice(0, 10), version: o.version, sigue: null }); }, elena);
  await va('hoy');
  await abreLa('Elena');
  await p.waitForSelector('.operacion-propone');
  await seToca(p, cierto, 'proponer visitas');
  cierto((await lista()).find((o) => o.cliente === 'elena').paso === 1, 'se ha movido sola');
  await p.locator('.operacion-propone').click();
  await p.locator('.mueve .boton-principal').click();
  await p.waitForTimeout(200);
  cierto((await lista()).find((o) => o.cliente === 'elena').paso === 2, 'decir que sí no la pasa a Visitas');
  await ctx.close();
});

await apartado(19, 'traer un fichero: enseña qué entra, qué cambia y qué está mal antes de guardar', async (cierto) => {
  const { p, ctx, va } = await abre('', { tamano: [390, 844] });
  const cuantos = async () => (await pideA(p, 'pisos')).pisos.length;
  const mete = async (texto, name = 'pisos.csv') => { await p.setInputFiles('.de-fichero', { name, mimeType: 'text/csv', buffer: Buffer.from(texto) }); await p.waitForTimeout(250); };
  const cifras = async () => (await p.locator('.trae-cifras b').allInnerTexts()).join(' ');
  await va('alta');
  await p.locator('.alta-aparte').click();
  await p.waitForSelector('.trae-caja');
  await seToca(p, cierto, 'elegir fichero');
  const antes = await cuantos();
  await mete('Dirección;Tipo;Ref;Habitaciones;Terraza\nCarrer Fals 1;Piso;R1;3;sí\n;Piso;R2;tres;quizá\nCarrer Fals 3;Piso;R1;2;\n');
  cierto(await cifras() === '1 0 2', `cuenta mal lo que entra: ${await cifras()}`);
  const lineas = await p.locator('.trae-lineas li').allInnerTexts();
  cierto(lineas.length === 2 && lineas[0].includes('3') && lineas[0].includes(T('fichero.col.direccion')) && lineas[1].includes(T('fichero.mal.ref_repetida')), 'no dice qué líneas están mal y por qué');
  cierto(await p.locator('.piedra-accion button').count() === 1 && (await p.locator('.piedra-accion').innerText()).trim() === T('fichero.otra_vez'), 'con líneas mal deja guardar');
  await seToca(p, cierto, 'las líneas mal');
  await mete('PK34', 'pisos.xlsx');
  cierto((await p.locator('.trae-mal').innerText()) === T('fichero.mal.es_excel'), 'un Excel no se explica');
  await mete('Dirección;Tipo;Ref;Metros\nCarrer Fals 1;Piso;R1;80\nCarrer Fals 2;Casa;R2;120\n');
  cierto(await cifras() === '2 0' && await cuantos() === antes, 'guarda antes de que ella lo acepte');
  await p.locator('.piedra-accion .boton-principal').click();
  await p.waitForFunction(() => location.hash === '#pisos');
  cierto(await cuantos() === antes + 2, 'al aceptarlo no entran');
  await va('fichero');
  await mete('Dirección;Tipo;Ref;Metros\nCarrer Fals 1;Piso;R1;95\nCarrer Fals 4;Piso;R4;70\n');
  cierto(await p.locator('.trae-aviso').count() === 0, 'avisa de algo sin que haya de qué');
  cierto(await cifras() === '1 1', 'el que ya estaba no se cuenta como cambio');
  await p.locator('.piedra-accion .boton-principal').click();
  await p.waitForFunction(() => location.hash === '#pisos');
  const suyo = (await pideA(p, 'pisos')).pisos.find((x) => x.nombre === 'Carrer Fals 1');
  cierto(suyo?.rasgos.metros === 95 && await cuantos() === antes + 3, 'no cambia el que ya estaba');
  // «Casa» en el fichero es el mismo botón que «casa» en la app: no sale otro.
  await va(`alta-${(await pideA(p, 'pisos')).pisos.find((x) => x.nombre === 'Carrer Fals 2').id}`);
  cierto(await p.locator('.alta-tipos [role=radio]').count() === 6 && (await p.locator('.alta-tipos [aria-checked=true]').innerText()).trim() === T('tipo.casa'), 'el tipo que trae un fichero sale como un botón de más');
  // Sin referencias no hay cómo saber que es el mismo: se dice antes de guardar.
  await va('fichero');
  await mete('Dirección;Tipo\nCarrer Fals 5;Piso\n');
  const avisos = () => p.locator('.trae-aviso').allInnerTexts();
  const dice = (clave, n, cuales) => T(clave).replace('{n}', n).replace('{cuales}', cuales);
  cierto(JSON.stringify(await avisos()) === JSON.stringify([dice('fichero.sin_ref_1')]) && await cifras() === '1 0', `no avisa de que sin referencia saldrá repetido: ${await avisos()}`);
  await mete('Dirección;Tipo;Ref;Llaves;Precio;Notas\nCarrer Fals 7;Piso;;sí;1;a\nCarrer Fals 8;Piso;R8;sí;2;b\nCarrer Fals 9;Piso;;;;\n');
  cierto(JSON.stringify(await avisos()) === JSON.stringify([dice('fichero.sin_ref_n', 2), dice('fichero.no_uso', 0, 'Llaves, Notas')]) && await cifras() === '3 0', `no dice cuántos van sin referencia y qué columnas sobran: ${await avisos()}`);
  // Una dirección que ya está, escrita de otra manera: eso es lo que importa, y se dice solo eso.
  await mete('Dirección;Tipo\nCARRER FALS 1;Piso\nCarrer Fals 10;Piso\n');
  cierto(JSON.stringify(await avisos()) === JSON.stringify([dice('fichero.repetida_1')]), `no dice que esa dirección ya está: ${await avisos()}`);
  await seToca(p, cierto, 'un fichero con avisos');
  await ctx.close();
});

await nav.close();
casa.cierra();
console.log(fallos ? `\n✗ ${fallos} cosas mal` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
