// Un cliente: lo que toca ahora, lo que conviene saber antes de llamar y lo que ha pasado.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, fechaLarga, dia, hora, porQue } from '../nucleo/texto.js';
import { puede, RAIZ, FUNCIONAL, CONECTADA } from '../nucleo/version.js';
import { usaDatos, demostracion, refresca, pide, quedan } from '../nucleo/datos.js';
import { ve, avisa, estado } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Barra, Boton, Cita, Cargando, Tropiezo, Grupo, primero } from '../piezas/comunes.js';
import { Piedra } from '../piezas/piedra.js';
import { Foto, Pasos, VisitaFoto, pisoDe } from '../piezas/pisos.js';
import { abreVisita } from '../piezas/visita.js';
import { CaminoToca, alDia } from '../piezas/operacion.js';
import { Vendra, VendraAqui } from '../piezas/vendra.js';
import { Informe } from '../piezas/informe.js';
import { Vigilado, teToca } from './hoy.js';
import { Callado } from './direccion.js';

const iso = (x) => x || '';
const ROTULOS = { promesa: 'ficha.promesa', promesa_cumplida: 'ficha.cumplida' };
/** Las que has contado tú traen lo dicho; la historia sabe además las otras. La misma no sale dos veces:
 *  cada una de las tuyas se junta con la de su piso (mejor la del mismo día) y manda la fecha de la historia. */
function todas(contadas = [], sabidas = []) {
  const dia = (v) => iso(v.fecha).slice(0, 10);
  const quedan = [...sabidas];
  const busca = (vale) => { const i = quedan.findIndex(vale); return i < 0 ? null : quedan.splice(i, 1)[0]; };
  const delDia = contadas.map((v) => busca((s) => s.inmueble === v.inmueble && dia(s) === dia(v)));
  const unidas = contadas.map((v, i) => { const s = delDia[i] || busca((x) => x.inmueble === v.inmueble); return s ? { ...v, fecha: s.fecha } : v; });
  return [...unidas, ...quedan];
}
/** Una visita que no se hizo no se cuenta como visita. */
const rotuloVisita = (v) => (v.suyo ? t('ficha.visita.suyo', { piso: v.inmueble }) : !v.inmueble ? t('ficha.visita.sin') : t(v.ocurrida === 'no' ? 'ficha.visita.no' : v.ocurrida === 'sin_constancia' ? 'ficha.visita.acta' : 'ficha.visita', { piso: v.inmueble }));

export function Ficha({ id }) {
  const f = usaDatos(`clientes/${encodeURIComponent(id)}`);
  const vigilo = usaDatos(puede('vigilo') ? 'vigilo' : null);
  const visitas = usaDatos(puede('visita') ? `visitas?cliente=${encodeURIComponent(id)}` : null);
  const entera = puede('historia');
  const historia = usaDatos(FUNCIONAL && entera ? `clientes/${encodeURIComponent(id)}/historia` : null);
  // Lo que escribe quien no lleva nadie, dirección no lo lee: se dice qué pasa, por qué y qué se puede hacer.
  const callado = !!(f.datos?.ultimo || f.datos?.sin_contestar_cita)?.oculta;
  const hilo = usaDatos(f.datos && !callado ? `chats/${encodeURIComponent(f.datos.chats?.[0] || id)}/mensajes?limite=${FUNCIONAL && entera ? 100 : 30}` : null);
  const cartera = usaDatos(puede('operaciones') && f.datos && !callado ? `cartera/${encodeURIComponent(id)}` : null).datos;
  const suya = estado.sesion?.yo.papel === 'agente'; // dirección mira, no mueve
  const operacion = alDia(cartera?.operacion);
  const visita = quedan(cartera?.visita ? [cartera.visita] : [])[0];
  const [toda, ponToda] = useState(false);
  const [cerrada, ponCerrada] = useState(null);

  if (f.cargando) return html`<div class="pagina"><${Barra} padre="clientes" /><${Cargando} /></div>`;
  if (!f.datos) return html`<div class="pagina"><${Barra} padre="clientes" /><${Tropiezo} ...${f} /></div>`;

  const c = f.datos;
  const quien = primero(c.nombre) || t('sin_nombre');
  const chat = c.chats?.[0] || id;
  const suyas = (vigilo.datos?.cosas || []).filter((x) => x.cliente === id);
  const mias = suyas.filter((x) => x.de === 'yo');
  const se = c.se || [];
  const mensajes = hilo.datos?.mensajes || [];
  const ultimoSuyo = [...mensajes].reverse().find((m) => m.de === 'contacto' && m.texto);
  const portada = !callado && (pisoDe(id) || cartera?.operacion?.piso || cartera?.visita?.piso)?.foto;
  const piso = !portada && demostracion()?.pisoDe?.(id);
  const toca = !callado && c.toca && c.toca.id !== cerrada ? c.toca : null;
  // Lo que espera respuesta o ya venció es de la persona, no «lo vigilo yo».
  const tuyas = FUNCIONAL && !callado ? suyas.filter(teToca) : [];
  const cosas = callado ? [] : suyas.filter((x) => !tuyas.includes(x));
  const espera = !callado && !tuyas.some((x) => x.cita?.mensaje === c.sin_contestar_cita?.mensaje) && c.sin_contestar_cita;

  // Antes de llamar: tres cosas como mucho, y cada una con su frase detrás.
  const antes = [
    ...mias.map((x) => ({ texto: x.linea, cita: x.cita, mia: true })),
    ...(c.sin_contestar_cita ? [{ texto: t('ficha.espera'), cita: c.sin_contestar_cita }] : []),
    ...se,
  ].slice(0, 3);
  const yaDicho = (toca?.cita || c.sin_contestar_cita)?.mensaje; // la frase que ya está arriba no se repite
  const dichos = historia.datos?.dichos || [];
  const marca = new Map(dichos.map((x) => [x.cita.mensaje, x.tipo]));
  const cargados = new Set(mensajes.map((m) => m.id));
  // Las visitas de otros a su piso: es quien lo vende.
  const suPiso = (visitas.datos?.visitas || []).filter((v) => v.propietario === id && v.cliente !== id);
  const hechos = [
    ...todas(visitas.datos?.visitas?.filter((v) => !suPiso.includes(v)), historia.datos?.visitas).concat(suPiso.map((v) => ({ ...v, suyo: true }))).map((v) => ({ fecha: v.fecha, clase: 'visita', v })),
    ...mensajes.filter((m) => m.texto && (entera || m.id !== yaDicho)).map((m) => ({ fecha: m.fecha, clase: 'mensaje', m, tipo: marca.get(m.id) })),
    // Lo prometido y el primer mensaje salen aunque queden más atrás que lo que se ha traído del chat.
    ...(hilo.datos ? dichos.filter((x) => !cargados.has(x.cita.mensaje)) : []).map(({ tipo, cita: c }) => ({ fecha: c.fecha, clase: 'mensaje', tipo, m: { id: c.mensaje, de: c.de, texto: c.texto } })),
  ].sort((a, b) => iso(b.fecha).localeCompare(iso(a.fecha)));
  const cuantos = toda ? hechos.length : entera ? 5 : 3;

  // El botón solo sale si el servidor dice que quien mira puede llamar (lo lleva y hay teléfono); sin ese dato, no.
  // La demostración congelada no llama: se queda como estaba.
  const llamable = puede('llama') && c.puede_llamar === true && !callado && (CONECTADA || !FUNCIONAL);

  // Los que caben en una fila salen en una fila: con cuatro, dos y dos.
  const apunta = puede('agenda') && !callado && suya;
  const gestos = [!callado, llamable, apunta, puede('visita')].filter(Boolean).length;

  return html`<div class=${`pagina ficha${portada ? ' con-portada' : ''}`}><${Barra} padre="clientes" titulo="" />
    ${portada ? html`<header class="portada"><${Foto} de=${portada} pronto><span class="foto-pie"><${Avatar} nombre=${c.nombre} tam="72" /><span><h1>${c.nombre || t('sin_nombre')}</h1>${c.quien_es && html`<em>${c.quien_es}</em>`}</span></span><//></header>` : html`<header class="ficha-cara"><${Avatar} nombre=${c.nombre} tam="76" /><div><h1>${c.nombre || t('sin_nombre')}</h1>${c.quien_es ? html`<p>${c.quien_es}</p>` : html`<${VendraAqui} id="quien_es" />`}</div></header>`}
    <nav class=${`ficha-gestos${['', ' uno', ' dos', '', ' cuatro'][gestos]}`} aria-label=${t('ficha.gestos')}>
      ${!callado && html`<button type="button" onClick=${() => ve('chat', chat)}><${Icono} de="chat" /><span>${t('ficha.chat')}</span></button>`}
      ${llamable && html`<${Llamar} id=${id} />`}
      ${apunta && html`<button type="button" onClick=${() => ve('apunta', 'cliente', id)}><${Icono} de="calendario" /><span>${t('apunta.corto')}</span></button>`}
      ${puede('visita') && html`<button type="button" onClick=${() => ve('habla', id)}><${Icono} de="micro" /><span>${t('ficha.contar')}</span></button>`}</nav>
    ${puede('llama') && c.llamada_prohibida === true && !callado && html`<p class="nota-pie llamada-prohibida">${t('ficha.llamar.prohibido')}</p>`}

    ${callado && html`<${Callado} id=${id} ultimo=${c.ultimo} espera=${c.sin_contestar} />`}
    ${toca && html`<section class="ficha-toca"><${Piedra} key=${toca.id} tarjeta=${toca} alCerrar=${ponCerrada} alAbrir=${() => { ponCerrada(null); refresca('clientes'); }} /></section>`}
    ${piso?.foto && html`<figure class="ficha-piso"><img src=${`${RAIZ}assets/pisos/${piso.foto}.webp`} alt="" loading="lazy" width="720" height="480" /><figcaption>${piso.nombre}</figcaption></figure>`}
    ${visita && html`<section class="tramo"><h2>${t('ficha.visita_que_viene')}</h2><${VisitaFoto} v=${visita} alTocar=${abreVisita} /></section>`}
    ${operacion && html`<section class="tramo"><h2>${t(operacion.tipo === 'venta' ? 'ficha.su_venta' : 'ficha.su_compra')}</h2>${suya ? html`<${CaminoToca} o=${operacion} />` : html`<${Pasos} paso=${operacion.paso} nombres />`}${operacion.sigue && html`<p class="sigue-esto">${operacion.sigue}</p>`}</section>`}
    ${!toca && !puede('antes_de_llamar') && espera && html`<${Grupo} titulo=${t('ficha.espera')}><${Cita} cita=${espera} /><//>`}
    ${!!tuyas.length && html`<${Grupo} titulo=${t('ficha.te_toca')}><ul>${tuyas.map((x) => html`<${Vigilado} key=${x.id || x.clase} x=${x} conHilo=${false} />`)}</ul><//>`}
    ${puede('antes_de_llamar') && !!antes.length && html`<${Grupo} titulo=${t('ficha.antes')} nota=${t('ficha.antes.nota')}><ul class="sabe">${antes.map((x, i) => html`<${Sabe} key=${i} x=${x} />`)}</ul><//>`}
    ${!!cosas.length && html`<${Grupo} titulo=${t('vigilo.titulo')}><ul>${cosas.map((x) => html`<${Vigilado} key=${x.id} x=${x} conHilo=${false} />`)}</ul><//>`}
    ${FUNCIONAL && puede('informe') && !callado && !!suPiso.length && html`<${Informe} id=${id} visitas=${suPiso} />`}
    ${!!hechos.length && html`<section class="tramo historia"><h2>${t(entera ? 'ficha.historia' : 'ficha.ultimo')}</h2><ol>${hechos.slice(0, cuantos).map((h, i) => {
      const nuevo = i === 0 || fechaLarga(h.fecha) !== fechaLarga(hechos[i - 1].fecha);
      return html`<li key=${i} class=${nuevo ? 'dia-nuevo' : ''}>${nuevo && html`<time>${dia(h.fecha)}</time>`}
        ${h.clase === 'visita' ? html`<div class="visita"><strong><${Icono} de="casa" tam="18" /> ${rotuloVisita(h.v)}</strong>${h.v.contada && html`<p class="visita-contada">${t('ficha.visita.contada')}</p>`}
            ${[...h.v.valorado.map((x) => ['visita.bien', x]), ...h.v.frena.map((x) => ['visita.frena', x]), ...(h.v.promesas || []).map((x) => ['habla.visita.prometiste', x.texto])].map(([k, x]) => html`<p key=${k + x}><em>${t(k)}</em><span>${x}</span></p>`)}</div>`
          : html`<button type="button" class=${`dicho${h.m.de === 'agente' ? ' dicho-mio' : ''}`} onClick=${() => ve('chat', chat, h.m.id)}><span>${h.m.de === 'agente' ? t('ficha.tu') : quien}</span> ${h.m.texto}<small><i class="solo-lector">${hora(h.fecha)}</i>${ROTULOS[h.tipo] && t(ROTULOS[h.tipo])}</small></button>`}</li>`;
    })}</ol>${entera && hechos.length > 5 && html`<div class="historia-mas"><${Boton} onClick=${() => ponToda(!toda)}>${toda ? t('ficha.menos') : tn('ficha.toda', hechos.length)}<//></div>`}</section>`}
    ${entera && hilo.datos?.anterior && html`<p class="nota-pie"><button type="button" class="enlace" onClick=${() => ve('chat', chat)}>${t('ficha.anteriores')}</button></p>`}
    ${ultimoSuyo ? null : !hechos.length && hilo.datos && html`<p class="nota-pie">${t('ficha.sin_mensajes')}</p>`}
    <${Vendra} ids=${['antes_de_llamar', 'llama', 'historia', 'papeles']} clase="hondo" />
  </div>`;
}
/** El número no pasa por aquí: se pide un vale y el servidor contesta al formulario con `tel:`, que abre el
 *  marcador del móvil sin que se mueva la pantalla. */
function Llamar({ id }) {
  const [ocupado, pon] = useState(false);
  const llama = async () => {
    if (demostracion()) return avisa(t('ficha.llamar.demo'));
    // En ventana aparte: enviado desde la propia app, el `tel:` la deja sin responder a los toques. Y se abre en el
    // mismo toque: si se espera a la respuesta, el teléfono la bloquea.
    const ventana = window.open('', 'veta_llamada');
    pon(true);
    try {
      const { abrir, vale } = await pide('POST', `clientes/${encodeURIComponent(id)}/llamar`);
      const f = Object.assign(document.createElement('form'), { method: 'POST', action: abrir, target: ventana ? 'veta_llamada' : '_self' });
      f.append(Object.assign(document.createElement('input'), { type: 'hidden', name: 'vale', value: vale }));
      document.body.append(f);
      f.submit();
      f.remove();
      // El marcador no cambia la ventana: si sigue en blanco, sobra. Si el servidor puso una página de aviso, se queda.
      setTimeout(() => { try { if (ventana.location.href === 'about:blank') ventana.close(); } catch { /* ya no está */ } }, 4000);
    } catch (e) {
      ventana?.close();
      avisa(e.motivo === 'prohibido' ? t('ficha.llamar.prohibido') : porQue(e), { tono: 'mal', segundos: 5 });
    }
    pon(false);
  };
  return html`<button type="button" disabled=${ocupado} onClick=${llama}><${Icono} de="llama" /><span>${t('ficha.llamar')}</span></button>`;
}
/** Una cosa sabida: se toca y enseña de dónde sale. */
function Sabe({ x }) {
  const [abierto, pon] = useState(false);
  return html`<li><button type="button" aria-expanded=${abierto} onClick=${() => pon(!abierto)}><span>${x.texto}</span><${Icono} de="baja" tam="18" /></button>
    ${abierto && html`<div class="sabe-cita"><${Cita} cita=${x.cita} mia=${x.mia} /></div>`}</li>`;
}
