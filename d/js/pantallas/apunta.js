// Apuntar una visita: quién, qué piso y cuándo. Tres huecos que se llenan con una cara, una foto y un día.
import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { t, diaDeTira } from '../nucleo/texto.js';
import { usaDatos, pide, anade, quedan, refresca } from '../nucleo/datos.js';
import { sustituye, vuelve, avisa } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Barra, Boton, primero } from '../piezas/comunes.js';
import { Foto, pisoDe } from '../piezas/pisos.js';
import { EligeCara, EligePiso, Cuando, falta, cuandoDe } from '../piezas/elige.js';
import { enElReloj, noHaPodido } from '../piezas/visita.js';
import { Frases, suNombre } from '../piezas/une.js';

/** Lo que ya está puesto se ve; lo que falta, con su dibujo. Se toca para cambiarlo. */
const Huecos = ({ de: xs, paso, alTocar }) => html`<div class="huecos">${xs.map(([de, clave, puesto, icono, dice]) => html`<button type="button" key=${de} class=${`hueco${puesto ? ' lleno' : ''}`} aria-current=${paso === de ? 'step' : null} onClick=${() => alTocar(de)}><span class="hueco-caja">${puesto || html`<${Icono} de=${icono} tam="30" />`}</span><span class="hueco-pie"><i class="solo-lector">${dice ? `${t(clave)}: ` : ''}</i>${dice || t(clave)}</span></button>`)}</div>`;
const huecoDe = {
  quien: (c) => ['quien', 'apunta.quien', c && html`<${Avatar} nombre=${c.nombre} tam="64" />`, 'clientes', c && (primero(c.nombre) || t('sin_nombre'))],
  piso: (p) => ['piso', 'apunta.piso', p && html`<${Foto} de=${p.foto} pronto />`, 'casa', p?.nombre],
};
const alEmpezarPaso = (paso) => useEffect(() => { document.querySelector('.apunta-pregunta')?.focus({ preventScroll: true }); scrollTo(0, 0); }, [paso]);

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
  alEmpezarPaso(paso);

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
    huecoDe.quien(persona), huecoDe.piso(piso),
    ['cuando', 'apunta.cuando', cuando.sin ? html`<span class="hueco-dia"><b>?</b></span>` : cuando.n != null && html`<span class="hueco-dia"><em>${semana}</em><b>${numero}</b></span>`, 'calendario', cuando.sin ? t('visitas.sin_dia') : cuando.hora],
  ];
  const suyos = persona && [pisoDe(persona.cliente)?.id, ...pisos.filter((p) => p.interesa.some((x) => x.cliente === persona.cliente)).map((p) => p.id)];
  const vende = persona ? pisos.filter((p) => p.de?.cliente === persona.cliente).map((p) => p.id) : []; // el suyo no se le enseña

  return html`<div class="pagina apunta"><${Barra} padre=${desde || 'visitas'} de=${cual} titulo="" /><h1>${t('apunta.titulo')}</h1>
    <${Huecos} de=${HUECOS} paso=${paso} alTocar=${ponPaso} />
    <h2 class="apunta-pregunta" tabindex="-1">${t(`apunta.${paso}_que`)}</h2>
    ${paso === 'quien' ? html`<${EligeCara} antes=${piso?.interesa} quita=${piso?.de ? [piso.de.cliente] : []} elegida=${persona?.cliente} alElegir=${(c) => { ponQuien(c); sigue(piso, c); }} />`
      : paso === 'piso' ? html`<${EligePiso} antes=${suyos || []} quita=${vende} elegido=${piso?.id} alElegir=${(p) => { ponDonde(p); sigue(p, persona); }} />`
      : html`<${Cuando} valor=${cuando} alPoner=${ponCuando} visitas=${visitas} />`}
    ${(paso === 'cuando' || !falla) && html`<div class="piedra-accion"><${Boton} tipo=${falla ? 'linea' : 'principal'} ancho disabled=${manda} onClick=${guarda}>${t(falla || 'apunta.guardar')}<//></div>`}</div>`;
}

const PAPEL = { venta: 'vende', compra: 'pregunta' };
/** Una operación nueva: quién y qué piso. Si el piso es suyo, vende; si es de otra persona, compra.
 *  Tiene que constar dónde lo dice: a quien aún no está en ese piso se le busca aquí mismo su frase, y se le pone con ella. */
export function Empieza() {
  const [persona, ponQuien] = useState(null);
  const [piso, ponDonde] = useState(null);
  const [dicho, ponDicho] = useState(null);
  const [frase, ponFrase] = useState({}); // { de, id }: vale para esa persona, ese piso y eso que hace
  const [sabido, ponSabido] = useState({}); // { de, unida }: lo último que ha dicho el servidor, si no es lo que pone la lista
  const [paso, ponPaso] = useState('quien');
  const [manda, ponManda] = useState(false);
  const tipoDe = (q, p) => dicho || (q && p?.de ? (p.de.cliente === q.cliente ? 'venta' : 'compra') : null);
  const caso = (q, p, que) => `${q.cliente} ${p.id} ${que}`;
  const estaUnida = (q, p, que) => (sabido.de === caso(q, p, que) ? sabido.unida : [...(que === 'venta' ? [p.de] : p.interesa)].some((c) => c?.cliente === q.cliente));
  const sigue = (q, p, que = tipoDe(q, p)) => ponPaso(!q ? 'quien' : !p ? 'piso' : que && !estaUnida(q, p, que) ? 'frase' : 'tipo');
  const tipo = tipoDe(persona, piso);
  const este = persona && piso && tipo ? caso(persona, piso, tipo) : null;
  const unida = !!este && estaUnida(persona, piso, tipo);
  const suFrase = este && frase.de === este ? frase.id : null;
  alEmpezarPaso(paso);
  const falla = !persona ? 'apunta.falta_quien' : !piso ? 'apunta.falta_piso' : !tipo ? 'empieza.falta_tipo' : !unida && !suFrase ? 'empieza.falta_frase' : null;
  const guarda = async () => {
    if (falla) return sigue(persona, piso);
    ponManda(true);
    try {
      if (!unida) {
        await pide('POST', `pisos/${encodeURIComponent(piso.id)}/uniones`, { cliente: persona.cliente, mensaje: suFrase, papel: PAPEL[tipo] }).catch((e) => { if (e.motivo !== 'ya_unidos') throw e; });
        ponSabido({ de: este, unida: true });
      }
      await pide('POST', 'operaciones', { cliente: persona.cliente, piso: piso.id, tipo });
      refresca(); sustituye('operaciones'); // sin «Deshacer»: una operación empezada no se borra, se cierra
      return avisa(t('operaciones.empezada'));
    } catch (e) {
      ponManda(false);
      if (e.motivo === 'sin_union') { ponSabido({ de: este, unida: false }); ponFrase({}); ponPaso('frase'); }
      return noHaPodido(e);
    }
  };
  const TIPOS = [['venta', 'operaciones.vende', 'casa'], ['compra', 'operaciones.compra', 'llave']];
  const suTipo = TIPOS.find(([x]) => x === tipo);
  const huecos = [huecoDe.quien(persona), huecoDe.piso(piso), ['tipo', 'empieza.tipo', suTipo && html`<${Icono} de=${suTipo[2]} tam="34" />`, 'pregunta', suTipo && t(suTipo[1])]];
  const pregunta = { piso: 'apunta.piso_que', frase: 'une.cual' }[paso] || `empieza.${paso}_que`;
  return html`<div class="pagina apunta"><${Barra} padre="operaciones" titulo="" /><h1>${t('empieza.titulo')}</h1>
    <${Huecos} de=${huecos} paso=${paso} alTocar=${ponPaso} />
    <h2 class="apunta-pregunta" tabindex="-1">${t(pregunta, paso === 'frase' ? { quien: suNombre(persona) } : {})}</h2>
    ${paso === 'quien' ? html`<${EligeCara} elegida=${persona?.cliente} alElegir=${(c) => { ponQuien(c); sigue(c, piso); }} />`
      : paso === 'piso' ? html`<${EligePiso} antes=${persona ? [pisoDe(persona.cliente)?.id] : []} elegido=${piso?.id} alElegir=${(p) => { ponDonde(p); sigue(persona, p); }} />`
      : paso === 'frase' ? html`<div class="une-frases"><${Frases} c=${persona} elegida=${suFrase} alElegir=${(id) => ponFrase({ de: este, id })} /></div>`
      : html`<div class="alta-tipos empieza-tipo" role="radiogroup" aria-label=${t('empieza.tipo_que')}>${TIPOS.map(([v, clave, icono]) => html`<button type="button" role="radio" key=${v} aria-checked=${v === tipo} onClick=${() => { ponDicho(v); if (persona && piso) sigue(persona, piso, v); }}><${Icono} de=${icono} tam="34" /><span>${t(clave)}</span></button>`)}</div>`}
    ${(paso === 'tipo' || paso === 'frase' || !falla) && html`<div class="piedra-accion"><${Boton} tipo=${falla ? 'linea' : 'principal'} ancho disabled=${manda} onClick=${guarda}>${t(falla || 'empieza.guardar')}<//></div>`}</div>`;
}
