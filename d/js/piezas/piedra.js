// La piedra: el asunto que toca ahora. Arriba, lo que dijo el cliente. La grieta de oro. Abajo, lo que Veta ha escrito.
import { html, useState, useRef, useEffect } from '../vendor/preact-htm.js';
import { t, porQue } from '../nucleo/texto.js';
import { Icono } from '../nucleo/iconos.js';
import { pide, gesto, refresca, demostracion } from '../nucleo/datos.js';
import { abreHoja, avisa, ve, quieto, toque } from '../nucleo/estado.js';
import { Avatar, Boton, Cita, Opciones, primero, copiaTexto } from './comunes.js';
import { Grieta } from './veta.js';
import { ChatDeMentira } from './whatsapp.js';
import { Vendra } from './vendra.js';

/** Un asunto en una línea: qué pasa si Veta sabe decirlo; si no, lo que dijo el cliente, tal cual. */
export const lineaDe = (x) => x.motivo || (x.cita?.texto ? html`<span class="en-corto">${x.cita.de === 'agente' && html`${t('ficha.tu')}: `}«${x.cita.texto}»</span>` : x.quien_es || x.porque || null);

/** La losa sola: la usan el asunto del agente, las decisiones de dirección y el final del día. */
// En un móvil con poca altura (o con las barras del navegador a la vista) la veta ocupa la mitad.
const CORTA = '(max-height:740px) and (max-width:979px)';
function usaCorta() {
  const [si, pon] = useState(() => matchMedia(CORTA).matches);
  useEffect(() => {
    const q = matchMedia(CORTA);
    const f = () => pon(q.matches);
    q.addEventListener('change', f);
    return () => q.removeEventListener('change', f);
  }, []);
  return si;
}

export function Losa({ semilla, arriba, abajo, clase = '', cerrando, alto }) {
  return html`<article class=${`piedra ${clase}${cerrando ? ' piedra-cierra' : ''}`}><div class="piedra-dentro">
    <div class="piedra-arriba">${arriba}</div><${Grieta} semilla=${semilla} alto=${alto} /><div class="piedra-abajo">${abajo}</div>
  </div></article>`;
}

export function Piedra({ tarjeta, alCerrar, alAbrir, alUsar }) {
  const [fase, ponFase] = useState('lista'); // lista · cambia · whatsapp · vuelta · aprende · cierra
  const [texto, ponTexto] = useState(tarjeta.borrador);
  const [ocupada, ponOcupada] = useState(false);
  const [cambiado, ponCambiado] = useState(false);
  const [sinTelefono, ponSinTelefono] = useState(false); // lo dice el servidor al ir a abrir WhatsApp
  const corta = usaCorta();
  const sello = useRef(tarjeta.borrador_sello);
  const campo = useRef(null);
  const nombre = tarjeta.nombre;
  const quien = primero(nombre);
  const chat = tarjeta.cita?.chat;
  const editable = !!sello.current;
  const enviable = editable && tarjeta.audio_revisado !== false && tarjeta.tipo !== 'recordatorio';

  useEffect(() => {
    if (fase !== 'cambia' || !campo.current) return;
    const c = campo.current;
    const crece = () => { c.style.height = 'auto'; c.style.height = `${c.scrollHeight}px`; };
    crece();
    c.focus({ preventScroll: true });
    c.setSelectionRange(c.value.length, c.value.length);
    c.addEventListener('input', crece);
    return () => c.removeEventListener('input', crece);
  }, [fase]);

  // Con la tarjeta en la mano (se cambia, se envía), lo que llegue después no la quita de delante.
  useEffect(() => { if (fase !== 'lista') alUsar?.(tarjeta.id); }, [fase]);

  const termina = (aviso, manda) => {
    ponFase('cierra');
    setTimeout(() => {
      alCerrar(tarjeta.id);
      gesto({ texto: aviso, manda, alDeshacer: () => alAbrir(tarjeta.id) });
    }, quieto() ? 0 : 460);
  };
  const estado = (valor, aviso) => termina(t(aviso, { nombre: quien }), () => pide('POST', `hoy/${encodeURIComponent(tarjeta.id)}/estado`, { estado: valor }));

  const guarda = async () => {
    const nuevo = campo.current.value.trim();
    if (!nuevo || nuevo === texto) return ponFase('lista');
    ponOcupada(true);
    try {
      const r = await pide('POST', `hoy/${encodeURIComponent(tarjeta.id)}/borrador`, { texto: nuevo, sello: sello.current });
      sello.current = r.borrador_sello;
      ponTexto(nuevo);
      ponCambiado(true);
      ponFase('lista');
    } catch (e) {
      avisa(porQue(e), { tono: 'mal' });
      if (e.codigo === 'conflicto') refresca('hoy');
    }
    ponOcupada(false);
  };

  const abreWhatsApp = async () => {
    if (!enviable || sinTelefono) {
      const ok = await copiaTexto(texto);
      avisa(t(ok ? 'piedra.copiado' : 'piedra.no_copia'));
      if (ok && sinTelefono) ponFase('vuelta');
      return;
    }
    if (demostracion()) return ponFase('whatsapp');
    // La ventana se abre en el mismo toque: si se espera a la respuesta, el teléfono la bloquea.
    const ventana = window.open('', 'veta_wa');
    ponOcupada(true);
    try {
      const { abrir, vale } = await pide('POST', `hoy/${encodeURIComponent(tarjeta.id)}/wa-link`, { sello: sello.current });
      const f = Object.assign(document.createElement('form'), { method: 'POST', action: abrir, target: ventana ? 'veta_wa' : '_self' });
      f.append(Object.assign(document.createElement('input'), { type: 'hidden', name: 'vale', value: vale }));
      document.body.append(f);
      f.submit();
      f.remove();
      ponFase('vuelta');
    } catch (e) {
      ventana?.close();
      // Sin teléfono guardado no hay a quién abrirle el chat: lo copia, lo pega ella y me lo dice igual.
      if (e.motivo === 'sin_telefono') ponSinTelefono(true);
      else avisa(porQue(e), { tono: 'mal', segundos: 5 });
      if (['borrador_cambiado', 'ya_resuelta'].includes(e.motivo)) refresca('hoy');
    }
    ponOcupada(false);
  };

  const enviado = (alcance) => termina(t('piedra.enviado', { nombre: quien }), async () => {
    await pide('POST', `hoy/${encodeURIComponent(tarjeta.id)}/enviado`);
    if (alcance) await pide('POST', `hoy/${encodeURIComponent(tarjeta.id)}/aprender`, { alcance });
  });

  const mas = () => abreHoja({
    titulo: nombre || t('sin_nombre'),
    cuerpo: html`<${Opciones} de=${[
      { icono: 'cierra', titulo: t('piedra.mal'), nota: t('piedra.mal.nota'), hace: () => estado('mal', 'piedra.mal.hecho') },
      { icono: 'hecho', titulo: t('piedra.muerto'), nota: t('piedra.muerto.nota'), hace: () => estado('no-hace-falta', 'piedra.muerto.hecho') },
      { icono: 'copia', titulo: t('piedra.copiar'), hace: async () => avisa(t((await copiaTexto(texto)) ? 'piedra.copiado' : 'piedra.no_copia')) },
      chat && { icono: 'clientes', titulo: t('piedra.ver', { nombre: quien || t('sin_nombre') }), hace: () => ve('cliente', chat) },
    ]} /><${Vendra} ids=${['envio', 'manana']} />`,
  });

  const arriba = html`
    <button type="button" class="piedra-quien" disabled=${!chat} onClick=${() => ve('cliente', chat)}>
      <${Avatar} nombre=${nombre} tam="44" /><strong>${nombre || t('sin_nombre')}</strong>${chat && html`<${Icono} de="sigue" tam="18" />`}</button>
    ${tarjeta.motivo ? html`<h2 data-titular tabindex="-1">${tarjeta.motivo}</h2>${tarjeta.cita && html`<${Cita} cita=${tarjeta.cita} piedra=${true} />`}`
      : tarjeta.cita ? html`<p class="piedra-porque" data-titular tabindex="-1">${tarjeta.porque}</p><${Cita} cita=${tarjeta.cita} piedra=${true} clase=${(tarjeta.cita.texto || '').length < 170 ? 'cita-grande' : ''} />`
      : html`<h2 data-titular tabindex="-1">${tarjeta.porque}</h2>`}`;

  const cuerpo = {
    lista: html`<p class="piedra-rotulo">${t(tarjeta.tipo === 'recordatorio' ? 'piedra.nota' : cambiado ? 'piedra.tuyo' : 'piedra.escrito')}</p>
      <p class="piedra-borrador">${texto}</p>
      ${!tarjeta.borrador_integro && html`<p class="piedra-aviso">${t('piedra.no_integro')}</p>`}
      ${tarjeta.audio_revisado === false && html`<p class="piedra-aviso">${t('piedra.audio')}</p>`}
      <div class="piedra-accion"><${Boton} tipo="principal" ancho icono=${enviable && !sinTelefono ? 'fuera' : 'copia'} disabled=${ocupada} onClick=${abreWhatsApp}>${t(enviable && !sinTelefono ? 'piedra.abrir' : 'piedra.copiar')}<//></div>
      ${enviable && html`<p class="piedra-nota" role=${sinTelefono ? 'status' : null}>${t(sinTelefono ? 'piedra.sin_telefono' : 'piedra.no_sale')}</p>`}
      <div class="piedra-otros">
        ${editable && html`<button type="button" onClick=${() => ponFase('cambia')}>${t('piedra.cambiar')}</button>`}
        <button type="button" onClick=${() => estado('hecha', 'piedra.hecho.aviso')}>${t('piedra.hecho')}</button>
        <button type="button" onClick=${() => estado('para-manana', 'piedra.manana.aviso')}>${t('piedra.manana')}</button>
        <button type="button" class="piedra-mas" onClick=${mas} aria-label=${t('piedra.mas')}><${Icono} de="mas" /></button></div>`,
    cambia: html`<label class="piedra-rotulo" for="borrador">${t('piedra.cambia_aqui')}</label>
      <textarea id="borrador" class="piedra-campo" ref=${campo} rows="4" maxlength="4000">${texto}</textarea>
      <div class="piedra-dos"><${Boton} tipo="piedra" onClick=${() => ponFase('lista')}>${t('piedra.dejalo')}<//>
      <${Boton} tipo="principal" disabled=${ocupada} onClick=${guarda}>${t('piedra.guardar')}<//></div>`,
    vuelta: html`<h3>${t('piedra.enviaste', { nombre: quien })}</h3>
      <div class="piedra-dos"><${Boton} tipo="piedra" onClick=${() => ponFase('lista')}>${t('piedra.aun_no')}<//>
      <${Boton} tipo="principal" icono="hecho" onClick=${() => (cambiado ? ponFase('aprende') : enviado())}>${t('piedra.si_enviado')}<//></div>`,
    aprende: html`<h3>${t('aprende.titulo')}</h3><p class="piedra-nota izquierda">${t('aprende.nota')}</p>
      <ul class="piedra-lista"><li><button type="button" onClick=${() => enviado('siempre')}>${t('aprende.siempre')}</button></li>
      ${quien && html`<li><button type="button" onClick=${() => enviado('solo_este_cliente')}>${t('aprende.solo', { nombre: quien })}</button></li>`}
      <li><button type="button" onClick=${() => enviado('vez')}>${t('aprende.vez')}</button></li></ul>`,
  };
  const vista = fase === 'whatsapp' ? 'lista' : fase === 'cierra' ? (cambiado ? 'aprende' : 'lista') : fase;
  return html`<${Losa} semilla=${tarjeta.id} alto=${corta ? 34 : undefined} cerrando=${fase === 'cierra'} arriba=${arriba}
      abajo=${html`<div class="piedra-fase" key=${vista}>${cuerpo[vista]}</div>`} />
    ${fase === 'whatsapp' && html`<${ChatDeMentira} nombre=${nombre} chat=${chat || tarjeta.id} texto=${texto}
      alCerrar=${() => ponFase('lista')} alEnviar=${() => { toque(14); ponFase('vuelta'); }} />`}`;
}
