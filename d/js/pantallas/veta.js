// Veta: cuánto ha asumido, qué te pregunta, qué hace ya y qué ha aprendido.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, fechaLarga } from '../nucleo/texto.js';
import { usaDatos, pide, gesto } from '../nucleo/datos.js';
import { puede } from '../nucleo/version.js';
import { ve, usaEstado } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Cabecera, Boton, Cargando, Cita, Grupo, Tropiezo } from '../piezas/comunes.js';
import { Ensancha } from '../piezas/ensancha.js';
import { Casos, FaltanCasos } from '../piezas/respuesta.js';
import { Vendra, cuentas, dice } from '../piezas/vendra.js';
import { LosaCuentas } from './falta.js';
import { dictaAlAbrir } from './habla.js';

export const PASOS = [1, 2, 3, 4, 5];
const DIBUJO = { valoracion: 'papel', silencio: 'reloj', visita: 'casa', volver: 'calendario', noche: 'luna' };
/** La orden, en ficha: su dibujo, su frase, hasta dónde llega y cuántas veces. */
const FichaRegla = ({ r }) => html`<li class=${`regla-fila orden${r.estado === 'parada' ? ' parada' : ''}`}><button type="button" onClick=${() => ve('regla', r.regla)}><span class="orden-dibujo"><${Icono} de=${DIBUJO[r.dibujo] || 'orden'} tam="24" /></span><strong>${r.frase}</strong>
  <span class="orden-pie">${r.paso && r.estado === 'activa' ? html`<span class="escalera" aria-hidden="true">${PASOS.map((n) => html`<i key=${n} class=${n <= r.paso ? 'si' : ''} />`)}</span>` : null}<em>${estadoDe(r)}</em>${r.veces ? html`<b>${r.veces}<small>${t('regla.veces_corto')}</small></b>` : null}</span></button></li>`;
const estadoDe = (r) => (r.estado === 'parada' ? t('regla.parada') : r.estado === 'por_confirmar' ? t('regla.por_confirmar') : r.estado !== 'activa' ? t('regla.sin_activar') : r.prohibe ? t('regla.limite') : t(`paso.${r.paso}`));
export const FilaRegla = ({ r }) => html`<li class=${`regla-fila${r.estado === 'parada' ? ' parada' : ''}`}><button type="button" onClick=${() => ve('regla', r.regla)}>
  <strong>${r.frase}</strong><em>${r.estado === 'parada' ? t('regla.parada') : r.estado === 'por_confirmar' ? t('regla.por_confirmar') : r.estado !== 'activa' ? t('regla.sin_activar') : r.prohibe ? t('regla.limite') : t(`paso.${r.paso}`)}${r.veces ? ` · ${tn('regla.veces', r.veces)}` : ''}</em></button></li>`;

function Pregunta({ p, anonimo }) {
  const [ver, pon] = useState(false);
  return html`<section class="pregunta"><h2>${p.texto}</h2>
    <button type="button" class="enlace" aria-expanded=${ver} onClick=${() => pon(!ver)}>${tn('ensename.casos', p.casos.length)}<${Icono} de="baja" tam="16" /></button>
    ${ver && html`<${Casos} casos=${p.casos} anonimo=${anonimo} /><${FaltanCasos} de=${p} />`}
    <div class="pregunta-ideas">${(p.ideas || []).map((i) => html`<button type="button" key=${i} onClick=${() => { dictaAlAbrir(i); ve('habla', 'ensename', p.clase); }}>${i}</button>`)}</div>
    <${Boton} tipo="tinta" icono="micro" ancho onClick=${() => ve('habla', 'ensename', p.clase)}>${t('ensename.dime')}<//></section>`;
}

export function Veta() {
  const oficina = usaEstado().sesion?.yo.papel === 'direccion';
  const semana = usaDatos(puede('ensancha') || puede('avisos_semana') ? 'semana' : null);
  const reglas = usaDatos(puede('ordenes') ? 'reglas' : null);
  // Lo aprendido sale de las correcciones de cada agente: a dirección no se le enseña.
  const aprendido = usaDatos(puede('aprendido') || puede('orden') ? 'aprendido' : null);
  const ensename = usaDatos(puede('ensena') ? 'ensename' : null);
  const s = semana.datos;
  const ss = s?.semanas || [];
  const ultima = ss[ss.length - 1];
  const olvida = (x) => gesto({ texto: t('aprendido.olvidado'), manda: () => pide('POST', `aprendido/${encodeURIComponent(x.id)}/olvidar`) });
  const sinEntender = aprendido.datos?.sin_entender || [];
  return html`<div class="pagina veta"><${Cabecera} titulo=${t(oficina ? 'veta.titulo.oficina' : 'veta.titulo')} />
    ${!puede('ensancha') ? html`<${LosaCuentas}>${semana.datos && html`<p>${semana.datos.avisos == null ? t('semana.no_se') : tn('semana.avisos', semana.datos.avisos)}</p>`}
        <${Boton} tipo="piedra" ancho onClick=${() => ve('falta')}>${t('falta.entra')}<//><//>` : semana.cargando ? html`<${Cargando} filas="1" />` : ss.length > 1 ? html`<section class="losa"><h2>${tn('semana.hecho', ultima.sin_ti)}</h2>
      <p>${ultima.sin_ti > ss[0].sin_ti ? t('semana.antes', { n: ss[0].sin_ti, semanas: ss.length }) : t('semana.igual')}</p>
      <${Ensancha} semanas=${ss} rotuloTu=${t(oficina ? 'semana.equipo' : 'semana.tu')} rotuloVeta=${t(oficina ? 'semana.solas' : 'semana.veta')} /></section>`
      : html`<section class="losa losa-pronto"><h2>${t('semana.pronto')}</h2><p>${s?.motivo || t('semana.pronto.nota')}</p></section>`}
    ${ensename.datos?.preguntas?.[0] && html`<${Pregunta} key=${ensename.datos.preguntas[0].clase} p=${ensename.datos.preguntas[0]} anonimo=${oficina} />`}
    ${!puede('ordenes') ? html`<section class="tramo veta-hace"><h2>${t('reglas.titulo')}</h2><ul>${cuentas().hechas.map((x) => html`<li key=${x.id}>${dice(x.que)}</li>`)}</ul></section>`
      : html`<${Grupo} titulo=${t('reglas.titulo')} nota=${t('reglas.nota')}>
      ${reglas.cargando ? html`<${Cargando} filas="2" />` : reglas.error && !reglas.datos ? html`<${Tropiezo} ...${reglas} />` : html`<ul class=${puede('pisos') ? 'ordenes' : 'reglas'}>${(reglas.datos?.reglas || []).map((r) => html`<${puede('pisos') ? FichaRegla : FilaRegla} key=${r.regla} r=${r} />`)}</ul>
        ${!reglas.datos?.reglas?.length && html`<p class="nota-pie izquierda">${t('reglas.ninguna')}</p>`}`}
      ${puede('orden') && html`<${Boton} icono="micro" ancho onClick=${() => ve('habla')}>${t('reglas.nueva')}<//>`}<//>`}
    ${!oficina && puede('aprendido') && !!aprendido.datos?.aprendido?.length && html`<${Grupo} titulo=${t('aprendido.titulo')} nota=${t('aprendido.nota')}><ul class="aprendido">${aprendido.datos.aprendido.map((x, i) => html`<li key=${x.id || i}><div><strong>${x.texto}</strong>
        ${x.cita ? html`<${Cita} cita=${x.cita} />` : x.desde && html`<em>${t('aprendido.desde', { dia: fechaLarga(x.desde) })}</em>`}</div>
        ${x.id && html`<button type="button" class="enlace" onClick=${() => olvida(x)}>${t('aprendido.olvida')}</button>`}</li>`)}</ul><//>`}
    ${!!sinEntender.length && html`<${Grupo} titulo=${t('sin_entender.titulo')} nota=${t('sin_entender.nota')}><ul class="aprendido">${sinEntender.map((x, i) => html`<li key=${i}><div><strong>«${x.frase}»</strong><em>${fechaLarga(x.fecha)}</em></div></li>`)}</ul><//>`}
    <div class="veta-vendra"><${Vendra} ids=${['ordenes', 'prueba', 'para', 'escalon', 'ensaya', 'reanuda']} titulo=${t('vendra.ordenes')} />
      ${!oficina && html`<${Vendra} ids=${['aprendido', 'ensena', 'aprende', 'olvida']} titulo=${t('aprendido.titulo')} />`}
      <${Vendra} ids=${['avisos_semana', 'ensancha', 'sola']} titulo=${t('vendra.semana')} /></div>
  </div>`;
}
