// Sirve d/ en local para las pruebas: lo mismo que la publicación, sin caché.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export function abreCasa() {
  const casa = createServer(async (pide, da) => {
    let ruta = normalize(decodeURIComponent(new URL(pide.url, 'http://x').pathname));
    if (ruta.endsWith('/')) ruta += 'index.html';
    try {
      const cuerpo = await readFile(join(RAIZ, ruta));
      da.writeHead(200, { 'Content-Type': TIPOS[extname(ruta)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(cuerpo);
    } catch {
      da.writeHead(404).end();
    }
  });
  return new Promise((ya) => casa.listen(0, '127.0.0.1', () => ya({ url: `http://127.0.0.1:${casa.address().port}/`, cierra: () => casa.close() })));
}
