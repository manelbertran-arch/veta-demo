// Veta: arranca, elige la pantalla según la ruta y pone alrededor el marco (menú, avisos y hojas).
import { html, render, useEffect, useLayoutEffect, useRef, useState } from './vendor/preact-htm.js';
import { prepara, CONECTADA } from './nucleo/datos.js';
import { estado, usaEstado, usaRuta, ve, vuelve, pintaTema } from './nucleo/estado.js';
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
import { HoyDireccion, Equipo, Persona } from './pantallas/direccion.js';

const comunes = { veta: Veta, regla: Regla, habla: Habla, cuenta: Cuenta };
const PANTALLAS = {
  agente: { hoy: Hoy, clientes: Clientes, cliente: Ficha, chat: Chat, ...comunes },
  direccion: { hoy: HoyDireccion, equipo: Equipo, persona: Persona, ...comunes },
};
const MENU = { agente: [['hoy', 'hoy'], ['clientes', 'clientes'], ['veta', null]], direccion: [['hoy', 'hoy'], ['equipo', 'equipo'], ['veta', null]] };
const PADRE = { cliente: 'clientes', chat: 'clientes', persona: 'equipo', regla: 'veta', cuenta: 'hoy' };
const LISTAS = { cliente: Clientes, chat: Clientes, clientes: Clientes, persona: Equipo, equipo: Equipo };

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
    <button type="button" class="menu-micro" onClick=${() => ve('habla')} aria-label=${t('menu.habla')}><${Icono} de="micro" tam="27" /><span>${t('menu.habla')}</span></button></nav>`;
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
  const donde = PADRE[nombre] || nombre;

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

  useEffect(() => {
    if (!sesion) return undefined;
    const f = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || estado.hoja || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || nombre === 'habla') return;
      const n = Number(e.key);
      if (n >= 1 && n <= 3) ve(MENU[papel][n - 1][0]);
      else if (e.key === 'h') ve('habla');
      else if (e.key === '/' && papel === 'agente') { e.preventDefault(); ve('clientes'); setTimeout(() => document.getElementById('busca')?.focus(), 60); }
      else if (e.key === 'Escape' && PADRE[nombre]) vuelve(PADRE[nombre]);
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [papel, nombre, !!sesion]);

  if (!sesion) return html`<${Entrada} /><${Aviso} />`;
  const Pantalla = PANTALLAS[papel][nombre];
  if (nombre === 'habla') return html`<${Habla} key=${clave} id=${r.id} extra=${r.extra} /><${Aviso} />`;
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

// Instalable y sin red en la demostración publicada. Conectada, el servidor decide; dentro de otro marco no se puede.
if ('serviceWorker' in navigator && !CONECTADA && window.self === window.top && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
