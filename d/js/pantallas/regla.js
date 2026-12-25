// Una regla: cómo se la pediste, en qué escalón está, qué hace y en qué casos ha saltado.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, fechaLarga, porQue } from '../nucleo/texto.js';
import { usaDatos, pide, gesto, refresca, olvida } from '../nucleo/datos.js';
import { puede, CONECTADA, FUNCIONAL } from '../nucleo/version.js';
import { avisa, usaEstado, sustituye, abreHoja, cierraHoja, confirmaPendiente, recogeAviso } from '../nucleo/estado.js';
import { Barra, Boton, Cargando, Tropiezo, Grupo, primero } from '../piezas/comunes.js';
import { Casos, FaltanCasos } from '../piezas/respuesta.js';
import { Hilo } from '../piezas/veta.js';
import { Vendra } from '../piezas/vendra.js';
import { PASOS } from './veta.js';

export const Entendido = ({ e }) => html`<dl class="entendido">${[['cuando', e.cuando], ['comprueba', e.comprueba], ['hace', e.hace], ['excepto', (e.excepto || []).map((x) => x.nombre || x.texto || x).join(', ') || null], ['ademas', (e.ademas || []).join('. ') || null]]
  .filter(([, v]) => v).map(([k, v]) => html`<div key=${k}><dt>${t(`regla.${k}`)}</dt><dd>${v}</dd></div>`)}</dl>`;

/** Lo que se espera de una regla antes de ponerla en marcha: una frase con cuatro huecos ya rellenos. Cambia `de`. */
export function Vara({ de }) {
  const hueco = (k, clave) => html`<input id=${`vara-${k}`} type="number" inputmode="numeric" min=${k === 'falsos_positivos_max' ? 0 : 1} max="99" aria-label=${t(clave)} value=${de[k]} onInput=${(e) => { de[k] = Number(e.target.value); }} />`;
  return html`<div class="vara"><h3>${t('vara.titulo')}</h3><p>${t('vara.f1')} ${hueco('denominador_previsto', 'vara.casos')} ${t('vara.f2')} ${hueco('disparos_esperados', 'vara.veces')}${t('vara.f3')} ${hueco('aciertos_minimos', 'vara.aciertos')} ${t('vara.f4')} ${hueco('falsos_positivos_max', 'vara.fallos')} ${t('vara.f5')}</p></div>`;
}

/** Los casos que la orden ha visto pasar. Cero casos no quiere decir que no haya pasado nada: se dice desde cuándo mira. */
function Ensayo({ e, anonimo }) {
  return html`<${Grupo} clase="ensayo" titulo=${t('ensayo.titulo')} nota=${e.desde && t('ensayo.desde', { dia: fechaLarga(e.desde) })}>
    ${!e.se_apunta ? html`<p class="nota-pie izquierda">${t('ensayo.no_se_apunta')}</p>`
      : e.casos.length ? html`<p class="nota-pie izquierda">${t('ensayo.habria', { hace: e.hace })}</p><${Casos} casos=${e.casos} anonimo=${anonimo} />`
        : html`<p class="nota-pie izquierda">${t('ensayo.ninguno')}</p>`}
    ${e.se_apunta && html`<p class="nota-pie izquierda">${t('ensayo.directo')}</p>`}
    <${FaltanCasos} de=${e} />
    ${e.sin_cita > 0 && html`<p class="nota-pie izquierda">${tn('ensayo.sin_cita', e.sin_cita)}</p>`}<//>`;
}

export function Regla({ id }) {
  const { sesion } = usaEstado();
  const r = usaDatos(`reglas/${encodeURIComponent(id)}`);
  const [probando, pon] = useState(false);
  const [prueba, ponPrueba] = useState(null); // lo que salió al probarla, si el servidor no lo guarda
  const direccion = sesion?.yo.papel === 'direccion';
  // Lo que ha visto desde que está en marcha: solo lo pide quien puede subirla, y solo si el servidor dice qué cabe (`puede`).
  const visto = usaDatos(direccion && r.datos?.puede && r.datos.estado === 'activa' && !r.datos.prohibe && puede('escalon') ? `reglas/${encodeURIComponent(id)}/evidencia` : null).datos;
  // Lo que ha visto desde que está en marcha: no es un ensayo (la capacidad `ensaya` sigue por construir). En la demostración congelada no está.
  const ensayo = usaDatos(r.datos?.estado === 'activa' && !r.datos.prohibe && !(FUNCIONAL && !CONECTADA) ? `reglas/${encodeURIComponent(id)}/ensayo` : null, r.pidiendo);
  if (r.cargando) return html`<div class="pagina"><${Barra} padre="veta" /><${Cargando} /></div>`;
  if (!r.datos) return html`<div class="pagina"><${Barra} padre="veta" /><${Tropiezo} ...${r} /></div>`;
  const x = r.datos;
  const probada = x.probada != null;
  // Qué se le puede hacer ahora: si el servidor lo dice, manda él.
  const cabe = (gestoDe) => (x.puede ? x.puede.includes(gestoDe) : { confirmar: x.estado === 'por_confirmar', probar: !['activa', 'parada', 'por_confirmar'].includes(x.estado) && !probada, activar: !['activa', 'parada', 'por_confirmar'].includes(x.estado) && probada, reanudar: x.estado === 'parada' && (!x.oficina || direccion), excepcion: !x.oficina, parar: x.estado === 'activa' && (!x.oficina || direccion), subir: direccion && x.estado === 'activa' && x.paso < 4 }[gestoDe]);
  const casos = prueba?.casos || x.casos || [];
  // Un caso no sale dos veces: los que ya están arriba no se repiten abajo, y si estaban todos, sobra el apartado.
  const arriba = new Set(casos.map((c) => c.cita?.mensaje).filter(Boolean));
  const callados = ensayo.datos?.casos.filter((c) => !arriba.has(c.cita?.mensaje));
  const ensaya = callados && (callados.length || !ensayo.datos.casos.length) && { ...ensayo.datos, casos: callados };
  // Sin esto, una orden que no está en marcha y sin botones parecería que ya actúa.
  const parada = x.estado !== 'activa' && t(x.estado === 'parada' ? 'regla.parada' : x.estado === 'por_confirmar' ? 'regla.por_confirmar' : 'regla.sin_activar');
  // Lo que se pide ahora da por buena la anterior: su «Deshacer» ya no tiene sentido en pantalla.
  const intenta = async (hace) => {
    confirmaPendiente();
    recogeAviso();
    pon(true);
    try { await hace(); refresca('reglas'); } catch (e) { avisa(porQue(e), { tono: 'mal' }); }
    pon(false);
  };
  const laPrueba = () => intenta(async () => ponPrueba(await pide('POST', `reglas/${encodeURIComponent(id)}/probar`)));
  const confirma = () => intenta(() => pide('POST', `reglas/${encodeURIComponent(id)}/confirmar`));
  const activa = () => gesto({ texto: t('regla.activada'), manda: () => pide('POST', `reglas/${encodeURIComponent(id)}/activar`, prueba?.vara || {}) });
  const para = () => gesto({ texto: t('regla.parada.aviso'), manda: () => pide('POST', `reglas/${encodeURIComponent(id)}/parar`) });
  // Una parada no se enciende: vuelve como versión nueva, y esa se confirma, se prueba y se pone en marcha.
  const reanuda = () => intenta(async () => {
    const r2 = await pide('POST', `reglas/${encodeURIComponent(id)}/reanudar`);
    if (!r2?.regla) return;
    if (r2.regla === id) return refresca(`reglas/${encodeURIComponent(id)}`);
    await sustituye('regla', r2.regla);
    olvida(`reglas/${encodeURIComponent(id)}`);
  });
  // Si el servidor contesta con una versión nueva, es esa la que hay que confirmar.
  const conEste = (c) => gesto({ texto: t(FUNCIONAL ? 'regla.con_este.confirma' : 'regla.con_este.aviso', { nombre: primero(c.nombre) }), manda: async () => {
    const r2 = await pide('POST', `reglas/${encodeURIComponent(id)}/excepcion`, { mensaje: c.cita.mensaje });
    if (!r2?.regla || r2.regla === id) return;
    await sustituye('regla', r2.regla);
    olvida(`reglas/${encodeURIComponent(id)}`);
  } });
  const sube = () => gesto({ texto: t('regla.subida'), manda: () => pide('POST', `reglas/${encodeURIComponent(id)}/peldano`, { paso: x.paso + 1 }) });
  const casosVistos = () => abreHoja({
    titulo: t('decide.pasaria', { paso: t(`paso.${x.paso + 1}`) }), nota: t(`paso.${x.paso + 1}.nota`),
    cuerpo: html`<div class="regla-vistos"><h3>${tn('regla.vistos', visto.casos.length)}</h3>${visto.predicho && html`<p class="hoja-nota">${t('regla.esperabas', { n: visto.predicho.disparos_esperados, m: visto.predicho.denominador_previsto })}</p>`}
      <${Casos} casos=${visto.casos} anonimo /><${Boton} tipo="tinta" ancho onClick=${() => { cierraHoja(); sube(); }}>${t('regla.sube')}<//></div>`,
  });
  // Sube con los casos delante: sin ninguno todavía, o con alguno que no se puede leer, se dice y no se ofrece.
  const alSiguiente = !direccion ? 'regla.siguiente.pide' : !x.puede || (visto?.puede && visto.casos.length) ? 'regla.siguiente' : x.estado !== 'activa' ? 'regla.siguiente.sin_activar' : !visto ? null : `regla.siguiente.${visto.motivo || 'sin_casos'}`;
  return html`<div class="pagina regla"><${Barra} padre="veta" titulo="" />
    <header class="regla-frase"><h1>«${x.frase.replace(/[.]$/, '')}»</h1><p>${t(x.por && !direccion ? 'regla.origen_tuya' : 'regla.origen', { dia: fechaLarga(x.dictada) })}${x.veces ? ` ${tn('regla.desde_entonces', x.veces)}` : ''}</p>${parada && html`<p class="regla-estado"><strong>${parada}</strong>${x.estado === 'por_confirmar' && html`. ${t('regla.por_confirmar.nota')}`}${x.prohibe && x.estado !== 'parada' && html`${x.estado === 'por_confirmar' ? ' ' : '. '}<span class="sin-prohibir">${t('regla.sin_prohibir')}</span>`}</p>`}</header>
    ${x.paso && !x.prohibe && html`<section class="escalera"><ol>${PASOS.map((n) => html`<li key=${n} class=${n < x.paso ? 'antes' : n === x.paso ? 'ahora' : 'luego'} aria-current=${n === x.paso ? 'step' : null}>
      ${n < 5 && html`<${Hilo} semilla=${`e${id}${n}`} modo=${n < x.paso ? 'llena' : 'punteada'} grosor=${2.6 + n * 1.2} eje=${15} />`}<i /><span><strong>${t(`paso.${n}`)}</strong>${n === x.paso && html`<em>${t(`paso.${n}.nota`)}</em>`}${n === x.paso + 1 && n < 5 && alSiguiente && html`<em>${t(alSiguiente)}</em>`}</span>
      ${cabe('subir') && n === x.paso + 1 && (!x.puede ? html`<${Boton} tipo="tinta" onClick=${sube}>${t('regla.sube')}<//>` : !!visto?.casos.length && html`<${Boton} tipo="tinta" onClick=${casosVistos}>${t('decide.casos')}<//>`)}</li>`)}</ol></section>`}
    <${Entendido} e=${direccion ? { ...x, excepto: [] } : x} />
    ${cabe('confirmar') && html`<div class="regla-activa"><${Boton} tipo="tinta" icono="hecho" ancho disabled=${probando} onClick=${confirma}>${t('prueba.confirma')}<//></div>`}
    ${cabe('reanudar') && html`<div class="regla-activa"><${Boton} tipo="tinta" ancho disabled=${probando} onClick=${reanuda}>${t('regla.vuelve')}<//></div>`}
    ${cabe('probar') && !prueba && !cabe('activar') && html`<div class="regla-activa"><${Boton} tipo=${x.estado === 'activa' ? 'linea' : 'tinta'} ancho disabled=${probando} onClick=${laPrueba}>${t(x.estado === 'activa' ? 'regla.ver_casos' : 'regla.prueba')}<//></div>`}
    ${cabe('activar') && html`<div class="regla-activa">${x.puede && !prueba ? html`<${Boton} tipo="tinta" ancho disabled=${probando} onClick=${laPrueba}>${t('regla.prueba')}<//>` : html`${prueba?.vara && !x.prohibe && html`<${Vara} de=${prueba.vara} />`}<${Boton} tipo="tinta" icono="hecho" ancho onClick=${activa}>${t('regla.activa')}<//>`}</div>`}
    ${prueba && !casos.length && !prueba.ocultos && html`<p class="nota-pie">${t('habla.casos.ninguno')}</p>`}
    ${!!casos.length && html`<${Grupo} titulo=${tn('regla.casos', casos.length)} nota=${t('regla.casos.nota')}><${Casos} casos=${casos} anonimo=${direccion} accion=${(c) => !direccion && cabe('excepcion') && html`<button type="button" class="enlace" onClick=${() => conEste(c)}>${t('regla.con_este')}</button>`} /><//>`}
    ${prueba && html`<${FaltanCasos} de=${prueba} />`}
    ${ensaya && html`<${Ensayo} e=${ensaya} anonimo=${direccion} />`}
    ${ensayo.error && html`<${Tropiezo} ...${ensayo} />`}
    ${cabe('parar') && html`<div class="regla-para"><${Boton} icono="para" ancho onClick=${para}>${t('regla.para')}<//><p class="nota-pie">${t('regla.para.nota')}</p></div>`}
    ${x.oficina && !direccion && html`<p class="nota-pie">${t('regla.de_oficina')}</p>`}
    <${Vendra} ids=${['tiempos', 'ensaya', 'reanuda']} />
  </div>`;
}
