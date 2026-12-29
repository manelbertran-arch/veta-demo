// Un piso nuevo: primero la foto, después tres toques. Lo que no se toca no consta, y nunca se guarda como un «no».
import { html, useState } from '../vendor/preact-htm.js';
import { t, porQue } from '../nucleo/texto.js';
import { usaDatos, pide, anade, quita, alOlvidar } from '../nucleo/datos.js';
import { sustituye, vuelve, avisa, ve } from '../nucleo/estado.js';
import { sube, olvidaSubidas, CABEN } from '../nucleo/fotos.js';
import { Icono } from '../nucleo/iconos.js';
import { Barra, Boton, Cargando, Tropiezo } from '../piezas/comunes.js';
import { Foto, habitaciones } from '../piezas/pisos.js';
import { usaCamara } from '../piezas/camara.js';

/** Lo que se guarda, su frase y su dibujo. */
const TIPOS = [['piso', 'tipo.piso', 'bloque'], ['ático', 'tipo.atico', 'atico'], ['casa', 'tipo.casa', 'casa'], ['local', 'tipo.local', 'local'], ['parking', 'tipo.parking', 'parking'], ['terreno', 'tipo.terreno', 'terreno']];
const TIENE = [['terraza', 'terraza'], ['ascensor', 'ascensor'], ['luz', 'hoy']];
/** Un parking no tiene habitaciones ni luz: lo que no viene a cuento no se pregunta. */
const PREGUNTA = { local: ['metros', 'luz'], parking: ['metros', 'ascensor'], terreno: ['metros'] };
const toca = (tipo, que) => (PREGUNTA[tipo] || ['hab', 'metros', 'terraza', 'ascensor', 'luz']).includes(que);
const VACIO = { direccion: '', tipo: null, hab: null, metros: null, terraza: null, ascensor: null, luz: null };
const llano = (x) => x.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Un fichero trae «Piso» o «Atico»: es el mismo botón, no otro. */
const elTipo = (x) => TIPOS.find(([v]) => llano(v) === llano(x || ''))?.[0] ?? x;
const ruta = (id) => `pisos/${encodeURIComponent(id)}`;
const mide = (m) => m === null || (m >= 5 && m <= 20000);

let borrador = null; // salir a mirar algo no tira lo que ya había puesto
alOlvidar.add(() => { borrador = null; });

export const retiraPiso = (id, nombre) => quita({ id, texto: t('alta.retirado', { piso: nombre }), manda: () => pide('POST', `${ruta(id)}/retirar`), de: 'retirar' });

export function PisoNuevo({ id }) {
  const x = usaDatos(id ? ruta(id) : null);
  if (id && !x.datos) return html`<div class="pagina"><${Barra} padre="piso" de=${id} />${x.cargando ? html`<${Cargando} filas="2" />` : html`<${Tropiezo} ...${x} />`}</div>`;
  return html`<${Hoja} p=${id ? x.datos : null} />`;
}

function Hoja({ p }) {
  const antes = p ? { ...VACIO, ...p.rasgos, direccion: p.direccion || '', tipo: elTipo(p.tipo) } : VACIO;
  const sinCalle = p && !p.direccion; // el servidor no la ha dicho: se enseña el nombre y no se toca, que no es lo mismo
  const [f, ponF] = useState(p ? antes : borrador?.f || VACIO);
  const [fotos, ponFotos] = useState(p ? [] : borrador?.fotos || []);
  const [grande, ponGrande] = useState(0);
  const [guarda, ponGuarda] = useState(false);
  const recuerda = (g, xs) => { if (!p) borrador = { f: g, fotos: xs }; };
  const pon = (trozo) => { const g = { ...f, ...trozo }; ponF(g); recuerda(g, fotos); };
  const ponTodas = (xs) => { ponFotos(xs); recuerda(f, xs); };
  const camara = usaCamara(fotos.length, (nuevas) => { ponTodas([...fotos, ...nuevas]); ponGrande(fotos.length); });

  const falta = !sinCalle && !f.direccion.trim() ? 'alta.falta_direccion' : !f.tipo ? 'alta.falta_tipo' : toca(f.tipo, 'metros') && !mide(f.metros) ? 'alta.falta_metros' : null;
  // Solo se manda lo que alguien ha tocado: lo demás no consta, y al cambiar un piso no se pisa.
  const cuerpo = () => Object.fromEntries(Object.keys(VACIO).map((k) => [k, k === 'direccion' ? f.direccion.trim() : k === 'tipo' || toca(f.tipo, k) ? f[k] : p && f.tipo === antes.tipo ? antes[k] ?? null : null]).filter(([k, v]) => (p ? v !== (antes[k] ?? null) : v !== null)));
  const acaba = async () => {
    if (falta) return document.getElementById(falta === 'alta.falta_tipo' ? 'alta-tipo' : falta === 'alta.falta_metros' ? 'alta-metros' : 'alta-calle')?.focus();
    ponGuarda(true);
    try {
      if (p) {
        const cambia = cuerpo();
        if (Object.keys(cambia).length) await anade({ texto: t('alta.cambiado'), manda: () => pide('PATCH', ruta(p.id), cambia), deshace: () => pide('PATCH', ruta(p.id), Object.fromEntries(Object.keys(cambia).map((k) => [k, antes[k] ?? null]))) });
        return vuelve('piso', p.id);
      }
      const nuevo = await anade({
        texto: t('alta.guardado'), manda: () => pide('POST', 'pisos', cuerpo()),
        deshace: (x) => pide('POST', `${ruta(x.id)}/retirar`),
        alDeshacer: (x) => { olvidaSubidas(x.id); borrador = { f, fotos }; if (location.hash.startsWith('#piso-')) sustituye('alta'); },
      });
      borrador = null;
      if (fotos.length) sube(nuevo.id, fotos);
      return sustituye('piso', nuevo.id);
    } catch (e) {
      ponGuarda(false);
      return avisa(porQue(e), { tono: 'mal' });
    }
  };
  const tipos = f.tipo && !TIPOS.some(([v]) => v === f.tipo) ? [...TIPOS, [f.tipo, null, 'casa']] : TIPOS;
  const esta = fotos[Math.min(grande, fotos.length - 1)];

  return html`<div class="pagina alta"><${Barra} padre=${p ? 'piso' : 'pisos'} de=${p?.id} titulo="" /><h1>${t(p ? 'alta.editar' : 'alta.titulo')}</h1>
    ${!p && html`<section class="alta-foto" aria-label=${t('alta.fotos')}>${camara.entradas}
      ${esta ? html`<div class="alta-grande"><${Foto} de=${esta.url} pronto /><button type="button" class="redondo sobre-foto" aria-label=${t('foto.quitar')} onClick=${() => { ponTodas(fotos.filter((x) => x !== esta)); ponGrande(Math.max(0, grande - 1)); }}><${Icono} de="quita" tam="22" /></button></div>
        <div class="tira alta-tira">${fotos.length > 1 && fotos.map((x, i) => html`<button type="button" key=${x.id} aria-pressed=${x === esta} aria-label=${t('foto.n', { n: i + 1 })} onClick=${() => ponGrande(i)}><${Foto} de=${x.url} pronto /></button>`)}
          ${fotos.length < CABEN && html`<button type="button" class="alta-otra" aria-label=${t('foto.hacer')} onClick=${camara.camara}><${Icono} de="camara" /></button><button type="button" class="alta-otra" aria-label=${t('foto.elegir')} onClick=${camara.galeria}><${Icono} de="galeria" /></button>`}</div>`
      : html`<div class="alta-hueco"><button type="button" class="alta-camara" onClick=${camara.camara}><i><${Icono} de="camara" tam="34" /></i><span>${t('foto.hacer')}</span></button><button type="button" class="alta-galeria" onClick=${camara.galeria}><${Icono} de="galeria" tam="22" /><span>${t('foto.elegir')}</span></button></div>`}</section>`}
    ${sinCalle ? html`<p class="alta-nombre">${p.nombre}</p>` : html`<label class="alta-calle"><span class="solo-lector">${t('alta.direccion')}</span><input id="alta-calle" type="text" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder=${t('alta.calle')} value=${f.direccion} onInput=${(e) => pon({ direccion: e.target.value })} onKeyDown=${(e) => e.key === 'Enter' && e.target.blur()} /></label>`}
    <div class="alta-tipos" role="radiogroup" id="alta-tipo" tabindex="-1" aria-label=${t('alta.tipo')}>${tipos.map(([v, clave, icono]) => html`<button type="button" role="radio" key=${v} aria-checked=${f.tipo === v} onClick=${() => pon({ tipo: v })}><${Icono} de=${icono} tam="30" /><span>${clave ? t(clave) : v}</span></button>`)}</div>
    ${f.tipo && html`<div class="alta-mas">
      ${toca(f.tipo, 'hab') && html`<div class="alta-linea"><${Icono} de="cama" tam="26" /><span>${t(f.hab === 0 ? 'piso.estudio' : 'alta.hab')}</span><span class="pon-numero">
        <button type="button" class="redondo" disabled=${f.hab == null} aria-label=${t('alta.menos')} onClick=${() => pon({ hab: f.hab > 0 ? f.hab - 1 : null })}><${Icono} de="menos" tam="22" /></button>
        <b aria-live="polite"><span aria-hidden="true">${f.hab ?? '–'}</span><i class="solo-lector">${f.hab == null ? t('alta.no_consta') : habitaciones(f.hab)}</i></b>
        <button type="button" class="redondo" disabled=${f.hab >= 50} aria-label=${t('alta.mas')} onClick=${() => pon({ hab: (f.hab || 0) + 1 })}><${Icono} de="anade" tam="22" /></button></span></div>`}
      ${toca(f.tipo, 'metros') && html`<label class="alta-linea"><${Icono} de="plano" tam="26" /><span>${t('alta.metros')}</span><span class="pon-numero"><input id="alta-metros" type="text" inputmode="numeric" maxlength="5" placeholder="–" value=${f.metros ?? ''} onInput=${(e) => { const n = e.target.value.replace(/\D/g, ''); e.target.value = n; pon({ metros: n ? Number(n) : null }); }} /><em>m²</em></span></label>`}
      ${TIENE.some(([k]) => toca(f.tipo, k)) && html`<div class="alta-tiene" role="group" aria-label=${t('alta.tiene')}>${TIENE.filter(([k]) => toca(f.tipo, k)).map(([k, icono]) => html`<button type="button" key=${k} aria-pressed=${!!f[k]} onClick=${() => pon({ [k]: f[k] ? null : true })}><${Icono} de=${icono} tam="30" /><span>${t(`piso.${k}`)}</span></button>`)}</div>`}
    </div>`}
    <div class="piedra-accion"><${Boton} tipo=${falta ? 'linea' : 'principal'} ancho disabled=${guarda} onClick=${acaba}>${t(falta || (p ? 'alta.guardar_cambios' : 'alta.guardar'))}<//></div>
    ${p ? html`<button type="button" class="enlace alta-aparte alta-retira" onClick=${() => { if (p.operacion) return avisa(t('error.retirar.operacion_abierta'), { segundos: 5 }); retiraPiso(p.id, p.nombre); return sustituye('pisos'); }}>${t('alta.retirar')}</button>` : html`<button type="button" class="enlace alta-aparte" onClick=${() => ve('fichero')}>${t('fichero.titulo')}</button>`}</div>`;
}
