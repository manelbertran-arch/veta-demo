// La puerta. En la demostración se elige quién eres; conectada, se entra con el correo.
import { html, useState } from '../vendor/preact-htm.js';
import { t, porQue, IDIOMAS } from '../nucleo/texto.js';
import { CONECTADA, FUNCIONAL, OTRA } from '../nucleo/version.js';
import { pide, refresca, olvidaTodo } from '../nucleo/datos.js';
import { cambia, usaEstado } from '../nucleo/estado.js';
import { Icono, Marca } from '../nucleo/iconos.js';
import { Avatar } from '../piezas/comunes.js';

const abre = async (cuerpo) => {
  olvidaTodo();
  const s = await pide('POST', 'sesion', cuerpo);
  cambia({ sesion: s });
  if (location.hash.length < 2) location.replace('#hoy'); // quien llega con un enlace, sigue hasta él
  refresca();
};
function Acceso() {
  const [fallo, ponFallo] = useState(null);
  const [codigo, ponCodigo] = useState(false);
  const [ocupada, pon] = useState(false);
  const entra = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    pon(true);
    ponFallo(null);
    try {
      await abre({ correo: d.correo, contrasena: d.contrasena, ...(d.codigo ? { codigo_2fa: d.codigo } : {}) });
    } catch (x) {
      ponFallo(x.codigo === 'sin_sesion' ? t('entrada.no_entra') : porQue(x));
      pon(false);
    }
  };
  return html`<form class="acceso" onSubmit=${entra}>
    <label>${t('entrada.correo')}<input id="correo" name="correo" type="email" autocomplete="username" inputmode="email" autocapitalize="none" required /></label>
    <label>${t('entrada.contrasena')}<input id="contrasena" name="contrasena" type="password" autocomplete="current-password" required /></label>
    ${codigo ? html`<label>${t('entrada.codigo')}<input id="codigo" name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="8" /></label>`
      : html`<button type="button" class="acceso-codigo" onClick=${() => ponCodigo(true)}>${t('entrada.tengo_codigo')}</button>`}
    ${fallo && html`<p class="acceso-fallo" role="alert">${fallo}</p>`}
    <button type="submit" class="boton boton-principal ancho" disabled=${ocupada}>${t('entrada.entrar')}</button></form>`;
}
export function Entrada() {
  const { idioma } = usaEstado();
  const puerta = (papel, nombre, titulo, nota) => html`<button type="button" class="puerta" onClick=${() => abre({ papel })}>
    <${Avatar} nombre=${nombre} tam="48" /><span><strong>${titulo}</strong><em>${nota}</em></span><${Icono} de="sigue" tam="20" /></button>`;
  return html`<main class="entrada"><svg class="entrada-hebra" viewBox="0 0 390 844" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <path d="M318 -10C300 150 384 262 352 420S262 660 318 860" /><path d="M362 -10C352 170 306 270 330 420S398 640 356 860" /></svg>
    <header><span><${Marca} tam="34" /><b>Veta</b></span>
      <div class="entrada-idiomas">${IDIOMAS.map(([i, n]) => html`<button type="button" key=${i} aria-pressed=${i === idioma} aria-label=${n} onClick=${() => cambia({ idioma: i })}>${i.toUpperCase()}</button>`)}</div></header>
    <h1><span>${t('entrada.lema1')}</span><span>${t('entrada.lema2')}</span><span>${t('entrada.lema3')}</span></h1>
    <div class="entrada-pie">${CONECTADA ? html`<${Acceso} />` : html`
      ${puerta('agente', 'Laura Martí', t('entrada.agente'), t('entrada.agente.nota'))}
      ${puerta('direccion', 'Montse Ribas', t('entrada.direccion'), t('entrada.direccion.nota'))}
      <p>${t('entrada.demo')}</p>`}
      <p class="entrada-version"><b>${t(FUNCIONAL ? 'version.funcional' : 'version.completa')}</b><span>${t(FUNCIONAL ? 'version.funcional.breve' : 'version.completa.breve')}</span>${OTRA && html`<a href=${OTRA}>${t(FUNCIONAL ? 'version.a_completa' : 'version.a_funcional')}<${Icono} de="fuera" tam="16" /></a>`}</p></div></main>`;
}
