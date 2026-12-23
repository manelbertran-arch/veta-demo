// Solo en la demostración: enseña qué pasa al abrir WhatsApp, sin abrirlo ni escribir a nadie.
import { html, useState, useRef, useEffect } from '../vendor/preact-htm.js';
import { t, hora } from '../nucleo/texto.js';
import { Icono } from '../nucleo/iconos.js';
import { usaDatos } from '../nucleo/datos.js';
import { quieto } from '../nucleo/estado.js';
import { Avatar } from './comunes.js';

export function ChatDeMentira({ nombre, chat, texto, alCerrar, alEnviar }) {
  const { datos } = usaDatos(`chats/${encodeURIComponent(chat)}/mensajes`);
  const [salio, ponSalio] = useState(false);
  const fin = useRef(null);
  const caja = useRef(null);
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }); }, [salio, !!datos]);
  useEffect(() => {
    caja.current?.focus();
    const f = (e) => e.key === 'Escape' && alCerrar();
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  const envia = () => {
    if (salio) return;
    ponSalio(true);
    setTimeout(alEnviar, quieto() ? 500 : 1150);
  };
  return html`<div class="wa" role="dialog" aria-modal="true" aria-label=${t('wa.titulo')} tabindex="-1" ref=${caja}><div class="wa-caja">
    <header><button type="button" onClick=${alCerrar} aria-label=${t('atras')}><${Icono} de="atras" /></button><${Avatar} nombre=${nombre} tam="38" />
      <span><strong>${nombre}</strong><em>${t('wa.titulo')}</em></span></header>
    <div class="wa-hilo">${(datos?.mensajes || []).slice(-4).map((x) => html`<p key=${x.id} class=${x.de === 'agente' ? 'yo' : ''}>${x.texto}<small>${hora(x.fecha)}</small></p>`)}
      ${salio && html`<p class="yo nuevo">${texto}<small>${hora(new Date().toISOString())} <b>✓✓</b></small></p>`}<i ref=${fin} /></div>
    <footer class=${salio ? 'vacio-ya' : ''}><p>${salio ? '' : texto}</p><button type="button" onClick=${envia} aria-label=${t('wa.enviar')}><${Icono} de="sube" /></button></footer>
    <p class="wa-nota">${t('wa.nota')}</p></div></div>`;
}
