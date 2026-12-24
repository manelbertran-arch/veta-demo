// El chat, para leer. Se abre en la frase de la que hablábamos.
import { html, useEffect, useRef } from '../vendor/preact-htm.js';
import { t, hora, dia, fechaLarga } from '../nucleo/texto.js';
import { usaDatos } from '../nucleo/datos.js';
import { ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Barra, Cargando, Tropiezo } from '../piezas/comunes.js';
import { Callado } from './direccion.js';

export function Chat({ id, mensaje }) {
  const cab = usaDatos(`chats/${encodeURIComponent(id)}`);
  const hilo = usaDatos(`chats/${encodeURIComponent(id)}/mensajes?limite=60${mensaje ? `&alrededor=${encodeURIComponent(mensaje)}` : ''}`);
  const marca = useRef(null);
  const fin = useRef(null);
  const listo = !!hilo.datos;
  useEffect(() => { if (listo) (marca.current || fin.current)?.scrollIntoView({ block: marca.current ? 'center' : 'end' }); }, [listo, mensaje]);
  const ms = hilo.datos?.mensajes || [];
  const callado = ms.length > 0 && ms.every((m) => m.oculta); // de quien no lleva nadie: se dice por qué y qué hacer, no se pintan huecos
  const rotulo = (m) => (m.borrado ? t('chat.borrado') : m.omitido && !m.texto ? t('chat.omitido') : m.texto);
  return html`<div class="pagina chat"><${Barra} padre="cliente" de=${id} titulo=${html`<button type="button" class="chat-quien" onClick=${() => ve('cliente', id)}><${Avatar} nombre=${cab.datos?.nombre} tam="34" />${cab.datos?.nombre || t('sin_nombre')}</button>`} />
    ${hilo.cargando ? html`<${Cargando} filas="5" />` : hilo.error && !ms.length ? html`<${Tropiezo} ...${hilo} />` : callado ? html`<${Callado} id=${id} ultimo=${ms[ms.length - 1]} />`
      : html`<ol class="hilo-chat">${ms.map((m, i) => {
      const nuevo = i === 0 || fechaLarga(m.fecha) !== fechaLarga(ms[i - 1].fecha);
      const aqui = m.id === mensaje || m.marcado;
      return html`${nuevo && html`<li class="chat-dia" key=${`d${m.id}`}><span>${dia(m.fecha)}</span></li>`}
        <li key=${m.id} ref=${aqui ? marca : null} class=${`${m.de === 'agente' ? 'mio' : ''}${aqui ? ' aqui' : ''}${m.borrado || (m.omitido && !m.texto) ? ' mudo' : ''}`}>
          ${m.tipo === 'audio' && html`<${Icono} de="micro" tam="16" />`}${rotulo(m)}<small>${m.transcrito ? `${t('chat.transcrito')} · ` : ''}${hora(m.fecha)}</small></li>`;
    })}</ol><i ref=${fin} />`}
    ${!callado && html`<p class="chat-pie"><${Icono} de="candado" tam="15" /> ${t('chat.pie')}</p>`}</div>`;
}
