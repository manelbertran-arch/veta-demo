// Traer pisos de un fichero. Primero se enseña qué va a pasar; hasta que ella no lo acepta no se guarda nada.
import { html, useRef, useState } from '../vendor/preact-htm.js';
import { t, tn, hay, porQue } from '../nucleo/texto.js';
import { pide, refresca } from '../nucleo/datos.js';
import { sustituye, avisa } from '../nucleo/estado.js';
import { FUNCIONAL } from '../nucleo/version.js';
import { Icono } from '../nucleo/iconos.js';
import { Barra, Boton } from '../piezas/comunes.js';

/** Cada fallo trae su código y su frase en castellano: se dice por el código, y el que no se conozca, con la frase que venga. */
const falloDe = (codigo, frase) => (codigo && hay(`fichero.mal.${codigo}`) ? t(`fichero.mal.${codigo}`) : frase);
/** ¿Trae la columna de la referencia? Sin ella el servidor no sabe qué piso es cada línea: todas entran como nuevas. */
async function conReferencia(fichero) {
  const bytes = await fichero.slice(0, 4096).arrayBuffer();
  const primera = new TextDecoder().decode(bytes).split(/[\r\n]+/).find((x) => x.trim()) || '';
  return primera.split(/[;,]/).some((x) => /^\W*(ref|refer\S{0,3}ncia|reference)\W*$/i.test(x.trim()));
}
const columna = (c) => (hay(`fichero.col.${c}`) ? t(`fichero.col.${c}`) : c);
const EJEMPLO = 'Referencia;Dirección;Tipo;Barrio;Habitaciones;Metros;Terraza;Ascensor\nA-101;Carrer de la Marina 210;Piso;Sagrada Família;3;84;sí;sí\nA-102;Carrer del Rosselló 88;Ático;Eixample;2;71;sí;sí\nA-103;Carrer de Pujades 15;Local;Poblenou;;120;;\nA-104;Passeig de Maragall 302;Piso;Horta;4;96;no;sí\n';

export function Fichero() {
  const entra = useRef();
  const [x, pon] = useState(null); // { fichero, nombre, nuevos, actualizados, errores } o { mal }
  const [espera, ponEspera] = useState(false);
  const manda = async (fichero, ruta) => {
    const cuerpo = new FormData();
    cuerpo.append('fichero', fichero, fichero.name);
    const { nuevos, actualizados, errores } = await pide('POST', ruta, cuerpo); // lo que venga de más no estorba
    return { fichero, nombre: fichero.name, nuevos, actualizados, errores, sinRef: !await conReferencia(fichero) };
  };
  const mira = async (fichero) => {
    if (!fichero) return;
    ponEspera(true);
    try {
      if (fichero.size > 1024 * 1024) pon({ nombre: fichero.name, mal: t('fichero.mal.fichero_grande') });
      else pon(await manda(fichero, 'pisos/fichero/leer'));
    } catch (e) { pon({ nombre: fichero.name, mal: falloDe(e.motivo, e.motivo && e.message) || porQue(e) }); }
    ponEspera(false);
  };
  const trae = async () => {
    ponEspera(true);
    try {
      const r = await manda(x.fichero, 'pisos/fichero');
      if (r.errores.length) { pon(r); ponEspera(false); return; } // ha cambiado algo desde que se leyó: no se ha guardado nada
      refresca(); sustituye('pisos'); avisa(tn('fichero.traidos', r.nuevos + r.actualizados));
    } catch (e) { avisa(porQue(e), { tono: 'mal' }); ponEspera(false); }
  };
  const elige = () => entra.current.click();
  const lineas = x?.errores?.length ? [...x.errores.reduce((m, e) => m.set(e.linea, [...(m.get(e.linea) || []), e]), new Map())] : [];
  const total = x && !x.mal ? x.nuevos + x.actualizados : 0;
  return html`<div class="pagina alta trae"><${Barra} padre="alta" titulo="" /><h1>${t('fichero.titulo')}</h1>
    <input ref=${entra} class="de-fichero" type="file" accept=".csv,text/csv,text/plain" hidden onChange=${(e) => { mira(e.target.files[0]); e.target.value = ''; }} />
    ${!x ? html`<button type="button" class="trae-caja" disabled=${espera} onClick=${elige}><span class="redondo"><${Icono} de="papel" tam="34" /></span><strong>${t('fichero.elige')}</strong><em>${t('fichero.basta')}</em></button>
        ${!FUNCIONAL && html`<button type="button" class="enlace alta-aparte" onClick=${() => mira(new File([EJEMPLO], 'pisos.csv', { type: 'text/csv' }))}>${t('fichero.ejemplo')}</button>`}`
      : html`<p class="trae-nombre"><${Icono} de="papel" tam="20" /><span>${x.nombre}</span></p>
        <div role="status">${x.mal ? html`<p class="trae-mal">${x.mal}</p>` : html`<div class="trae-cifras"><p class=${x.nuevos ? '' : 'nada'}><b>${x.nuevos}</b><span>${tn('fichero.entran', x.nuevos)}</span></p><p class=${x.actualizados ? '' : 'nada'}><b>${x.actualizados}</b><span>${tn('fichero.cambian', x.actualizados)}</span></p>${!!lineas.length && html`<p class="mal"><b>${lineas.length}</b><span>${tn('fichero.fallan', lineas.length)}</span></p>`}</div>`}</div>
        ${!!lineas.length && html`<h2>${t('fichero.corrige')}</h2><p class="trae-nada">${t('fichero.nada_guardado')}</p><ul class="trae-lineas">${lineas.slice(0, 50).map(([n, es]) => html`<li key=${n}><b><i class="solo-lector">${t('fichero.linea')} </i>${n}</b><div>${es.map((e) => html`<p key=${e.columna + e.codigo}><strong>${columna(e.columna)}</strong> ${falloDe(e.codigo, e.motivo)}</p>`)}</div></li>`)}</ul>${lineas.length > 50 && html`<p class="trae-mas">${t('fichero.y_mas', { n: lineas.length - 50 })}</p>`}`}
        ${!x.mal && !lineas.length && x.nuevos > 0 && x.sinRef && html`<p class="trae-nada trae-sin-ref">${t('fichero.sin_ref')}</p>`}
        <div class="piedra-accion">${!x.mal && !lineas.length && total > 0 ? html`<${Boton} tipo="principal" ancho disabled=${espera} onClick=${trae}>${tn('fichero.trae', total)}<//>` : html`<${Boton} tipo="principal" ancho disabled=${espera} onClick=${elige}>${t('fichero.otra_vez')}<//>`}</div>
        ${!x.mal && !lineas.length && total > 0 && html`<button type="button" class="enlace alta-aparte" onClick=${elige}>${t('fichero.otro')}</button>`}`}</div>`;
}
