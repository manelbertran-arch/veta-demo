// Las fotos que hace ella: se enderezan y se encogen en el teléfono, y suben por detrás mientras sigue con lo suyo.
import { useState, useEffect } from '../vendor/preact-htm.js';
import { pide, refresca, guardaFoto, alOlvidar } from './datos.js';
import { rutaFoto } from './real.js';
import { FUNCIONAL } from './version.js';
import { avisa } from './estado.js';
import { porQue } from './texto.js';

export const CABEN = 12;
const LADO = 2048;
const PESO = 3 * 1024 * 1024;

const abre = async (archivo) => {
  try {
    return await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    // Hay teléfonos que solo abren sus propias fotos como imagen de página: también salen derechas.
    const img = new Image();
    img.src = URL.createObjectURL(archivo);
    try { await img.decode(); } finally { URL.revokeObjectURL(img.src); }
    return img;
  }
};
const enBlob = (lienzo, tipo, calidad) => new Promise((ya) => lienzo.toBlob(ya, tipo, calidad));

/** Derecha, sin más tamaño del que se ve, en WebP o JPEG y sin decir dónde se hizo. */
export async function prepara(archivo) {
  const img = await abre(archivo);
  const [ancho, alto] = [img.naturalWidth || img.width, img.naturalHeight || img.height];
  if (!ancho || !alto) throw new Error('sin imagen');
  for (let lado = LADO; ; lado *= 0.75) {
    const escala = Math.min(1, lado / Math.max(ancho, alto));
    const lienzo = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(ancho * escala)), height: Math.max(1, Math.round(alto * escala)) });
    const pinta = lienzo.getContext('2d');
    pinta.fillStyle = '#fff';
    pinta.fillRect(0, 0, lienzo.width, lienzo.height);
    pinta.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    let blob = await enBlob(lienzo, 'image/webp', 0.84);
    if (blob?.type !== 'image/webp') blob = await enBlob(lienzo, 'image/jpeg', 0.86);
    if (!blob) throw new Error('sin imagen');
    if (blob.size <= PESO || lado < 500) { img.close?.(); return blob; }
  }
}

// ── Subir por detrás ───────────────────────────────────────────────────────────────────────
let subiendo = []; // { piso, id, url, blob, foto, mal }
const oyentes = new Set();
const suena = () => oyentes.forEach((f) => f());
alOlvidar.add(() => { subiendo = []; });

/** Las de ese piso que aún no están arriba, o acaban de llegar y la ficha todavía no las trae. */
export function usaSubidas(piso, fotos = []) {
  const [, pinta] = useState(0);
  useEffect(() => {
    const f = () => pinta((n) => n + 1);
    oyentes.add(f);
    return () => oyentes.delete(f);
  }, []);
  return subiendo.filter((x) => x.piso === piso && !fotos.includes(x.foto));
}

/** Suben de una en una: así quedan en el orden en que se hicieron. */
export async function sube(piso, nuevas) {
  const estas = nuevas.map((x) => ({ ...x, piso, mal: false }));
  subiendo = [...subiendo.filter((x) => !estas.some((y) => y.id === x.id)), ...estas];
  suena();
  let fallo = null;
  for (const x of estas) {
    if (!subiendo.includes(x)) return; // ha salido de su cuenta, o el piso ya no está
    const cuerpo = new FormData();
    cuerpo.append('foto', x.blob, x.blob.type === 'image/webp' ? 'foto.webp' : 'foto.jpg');
    try {
      const { id } = await pide('POST', `pisos/${encodeURIComponent(piso)}/fotos`, cuerpo);
      x.foto = FUNCIONAL ? rutaFoto(piso, id) : id;
      if (FUNCIONAL) guardaFoto(x.foto, x.url);
    } catch (e) {
      if (!subiendo.includes(x)) return;
      x.mal = true;
      fallo = e;
    }
    suena();
  }
  refresca('pisos');
  if (fallo) avisa(porQue(fallo, 'foto'), { tono: 'mal', segundos: 5 });
}
export const olvidaSubidas = (piso) => { subiendo = subiendo.filter((x) => x.piso !== piso); suena(); };
export const quitaSubida = (id) => { subiendo = subiendo.filter((x) => x.id !== id); suena(); };
