// Dirección: solo lo que nadie más puede decidir. Personas sin cifras; asuntos con su acción.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, saludo, breve } from '../nucleo/texto.js';
import { usaDatos, pide, gesto, olvida } from '../nucleo/datos.js';
import { puede, FUNCIONAL } from '../nucleo/version.js';
import { usaEstado, ve, abreHoja, quieto } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Cabecera, Avatar, Barra, Boton, Cita, Cargando, Fila, Grupo, Opciones, Tropiezo, primero } from '../piezas/comunes.js';
import { Losa } from '../piezas/piedra.js';
import { Hilo } from '../piezas/veta.js';
import { Vendra } from '../piezas/vendra.js';
import { Pasos } from './veta.js';

const ocultas = new Set();
let elegida = null;

const eligePersona = (titulo, personas, alElegir, salvo) => abreHoja({
  titulo, cuerpo: html`<${Opciones} de=${personas.filter((p) => p.persona !== salvo).map((p) => ({ nombre: p.nombre, titulo: p.nombre || t(p.soy_yo ? 'equipo.tu' : 'sin_nombre'), nota: p.soy_yo && p.nombre ? t('equipo.tu') : p.zona, hace: () => alElegir(p) }))} />`,
});

function Decision({ d, personas, alCerrar, alAbrir }) {
  const [cerrando, pon] = useState(false);
  // Si la decisión no trae su frase, está en la ficha del cliente: sin frase no se afirma nada.
  const suCliente = d.cliente === undefined ? d.asunto : d.cliente; // el asunto no siempre es la clave del cliente
  const ficha = usaDatos(FUNCIONAL && !d.cita && d.tipo === 'contacto_sin_dueno' && suCliente ? `clientes/${encodeURIComponent(suCliente)}` : null).datos;
  const suya = d.cita || ficha?.sin_contestar_cita || (ficha?.ultimo?.de === 'contacto' ? ficha.ultimo : null);
  const chat = ficha?.chats?.[0];
  const [reparto, ponReparto] = useState(d.reparto || []);
  const nombreDe = (id) => primero(personas.find((p) => p.persona === id)?.nombre);
  const termina = (texto, manda) => {
    pon(true);
    setTimeout(() => { alCerrar(d.asunto); gesto({ texto, manda, alDeshacer: () => alAbrir(d.asunto) }); }, quieto() ? 0 : 460);
  };
  const asigna = (p) => termina(t(p.soy_yo && !p.nombre ? 'decide.dado_tu' : 'decide.dado', { nombre: primero(d.nombre) || t('sin_nombre'), a: primero(p.nombre) }), () => pide('POST', `decisiones/${encodeURIComponent(d.asunto)}/asignar`, { a: p.persona }).then((r) => {
    // Quien pasa a llevar otra persona deja de estar entre lo tuyo: no se vuelve a pedir.
    if (!p.soy_yo && suCliente) olvida(`clientes/${encodeURIComponent(suCliente)}`, `chats/${encodeURIComponent(chat || suCliente)}`, `visitas?cliente=${encodeURIComponent(suCliente)}`);
    return r;
  }));
  const deja = () => termina(t('decide.dejado'), () => pide('POST', `decisiones/${encodeURIComponent(d.asunto)}/dejar`));

  const partes = {
    contacto_sin_dueno: () => ({
      arriba: html`<div class="piedra-quien"><${Avatar} nombre=${d.nombre} tam="44" /><strong>${d.nombre || t('sin_nombre')}</strong></div>${FUNCIONAL && suya ? html`<p class="piedra-porque">${t('decide.sin_dueno')}</p><${Cita} cita=${suya} piedra=${true} clase="cita-grande" />` : html`<h2>${t('decide.sin_dueno')}</h2><p class="piedra-linea">${d.linea || t('decide.sin_dueno.nota')}</p>${d.cita && html`<${Cita} cita=${d.cita} piedra=${true} sinIr=${true} />`}`}`,
      abajo: d.propuesta
        ? html`<p class="piedra-rotulo">${t('decide.propongo')}</p><div class="propuesta"><${Avatar} nombre=${d.propuesta.nombre} tam="46" /><span><strong>${d.propuesta.nombre}</strong><em>${d.propuesta.porque}</em></span></div>
          <div class="piedra-accion"><${Boton} tipo="oro" ancho onClick=${() => asigna(d.propuesta)}>${t('decide.daselo', { nombre: primero(d.propuesta.nombre) })}<//></div>
          <div class="piedra-otros centro"><button type="button" onClick=${() => eligePersona(t('decide.quien'), personas, asigna, d.propuesta.persona)}>${t('decide.otra')}</button></div>`
        : html`${FUNCIONAL && suya && d.linea && html`<p class="piedra-borrador">${d.linea}</p>`}<div class="piedra-accion">${puede('reparte') ? html`<${Boton} tipo="oro" ancho onClick=${() => eligePersona(t('decide.quien'), personas, asigna)}>${t('decide.elige')}<//>`
            : html`<${Boton} tipo="oro" icono="chat" ancho disabled=${!chat} onClick=${() => ve('chat', chat)}>${t('decide.lee')}<//>`}</div>
          <${Vendra} ids=${['reparte', 'propone']} clase="en-piedra" />`,
    }),
    regla_sube: () => ({
      arriba: html`<p class="piedra-rotulo">${t('decide.regla')}</p><h2 class="regla-en-piedra">«${d.nombre.replace(/[.]$/, '')}»</h2>`,
      abajo: html`<p class="piedra-borrador">${d.linea}.</p>
        <ol class="escalon"><li><${Pasos} paso=${d.paso - 1} />${t('decide.ahora', { paso: t(`paso.${d.paso - 1}`) })}</li><li class="nuevo"><${Pasos} paso=${d.paso} />${t('decide.pasaria', { paso: t(`paso.${d.paso}`) })}<em>${t(`paso.${d.paso}.nota`)}</em></li></ol>
        <div class="piedra-accion"><${Boton} tipo="oro" ancho onClick=${() => termina(t('regla.subida'), () => pide('POST', `reglas/${encodeURIComponent(d.regla)}/peldano`, { paso: d.paso }))}>${t('decide.sube')}<//></div>
        <div class="piedra-otros centro"><button type="button" onClick=${() => ve('regla', d.regla)}>${t('decide.casos')}</button><button type="button" onClick=${deja}>${t('decide.deja')}</button></div>`,
    }),
    baja: () => ({
      arriba: html`<div class="piedra-quien"><${Avatar} nombre=${d.nombre} tam="44" /><strong>${d.nombre}</strong></div><h2>${d.linea}</h2>`,
      abajo: html`<p class="piedra-rotulo">${t('decide.reparto')}</p><ul class="reparto">${reparto.map((r, i) => html`<li key=${r.cliente}><button type="button" onClick=${() => eligePersona(t('decide.quien_lleva', { nombre: primero(r.nombre) }), personas, (p) => ponReparto(reparto.map((x, k) => (k === i ? { ...x, a: p.persona, porque: null } : x))), r.a)}>
          <span><strong>${r.nombre}</strong>${r.porque && html`<em>${r.porque}</em>`}</span><b>${nombreDe(r.a)}<${Icono} de="baja" tam="16" /></b></button></li>`)}</ul>
        <div class="piedra-accion"><${Boton} tipo="oro" ancho onClick=${() => termina(t('decide.repartido'), () => pide('POST', `decisiones/${encodeURIComponent(d.asunto)}/asignar`, { reparto: reparto.map(({ cliente, a }) => ({ cliente, a })) }))}>${t('decide.reparte')}<//></div>`,
    }),
  };
  const p = (partes[d.tipo] || partes.contacto_sin_dueno)();
  return html`<${Losa} semilla=${d.asunto} cerrando=${cerrando} arriba=${p.arriba} abajo=${p.abajo} />`;
}

export function HoyDireccion() {
  const { sesion } = usaEstado();
  const [, pinta] = useState(0);
  const repinta = () => pinta((n) => n + 1);
  const dec = usaDatos('decisiones');
  const eq = usaDatos(puede('equipo') ? 'equipo' : null);
  const semana = usaDatos(puede('semana_oficina') ? 'semana' : null);
  const s = semana.datos;
  if (dec.cargando) return html`<div class="pagina"><${Cabecera} titulo=${saludo(primero(sesion?.yo.nombre))} /><${Cargando} /></div>`;
  if (!dec.datos) return html`<div class="pagina"><${Cabecera} titulo=${saludo(primero(sesion?.yo.nombre))} /><${Tropiezo} ...${dec} /></div>`;
  const quedan = dec.datos.decisiones.filter((d) => !ocultas.has(d.asunto));
  const primera = quedan.find((d) => d.asunto === elegida) || quedan[0];
  const resto = quedan.filter((d) => d !== primera);
  const titulo = (d) => (d.tipo === 'regla_sube' ? t('decide.regla') : d.nombre || t('sin_nombre'));
  const lineas = [['hecho', s?.absorbido], ['para', s?.bloqueado], ['orden', s?.aprendido]].filter(([, x]) => x);
  return html`<div class="pagina hoy">
    <${Cabecera} titulo=${saludo(primero(sesion?.yo.nombre))} nota=${tn('decide.esperan', quedan.length)} />
    <div class="hoy-ahora">${primera ? html`<${Decision} key=${primera.asunto} d=${primera} personas=${eq.datos?.personas || []} alCerrar=${(id) => { ocultas.add(id); elegida = null; repinta(); }} alAbrir=${(id) => { ocultas.delete(id); elegida = id; repinta(); }} />`
      : html`<${Losa} semilla="calma" alto=${120} clase="piedra-fin" arriba=${html`<h2>${t('hoy.fin')}</h2>`} abajo=${html`<h2>${t('decide.fin')}</h2><p>${t('decide.fin.nota')}</p>`} />`}</div>
    <div class="hoy-lista">
      ${!!resto.length && html`<section class="tramo"><h2>${t('hoy.despues')}</h2><${Hilo} semilla="despues" /><ul>${resto.map((d) => html`<${Fila} key=${d.asunto} nombre=${d.tipo === 'regla_sube' ? null : d.nombre} titulo=${titulo(d)} texto=${d.linea} dato=${d.desde && breve(d.desde)} onClick=${() => { elegida = d.asunto; repinta(); scrollTo({ top: 0, behavior: 'smooth' }); }} />`)}</ul></section>`}
      ${!!lineas.length && html`<${Grupo} titulo=${t('decide.semana')} clase="semana-lineas"><ul>${lineas.map(([i, x]) => html`<li key=${i}><${Icono} de=${i} tam="22" /><p>${x}.</p></li>`)}</ul><//>`}
      <${Vendra} ids=${['pide_subir', 'baja']} titulo=${t('vendra.decide')} clase="hondo" /><${Vendra} ids=${['equipo', 'persona']} titulo=${t('equipo.titulo')} clase="hondo" /><${Vendra} ids=${['semana_oficina']} titulo=${t('decide.semana')} clase="hondo" />
    </div></div>`;
}

export function Equipo({ activo }) {
  const eq = usaDatos('equipo');
  return html`<div class=${`pagina equipo${activo ? ' con-ficha' : ''}`}><${Cabecera} titulo=${t('equipo.titulo')} nota=${t('equipo.nota')} />
    ${eq.cargando ? html`<${Cargando} filas="4" />` : !eq.datos ? html`<${Tropiezo} ...${eq} />` : eq.datos.personas.length ? html`<ul class="lista-suelta">${eq.datos.personas.map((p) => html`<${Fila} key=${p.persona} nombre=${p.nombre} titulo=${p.nombre || t('equipo.sin_nombre')} texto=${p.soy_yo ? t('equipo.tu') : p.zona} onClick=${puede('persona') ? () => ve('persona', p.persona) : null}><//>`)}</ul>${!!eq.datos.sin_nombre && html`<p class="nota-pie izquierda">${tn('decide.sin_nombre', eq.datos.sin_nombre)}</p>`}<${Vendra} ids=${['persona', 'baja']} clase="hondo" />`
      : html`<div class="vacio"><h2>${t('equipo.vacio')}</h2></div>`}</div>`;
}

export function Persona({ id }) {
  const p = usaDatos(`equipo/${encodeURIComponent(id)}`);
  const eq = usaDatos('equipo');
  if (p.cargando) return html`<div class="pagina"><${Barra} padre="equipo" /><${Cargando} /></div>`;
  if (!p.datos) return html`<div class="pagina"><${Barra} padre="equipo" /><${Tropiezo} ...${p} /></div>`;
  const x = p.datos;
  const pasa = (a) => eligePersona(t('decide.quien_lleva', { nombre: primero(a.nombre) || t('sin_nombre') }), eq.datos?.personas || [], (q) => gesto({
    texto: t('decide.dado', { nombre: primero(a.nombre) || t('sin_nombre'), a: primero(q.nombre) }),
    manda: () => pide('POST', `equipo/${encodeURIComponent(id)}/pasar`, { asunto: a.asunto, a: q.persona }),
  }), id);
  return html`<div class="pagina persona"><${Barra} padre="equipo" titulo="" />
    <header class="ficha-cara"><${Avatar} nombre=${x.nombre} tam="76" /><div><h1>${x.nombre || t('equipo.sin_nombre')}</h1>${x.zona && html`<p>${x.zona}</p>`}</div></header>
    <p class="ve-lo-mismo"><${Icono} de="ojo" tam="20" /> ${t('equipo.ve_lo_mismo', { nombre: primero(x.nombre) || t('equipo.esta_persona') })}</p>
    ${x.asuntos.length ? html`<${Grupo} titulo=${t('equipo.abierto')}><ul class="lista-suelta">${x.asuntos.map((a) => html`<${Fila} key=${a.asunto} nombre=${a.nombre} texto=${a.linea} dato=${a.desde && breve(a.desde)}>
        ${a.cita && html`<div class="bajo-fila"><${Cita} cita=${a.cita} sinIr=${true} /></div>`}
        ${a.puede?.includes('pasar') && html`<div class="bajo-fila"><button type="button" class="enlace" onClick=${() => pasa(a)}>${t('equipo.pasar')}</button></div>`}<//>`)}</ul><//>`
      : html`<div class="vacio"><h2>${t('equipo.nada_abierto')}</h2><p>${t('equipo.nada_abierto.nota')}</p></div>`}</div>`;
}
