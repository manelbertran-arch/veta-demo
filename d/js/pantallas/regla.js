// Una regla: cómo se la pediste, en qué escalón está, qué hace y en qué casos ha saltado.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, fechaLarga, enLetra } from '../nucleo/texto.js';
import { usaDatos, pide, gesto, refresca } from '../nucleo/datos.js';
import { avisa, usaEstado } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Barra, Boton, Cargando, Tropiezo, Grupo, primero } from '../piezas/comunes.js';
import { Casos } from '../piezas/respuesta.js';
import { Hilo } from '../piezas/veta.js';
import { PASOS } from './veta.js';

export const Entendido = ({ e }) => html`<dl class="entendido">${[['cuando', e.cuando], ['comprueba', e.comprueba], ['hace', e.hace], ['excepto', (e.excepto || []).map((x) => x.nombre || x.texto || x).join(', ') || null]]
  .filter(([, v]) => v).map(([k, v]) => html`<div key=${k}><dt>${t(`regla.${k}`)}</dt><dd>${v}</dd></div>`)}</dl>`;

export function Regla({ id }) {
  const { sesion } = usaEstado();
  const r = usaDatos(`reglas/${id}`);
  const [probando, pon] = useState(false);
  if (r.cargando) return html`<div class="pagina"><${Barra} padre="veta" /><${Cargando} /></div>`;
  if (!r.datos) return html`<div class="pagina"><${Barra} padre="veta" /><${Tropiezo} ...${r} /></div>`;
  const x = r.datos;
  const direccion = sesion?.yo.papel === 'direccion';
  const prueba = async () => {
    pon(true);
    try { await pide('POST', `reglas/${id}/probar`); refresca('reglas'); } catch (e) { avisa(e.message, { tono: 'mal' }); }
    pon(false);
  };
  const activa = () => gesto({ texto: t('regla.activada'), manda: () => pide('POST', `reglas/${id}/activar`, {}) });
  const para = () => gesto({ texto: t('regla.parada.aviso'), manda: () => pide('POST', `reglas/${id}/parar`) });
  const conEste = (c) => gesto({ texto: t('regla.con_este.aviso', { nombre: primero(c.nombre) }), manda: () => pide('POST', `reglas/${id}/excepcion`, { mensaje: c.cita.mensaje }) });
  const sube = () => gesto({ texto: t('regla.subida'), manda: () => pide('POST', `reglas/${id}/peldano`, { paso: x.paso + 1 }) });
  const probada = x.probada != null;
  return html`<div class="pagina regla"><${Barra} padre="veta" titulo="" />
    <header class="regla-frase"><h1>«${x.frase.replace(/[.]$/, '')}»</h1><p>${t(x.por && !direccion ? 'regla.origen_tuya' : 'regla.origen', { dia: fechaLarga(x.dictada) })}${x.veces ? ` ${tn('regla.desde_entonces', x.veces)}` : ''}</p></header>
    ${x.paso && html`<section class="escalera"><ol>${PASOS.map((n) => html`<li key=${n} class=${n < x.paso ? 'antes' : n === x.paso ? 'ahora' : 'luego'} aria-current=${n === x.paso ? 'step' : null}>
      ${n < 5 && html`<${Hilo} semilla=${`e${id}${n}`} modo=${n < x.paso ? 'llena' : 'punteada'} grosor=${2.6 + n * 1.2} eje=${15} />`}<i /><span><strong>${t(`paso.${n}`)}</strong>${n === x.paso && html`<em>${t(`paso.${n}.nota`)}</em>`}${n === x.paso + 1 && n < 5 && html`<em>${t(direccion ? 'regla.siguiente' : 'regla.siguiente.pide')}</em>`}</span>
      ${direccion && n === x.paso + 1 && n < 5 && x.estado === 'activa' && html`<${Boton} tipo="tinta" onClick=${sube}>${t('regla.sube')}<//>`}</li>`)}</ol></section>`}
    <${Entendido} e=${x} />
    ${x.estado === 'activa' ? null : html`<div class="regla-activa">${!probada ? html`<${Boton} tipo="tinta" ancho disabled=${probando} onClick=${prueba}>${t('regla.prueba')}<//>` : html`<${Boton} tipo="tinta" icono="hecho" ancho onClick=${activa}>${t(x.estado === 'parada' ? 'regla.vuelve' : 'regla.activa')}<//>`}</div>`}
    ${!!x.casos?.length && html`<${Grupo} titulo=${tn('regla.casos', x.casos.length)} nota=${t('regla.casos.nota')}><${Casos} casos=${x.casos} accion=${(c) => !x.oficina && html`<button type="button" class="enlace" onClick=${() => conEste(c)}>${t('regla.con_este')}</button>`} /><//>`}
    ${x.estado === 'activa' && (!x.oficina || direccion) && html`<div class="regla-para"><${Boton} icono="para" ancho onClick=${para}>${t('regla.para')}<//></div>`}
    ${x.oficina && !direccion && html`<p class="nota-pie">${t('regla.de_oficina')}</p>`}
  </div>`;
}
export { Icono, enLetra };
