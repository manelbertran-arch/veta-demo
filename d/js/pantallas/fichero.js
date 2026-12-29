// Traer pisos de un fichero. Primero se enseña qué va a pasar; hasta que ella no lo acepta no se guarda nada.
import { html, useRef, useState } from '../vendor/preact-htm.js';
import { t, tn, hay, porQue } from '../nucleo/texto.js';
import { pide, refresca } from '../nucleo/datos.js';
import { sustituye, avisa } from '../nucleo/estado.js';
import { FUNCIONAL } from '../nucleo/version.js';
import { Icono } from '../nucleo/iconos.js';
import { Barra, Boton } from '../piezas/comunes.js';

// El servidor explica cada fallo en castellano: aquí se reconoce para decirlo en su idioma. Lo que no se conozca sale tal cual.
const MOTIVOS = [
  [/^Tiene que ser sí o no/, 'si_no'], [/^No es un número claro/, 'numero'], [/entero de 0 a 50/, 'cuantas'], [/entre 5 y 20\.000/, 'metros'], [/^Falta este dato/, 'falta'],
  [/^Esta referencia ya está/, 'repetida'], [/^Tiene más celdas/, 'celdas'], [/^Es demasiado largo \(máximo (\d+)/, 'largo'], [/^Lleva saltos de línea/, 'saltos'],
  [/^Es un Excel/, 'excel'], [/vacío\.$/, 'vacio'], [/pasa de 1 MB/, 'pesa'], [/pasa de 2\.000/, 'muchas'], [/^No se puede leer\./, 'no_leo'], [/^No se puede leer a partir de la línea (\d+)/, 'comillas'],
  [/^Hay una columna repetida/, 'columna_repetida'], [/^Falta en la primera línea la columna «dirección» y/, 'faltan_dos'], [/^Falta en la primera línea la columna «dirección»/, 'falta_direccion'], [/^Falta en la primera línea la columna «tipo»/, 'falta_tipo'], [/solo tiene la primera línea/, 'sin_pisos'],
];
function motivo(texto) {
  for (const [re, clave] of MOTIVOS) { const x = re.exec(texto || ''); if (x) return t(`fichero.mal.${clave}`, { n: x[1] }); }
  return null;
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
    return { fichero, nombre: fichero.name, ...await pide('POST', ruta, cuerpo) };
  };
  const mira = async (fichero) => {
    if (!fichero) return;
    ponEspera(true);
    try {
      if (fichero.size > 1024 * 1024) pon({ nombre: fichero.name, mal: t('fichero.mal.pesa') });
      else pon(await manda(fichero, 'pisos/fichero/leer'));
    } catch (e) { pon({ nombre: fichero.name, mal: motivo(e.message) || porQue(e) }); }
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
        ${!!lineas.length && html`<h2>${t('fichero.corrige')}</h2><p class="trae-nada">${t('fichero.nada_guardado')}</p><ul class="trae-lineas">${lineas.slice(0, 50).map(([n, es]) => html`<li key=${n}><b><i class="solo-lector">${t('fichero.linea')} </i>${n}</b><div>${es.map((e) => html`<p key=${e.columna + e.motivo}><strong>${columna(e.columna)}</strong> ${motivo(e.motivo) || e.motivo}</p>`)}</div></li>`)}</ul>${lineas.length > 50 && html`<p class="trae-mas">${t('fichero.y_mas', { n: lineas.length - 50 })}</p>`}`}
        <div class="piedra-accion">${!x.mal && !lineas.length && total > 0 ? html`<${Boton} tipo="principal" ancho disabled=${espera} onClick=${trae}>${tn('fichero.trae', total)}<//>` : html`<${Boton} tipo="principal" ancho disabled=${espera} onClick=${elige}>${t('fichero.otra_vez')}<//>`}</div>
        ${!x.mal && !lineas.length && total > 0 && html`<button type="button" class="enlace alta-aparte" onClick=${elige}>${t('fichero.otro')}</button>`}`}</div>`;
}
