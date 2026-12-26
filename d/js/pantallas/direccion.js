// Dirección: solo lo que nadie más puede decidir. Los nombres salen al elegir a quién, sin cifras.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, saludo, dia, hora } from '../nucleo/texto.js';
import { usaDatos, pide, gesto, olvida } from '../nucleo/datos.js';
import { puede } from '../nucleo/version.js';
import { usaEstado, ve, abreHoja, quieto } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Cabecera, Avatar, Boton, Cita, Cargando, Fila, Grupo, Opciones, Tropiezo, primero } from '../piezas/comunes.js';
import { Losa } from '../piezas/piedra.js';
import { Vendra } from '../piezas/vendra.js';
import { alTitular } from './hoy.js';
import { usaRecados, Recados } from './recados.js';
import { Camino } from '../piezas/pisos.js';

const ocultas = new Set();
let elegida = null;

// Por orden alfabético, y quien aún no ha puesto su nombre, al final.
/** Lo que escribe quien no lleva nadie, dirección no lo lee: desde cuándo espera, por qué no se enseña y qué se puede hacer. */
export const Callado = ({ id, ultimo, espera }) => html`<${Grupo} titulo=${t('decide.sin_dueno')} nota=${[espera && t('decide.sin_contestar'), ultimo?.fecha && ultimo.de !== 'agente' && t('decide.desde', { dia: dia(ultimo.fecha), hora: hora(ultimo.fecha) })].filter(Boolean).join(' ')}>
  <${Cita} cita=${{ oculta: true }} /><div class="grupo-accion"><${Boton} tipo="tinta" ancho onClick=${() => { elegida = id; ve('hoy'); }}>${t('decide.elige')}<//></div><//>`;

const porNombre = (a, b) => !a.nombre - !b.nombre || (a.nombre || '').localeCompare(b.nombre || '');
const eligePersona = (titulo, equipo, alElegir, salvo) => abreHoja({
  titulo,
  cuerpo: html`<${Opciones} de=${[...(equipo?.personas || [])].sort(porNombre).filter((p) => p.persona !== salvo).map((p) => ({ nombre: p.nombre, titulo: p.nombre || t(p.soy_yo ? 'equipo.tu' : 'sin_nombre'), nota: p.soy_yo && p.nombre ? t('equipo.tu') : p.zona, hace: () => alElegir(p) }))} />
    ${!!equipo?.sin_nombre && html`<p class="nota-pie izquierda">${tn('decide.sin_nombre', equipo.sin_nombre)}</p>`}`,
});

function Decision({ d, equipo, alCerrar, alAbrir }) {
  const [cerrando, pon] = useState(false);
  const suCliente = d.cliente === undefined ? d.asunto : d.cliente; // el asunto no siempre es la clave del cliente
  // Para subir una regla hay que tener delante en qué casos se ha visto.
  const regla = usaDatos(d.tipo === 'regla_sube' && d.regla ? `reglas/${encodeURIComponent(d.regla)}` : null).datos;
  const pruebas = (regla?.casos || []).filter((c) => c.cita?.texto).slice(0, 2);
  const personas = equipo?.personas || [];
  // De quien no lleva nadie se dice qué pasa y desde cuándo; lo que escribió, solo lo lee quien lo lleve.
  const linea = d.linea || [t('decide.sin_contestar'), d.desde && t('decide.desde', { dia: dia(d.desde), hora: hora(d.desde) })].filter(Boolean).join(' ');
  const [reparto, ponReparto] = useState(d.reparto || []);
  const nombreDe = (id) => primero(personas.find((p) => p.persona === id)?.nombre);
  const termina = (texto, manda) => {
    pon(true);
    setTimeout(() => { alCerrar(d.asunto); gesto({ texto, manda, alDeshacer: () => alAbrir(d.asunto) }); }, quieto() ? 0 : 460);
  };
  const asigna = (p) => termina(t(p.soy_yo && !p.nombre ? 'decide.dado_tu' : 'decide.dado', { nombre: primero(d.nombre) || t('sin_nombre'), a: primero(p.nombre) }), () => pide('POST', `decisiones/${encodeURIComponent(d.asunto)}/asignar`, { a: p.persona }).then((r) => {
    // Quien pasa a llevar otra persona deja de estar entre lo tuyo: no se vuelve a pedir.
    if (!p.soy_yo && suCliente) olvida(`clientes/${encodeURIComponent(suCliente)}`, 'chats/', `visitas?cliente=${encodeURIComponent(suCliente)}`);
    return r;
  }));
  const deja = () => termina(t('decide.dejado'), () => pide('POST', `decisiones/${encodeURIComponent(d.asunto)}/dejar`));

  const partes = {
    contacto_sin_dueno: () => ({
      arriba: html`<button type="button" class="piedra-quien" disabled=${!suCliente} onClick=${() => ve('cliente', suCliente)}><${Avatar} nombre=${d.nombre} tam="36" /><strong>${d.nombre || t('sin_nombre')}</strong></button>
        <h2 data-titular tabindex="-1">${t('decide.sin_dueno')}</h2><p class="piedra-linea">${linea}</p><${Cita} cita=${{ oculta: true }} />`,
      abajo: d.propuesta
        ? html`<p class="piedra-rotulo">${t('decide.propongo')}</p><div class="propuesta"><${Avatar} nombre=${d.propuesta.nombre} tam="46" /><span><strong>${d.propuesta.nombre}</strong><em>${d.propuesta.porque}</em></span></div>
          <div class="piedra-accion"><${Boton} tipo="principal" ancho onClick=${() => asigna(d.propuesta)}>${t('decide.daselo', { nombre: primero(d.propuesta.nombre) })}<//></div>
          <div class="piedra-otros centro"><button type="button" onClick=${() => eligePersona(t('decide.quien'), equipo, asigna, d.propuesta.persona)}>${t('decide.otra')}</button></div>`
        : html`<div class="piedra-accion"><${Boton} tipo="principal" ancho onClick=${() => eligePersona(t('decide.quien'), equipo, asigna)}>${t('decide.elige')}<//></div>
          <${Vendra} ids=${['propone']} clase="en-piedra" />`,
    }),
    regla_sube: () => ({
      arriba: html`<p class="piedra-rotulo">${t('decide.regla')}</p><h2 class="regla-en-piedra" data-titular tabindex="-1">«${d.nombre.replace(/[.]$/, '')}»</h2>`,
      abajo: html`<p class="piedra-borrador">${d.linea}.</p>
        ${!!pruebas.length && html`<ul class="pruebas">${pruebas.map((c, i) => html`<li key=${i}><${Cita} cita=${c.cita} piedra=${true} sinIr=${true} /></li>`)}</ul>`}
        <ol class="escalon"><li>${t('decide.ahora', { paso: t(`paso.${d.paso - 1}`) })}</li><li class="nuevo">${t('decide.pasaria', { paso: t(`paso.${d.paso}`) })}<em>${t(`paso.${d.paso}.nota`)}</em></li></ol>
        <div class="piedra-accion"><${Boton} tipo="principal" ancho onClick=${() => termina(t('regla.subida'), () => pide('POST', `reglas/${encodeURIComponent(d.regla)}/peldano`, { paso: d.paso }))}>${t('decide.sube')}<//></div>
        <div class="piedra-otros centro"><button type="button" onClick=${() => ve('regla', d.regla)}>${t('decide.casos')}</button><button type="button" onClick=${deja}>${t('decide.deja')}</button></div>`,
    }),
    baja: () => ({
      arriba: html`<div class="piedra-quien"><${Avatar} nombre=${d.nombre} tam="36" /><strong>${d.nombre}</strong></div><h2 data-titular tabindex="-1">${d.linea}</h2>`,
      abajo: html`<p class="piedra-rotulo">${t('decide.reparto')}</p><ul class="reparto">${reparto.map((r, i) => html`<li key=${r.cliente}><button type="button" onClick=${() => eligePersona(t('decide.quien_lleva', { nombre: primero(r.nombre) }), equipo, (p) => ponReparto(reparto.map((x, k) => (k === i ? { ...x, a: p.persona, porque: null } : x))), r.a)}>
          <span><strong>${r.nombre}</strong>${r.porque && html`<em>${r.porque}</em>`}</span><b>${nombreDe(r.a)}<${Icono} de="baja" tam="16" /></b></button></li>`)}</ul>
        <div class="piedra-accion"><${Boton} tipo="principal" ancho onClick=${() => termina(t('decide.repartido'), () => pide('POST', `decisiones/${encodeURIComponent(d.asunto)}/asignar`, { reparto: reparto.map(({ cliente, a }) => ({ cliente, a })) }))}>${t('decide.reparte')}<//></div>`,
    }),
  };
  const p = (partes[d.tipo] || partes.contacto_sin_dueno)();
  return html`<${Losa} cerrando=${cerrando} arriba=${p.arriba} abajo=${p.abajo} />`;
}

export function HoyDireccion() {
  const { sesion } = usaEstado();
  const [, pinta] = useState(0);
  const repinta = () => pinta((n) => n + 1);
  const dec = usaDatos('decisiones');
  const recados = usaRecados();
  const eq = usaDatos(puede('equipo') ? 'equipo' : null);
  const semana = usaDatos(puede('semana_oficina') ? 'semana' : null);
  const s = semana.datos;
  const ventas = usaDatos(puede('operaciones_oficina') ? 'operaciones' : null).datos;
  if (dec.cargando) return html`<div class="pagina"><${Cabecera} titulo=${saludo(primero(sesion?.yo.nombre))} /><${Cargando} /></div>`;
  if (!dec.datos) return html`<div class="pagina"><${Cabecera} titulo=${saludo(primero(sesion?.yo.nombre))} /><${Tropiezo} ...${dec} /></div>`;
  const quedan = dec.datos.decisiones.filter((d) => !ocultas.has(d.asunto));
  const primera = quedan.find((d) => elegida && (d.asunto === elegida || d.cliente === elegida)) || quedan[0];
  const resto = quedan.filter((d) => d !== primera);
  const titulo = (d) => (d.tipo === 'regla_sube' ? t('decide.regla') : d.nombre || t('sin_nombre'));
  const lineas = [['hecho', s?.absorbido], ['para', s?.bloqueado], ['orden', s?.aprendido]].filter(([, x]) => x);
  return html`<div class="pagina hoy">
    <${Cabecera} titulo=${saludo(primero(sesion?.yo.nombre))} nota=${tn('decide.esperan', quedan.length)} />
    <${Recados} filas=${recados.hoy} titulo=${t('recado.hoy')} cierra=${recados.cierra} />
    ${recados.error && !recados.datos && html`<${Tropiezo} ...${recados} />`}
    <div class="hoy-ahora">${primera ? html`<${Decision} key=${primera.asunto} d=${primera} equipo=${eq.datos} alCerrar=${(id) => { ocultas.add(id); elegida = null; repinta(); alTitular(); }} alAbrir=${(id) => { ocultas.delete(id); elegida = id; repinta(); }} />`
      : html`<${Losa} clase="piedra-fin" arriba=${html`<h2 data-titular tabindex="-1">${t('hoy.fin')}</h2>`} abajo=${html`<h2>${t('decide.fin')}</h2><p>${t('decide.fin.nota')}</p>`} />`}</div>
    <div class="hoy-lista">
      ${!!resto.length && html`<section class="tramo"><h2>${t('hoy.despues')}</h2><ul>${resto.map((d) => html`<${Fila} key=${d.asunto} nombre=${d.tipo === 'regla_sube' ? null : d.nombre} titulo=${titulo(d)} texto=${d.linea || t('decide.sin_contestar')} onClick=${() => { elegida = d.asunto; repinta(); alTitular(); }} />`)}</ul></section>`}
      ${ventas && html`<section class="tramo"><h2>${t('operaciones.oficina')}</h2><button type="button" class="camino-toca" aria-label=${t('operaciones.oficina')} onClick=${() => ve('operaciones')}><${Camino} cuentas=${ventas.camino} /></button></section>`}
      ${!!lineas.length && html`<${Grupo} titulo=${t('decide.semana')} clase="semana-lineas"><ul>${lineas.map(([i, x]) => html`<li key=${i}><${Icono} de=${i} tam="22" /><p>${x}.</p></li>`)}</ul><//>`}
      <${Recados} filas=${recados.proximas} titulo=${t('recado.proximas')} cierra=${recados.cierra} />
      <${Vendra} ids=${['pide_subir', 'baja', 'persona']} titulo=${t('vendra.decide')} clase="hondo" /><${Vendra} ids=${['semana_oficina']} titulo=${t('decide.semana')} clase="hondo" />
    </div></div>`;
}
