// `usaDatos` con el servidor contestando en el acto: `node d/pruebas/datos.mjs`.
// La respuesta llega antes de que la pantalla se haya suscrito; aun así tiene que pintarse.
// No necesita servidor: `fetch` se cambia por uno que responde sin esperar.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { abreCasa } from './casa.mjs';

const pide = createRequire(import.meta.url);
let playwright;
try { playwright = pide('playwright'); } catch { playwright = pide(`${execSync('npm root -g').toString().trim()}/playwright`); }

const casa = await abreCasa();
const nav = await playwright.chromium.launch();
let fallos = 0;

/** Pinta una pantalla que solo lee una ruta, y devuelve lo que se ve pasado un momento. */
async function visto(estado, cuerpo) {
  const page = await nav.newPage();
  await page.addInitScript(([estado, cuerpo]) => {
    window.fetch = async () => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } });
  }, [estado, cuerpo]);
  const url = `${casa.url}prueba.html?api`;
  await page.route(url, (ruta) => ruta.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }));
  await page.goto(url);
  await page.evaluate(async () => {
    const { html, render } = await import('./js/vendor/preact-htm.js');
    const { usaDatos } = await import('./js/nucleo/datos.js');
    const Pantalla = () => {
      const r = usaDatos('equipo');
      return html`<p>${r.cargando ? 'Un momento' : r.error ? `no: ${r.error.codigo}` : r.datos.quien}</p>`;
    };
    render(html`<${Pantalla} />`, document.body);
  });
  await page.waitForTimeout(500);
  const texto = await page.locator('p').innerText();
  await page.close();
  return texto;
}

const CASOS = [
  ['una respuesta inmediata se pinta', 200, { quien: 'Aina' }, 'Aina'],
  ['un «no» inmediato se pinta', 404, { error: { codigo: 'no_existe' } }, 'no: no_existe'],
];
for (const [que, estado, cuerpo, esperado] of CASOS) {
  const vistos = [];
  for (let i = 0; i < 5; i++) vistos.push(await visto(estado, cuerpo));
  const bien = vistos.filter((x) => x === esperado).length;
  if (bien < vistos.length) fallos++;
  console.log(`${bien === vistos.length ? 'bien' : 'MAL '}  ${que}: ${bien} de ${vistos.length} («${vistos[0]}»)`);
}
await nav.close();
casa.cierra();
process.exit(fallos ? 1 : 0);
