// Las piezas que comparten todas las pantallas.
import { html, useEffect, useLayoutEffect, useRef, useState } from '../vendor/preact-htm.js';
import { Icono } from '../nucleo/iconos.js';
import { t, fechaDeCita, porQue } from '../nucleo/texto.js';
import { demostracion } from '../nucleo/datos.js';
import { RAIZ } from '../nucleo/version.js';
import { estado, usaEstado, ve, vuelve, deshaz, cierraHoja } from '../nucleo/estado.js';

export const primero = (nombre) => (nombre || '').split(' ')[0];
const iniciales = (n) => n.split(' ').filter((p) => /^\p{L}/u.test(p)).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

export function Avatar({ nombre, tam = 46, vigila }) {
  const foto = nombre && demostracion()?.fotoDe(nombre);
  return html`<span class=${`avatar${vigila ? ' avatar-vigila' : ''}`} style=${{ '--t': `${tam}px` }} aria-hidden="true">
    ${foto ? html`<img src=${RAIZ + foto} alt="" width=${tam} height=${tam} />` : nombre ? html`<b>${iniciales(nombre)}</b>` : html`<${Icono} de="clientes" tam=${tam * 0.5} />`}
  </span>`;
}

export const Boton = ({ tipo = 'linea', icono, ancho, clase = '', children, ...r }) => html`<button type="button" class=${`boton boton-${tipo}${ancho ? ' ancho' : ''} ${clase}`} ...${r}>
  ${icono && html`<${Icono} de=${icono} tam="20" />`}<span>${children}</span></button>`;

/** Lo que alguien escribió, en su burbuja y con su fecha. Nunca se confunde con lo que dice Veta. */
export function Cita({ cita, mia, piedra, sinIr, autor, clase: propia = '' }) {
  if (!cita) return null;
  const suya = cita.de ? cita.de === 'agente' : mia;
  if (cita.oculta || cita.texto == null)
    return html`<p class="cita-oculta"><${Icono} de="candado" tam="16" /> ${t('cita.oculta')}</p>`;
  const texto = html`<span class="cita-texto">${cita.texto.replace(/^«\s*|\s*»$/g, '')}</span>`;
  const pie = html`<small>${autor ? `${autor} · ` : ''}${fechaDeCita(cita.fecha)}</small>`;
  const clase = `cita${suya ? ' cita-mia' : ''}${piedra ? ' cita-piedra' : ''} ${propia}`;
  if (sinIr || !cita.chat || !cita.mensaje) return html`<blockquote class=${clase}>${texto}${pie}</blockquote>`;
  return html`<button type="button" class=${clase} onClick=${() => ve('chat', cita.chat, cita.mensaje)}>
    ${texto}<small>${autor ? `${autor} · ` : ''}${fechaDeCita(cita.fecha)} <i>${t('cita.verla')}</i></small></button>`;
}

export const Grupo = ({ titulo, nota, clase = '', children, accion }) => html`<section class=${`grupo ${clase}`}>
  ${titulo && html`<header><h2>${titulo}</h2>${accion}${nota && html`<p>${nota}</p>`}</header>`}${children}</section>`;

export const Fila = ({ nombre, titulo, texto, dato, tono, onClick, vigila, foto = true, children }) => html`<li class="fila">
  <button type="button" class="fila-toca" onClick=${onClick} disabled=${!onClick}>
    ${foto && html`<${Avatar} nombre=${nombre} vigila=${vigila} />`}
    <span class="fila-texto"><strong>${titulo || nombre || t('sin_nombre')}</strong>${texto && html`<em>${texto}</em>`}</span>
    ${dato && html`<time class=${tono ? `tono-${tono}` : ''}>${dato}</time>`}
  </button>${children}</li>`;

export function Barra({ padre, de, titulo, children }) {
  return html`<div class="barra">
    <button type="button" class="redondo" onClick=${() => vuelve(padre, de)} aria-label=${t('atras')}><${Icono} de="atras" /></button>
    <span class="barra-titulo">${titulo}</span><span class="barra-derecha">${children}</span></div>`;
}
/** `mas` es lo que se puede añadir aquí: [rótulo, qué hace]. Siempre en el mismo sitio, junto a la cara. */
export function Cabecera({ titulo, nota, mas }) {
  const { sesion } = usaEstado();
  return html`<header class=${`cabecera${mas ? ' cabecera-con' : ''}`}><h1>${titulo}</h1>
    ${mas && html`<button type="button" class="redondo cabecera-mas" onClick=${mas[1]} aria-label=${mas[0]}><${Icono} de="anade" grueso="2.2" /></button>`}
    <button type="button" class="cabecera-yo" onClick=${() => ve('cuenta')} aria-label=${t('cuenta.titulo')}><${Avatar} nombre=${sesion?.yo.nombre} tam="42" /></button>${nota && html`<p>${nota}</p>`}</header>`;
}

export const Cargando = ({ filas = 3 }) => html`<div class="esperando" aria-busy="true"><span class="solo-lector">${t('cargando')}</span>
  ${Array.from({ length: filas }, (_, i) => html`<i style=${{ animationDelay: `${i * 0.12}s` }} />`)}</div>`;

export function Tropiezo({ error, recarga }) {
  const sinRed = error?.codigo === 'sin_red';
  return html`<div class="vacio"><h2>${t(sinRed ? 'error.sin_red' : 'error.titulo')}</h2><p>${porQue(error)}</p>
    <${Boton} tipo="tinta" onClick=${recarga}>${t('error.otra_vez')}<//></div>`;
}
export const Vacio = ({ titulo, children }) => html`<div class="vacio"><h2>${titulo}</h2>${children}</div>`;

/** El aviso de abajo. Con «Deshacer» mientras se puede. */
export function Aviso() {
  const { aviso } = usaEstado();
  const caja = useRef(null);
  // Si donde va a salir está el botón principal, se pone encima de él, y le sigue al desplazar.
  useLayoutEffect(() => {
    if (!aviso) return undefined;
    const pon = () => {
      const c = caja.current;
      const a = c?.firstElementChild;
      if (!a) return;
      c.style.bottom = '';
      if (getComputedStyle(c).position !== 'fixed') return;
      const bajo = innerHeight - parseFloat(getComputedStyle(c).bottom);
      const tapa = [...document.querySelectorAll('.piedra-accion .boton')].map((b) => b.getBoundingClientRect())
        .filter((b) => b.width && b.top < bajo && b.bottom > bajo - a.offsetHeight);
      if (tapa.length) c.style.bottom = `${innerHeight - Math.min(...tapa.map((b) => b.top)) + 10}px`;
    };
    pon();
    const reloj = setInterval(pon, 150);
    addEventListener('scroll', pon, { passive: true });
    return () => { clearInterval(reloj); removeEventListener('scroll', pon); };
  }, [aviso?.id]);
  return html`<div class="avisos" ref=${caja} role="status" aria-live="polite">${aviso && html`<div class="aviso" key=${aviso.id}>
    <span>${aviso.texto}</span>${aviso.deshacer && html`<button type="button" onClick=${deshaz}>${t('deshacer')}</button>`}</div>`}</div>`;
}

/** Hoja que sube desde abajo (o panel centrado en el ordenador). Se cierra con Esc, tocando fuera o arrastrando. */
export function Hoja() {
  const { hoja } = usaEstado();
  const caja = useRef(null);
  const antes = useRef(null);
  const [y, ponY] = useState(0);
  const arrastre = useRef(null);
  useEffect(() => {
    if (!hoja) return undefined;
    antes.current = document.activeElement;
    ponY(0);
    caja.current?.focus({ preventScroll: true });
    const tecla = (e) => {
      if (e.key === 'Escape') cierraHoja();
      if (e.key !== 'Tab') return;
      const f = [...caja.current.querySelectorAll('button,a[href],input,textarea')].filter((x) => !x.disabled);
      if (!f.length) return;
      const [a, z] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    addEventListener('keydown', tecla);
    return () => {
      removeEventListener('keydown', tecla);
      antes.current?.focus?.({ preventScroll: true });
    };
  }, [hoja]);
  if (!hoja) return null;
  const empieza = (e) => { arrastre.current = e.touches[0].clientY; };
  const mueve = (e) => arrastre.current != null && ponY(Math.max(0, e.touches[0].clientY - arrastre.current));
  const suelta = () => { arrastre.current = null; if (y > 90) cierraHoja(); else ponY(0); };
  return html`<div class="hoja-fondo" onClick=${(e) => e.target === e.currentTarget && cierraHoja()}>
    <div class=${`hoja ${hoja.clase || ''}`} role="dialog" aria-modal="true" aria-label=${hoja.titulo} tabindex="-1" ref=${caja} style=${y ? { transform: `translateY(${y}px)`, transition: 'none' } : null}>
      <div class="hoja-asa" onTouchStart=${empieza} onTouchMove=${mueve} onTouchEnd=${suelta}><i /></div>
      ${hoja.titulo && html`<h2>${hoja.titulo}</h2>`}${hoja.nota && html`<p class="hoja-nota">${hoja.nota}</p>`}
      ${typeof hoja.cuerpo === 'function' ? html`<${hoja.cuerpo} />` : hoja.cuerpo}
    </div></div>`;
}
/** Una lista de opciones dentro de una hoja: cada una con su consecuencia escrita debajo. */
export const Opciones = ({ de }) => html`<ul class="opciones">${de.filter(Boolean).map((o) => html`<li key=${o.titulo}><button type="button" onClick=${() => { cierraHoja(); o.hace(); }}>
  ${o.nombre !== undefined ? html`<${Avatar} nombre=${o.nombre} tam="42" />` : o.icono && html`<span class="opcion-icono"><${Icono} de=${o.icono} tam="22" /></span>`}
  <span><strong>${o.titulo}</strong>${o.nota && html`<em>${o.nota}</em>`}</span></button></li>`)}</ul>`;

/** Elegir una entre pocas. */
export const Elige = ({ rotulo, de, valor, alElegir }) => html`<div class="elige" role="radiogroup" aria-label=${rotulo}>${de.map(([v, texto]) => html`<button type="button" role="radio" aria-checked=${v === valor} key=${v} onClick=${() => alElegir(v)}>${texto}</button>`)}</div>`;

export const copiaTexto = async (texto) => {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const c = Object.assign(document.createElement('textarea'), { value: texto });
    c.style.cssText = 'position:fixed;opacity:0';
    document.body.append(c);
    c.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* no se puede copiar aquí */ }
    c.remove();
    return ok;
  }
};
export { estado };
