// Veta: cuánto ha asumido, qué te pregunta, qué hace ya y qué ha aprendido.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, fechaLarga } from '../nucleo/texto.js';
import { usaDatos, pide, gesto } from '../nucleo/datos.js';
import { ve, usaEstado } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Cabecera, Boton, Cargando, Cita, Grupo, Tropiezo } from '../piezas/comunes.js';
import { Ensancha } from '../piezas/ensancha.js';
import { Casos } from '../piezas/respuesta.js';

export const PASOS = [1, 2, 3, 4, 5];
/** La escalera en pequeño: cinco puntos sobre la veta. */
export const Pasos = ({ paso }) => html`<span class="pasos" aria-label=${t('regla.paso', { n: paso, nombre: t(`paso.${paso}`) })}>${PASOS.map((n) => html`<i class=${n <= paso ? 'si' : ''} key=${n} />`)}</span>`;

export const FilaRegla = ({ r }) => html`<li class=${`regla-fila${r.estado === 'parada' ? ' parada' : ''}`}><button type="button" onClick=${() => ve('regla', r.regla)}>
  <strong>${r.frase}</strong><em>${r.estado === 'parada' ? t('regla.parada') : r.estado !== 'activa' ? t('regla.sin_activar') : r.prohibe ? t('regla.limite') : html`<${Pasos} paso=${r.paso} />${t(`paso.${r.paso}`)}`}${r.veces ? ` · ${tn('regla.veces', r.veces)}` : ''}</em><${Icono} de="sigue" tam="18" /></button></li>`;

function Pregunta({ p }) {
  const [ver, pon] = useState(false);
  return html`<section class="pregunta"><h2>${p.texto}</h2>
    <button type="button" class="enlace" aria-expanded=${ver} onClick=${() => pon(!ver)}>${tn('ensename.casos', p.casos.length)}<${Icono} de="baja" tam="16" /></button>
    ${ver && html`<${Casos} casos=${p.casos} />`}
    <div class="pregunta-ideas">${(p.ideas || []).map((i) => html`<button type="button" key=${i} onClick=${() => ve('habla', 'ensename', encodeURIComponent(p.clase))}>${i}</button>`)}</div>
    <${Boton} tipo="tinta" icono="micro" ancho onClick=${() => ve('habla', 'ensename', encodeURIComponent(p.clase))}>${t('ensename.dime')}<//></section>`;
}

export function Veta() {
  const oficina = usaEstado().sesion?.yo.papel === 'direccion';
  const semana = usaDatos('semana');
  const reglas = usaDatos('reglas');
  const aprendido = usaDatos('aprendido');
  const ensename = usaDatos('ensename');
  const s = semana.datos;
  const ss = s?.semanas || [];
  const ultima = ss[ss.length - 1];
  const olvida = (x) => gesto({ texto: t('aprendido.olvidado'), manda: () => pide('POST', `aprendido/${x.id}/olvidar`) });
  const sinEntender = aprendido.datos?.sin_entender || [];
  return html`<div class="pagina veta"><${Cabecera} titulo=${t(oficina ? 'veta.titulo.oficina' : 'veta.titulo')} />
    ${semana.cargando ? html`<${Cargando} filas="1" />` : ss.length > 1 ? html`<section class="losa"><h2>${tn('semana.hecho', ultima.sin_ti)}</h2>
      <p>${ultima.sin_ti > ss[0].sin_ti ? t('semana.antes', { n: ss[0].sin_ti, semanas: ss.length }) : t('semana.igual')}</p>
      <${Ensancha} semanas=${ss} rotuloTu=${t(oficina ? 'semana.equipo' : 'semana.tu')} rotuloVeta=${t(oficina ? 'semana.solas' : 'semana.veta')} /></section>`
      : html`<section class="losa losa-pronto"><h2>${t('semana.pronto')}</h2><p>${s?.motivo || t('semana.pronto.nota')}</p></section>`}
    ${ensename.datos?.preguntas?.[0] && html`<${Pregunta} key=${ensename.datos.preguntas[0].clase} p=${ensename.datos.preguntas[0]} />`}
    <${Grupo} titulo=${t('reglas.titulo')} nota=${t('reglas.nota')}>
      ${reglas.cargando ? html`<${Cargando} filas="2" />` : reglas.error && !reglas.datos ? html`<${Tropiezo} ...${reglas} />` : html`<ul class="reglas">${(reglas.datos?.reglas || []).map((r) => html`<${FilaRegla} key=${r.regla} r=${r} />`)}</ul>
        ${!reglas.datos?.reglas?.length && html`<p class="nota-pie izquierda">${t('reglas.ninguna')}</p>`}`}
      <${Boton} icono="micro" ancho onClick=${() => ve('habla')}>${t('reglas.nueva')}<//><//>
    ${!!aprendido.datos?.aprendido?.length && html`<${Grupo} titulo=${t('aprendido.titulo')} nota=${t('aprendido.nota')}><ul class="aprendido">${aprendido.datos.aprendido.map((x) => html`<li key=${x.id}><div><strong>${x.texto}</strong>
        ${x.cita ? html`<${Cita} cita=${x.cita} />` : x.desde && html`<em>${t('aprendido.desde', { dia: fechaLarga(x.desde) })}</em>`}</div>
        ${x.id && html`<button type="button" class="enlace" onClick=${() => olvida(x)}>${t('aprendido.olvida')}</button>`}</li>`)}</ul><//>`}
    ${!!sinEntender.length && html`<${Grupo} titulo=${t('sin_entender.titulo')} nota=${t('sin_entender.nota')}><ul class="aprendido">${sinEntender.map((x, i) => html`<li key=${i}><div><strong>«${x.frase}»</strong><em>${fechaLarga(x.fecha)}</em></div></li>`)}</ul><//>`}
  </div>`;
}
