// Clientes: una lista en tres grupos y un campo que busca y también responde.
import { html, useState, useMemo, useRef, useEffect } from '../vendor/preact-htm.js';
import { t, diasHasta } from '../nucleo/texto.js';
import { usaDatos, pide } from '../nucleo/datos.js';
import { puede } from '../nucleo/version.js';
import { ve, usaEstado } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Cabecera, Fila, Cargando, Tropiezo, Avatar, primero } from '../piezas/comunes.js';
import { Respuesta } from '../piezas/respuesta.js';
import { lineaDe } from '../piezas/piedra.js';
import { Vendra } from '../piezas/vendra.js';
import { Foto, pisoDe, usaCartera } from '../piezas/pisos.js';

const llano = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const pareceUnaPregunta = (s) => /\?|^(¿|qui[eé]n|qui |cu[aá]n|quan|qu[eéè] |d[oó]nde|who|what|when|how)/i.test(s.trim());
const DIAS_PARADO = 21;

/** Quien te necesita, en grande: su piso, su cara y qué pasa. */
const Retrato = ({ c }) => html`<button type="button" class="retrato" onClick=${() => ve('cliente', c.cliente)}><${Foto} de=${pisoDe(c.cliente)?.foto}><span class="foto-pie"><${Avatar} nombre=${c.nombre} tam="58" /></span><//>
  <strong>${c.nombre}</strong><em>${lineaDe(c)}</em></button>`;
/** Los demás, por la cara; en la esquina, su piso. */
const Cara = ({ c }) => html`<button type="button" class="cara" onClick=${() => ve('cliente', c.cliente)}><span class="cara-foto"><${Avatar} nombre=${c.nombre} tam="66" />${pisoDe(c.cliente)?.foto && html`<${Foto} de=${pisoDe(c.cliente).foto} />`}</span><strong>${primero(c.nombre)}</strong><em>${c.nombre.split(' ').slice(1).join(' ')}</em></button>`;

export function Clientes({ activo }) {
  const [q, ponQ] = useState('');
  const [respuesta, ponRespuesta] = useState(null);
  const [buscando, ponBuscando] = useState(false);
  const campo = useRef(null);
  const [enServidor, ponEnServidor] = useState('');
  const todos = usaDatos('clientes?limite=50');
  usaCartera(); // cada persona sale con su piso
  // Si no caben todos, quien busca es el servidor, en cuanto la persona para de escribir.
  const hayMas = !!(todos.datos?.siguiente || todos.datos?.tope_superado);
  useEffect(() => {
    const reloj = setTimeout(() => ponEnServidor(hayMas ? q.trim() : ''), 250);
    return () => clearTimeout(reloj);
  }, [q, hayMas]);
  const busca = usaDatos(enServidor ? `clientes?limite=50&q=${encodeURIComponent(enServidor)}` : null);
  const lista = enServidor ? busca : todos;
  const filas = lista.datos?.clientes || [];
  const deDireccion = usaEstado().sesion?.yo.papel === 'direccion';
  // Para dirección, lo que no lleva nadie va aparte: no está «al día», es que nadie lo mira.
  const sueltos = usaDatos(deDireccion ? 'decisiones' : null).datos?.decisiones;
  const s = llano(q.trim());
  const grupos = useMemo(() => {
    const g = { sin_nadie: [], necesitan: [], dia: [], parados: [] };
    const deNadie = new Set((sueltos || []).map((d) => d.cliente ?? d.asunto));
    for (const c of filas) {
      if (s && !llano(`${c.nombre} ${typeof c.quien_es === 'string' ? c.quien_es : ''}`).includes(s)) continue;
      if (deNadie.has(c.cliente)) g.sin_nadie.push(c);
      else if (c.estado === 'te_toca' || c.sin_contestar === true) g.necesitan.push(c);
      else if (c.ultimo && diasHasta(c.ultimo) < -DIAS_PARADO) g.parados.push(c);
      else g.dia.push(c);
    }
    return g;
  }, [filas, s, sueltos]);
  const nada = s && !Object.values(grupos).some((g) => g.length);

  const pregunta = async (e) => {
    e?.preventDefault();
    if (!q.trim()) return;
    campo.current?.blur();
    if (!puede('pregunta')) return;
    ponBuscando(true);
    try {
      ponRespuesta({ texto: q.trim(), datos: await pide('POST', 'preguntas', { texto: q.trim() }) });
    } catch (error) {
      ponRespuesta({ texto: q.trim(), error });
    }
    ponBuscando(false);
  };
  const limpia = () => { ponQ(''); ponRespuesta(null); campo.current?.focus(); };
  // Al buscar, en línea: ahí lo que ayuda es leer qué quiere cada uno.
  const enFotos = puede('pisos') && !deDireccion && !s;
  const grupo = (clave, cs) => (enFotos && cs.length ? html`<section class=${`grupo grupo-${clave}`}><header><h2>${t(`clientes.${clave}`)}</h2></header>
    ${clave === 'necesitan' ? html`<div class="tira estante">${cs.map((c) => html`<${Retrato} key=${c.cliente} c=${c} />`)}</div>` : html`<div class="caras-todas">${cs.map((c) => html`<${Cara} key=${c.cliente} c=${c} />`)}</div>`}</section>` : grupoEnLinea(clave, cs));
  const grupoEnLinea = (clave, cs) => !!cs.length && html`<section class="grupo"><header><h2>${t(`clientes.${clave}`)}</h2></header>
    <ul>${cs.map((c) => html`<${Fila} key=${c.cliente} nombre=${c.nombre} texto=${lineaDe(c) || (clave === 'sin_nadie' && c.sin_contestar === true && t('decide.sin_contestar'))} onClick=${() => ve('cliente', c.cliente)} />`)}</ul></section>`;

  return html`<div class=${`pagina clientes${activo ? ' con-ficha' : ''}`}><${Cabecera} titulo=${t('clientes.titulo')} nota=${deDireccion && t('clientes.direccion')} />
    <form class="busca" role="search" onSubmit=${pregunta}><${Icono} de="busca" tam="22" />
      <input id="busca" ref=${campo} type="search" enterkeyhint="search" autocomplete="off" aria-label=${t('clientes.busca')} placeholder=${t('clientes.busca')} value=${q}
        onInput=${(e) => { ponQ(e.target.value); ponRespuesta(null); }} />
      ${q && html`<button type="button" class="busca-limpia" onClick=${limpia} aria-label=${t('clientes.limpia')}><${Icono} de="cierra" tam="20" /></button>`}</form>
    ${s && puede('pregunta') && !respuesta && (pareceUnaPregunta(q) || nada) && html`<button type="button" class="pregunta-a-veta" disabled=${buscando} onClick=${pregunta}><${Icono} de="pregunta" tam="22" /><span>${t('clientes.pregunta', { q: q.trim() })}</span><${Icono} de="sigue" tam="18" /></button>`}
    ${respuesta ? (respuesta.error ? html`<${Tropiezo} error=${respuesta.error} recarga=${pregunta} />` : html`<${Respuesta} datos=${respuesta.datos} />`)
      : lista.cargando ? html`<${Cargando} filas="6" />`
      : lista.error && !filas.length ? html`<${Tropiezo} ...${lista} />`
      : html`${grupo('sin_nadie', grupos.sin_nadie)}${grupo('necesitan', grupos.necesitan)}${grupo('dia', grupos.dia)}${grupo('parados', grupos.parados)}
          ${nada && !pareceUnaPregunta(q) && html`<div class="vacio"><h2>${t('clientes.nadie')}</h2></div>`}
          ${!s && !filas.length && html`<div class="vacio"><h2>${t('clientes.vacio')}</h2><p>${t('clientes.vacio.nota')}</p></div>`}
          ${lista.datos?.siguiente && html`<p class="nota-pie">${t('clientes.mas')}</p>`}
          <${Vendra} ids=${['pregunta', 'encaja']} clase="hondo" />`}
  </div>`;
}
