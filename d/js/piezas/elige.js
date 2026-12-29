// Elegir con la vista: una cara, la foto de un piso, un día de la tira y una hora. Nada de esto se escribe.
import { html, useState, useRef, useEffect } from '../vendor/preact-htm.js';
import { t, tn, diaDeTira, diasHasta, hora as horaDe } from '../nucleo/texto.js';
import { usaDatos, quedan } from '../nucleo/datos.js';
import { ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Boton, Cargando, Tropiezo } from './comunes.js';
import { Foto, PorTandas } from './pisos.js';

const llano = (s) => (typeof s === 'string' ? s : '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const SOBRAN = 12; // a partir de aquí, buscar cuesta menos que mirar

/** Una tira de días que se tocan: el punto dice cuáles tienen visita. */
export function Tira({ visitas = [], elegido, alElegir, desde = 0, dias = 14, suelta = true }) {
  const tira = useRef(null);
  const con = new Map();
  for (const v of visitas) if (v.fecha) con.set(diasHasta(v.fecha), (con.get(diasHasta(v.fecha)) || 0) + 1);
  useEffect(() => { tira.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [elegido]);
  return html`<div class="tira dias" ref=${tira}>${Array.from({ length: dias }, (_, i) => {
    const n = desde + i;
    const [semana, numero, larga] = diaDeTira(n);
    return html`<button type="button" key=${n} class=${con.has(n) ? 'con-visita' : ''} aria-pressed=${elegido === n} aria-label=${`${larga}${con.has(n) ? `, ${tn('visitas.n', con.get(n))}` : ''}`} onClick=${() => alElegir(suelta && elegido === n ? null : n)}><em>${n ? semana : t('fecha.hoy')}</em><b>${numero}</b></button>`;
  })}</div>`;
}

const Buscador = ({ q, pon, rotulo }) => html`<label class="busca"><${Icono} de="busca" tam="20" /><span class="solo-lector">${rotulo}</span><input type="search" autocomplete="off" placeholder=${rotulo} value=${q} onInput=${(e) => pon(e.target.value)} /></label>`;

/** Las caras de sus clientes. `antes` van delante: son las que ya tienen que ver con el piso. */
export function EligeCara({ antes = [], quita = [], elegida, alElegir }) {
  const [q, pon] = useState('');
  const [enServidor, ponEnServidor] = useState('');
  const todas = usaDatos('clientes?limite=50');
  const hayMas = !!(todas.datos?.siguiente || todas.datos?.tope_superado);
  useEffect(() => { const r = setTimeout(() => ponEnServidor(hayMas ? q.trim() : ''), 250); return () => clearTimeout(r); }, [q, hayMas]);
  const busca = usaDatos(enServidor ? `clientes?limite=50&q=${encodeURIComponent(enServidor)}` : null);
  const x = enServidor ? busca : todas;
  if (!x.datos) return x.cargando ? html`<${Cargando} filas="2" />` : html`<${Tropiezo} ...${x} />`;
  const orden = new Map(antes.map((c, i) => [c.cliente, i - antes.length]));
  const caras = x.datos.clientes.filter((c) => !quita.includes(c.cliente) && llano(c.nombre).includes(llano(q.trim()))).sort((a, b) => (orden.get(a.cliente) || 0) - (orden.get(b.cliente) || 0));
  return html`${(hayMas || x.datos.clientes.length > SOBRAN || q) && html`<${Buscador} q=${q} pon=${pon} rotulo=${t('elige.busca_persona')} />`}
    <div class="caras-todas">${caras.map((c) => html`<button type="button" class="cara" key=${c.cliente} aria-pressed=${c.cliente === elegida} onClick=${() => alElegir({ cliente: c.cliente, nombre: c.nombre })}><span class="cara-foto"><${Avatar} nombre=${c.nombre} tam="66" /></span><strong>${c.nombre || t('sin_nombre')}</strong></button>`)}</div>
    ${!caras.length && html`<p class="elige-nada">${t('elige.nadie')}</p>`}`;
}

/** Las fotos de sus pisos. */
export function EligePiso({ antes = [], quita = [], elegido, alElegir }) {
  const [q, pon] = useState('');
  const x = usaDatos('pisos');
  if (!x.datos) return x.cargando ? html`<${Cargando} filas="2" />` : html`<${Tropiezo} ...${x} />`;
  const todos = quedan(x.datos.pisos).filter((p) => !quita.includes(p.id));
  const vale = (p) => (antes.includes(p.id) ? 0 : 1);
  const pisos = todos.filter((p) => llano(`${p.nombre} ${p.zona || ''}`).includes(llano(q.trim()))).sort((a, b) => vale(a) - vale(b));
  return html`${todos.length > SOBRAN && html`<${Buscador} q=${q} pon=${pon} rotulo=${t('elige.busca_piso')} />`}
    <div class="mosaico elige-pisos"><${PorTandas} de=${pisos}>${(p) => html`<button type="button" class="piso" key=${p.id} aria-pressed=${p.id === elegido} onClick=${() => alElegir(p)}><${Foto} de=${p.foto}><span class="foto-pie"><strong>${p.nombre}</strong></span><//></button>`}<//></div>
    ${!pisos.length && html`<p class="elige-nada">${t(todos.length ? 'elige.ninguno' : 'pisos.nada')}</p>${!todos.length && html`<${Boton} tipo="suave" icono="anade" onClick=${() => ve('alta')}>${t('pisos.anade')}<//>`}`}`;
}

const HORAS = Array.from({ length: 14 }, (_, i) => String(i + 8).padStart(2, '0'));
const CUARTOS = ['00', '15', '30', '45'];
const con = (xs, x) => (x && !xs.includes(x) ? [...xs, x].sort() : xs);
/** Lo que se ha puesto: `n` días desde hoy y «HH:MM», o `sin` cuando todavía no se sabe. */
export const falta = ({ n, hora, sin }) => (sin ? null : n == null ? 'apunta.falta_dia' : !hora ? 'apunta.falta_hora' : null);
export const cuandoDe = (fecha) => (fecha ? { n: diasHasta(fecha), hora: horaDe(fecha), sin: false } : { n: null, hora: null, sin: false });

/** El día en la tira y la hora a toques. No saber el día vale; un día sin hora, no. */
export function Cuando({ valor, alPoner, visitas }) {
  const { n, hora, sin } = valor;
  const [h, m] = (hora || ':').split(':');
  const ahora = horaDe(new Date().toISOString()).slice(0, 2);
  return html`<div class="cuando"><${Tira} visitas=${visitas} elegido=${n} dias=${Math.max(14, (n || 0) + 1)} suelta=${false} alElegir=${(d) => alPoner({ n: d, hora: d === 0 && h && h < ahora ? null : hora, sin: false })} />
    ${n != null && html`<div class="horas" role="group" aria-label=${t('apunta.hora')}>${con(HORAS, h).map((x) => html`<button type="button" key=${x} aria-pressed=${x === h} disabled=${n === 0 && x < ahora} onClick=${() => alPoner({ n, hora: `${x}:${m || '00'}`, sin: false })}>${Number(x)}</button>`)}</div>
      ${h && html`<div class="cuartos" role="group" aria-label=${t('apunta.minutos')}>${con(CUARTOS, m).map((x) => html`<button type="button" key=${x} aria-pressed=${x === m} onClick=${() => alPoner({ n, hora: `${h}:${x}`, sin: false })}>${Number(h)}:${x}</button>`)}</div>`}`}
    <button type="button" class="sin-saber" aria-pressed=${sin} onClick=${() => alPoner({ n: null, hora: null, sin: !sin })}><${Icono} de="pregunta" tam="22" /><span>${t('apunta.sin_dia')}</span></button></div>`;
}
