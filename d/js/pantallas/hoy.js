// Hoy (agente): una cosa cada vez. El primer asunto abierto; el resto, en una línea.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, saludo, dia, hora, porQue, diasHasta } from '../nucleo/texto.js';
import { usaDatos, pide, gesto, refresca } from '../nucleo/datos.js';
import { usaEstado, quieto, avisa, salida } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Cabecera, Avatar, Boton, Cita, Fila, Cargando, Tropiezo, primero } from '../piezas/comunes.js';
import { puede } from '../nucleo/version.js';
import { Piedra, Losa, lineaDe } from '../piezas/piedra.js';
import { Vendra } from '../piezas/vendra.js';
import { usaRecados, Recados } from './recados.js';
import { pisoDe, Foto, VisitaFoto, CercaDeFirma } from '../piezas/pisos.js';

const ocultas = new Set(); // lo recién cerrado que aún espera su «Deshacer»
let elegida = salida.ultima(); // si salió a escribir a alguien, al volver sigue delante

/** La tarjeta que toca, a la vista y con el foco en su titular: nunca se envía sin ver a quién. */
export const alTitular = () => requestAnimationFrame(() => {
  const caja = document.querySelector('.hoy-ahora');
  caja?.scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'start' });
  caja?.querySelector('[data-titular]')?.focus({ preventScroll: true });
});

/** Lo que vigila Veta: se abre en el sitio, con su frase, y se cierra con un toque. */
export function Vigilado({ x, conHilo = true }) {
  const [abierto, pon] = useState(false);
  const cierra = (como) => gesto({
    texto: t(como === 'cumplida' ? 'vigilo.cumplido' : 'vigilo.cerrado'),
    manda: () => pide('POST', `vigilo/${encodeURIComponent(x.id)}/cerrar`, { como, ...(como === 'ya_no_aplica' ? { motivo: t('vigilo.motivo') } : {}) }),
  });
  const cuando = x.cuando && (x.vencida ? t('vigilo.vencio', { dia: dia(x.cuando) }) : dia(x.cuando));
  return html`<li class=${`fila vigila${abierto ? ' abierta' : ''}`}>
    <button type="button" class="fila-toca" aria-expanded=${abierto} onClick=${() => pon(!abierto)}>
      ${conHilo && html`<${Avatar} nombre=${x.nombre} />`}
      <span class="fila-texto">${conHilo ? html`<strong>${x.nombre || t(x.cliente ? 'sin_nombre' : 'vigilo.para_ti')}</strong><em>${x.linea}</em>` : html`<strong class="suave">${x.linea}</strong>`}</span>
      ${cuando && html`<time class=${x.vencida ? 'tono-mal' : ''}>${cuando}</time>`}</button>
    ${abierto && html`<div class="vigila-dentro">${x.cita && html`<${Cita} cita=${x.cita} mia=${x.de === 'yo'} />`}
      ${!!x.puede?.length && html`<div class="vigila-acciones"><${Boton} tipo="tinta" icono="hecho" onClick=${() => cierra('cumplida')}>${t('vigilo.hecho')}<//>
        <${Boton} onClick=${() => cierra('ya_no_aplica')}>${t('vigilo.no_aplica')}<//></div>`}</div>`}</li>`;
}

/** Lo siguiente, en foto: el piso del que se habla, la cara y una línea. */
const Asunto = ({ x, onClick }) => html`<li><button type="button" class="asunto" onClick=${onClick}><${Foto} de=${pisoDe(x.id).foto}><span class="foto-pie"><${Avatar} nombre=${x.nombre} tam="44" /></span><//>
  <strong>${x.nombre}</strong><em>${lineaDe(x)}</em></button></li>`;

/** Quien te espera y lo que ya venció es para hacer: no va en «no tienes que acordarte». */
export const teToca = (x) => x.clase === 'espera' || x.vencida;

export function Hoy() {
  const { sesion } = usaEstado();
  const [, pinta] = useState(0);
  const repinta = () => pinta((n) => n + 1);
  const hoy = usaDatos('hoy');
  const vigilo = usaDatos(puede('vigilo') ? 'vigilo' : null);
  const recados = usaRecados();
  const hecho = usaDatos(puede('hechas') ? 'hoy/hecho' : null);
  const cuenta = usaDatos(puede('hechas') ? null : 'veta-hoy');
  const agenda = usaDatos(puede('agenda') ? 'agenda' : null);
  const operaciones = usaDatos(puede('operaciones') ? 'operaciones' : null);
  const [verHecho, ponVerHecho] = useState(false);
  const [verVigilo, ponVerVigilo] = useState(false);

  if (hoy.cargando) return html`<div class="pagina"><${Cabecera} titulo=${saludo(primero(sesion?.yo.nombre))} /><${Cargando} /></div>`;
  if (!hoy.datos) return html`<div class="pagina"><${Cabecera} titulo=${saludo(primero(sesion?.yo.nombre))} /><${Tropiezo} ...${hoy} /></div>`;

  // Lo que el servidor ya no sirve deja de estar oculto: si vuelve (lo dejado para mañana), se ve sin recargar.
  for (const id of ocultas) if (!hoy.datos.tarjetas.some((x) => x.id === id)) ocultas.delete(id);
  const quedan = hoy.datos.tarjetas.filter((x) => !ocultas.has(x.id));
  const primera = quedan.find((x) => x.id === elegida) || quedan[0];
  const resto = quedan.filter((x) => x !== primera);
  const enTarjeta = new Set(hoy.datos.tarjetas.map((x) => x.cita?.mensaje).filter(Boolean)); // lo de una tarjeta no se repite abajo
  const abiertas = (vigilo.datos?.cosas || []).filter((x) => !enTarjeta.has(x.cita?.mensaje));
  const pendientes = abiertas.filter(teToca);
  const cosas = abiertas.filter((x) => !teToca(x));
  const hechas = hecho.datos?.hechas || [];
  const visita = agenda.datos?.visitas.find((v) => v.fecha && diasHasta(v.fecha) === 0);
  const cerca = operaciones.datos?.operaciones.find((o) => o.paso >= 4);
  const enFoto = resto.filter((x) => pisoDe(x.id)?.foto);
  const enLinea = resto.filter((x) => !enFoto.includes(x));
  const elige = (id) => {
    elegida = id;
    repinta();
    alTitular();
  };

  // Se manda en el acto: es volver atrás. Si no se puede, se dice por qué y se relee lo que hay.
  const vuelveAtras = async (id) => {
    try {
      const r = await pide('POST', `hoy/${encodeURIComponent(id)}/deshacer`);
      ocultas.delete(id);
      elegida = id;
      avisa(t(r?.sin_duena ? 'hoy.deshecho_sin_duena' : 'hoy.deshecho'));
    } catch (e) {
      avisa(porQue(e), { tono: 'mal' });
    }
    refresca();
  };

  return html`<div class="pagina hoy">
    <${Cabecera} titulo=${saludo(primero(sesion?.yo.nombre))} nota=${quedan.length || !(pendientes.length || recados.hoy.length) ? tn('hoy.esperan', quedan.length) : ''} />
    <${Recados} filas=${recados.hoy} titulo=${t('recado.hoy')} cierra=${recados.cierra} />
    ${recados.error && !recados.datos && html`<${Tropiezo} ...${recados} />`}
    <div class="hoy-ahora">${primera
      ? html`<${Piedra} conFoto key=${primera.id} tarjeta=${primera} alCerrar=${(id) => { ocultas.add(id); elegida = null; repinta(); alTitular(); }} alAbrir=${(id) => { ocultas.delete(id); elegida = id; repinta(); }} alUsar=${(id) => { elegida = id; }} />`
      : html`<${Losa} clase="piedra-fin" arriba=${html`<h2 data-titular tabindex="-1">${t(pendientes.length || recados.hoy.length ? 'hoy.queda' : 'hoy.fin')}</h2>`}
          abajo=${pendientes.length ? html`<h2>${t('hoy.queda.dos')}</h2>` : recados.hoy.length ? html`<h2>${t('hoy.queda.recados')}</h2>` : html`<h2>${t('hoy.fin.dos')}</h2><p>${tn('hoy.en_marcha', cosas.length)}</p>`} />`}</div>
    <div class="hoy-lista">
      ${visita && html`<section class="tramo"><h2>${t('hoy.visita')}</h2><${VisitaFoto} v=${visita} a="agenda" /></section>`}
      ${!!(resto.length + pendientes.length) && html`<section class="tramo"><h2>${t('hoy.despues')}</h2>${!!enFoto.length && html`<ul class="asuntos">${enFoto.map((x) => html`<${Asunto} key=${x.id} x=${x} onClick=${() => elige(x.id)} />`)}</ul>`}<ul>${enLinea.map((x) => html`<${Fila} key=${x.id} nombre=${x.nombre} texto=${lineaDe(x)} onClick=${() => elige(x.id)} />`)}
        ${pendientes.map((x) => html`<${Vigilado} key=${x.id || `${x.cliente}-${x.clase}`} x=${x} />`)}</ul></section>`}
      ${cerca && html`<section class="tramo"><h2>${t('operaciones.cerca')}</h2><${CercaDeFirma} o=${cerca} /></section>`}
      ${!!cosas.length && html`<section class="tramo callado"><h2><button type="button" class="pliega vigilo-toca" aria-expanded=${verVigilo} onClick=${() => ponVerVigilo(!verVigilo)}>${t('vigilo.titulo')} <span>${cosas.length}</span><${Icono} de="baja" tam="18" /></button></h2>
        ${verVigilo && html`<p class="tramo-nota">${t('vigilo.nota')}</p><ul>${cosas.map((x) => html`<${Vigilado} key=${x.id} x=${x} />`)}</ul>`}</section>`}
      ${!!hechas.length && html`<section class="tramo callado hecho"><button type="button" class="pliega hecho-toca" aria-expanded=${verHecho} onClick=${() => ponVerHecho(!verHecho)}>${tn('hoy.hecho', hechas.length)}<${Icono} de="baja" tam="18" /></button>
        ${verHecho && html`<ul>${hechas.map((x) => html`<${Fila} key=${x.id} nombre=${x.nombre} texto=${x.texto} dato=${hora(x.fecha)}>
          ${x.puede_deshacer && html`<button type="button" class="fila-deshacer" aria-label=${`${t('deshacer')}: ${x.nombre || t('sin_nombre')}`} onClick=${() => vuelveAtras(x.id)}>${t('deshacer')}</button>`}<//>`)}</ul>`}</section>`}
      ${!!cuenta.datos?.cerradas && html`<p class="hecho-dicho">${tn('hoy.cerradas', cuenta.datos.cerradas)}</p>`}
      <${Recados} filas=${recados.proximas} titulo=${t('recado.proximas')} cierra=${recados.cierra} />
      <${Vendra} ids=${['vigilo']} titulo=${t('vigilo.titulo')} clase="hondo" /><${Vendra} ids=${['hechas', 'aviso_manana', 'titular']} clase="hondo" />
    </div></div>`;
}
