// Veta: arranca, elige la pantalla según la ruta y pone alrededor el marco (menú, avisos y hojas).
import { html, render, useEffect, useLayoutEffect, useRef, useState } from './vendor/preact-htm.js';
import { prepara } from './nucleo/datos.js';
import { FUNCIONAL, puede } from './nucleo/version.js';
import { estado, usaEstado, usaRuta, ve, vuelve, pintaTema, recogeAviso } from './nucleo/estado.js';
import { t } from './nucleo/texto.js';
import { Icono, Marca } from './nucleo/iconos.js';
import { Aviso, Hoja } from './piezas/comunes.js';
import { Entrada } from './pantallas/entrada.js';
import { Hoy } from './pantallas/hoy.js';
import { Clientes } from './pantallas/clientes.js';
import { Ficha } from './pantallas/ficha.js';
import { Chat } from './pantallas/chat.js';
import { Veta } from './pantallas/veta.js';
import { Regla } from './pantallas/regla.js';
import { Habla } from './pantallas/habla.js';
import { Cuenta } from './pantallas/cuenta.js';
import { Falta } from './pantallas/falta.js';
import { HoyDireccion } from './pantallas/direccion.js';
import { Pisos, Visitas, Operaciones } from './pantallas/pisos.js';
import { Piso } from './pantallas/piso.js';
import { Fichero } from './pantallas/fichero.js';
import { Apunta, Empieza } from './pantallas/apunta.js';
import { PisoNuevo } from './pantallas/alta.js';

const deClientes = { clientes: Clientes, cliente: Ficha, chat: Chat };
const comunes = { veta: Veta, regla: Regla, habla: Habla, cuenta: Cuenta, ...(FUNCIONAL ? { falta: Falta } : {}) };
const PANTALLAS = {
  agente: { hoy: Hoy, ...deClientes, ...(puede('pisos') ? { pisos: Pisos, visitas: Visitas, operaciones: Operaciones, piso: Piso, alta: PisoNuevo, apunta: Apunta, empieza: Empieza, fichero: Fichero } : {}), ...comunes },
  // Dirección abre lo suyo y lo que no lleva nadie. No hay pantallas por persona.
  direccion: { hoy: HoyDireccion, ...deClientes, ...(puede('operaciones_oficina') ? { operaciones: Operaciones } : {}), ...comunes },
};
const pestanas = (cartera) => [['hoy', 'hoy'], ...cartera, ['clientes', 'clientes'], ['veta', null]];
const MENU = { agente: pestanas(puede('pisos') ? [['pisos', 'casa']] : []), direccion: pestanas(puede('operaciones_oficina') ? [['operaciones', 'llave']] : []) };
const PADRE = { cliente: 'clientes', chat: 'clientes', regla: 'veta', cuenta: 'hoy', falta: 'veta', piso: 'pisos', alta: 'pisos', apunta: 'pisos', empieza: 'pisos', fichero: 'pisos' };
const LISTAS = { cliente: Clientes, chat: Clientes, clientes: Clientes };

function usaAncha() {
  const q = useRef(window.matchMedia('(min-width:980px)'));
  const [si, pon] = useState(q.current.matches);
  useEffect(() => {
    const f = (e) => pon(e.matches);
    q.current.addEventListener('change', f);
    return () => q.current.removeEventListener('change', f);
  }, []);
  return si;
}

function Menu({ papel, donde }) {
  return html`<nav class="menu" aria-label=${t('menu')}><button type="button" class="menu-marca" onClick=${() => ve('hoy')} aria-label="Veta"><${Marca} tam="34" /></button><div class="menu-pastilla">${MENU[papel].map(([r, icono]) => html`<button type="button" key=${r} aria-current=${donde === r ? 'page' : null} onClick=${() => ve(r)}>
      ${icono ? html`<${Icono} de=${icono} tam="25" />` : html`<${Marca} tam="25" />`}<span>${t(`menu.${r}`)}</span></button>`)}</div>
    <button type="button" class=${`menu-micro${puede('orden') ? '' : ' menu-micro-puntos'}`} onClick=${() => ve('habla')} aria-label=${t('menu.habla')}><${Icono} de="micro" tam="27" /><span>${t('menu.habla')}</span></button></nav>`;
}

const alturas = new Map(); // dónde estabas en cada pantalla, para volver al mismo sitio
function App() {
  const { sesion } = usaEstado();
  const r = usaRuta();
  const ancha = usaAncha();
  const antes = useRef(null);
  const papel = sesion?.yo.papel === 'direccion' ? 'direccion' : 'agente';
  const nombre = PANTALLAS[papel][r.nombre] ? r.nombre : 'hoy';
  const clave = `${nombre}-${r.id || ''}-${r.extra || ''}`;
  // Visitas y Operaciones son otra manera de mirar Pisos: para el agente, la misma pestaña.
  const donde = PADRE[nombre] || (papel === 'agente' && ['visitas', 'operaciones'].includes(nombre) ? 'pisos' : nombre);

  useLayoutEffect(() => {
    if (!sesion) return undefined;
    // Al volver, donde estabas; al entrar, arriba.
    if (antes.current && antes.current !== clave) scrollTo(0, alturas.get(clave) || 0);
    antes.current = clave;
    document.title = `${t(`menu.${donde}`)} · Veta`;
    const f = () => alturas.set(clave, scrollY);
    addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, [clave, !!sesion]);

  // Al entrar en una pantalla, el foco va a su título (también si aún está cargando) y el aviso anterior se va.
  const previa = useRef(clave);
  useEffect(() => {
    if (!sesion) return undefined;
    // De una regla a su versión nueva el aviso es lo que explica el salto: se queda.
    if (previa.current !== clave && !(previa.current.startsWith('regla-') && nombre === 'regla')) recogeAviso();
    previa.current = clave;
    const enfoca = () => {
      const h = document.querySelector('.panel-ficha h1') || document.querySelector('main h1');
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); return true; }
      // El chat no lleva título propio: se enfoca el contenido, y un lector empieza por arriba.
      if (nombre !== 'chat') return false;
      document.getElementById('contenido')?.focus({ preventScroll: true });
      return true;
    };
    if (enfoca()) return undefined;
    const mira = new MutationObserver(() => { if (enfoca()) mira.disconnect(); });
    mira.observe(document.getElementById('app'), { childList: true, subtree: true });
    return () => mira.disconnect();
  }, [clave, !!sesion]);

  useEffect(() => {
    if (!sesion) return undefined;
    const f = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || estado.hoja || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || nombre === 'habla') return;
      const n = Number(e.key);
      if (n >= 1 && n <= MENU[papel].length) ve(MENU[papel][n - 1][0]);
      else if (e.key === 'h') ve('habla');
      else if (e.key === '/' && PANTALLAS[papel].clientes) { e.preventDefault(); ve('clientes'); setTimeout(() => document.getElementById('busca')?.focus(), 60); }
      else if (e.key === 'Escape' && PADRE[nombre]) vuelve(PADRE[nombre]);
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [papel, nombre, !!sesion]);

  if (!sesion) return html`<${Entrada} /><${Aviso} />`;
  const Pantalla = PANTALLAS[papel][nombre];
  if (nombre === 'habla') return html`<${Habla} key=${clave} id=${r.id} extra=${r.extra} /><${Hoja} />`; // Habla pone el aviso en su sitio, para no tapar nada
  const Lista = ancha && LISTAS[nombre];
  const dentro = Lista
    ? html`<div class="dos-paneles"><div class="panel-lista"><${Lista} activo=${r.id} /></div><div class="panel-ficha" key=${clave}>${Pantalla === Lista ? html`<div class="panel-hueco"><${Marca} tam="54" /><p>${t(`panel.${nombre}`)}</p></div>` : html`<${Pantalla} id=${r.id} mensaje=${r.extra} />`}</div></div>`
    : html`<div class=${`vista${PADRE[nombre] ? ' vista-dentro' : ''}`} key=${clave}><${Pantalla} id=${r.id} mensaje=${r.extra} /></div>`;
  return html`<div class="marco"><a class="salta" href="#contenido" onClick=${(e) => { e.preventDefault(); document.getElementById('contenido').focus(); }}>${t('salta')}</a>
    <${Menu} papel=${papel} donde=${donde} /><main id="contenido" tabindex="-1">${dentro}</main></div><${Hoja} /><${Aviso} />`;
}

pintaTema();
document.documentElement.lang = estado.idioma;
await prepara();
const caja = document.getElementById('app');
caja.textContent = '';
render(html`<${App} />`, caja);
