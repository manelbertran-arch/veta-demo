// Pisos, visitas y operaciones: el mismo sitio mirado de tres maneras. Aquí manda la foto.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, dia, diasHasta } from '../nucleo/texto.js';
import { usaDatos, quedan } from '../nucleo/datos.js';
import { ve, usaEstado } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Cabecera, Cargando, Tropiezo, Vacio, Avatar, Boton } from '../piezas/comunes.js';
import { Foto, PisoFoto, PorTandas, VisitaFoto, OperacionFoto, CercaDeFirma, Camino, TRAMOS } from '../piezas/pisos.js';
import { Tira } from '../piezas/elige.js';
import { abreVisita } from '../piezas/visita.js';
import { abreOperacion, alDia } from '../piezas/operacion.js';

const VISTAS = [['pisos', 'casa'], ['visitas', 'calendario'], ['operaciones', 'llave']];
/** Lo que se puede añadir en cada una: siempre con el mismo «+» y en el mismo sitio. */
const ANADE = { pisos: () => ve('alta'), visitas: () => ve('apunta'), operaciones: () => ve('empieza') };
const Marco = ({ de, clase = '', children }) => html`<div class=${`pagina cartera ${clase}`}><${Cabecera} titulo=${t(`cartera.${de}`)} mas=${ANADE[de] && [t(`${de}.anade`), ANADE[de]]} />
  <nav class="tramos" aria-label=${t('cartera.titulo')}>${VISTAS.map(([v, icono]) => html`<button type="button" key=${v} aria-current=${v === de ? 'page' : null} onClick=${() => ve(v)}><${Icono} de=${icono} tam="19" /><span>${t(`cartera.${v}`)}</span></button>`)}</nav>
  ${children}</div>`;
const mal = (x) => (x.cargando ? html`<${Cargando} filas="2" />` : !x.datos ? html`<${Tropiezo} ...${x} />` : null);

/** Sin nada todavía: se dice qué va a salir aquí, con su dibujo y sin un cero. */
const Nada = ({ de, icono }) => html`<div class="cartera-nada"><${Icono} de=${icono} tam="44" /><${Vacio} titulo=${t(`${de}.nada`)}><p>${t(`${de}.nada_que`)}</p>${ANADE[de] && html`<${Boton} tipo="principal" icono="anade" onClick=${ANADE[de]}>${t(`${de}.anade`)}<//>`}<//></div>`;

export function Pisos() {
  const x = usaDatos('pisos');
  const pisos = quedan(x.datos?.pisos);
  return html`<${Marco} de="pisos">${mal(x) || (pisos.length ? html`<div class="mosaico"><${PorTandas} de=${pisos}>${(p, i) => html`<${PisoFoto} key=${p.id} p=${p} pronto=${i < 3} clase=${i ? '' : 'piso-grande'} />`}<//></div>` : html`<${Nada} de="pisos" icono="casa" />`)}<//>`;
}

export function Visitas() {
  const x = usaDatos('agenda');
  const pasadas = usaDatos('visitas');
  const [elegido, elige] = useState(null);
  const visitas = quedan(x.datos?.visitas);
  const conDia = visitas.filter((v) => v.fecha && (elegido === null || diasHasta(v.fecha) === elegido));
  const sinDia = elegido === null ? visitas.filter((v) => !v.fecha) : [];
  // La hora pasó y nadie la ha contado: ni se da por hecha ni se calla.
  const sinContar = elegido === null ? x.datos?.sin_contar || [] : [];
  const hechas = elegido === null ? pasadas.datos?.visitas || [] : [];
  return html`<${Marco} de="visitas">${mal(x) || html`<${Tira} visitas=${visitas} elegido=${elegido} alElegir=${elige} />
    <div class="agenda">${conDia.map((v, i) => html`<${VisitaFoto} key=${v.id} v=${v} clase=${i ? '' : 'visita-grande'} alTocar=${abreVisita} />`)}
      ${!conDia.length && elegido !== null && html`<p class="libre"><${Icono} de="hoy" tam="30" />${t('visitas.libre')}</p>`}</div>
    ${!visitas.length && elegido === null && html`<${Nada} de="visitas" icono="calendario" />`}
    ${!!sinContar.length && html`<section class="tramo"><h2>${t('visitas.sin_contar')}</h2><div class="agenda">${sinContar.map((v) => html`<${VisitaFoto} key=${v.id} v=${v} a="habla" />`)}</div></section>`}
    ${!!sinDia.length && html`<section class="tramo"><h2>${t('visitas.falta_dia')}</h2><div class="agenda">${sinDia.map((v) => html`<${VisitaFoto} key=${v.id} v=${v} alTocar=${abreVisita} />`)}</div></section>`}
    ${!!hechas.length && html`<section class="tramo"><h2>${t('visitas.hechas')}</h2><ul class="hechas">${hechas.map((v) => html`<li key=${v.id}><button type="button" onClick=${() => ve('cliente', v.cliente)}>
      <span class="hecha-foto"><${Foto} de=${v.piso?.foto ?? v.foto} /><${Avatar} nombre=${v.nombre} tam="34" /></span>
      <span><strong>${v.nombre || t('sin_nombre')}</strong><em>${v.inmueble} · ${dia(v.fecha)}</em>
        ${v.valorado.slice(0, 1).map((y) => html`<small class="gusta" key=${y}><${Icono} de="corazon" tam="16" /><i class="solo-lector">${t('visita.bien')}: </i>${y}</small>`)}
        ${v.frena.slice(0, 1).map((y) => html`<small class="frena" key=${y}><${Icono} de="para" tam="16" /><i class="solo-lector">${t('visita.frena')}: </i>${y}</small>`)}</span></button></li>`)}</ul></section>`}`}<//>`;
}

function DeOficina({ x }) {
  return html`<div class="pagina cartera"><${Cabecera} titulo=${t('operaciones.oficina')} nota=${x.datos && tn('operaciones.n', x.datos.camino.reduce((a, b) => a + b, 0))} />
    ${mal(x) || html`<${Camino} cuentas=${x.datos.camino} />
      ${!!x.datos.sin_operacion && html`<p class="sin-apuntar">${tn('operaciones.sin', x.datos.sin_operacion)}</p>`}
      ${!!x.datos.parados?.length && html`<section class="tramo"><h2>${t('operaciones.parados')}</h2><div class="mosaico">${x.datos.parados.map((p, i) => html`<span class=${`piso${i ? '' : ' piso-grande'}`} key=${p.id}><${Foto} de=${p.foto}><span class="foto-pie"><strong>${p.nombre}</strong></span><//><span class="chapa chapa-mal"><${Icono} de="papel" tam="15" />${p.falta}</span></span>`)}</div></section>`}`}</div>`;
}

export function Operaciones() {
  const direccion = usaEstado().sesion?.yo.papel === 'direccion';
  const x = usaDatos('operaciones');
  if (direccion) return html`<${DeOficina} x=${x} />`;
  const todas = (x.datos?.operaciones || []).map(alDia).filter(Boolean);
  const primera = todas.find((o) => o.paso >= 4);
  const cuentas = TRAMOS.map((n) => todas.filter((o) => o.paso === n).length);
  return html`<${Marco} de="operaciones">${mal(x) || !todas.length && html`<${Nada} de="operaciones" icono="llave" />` || html`<${Camino} cuentas=${cuentas} />
    ${primera && html`<section class="tramo"><h2>${t('operaciones.cerca')}</h2><${CercaDeFirma} o=${primera} alTocar=${abreOperacion} /></section>`}
    ${[...TRAMOS].reverse().map((n) => {
      const suyas = todas.filter((o) => o.paso === n && o !== primera);
      return !!suyas.length && html`<section class="tramo" key=${n}><h2>${t(`camino.${n}`)} <span class="cuantas">${suyas.length}</span></h2><div class="tira estante">${suyas.map((o) => html`<${OperacionFoto} key=${o.id} o=${o} alTocar=${abreOperacion} />`)}</div></section>`;
    })}`}<//>`;
}
