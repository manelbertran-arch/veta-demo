// «Lo que todavía no hago»: la lista de capacidades, contada por zonas. Veta de oro llena, lo que hay; de puntos, lo que vendrá.
import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { t, tn } from '../nucleo/texto.js';
import { capacidad } from '../nucleo/capacidades.js';
import { OTRA } from '../nucleo/version.js';
import { quieto } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Barra } from '../piezas/comunes.js';
import { VetaPorVenir, cuentas, dice } from '../piezas/vendra.js';
import { Hilo } from '../piezas/veta.js';

const ZONAS = ['hoy', 'clientes', 'habla', 'veta', 'direccion', 'cuenta'];
const EN_LA_COMPLETA = { direccion: 'hoy' }; // dónde se ve cada zona; las demás se llaman igual

/** La losa que lo resume: cuánto hago, cuánto me falta y la veta que pasa de llena a puntos. */
export function LosaCuentas({ children }) {
  const { hechas, faltan, parte } = cuentas();
  return html`<section class="losa losa-cuentas"><h2>${tn('falta.hago', hechas.length)}</h2><${VetaPorVenir} semilla="cuentas" parte=${parte} grosor=${8} alto=${74} />
    <h2 class="falta-cuantas">${tn('falta.me_faltan', faltan.length)}</h2>${children}</section>`;
}

const Hecha = ({ x }) => html`<li class="cosa cosa-hecha"><i /><p>${dice(x.que)}</p></li>`;
const PorVenir = ({ x, senalada }) => html`<li class=${`cosa cosa-${x.estado}${senalada ? ' senalada' : ''}`} id=${`falta-${x.id}`} data-capacidad=${x.id}><i /><p>${dice(x.que)}</p>
  <em>${x.estado === 'construir' && x.falta ? dice(x.falta) : t('falta.conectar.linea')}</em></li>`;

function Zona({ zona, abierta, senalada, alTocar }) {
  const { hechas, faltan, parte } = cuentas(zona);
  const conectar = faltan.filter((x) => x.estado === 'conectar');
  const construir = faltan.filter((x) => x.estado === 'construir');
  const tramo = (clave, xs, modo, pinta) => !!xs.length && html`<div class=${`falta-tramo falta-${clave}`}><${Hilo} semilla=${`${zona}${clave}`} modo=${modo} eje=${11} grosor=${3} />
    <h3>${t(`falta.${clave}`)}</h3><ul>${xs.map(pinta)}</ul></div>`;
  const pinta = (x) => html`<${PorVenir} key=${x.id} x=${x} senalada=${x.id === senalada} />`;
  return html`<section class=${`falta-zona${abierta ? ' abierta' : ''}`}><button type="button" aria-expanded=${abierta} onClick=${alTocar}>
      <h2>${t(`falta.zona.${zona}`)}</h2><${Icono} de="baja" tam="20" /><span>${[hechas.length && tn('falta.zona_hago', hechas.length), tn('falta.zona_faltan', faltan.length)].filter(Boolean).join(' ')}</span>
      <${VetaPorVenir} semilla=${zona} parte=${parte} grosor=${4} alto=${30} /></button>
    <div class="falta-dentro" hidden=${!abierta}>${tramo('hecho', hechas, 'llena', (x) => html`<${Hecha} key=${x.id} x=${x} />`)}${tramo('conectar', conectar, 'punteada', pinta)}${tramo('construir', construir, 'punteada', pinta)}
      ${OTRA && html`<a class="enlace" href=${`${OTRA}#${EN_LA_COMPLETA[zona] || zona}`}>${t(zona === 'direccion' ? 'falta.verlo.direccion' : 'falta.verlo')}<${Icono} de="fuera" tam="18" /></a>`}</div></section>`;
}

export function Falta({ id }) {
  const senalada = capacidad(id) ? id : null;
  const zonaDe = senalada ? capacidad(id).zona : ZONAS.includes(id) ? id : null;
  const [abiertas, pon] = useState(() => new Set([zonaDe || 'hoy']));
  useEffect(() => {
    if (!zonaDe) return;
    pon((a) => new Set(a).add(zonaDe));
    requestAnimationFrame(() => requestAnimationFrame(() => (document.getElementById(`falta-${id}`) || document.querySelector('.falta-zona.abierta'))?.scrollIntoView({ block: senalada ? 'center' : 'start', behavior: quieto() ? 'auto' : 'smooth' })));
  }, [id]);
  const toca = (z) => pon((a) => { const b = new Set(a); if (!b.delete(z)) b.add(z); return b; });
  return html`<div class="pagina falta"><${Barra} padre="veta" titulo="" /><header class="falta-cara"><h1>${t('falta.titulo')}</h1><p>${t('falta.nota')}</p></header>
    <div class="falta-losa"><${LosaCuentas}>${OTRA && html`<a class="boton boton-oro ancho" href=${OTRA}><${Icono} de="fuera" tam="20" /><span>${t('falta.completa')}</span></a><p class="piedra-nota">${t('falta.completa.nota')}</p>`}<//></div>
    <div class="falta-zonas">${ZONAS.map((z) => html`<${Zona} key=${z} zona=${z} abierta=${abiertas.has(z)} senalada=${senalada} alTocar=${() => toca(z)} />`)}</div></div>`;
}
