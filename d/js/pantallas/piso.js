// Un piso: sus fotos, por dónde va, quién lo mira y de quién es. Todo se cambia desde aquí.
import { html, useState, useRef } from '../vendor/preact-htm.js';
import { t, tn } from '../nucleo/texto.js';
import { usaDatos, pide, quita, quedan } from '../nucleo/datos.js';
import { rutaFoto } from '../nucleo/real.js';
import { FUNCIONAL } from '../nucleo/version.js';
import { ve, abreHoja, quieto } from '../nucleo/estado.js';
import { usaSubidas, sube, quitaSubida } from '../nucleo/fotos.js';
import { Icono } from '../nucleo/iconos.js';
import { Cargando, Tropiezo, Cita, Grupo, Avatar, Barra, Opciones } from '../piezas/comunes.js';
import { Foto, VisitaFoto, Pasos, chapaDe } from '../piezas/pisos.js';
import { abreVisita } from '../piezas/visita.js';
import { usaCamara } from '../piezas/camara.js';

const RASGOS = [['hab', 'cama', (n) => tn('piso.hab', n)], ['metros', 'plano', (n) => `${n} m²`], ['terraza', 'terraza', () => t('piso.terraza')], ['ascensor', 'ascensor', () => t('piso.ascensor')], ['luz', 'hoy', () => t('piso.luz')]];
export function Piso({ id }) {
  const x = usaDatos(`pisos/${encodeURIComponent(id)}`);
  if (!x.datos) return html`<div class="pagina"><${Barra} padre="pisos" />${x.cargando ? html`<${Cargando} filas="2" />` : html`<${Tropiezo} ...${x} />`}</div>`;
  return html`<${Ficha} p=${x.datos} />`;
}

function Ficha({ p }) {
  const arriba = quedan(p.fotos, (f) => f);
  const subiendo = usaSubidas(p.id, p.fotos);
  const fotos = [...arriba.map((f) => ({ id: f, url: f })), ...subiendo];
  const galeria = useRef(null);
  const [cual, ponCual] = useState(0);
  const esta = fotos[Math.min(cual, fotos.length - 1)];
  const pasa = (n) => galeria.current?.scrollTo({ left: n * galeria.current.clientWidth, behavior: quieto() ? 'auto' : 'smooth' });
  const camara = usaCamara(fotos.length, (nuevas) => { sube(p.id, nuevas); setTimeout(() => pasa(fotos.length), 60); });
  const fuera = () => {
    if (subiendo.includes(esta)) return quitaSubida(esta.id);
    return quita({ id: esta.id, texto: t('foto.quitada'), manda: () => pide('DELETE', FUNCIONAL ? esta.id : rutaFoto(p.id, esta.id)) });
  };
  const masFotos = () => abreHoja({ titulo: t('foto.fotos'), cuerpo: html`<${Opciones} de=${[{ titulo: t('foto.hacer'), icono: 'camara', hace: camara.camara }, { titulo: t('foto.elegir'), icono: 'galeria', hace: camara.galeria }]} />` });
  const visitas = quedan(p.visitas);
  const rasgos = RASGOS.filter(([k]) => p.rasgos[k]);
  const chapa = p.estado === 'sin_fotos' && !p.visita && !p.sin_dia ? null : chapaDe(p);
  const nombre = html`<span>${chapa && html`<span class="chapa">${chapa}</span>`}<h1>${p.nombre}</h1>${p.zona && !p.nombre.includes(p.zona) && html`<em>${p.zona}</em>`}</span>`;

  return html`<div class="pagina con-portada piso-pagina"><${Barra} padre="pisos" titulo="" />${camara.entradas}
    <header class="portada">${fotos.length ? html`
      <div class=${`galeria${fotos.length > 1 ? ' con-cuenta' : ''}`} ref=${galeria} tabindex=${fotos.length > 1 ? 0 : null} role="group" aria-label=${t('foto.fotos')} onScroll=${(e) => ponCual(Math.round(e.target.scrollLeft / e.target.clientWidth))}>
        ${fotos.map((f, i) => html`<${Foto} key=${f.id} de=${f.url} pronto=${i < 2}>${f.piso && !f.foto && (f.mal ? html`<button type="button" class="foto-estado" onClick=${() => sube(p.id, [f])}><${Icono} de="repite" tam="19" />${t('foto.otra_vez')}</button>` : html`<span class="foto-estado"><${Icono} de="sube" tam="19" />${t('foto.subiendo')}</span>`)}<//>`)}</div>
      <span class="foto-pie">${nombre}</span>
      ${fotos.length > 1 && html`<button type="button" class="redondo galeria-pasa" disabled=${cual < 1} aria-label=${t('foto.antes')} onClick=${() => pasa(cual - 1)}><${Icono} de="atras" /></button><button type="button" class="redondo galeria-pasa" disabled=${cual >= fotos.length - 1} aria-label=${t('foto.despues')} onClick=${() => pasa(cual + 1)}><${Icono} de="sigue" /></button>
        <span class="galeria-cuenta">${t('foto.de', { n: Math.min(cual + 1, fotos.length), de: fotos.length })}</span>`}
      <button type="button" class="redondo sobre-foto" aria-label=${t('foto.quitar')} onClick=${fuera}><${Icono} de="quita" tam="22" /></button>`
    : html`<div class="portada-sin"><button type="button" class="alta-camara" onClick=${masFotos}><i><${Icono} de="camara" tam="30" /></i><span>${t('foto.hacer')}</span></button>${nombre}</div>`}</header>
    <nav class="ficha-gestos" aria-label=${t('ficha.gestos')}>
      <button type="button" onClick=${() => ve('apunta', 'piso', p.id)}><${Icono} de="calendario" /><span>${t('apunta.corto')}</span></button>
      <button type="button" onClick=${masFotos}><${Icono} de="camara" /><span>${t('foto.fotos')}</span></button>
      <button type="button" onClick=${() => ve('alta', p.id)}><${Icono} de="lapiz" /><span>${t('alta.editar')}</span></button></nav>
    ${!!rasgos.length && html`<ul class="rasgos">${rasgos.map(([k, icono, dice]) => html`<li key=${k}><${Icono} de=${icono} tam="26" /><span>${dice(p.rasgos[k])}</span></li>`)}</ul>`}
    ${p.operacion && html`<section class="tramo"><h2>${t('piso.camino')}</h2><${Pasos} paso=${p.operacion.paso} nombres /></section>`}
    ${!!visitas.length && html`<section class="tramo"><h2>${t('cartera.visitas')}</h2><div class="agenda">${visitas.map((v) => html`<${VisitaFoto} key=${v.id} v=${v} alTocar=${abreVisita} />`)}</div></section>`}
    ${!!p.interesa.length && html`<${Grupo} titulo=${t('piso.interesa')}><ul class="interesa">${p.interesa.map((c) => html`<li key=${c.cliente}><button type="button" aria-label=${c.nombre || t('sin_nombre')} onClick=${() => ve('cliente', c.cliente)}><${Avatar} nombre=${c.nombre} tam="52" /></button><div><strong>${c.nombre || t('sin_nombre')}</strong>${c.cita && html`<${Cita} cita=${c.cita} />`}</div></li>`)}</ul><//>`}
    ${p.de && html`<${Grupo} titulo=${t('piso.de')}><button type="button" class="fila-toca" onClick=${() => ve('cliente', p.de.cliente)}><${Avatar} nombre=${p.de.nombre} tam="52" /><span class="fila-texto"><strong>${p.de.nombre || t('sin_nombre')}</strong></span><${Icono} de="sigue" tam="18" /></button><//>`}
  </div>`;
}
