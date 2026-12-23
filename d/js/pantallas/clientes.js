// Clientes: una lista en tres grupos y un campo que busca y también responde.
import { html, useState, useMemo, useRef } from '../vendor/preact-htm.js';
import { t, breve, diasHasta } from '../nucleo/texto.js';
import { usaDatos, pide, CONECTADA } from '../nucleo/datos.js';
import { ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Cabecera, Fila, Cargando, Tropiezo, Boton } from '../piezas/comunes.js';
import { Respuesta } from '../piezas/respuesta.js';

const llano = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const pareceUnaPregunta = (s) => /\?|^(¿|qui[eé]n|qui |cu[aá]n|quan|qu[eéè] |d[oó]nde|who|what|when|how)/i.test(s.trim());
const DIAS_PARADO = 21;

export function Clientes({ activo }) {
  const [q, ponQ] = useState('');
  const [respuesta, ponRespuesta] = useState(null);
  const [buscando, ponBuscando] = useState(false);
  const campo = useRef(null);
  const lista = usaDatos('clientes?limite=50');
  const filas = lista.datos?.clientes || [];
  const s = llano(q.trim());
  const grupos = useMemo(() => {
    const g = { necesitan: [], dia: [], parados: [] };
    for (const c of filas) {
      if (s && !llano(`${c.nombre} ${typeof c.quien_es === 'string' ? c.quien_es : ''}`).includes(s)) continue;
      if (c.estado === 'te_toca' || c.sin_contestar === true) g.necesitan.push(c);
      else if (c.ultimo && diasHasta(c.ultimo) < -DIAS_PARADO) g.parados.push(c);
      else g.dia.push(c);
    }
    return g;
  }, [filas, s]);
  const nada = s && !grupos.necesitan.length && !grupos.dia.length && !grupos.parados.length;

  const pregunta = async (e) => {
    e?.preventDefault();
    if (!q.trim()) return;
    campo.current?.blur();
    ponBuscando(true);
    try {
      ponRespuesta({ texto: q.trim(), datos: await pide('POST', 'preguntas', { texto: q.trim() }) });
    } catch (error) {
      ponRespuesta({ texto: q.trim(), error });
    }
    ponBuscando(false);
  };
  const limpia = () => { ponQ(''); ponRespuesta(null); campo.current?.focus(); };
  const linea = (c) => (CONECTADA ? (c.sin_contestar ? t('clientes.sin_contestar') : c.estado ? t('clientes.preparado') : null) : c.motivo || c.quien_es);
  const grupo = (clave, cs) => !!cs.length && html`<section class="grupo"><header><h2>${t(`clientes.${clave}`)}</h2></header>
    <ul>${cs.map((c) => html`<${Fila} key=${c.cliente} nombre=${c.nombre} texto=${linea(c)} dato=${c.ultimo && breve(c.ultimo)} onClick=${() => ve('cliente', c.cliente)} />`)}</ul></section>`;

  return html`<div class=${`pagina clientes${activo ? ' con-ficha' : ''}`}><${Cabecera} titulo=${t('clientes.titulo')} />
    <form class="busca" role="search" onSubmit=${pregunta}><${Icono} de="busca" tam="22" />
      <input id="busca" ref=${campo} type="search" enterkeyhint="search" autocomplete="off" aria-label=${t('clientes.busca')} placeholder=${t('clientes.busca')} value=${q}
        onInput=${(e) => { ponQ(e.target.value); ponRespuesta(null); }} />
      ${q && html`<button type="button" class="busca-limpia" onClick=${limpia} aria-label=${t('clientes.limpia')}><${Icono} de="cierra" tam="20" /></button>`}</form>
    ${s && !respuesta && (pareceUnaPregunta(q) || nada) && html`<button type="button" class="pregunta-a-veta" disabled=${buscando} onClick=${pregunta}><${Icono} de="pregunta" tam="22" /><span>${t('clientes.pregunta', { q: q.trim() })}</span><${Icono} de="sigue" tam="18" /></button>`}
    ${respuesta ? (respuesta.error ? html`<${Tropiezo} error=${respuesta.error} recarga=${pregunta} />` : html`<${Respuesta} datos=${respuesta.datos} />`)
      : lista.cargando ? html`<${Cargando} filas="6" />`
      : lista.error && !filas.length ? html`<${Tropiezo} ...${lista} />`
      : html`${grupo('necesitan', grupos.necesitan)}${grupo('dia', grupos.dia)}${grupo('parados', grupos.parados)}
          ${nada && html`<div class="vacio"><h2>${t('clientes.nadie')}</h2></div>`}
          ${!s && !filas.length && html`<div class="vacio"><h2>${t('clientes.vacio')}</h2><p>${t('clientes.vacio.nota')}</p></div>`}
          ${lista.datos?.siguiente && html`<p class="nota-pie">${t('clientes.mas')}</p>`}`}
  </div>`;
}
export { Boton };
