// Hacer una foto o elegirla: dos botones y nada que escribir.
import { html, useRef } from '../vendor/preact-htm.js';
import { t } from '../nucleo/texto.js';
import { avisa } from '../nucleo/estado.js';
import { prepara, CABEN } from '../nucleo/fotos.js';

let n = 0;
/** `alLlegar` recibe { id, url, blob } listas para subir. `hay` son las que ya tiene el piso. */
export function usaCamara(hay, alLlegar) {
  const camara = useRef(null);
  const galeria = useRef(null);
  const trae = async (e) => {
    const archivos = [...e.target.files];
    e.target.value = ''; // la misma foto se puede volver a elegir
    const entran = archivos.slice(0, Math.max(0, CABEN - hay));
    const listas = [];
    let malas = 0;
    for (const x of entran) {
      try { const blob = await prepara(x); listas.push({ id: `foto-${(n += 1)}`, blob, url: URL.createObjectURL(blob) }); } catch { malas += 1; }
    }
    if (listas.length) alLlegar(listas);
    if (malas) avisa(t('error.foto.foto_ilegible'), { tono: 'mal', segundos: 5 });
    else if (entran.length < archivos.length) avisa(t('error.foto.demasiadas_fotos'), { tono: 'mal', segundos: 5 });
  };
  return {
    camara: () => camara.current.click(),
    galeria: () => galeria.current.click(),
    entradas: html`<input ref=${camara} class="de-camara" type="file" accept="image/*" capture="environment" hidden onChange=${trae} /><input ref=${galeria} class="de-galeria" type="file" accept="image/*" multiple hidden onChange=${trae} />`,
  };
}
