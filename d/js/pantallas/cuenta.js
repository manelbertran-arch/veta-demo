// Tu cuenta: cómo te llama Veta, en qué idioma, qué lee y qué ve dirección. Nada más.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, IDIOMAS } from '../nucleo/texto.js';
import { usaDatos, pide, refresca, demostracion, olvidaTodo } from '../nucleo/datos.js';
import { usaEstado, cambia, avisa, estado } from '../nucleo/estado.js';
import { Avatar, Barra, Boton, Elige, Grupo } from '../piezas/comunes.js';

export function Cuenta() {
  const { idioma, tema, sesion } = usaEstado();
  const yo = sesion.yo;
  const leido = usaDatos('leido');
  const [nombre, ponNombre] = useState(yo.nombre || '');
  const demo = demostracion();
  const direccion = yo.papel === 'direccion';
  const guarda = async (e) => {
    e?.preventDefault();
    const n = nombre.trim();
    if (!n || n === yo.nombre) return;
    try {
      const r = await pide('PUT', 'cuenta/nombre', { nombre: n });
      cambia({ sesion: { ...estado.sesion, yo: { ...yo, nombre: r.nombre } } });
      avisa(t('cuenta.nombre.hecho', { nombre: r.nombre.split(' ')[0] }));
    } catch (x) { avisa(x.message, { tono: 'mal' }); }
  };
  const otroPapel = async (papel) => {
    olvidaTodo();
    if (demo) cambia({ sesion: await pide('POST', 'sesion', { papel }) });
    else cambia({ sesion: { ...sesion, yo: { ...yo, papel } } });
    location.hash = '#hoy';
  };
  const sale = async () => {
    try { await pide('POST', 'sesion/salir'); } catch { /* se sale igual */ }
    olvidaTodo();
    cambia({ sesion: null });
    location.replace('#');
  };
  const hoy = leido.datos?.hoy;
  return html`<div class="pagina cuenta"><${Barra} padre="hoy" titulo="" />
    <header class="ficha-cara"><${Avatar} nombre=${yo.nombre} tam="76" /><div><h1>${yo.nombre || t('cuenta.titulo')}</h1><p>${[t(direccion ? 'papel.direccion' : 'papel.agente'), yo.oficina].filter(Boolean).join(' · ')}</p></div></header>
    <${Grupo} titulo=${t('cuenta.nombre')} nota=${t('cuenta.nombre.nota')}><form class="campo" onSubmit=${guarda}><input id="nombre" value=${nombre} maxlength="80" autocomplete="name" aria-label=${t('cuenta.nombre')} onInput=${(e) => ponNombre(e.target.value)} />
      ${nombre.trim() && nombre.trim() !== yo.nombre && html`<button type="submit" class="boton boton-tinta">${t('cuenta.guarda')}</button>`}</form><//>
    <${Grupo} titulo=${t('cuenta.idioma')} nota=${t('cuenta.idioma.nota')}><${Elige} rotulo=${t('cuenta.idioma')} valor=${idioma} de=${IDIOMAS} alElegir=${(i) => { cambia({ idioma: i }); if (demo) refresca(); }} /><//>
    <${Grupo} titulo=${t('cuenta.tema')}><${Elige} rotulo=${t('cuenta.tema')} valor=${tema} de=${[['auto', t('tema.auto')], ['papel', t('tema.papel')], ['noche', t('tema.noche')]]} alElegir=${(x) => cambia({ tema: x })} /><//>
    ${!direccion && !!leido.datos?.canales?.length && html`<${Grupo} titulo=${t('cuenta.leo')}><ul class="leo">${leido.datos.canales.map((c) => html`<li key=${c.nombre}><strong>${c.nombre}</strong><span>${c.hace == null ? '' : t('cuenta.leo.hace', { n: c.hace })}</span></li>`)}</ul>
      ${hoy && html`<p class="nota-pie izquierda">${tn('cuenta.leo.hoy', hoy.chats)}${hoy.audios ? ` ${tn('cuenta.leo.audios', hoy.audios)}` : ''}</p>`}<//>`}
    <${Grupo} titulo=${t(direccion ? 'cuenta.ves' : 'cuenta.te_ve')}><ul class="se-ve"><li>${t(direccion ? 'cuenta.ves.si' : 'cuenta.te_ve.si')}</li><li>${t(direccion ? 'cuenta.ves.no' : 'cuenta.te_ve.no')}</li></ul><//>
    <div class="cuenta-pie">
      ${yo.papeles?.length > 1 || demo ? html`<${Boton} ancho onClick=${() => otroPapel(direccion ? 'agente' : 'direccion')}>${t(direccion ? 'cuenta.a_agente' : 'cuenta.a_direccion')}<//>` : null}
      ${demo && html`<${Boton} ancho onClick=${() => { demo.reinicia(); olvidaTodo(); refresca(); avisa(t('cuenta.de_nuevo.hecho')); location.hash = '#hoy'; }}>${t('cuenta.de_nuevo')}<//>`}
      <${Boton} icono="sale" ancho onClick=${sale}>${t('cuenta.salir')}<//></div>
    ${demo && html`<p class="nota-pie">${t('entrada.demo')}</p>`}</div>`;
}
