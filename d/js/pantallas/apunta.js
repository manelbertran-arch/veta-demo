// Apuntar una visita: quién, qué piso y cuándo. Tres huecos que se llenan con una cara, una foto y un día.
import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { t, diaDeTira } from '../nucleo/texto.js';
import { usaDatos, pide, anade, quedan } from '../nucleo/datos.js';
import { sustituye, vuelve, avisa } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Barra, Boton, primero } from '../piezas/comunes.js';
import { Foto, pisoDe } from '../piezas/pisos.js';
import { EligeCara, EligePiso, Cuando, falta, cuandoDe } from '../piezas/elige.js';
import { enElReloj, noHaPodido } from '../piezas/visita.js';

/** Se llega sin nada, desde un piso o desde un cliente: lo que ya se sabe viene puesto. */
export function Apunta({ id: desde, mensaje: cual }) {
  const pisos = quedan(usaDatos('pisos').datos?.pisos);
  const ficha = usaDatos(desde === 'cliente' && cual ? `clientes/${encodeURIComponent(cual)}` : null).datos;
  const visitas = quedan(usaDatos('agenda').datos?.visitas);
  const [quien, ponQuien] = useState(null);
  const [donde, ponDonde] = useState(null);
  const [cuando, ponCuando] = useState(cuandoDe(null));
  const [paso, ponPaso] = useState(desde === 'cliente' ? 'piso' : 'quien');
  const [manda, ponManda] = useState(false);
  const persona = quien || (desde === 'cliente' && ficha ? { cliente: cual, nombre: ficha.nombre } : null);
  const piso = donde || (desde === 'piso' && pisos.find((p) => p.id === cual)) || null;
  const sigue = (p, q) => ponPaso(!q ? 'quien' : !p ? 'piso' : 'cuando');
  useEffect(() => { document.querySelector('.apunta-pregunta')?.focus({ preventScroll: true }); scrollTo(0, 0); }, [paso]);

  const falla = !persona ? 'apunta.falta_quien' : !piso ? 'apunta.falta_piso' : falta(cuando);
  const guarda = async () => {
    if (falla) return ponPaso(!persona ? 'quien' : !piso ? 'piso' : 'cuando');
    if (visitas.some((v) => v.cliente === persona.cliente && v.piso.id === piso.id && (v.fecha ? cuandoDe(v.fecha).n === cuando.n && cuandoDe(v.fecha).hora === cuando.hora : cuando.sin))) return avisa(t('apunta.ya'), { segundos: 5 });
    ponManda(true);
    try {
      await anade({
        texto: t('apunta.hecha'), manda: () => pide('POST', 'agenda', { cliente: persona.cliente, piso: piso.id, ...enElReloj(cuando) }),
        deshace: (v) => pide('POST', `agenda/${encodeURIComponent(v.id)}/anular`, { version: v.version }),
      });
      return desde ? vuelve(desde, cual) : sustituye('visitas');
    } catch (e) { ponManda(false); return noHaPodido(e); }
  };
  const [semana, numero] = cuando.n == null ? [] : diaDeTira(cuando.n);
  const HUECOS = [
    ['quien', 'apunta.quien', persona && html`<${Avatar} nombre=${persona.nombre} tam="64" />`, 'clientes', persona && (primero(persona.nombre) || t('sin_nombre'))],
    ['piso', 'apunta.piso', piso && html`<${Foto} de=${piso.foto} pronto />`, 'casa', piso?.nombre],
    ['cuando', 'apunta.cuando', cuando.sin ? html`<span class="hueco-dia"><b>?</b></span>` : cuando.n != null && html`<span class="hueco-dia"><em>${semana}</em><b>${numero}</b></span>`, 'calendario', cuando.sin ? t('visitas.sin_dia') : cuando.hora],
  ];
  const suyos = persona && [pisoDe(persona.cliente)?.id, ...pisos.filter((p) => p.interesa.some((x) => x.cliente === persona.cliente)).map((p) => p.id)];
  const vende = persona ? pisos.filter((p) => p.de?.cliente === persona.cliente).map((p) => p.id) : []; // el suyo no se le enseña

  return html`<div class="pagina apunta"><${Barra} padre=${desde || 'visitas'} de=${cual} titulo="" /><h1>${t('apunta.titulo')}</h1>
    <div class="huecos">${HUECOS.map(([de, clave, puesto, icono, dice]) => html`<button type="button" key=${de} class=${`hueco${puesto ? ' lleno' : ''}`} aria-current=${paso === de ? 'step' : null} onClick=${() => ponPaso(de)}><span class="hueco-caja">${puesto || html`<${Icono} de=${icono} tam="30" />`}</span><span class="hueco-pie"><i class="solo-lector">${dice ? `${t(clave)}: ` : ''}</i>${dice || t(clave)}</span></button>`)}</div>
    <h2 class="apunta-pregunta" tabindex="-1">${t(`apunta.${paso}_que`)}</h2>
    ${paso === 'quien' ? html`<${EligeCara} antes=${piso?.interesa} quita=${piso?.de ? [piso.de.cliente] : []} elegida=${persona?.cliente} alElegir=${(c) => { ponQuien(c); sigue(piso, c); }} />`
      : paso === 'piso' ? html`<${EligePiso} antes=${suyos || []} quita=${vende} elegido=${piso?.id} alElegir=${(p) => { ponDonde(p); sigue(p, persona); }} />`
      : html`<${Cuando} valor=${cuando} alPoner=${ponCuando} visitas=${visitas} />`}
    ${(paso === 'cuando' || !falla) && html`<div class="piedra-accion"><${Boton} tipo=${falla ? 'linea' : 'principal'} ancho disabled=${manda} onClick=${guarda}>${t(falla || 'apunta.guardar')}<//></div>`}</div>`;
}
