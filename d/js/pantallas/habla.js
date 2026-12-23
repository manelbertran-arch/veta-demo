// Habla: una orden, una pregunta, una visita o un recordatorio. Veta dice qué ha entendido antes de guardar nada.
import { html, useState, useRef, useEffect } from '../vendor/preact-htm.js';
import { t, tn, elDia, hora } from '../nucleo/texto.js';
import { pide, usaDatos, gesto, refresca, CONECTADA } from '../nucleo/datos.js';
import { usaEstado, ve, vuelve, avisa, toque } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Boton, primero } from '../piezas/comunes.js';
import { Onda } from '../piezas/onda.js';
import { Casos, Respuesta } from '../piezas/respuesta.js';
import { Entendido } from './regla.js';

// El navegador manda la voz a un tercero para reconocerla: vale para datos inventados, nunca con clientes de verdad.
const Oido = CONECTADA ? null : window.SpeechRecognition || window.webkitSpeechRecognition;
const enMarco = window.self !== window.top;
const LENGUA = { es: 'es-ES', ca: 'ca-ES', en: 'en-GB' };
const SILENCIO = 2600;

function usaVoz({ idioma, alOir, alAcabar, alFallar }) {
  const r = useRef(null);
  const reloj = useRef(0);
  const para = () => { clearTimeout(reloj.current); r.current?.stop(); };
  const empieza = () => {
    if (!Oido || enMarco) return alFallar(t(CONECTADA ? 'habla.teclado' : 'habla.sin_voz'));
    const v = new Oido();
    Object.assign(v, { lang: LENGUA[idioma], interimResults: true, continuous: true });
    let texto = '';
    v.onresult = (e) => {
      texto = [...e.results].map((x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
      alOir(texto);
      clearTimeout(reloj.current);
      reloj.current = setTimeout(para, SILENCIO);
    };
    v.onerror = (e) => { if (e.error !== 'aborted') { r.current = null; alFallar(t(e.error === 'not-allowed' ? 'habla.sin_permiso' : e.error === 'no-speech' ? 'habla.no_te_oigo' : 'habla.sin_voz')); } };
    v.onend = () => { if (r.current === v) { r.current = null; alAcabar(texto); } };
    r.current = v;
    try { v.start(); toque(); } catch { alFallar(t('habla.sin_voz')); }
  };
  useEffect(() => () => { const v = r.current; r.current = null; clearTimeout(reloj.current); v?.abort?.(); }, []);
  return { empieza, para };
}

export function Habla({ id, extra }) {
  const { idioma, sesion } = usaEstado();
  const direccion = sesion?.yo.papel === 'direccion';
  const clase = id === 'ensename' ? extra : null;
  const cliente = id && id !== 'ensename' ? id : null;
  const ficha = usaDatos(cliente ? `clientes/${cliente}` : null);
  const ensename = usaDatos(clase ? 'ensename' : null);
  const leccion = ensename.datos?.preguntas?.find((p) => p.clase === clase);
  const [fase, ponFase] = useState('espera'); // espera · oye · piensa · dicho · casos · hecho
  const [texto, ponTexto] = useState('');
  const [turno, ponTurno] = useState(null);
  const [nota, ponNota] = useState(null);
  const campo = useRef(null);
  const arriba = useRef(null);

  const voz = usaVoz({
    idioma,
    alOir: ponTexto,
    alAcabar: (x) => (x ? entiende(x) : ponFase('espera')),
    alFallar: (x) => { ponFase('espera'); ponNota(x); campo.current?.focus(); },
  });

  useEffect(() => {
    const f = (e) => e.key === 'Escape' && vuelve('hoy');
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  useEffect(() => { arriba.current?.scrollTo({ top: 0, behavior: 'smooth' }); }, [fase]);
  useEffect(() => {
    const c = campo.current;
    if (!c) return;
    c.style.height = 'auto';
    c.style.height = `${Math.min(c.scrollHeight, 150)}px`;
  }, [texto, fase]);

  const descarta = () => turno?.orden && pide('POST', `reglas/dictadas/${turno.orden.orden}/descartar`).catch(() => {});
  const denuevo = (conTexto = '') => { ponTurno(null); ponNota(null); ponTexto(conTexto); ponFase('espera'); };

  /** Mira lo que has dicho. `como` es la corrección de la persona: manda más que lo que adivine Veta. */
  async function entiende(frase, como) {
    const limpia = frase.trim();
    if (!limpia) return;
    ponTexto(limpia);
    ponNota(null);
    ponFase('piensa');
    const espera = new Promise((r) => setTimeout(r, CONECTADA ? 0 : 700));
    try {
      const h = await pide('POST', 'habla', { texto: limpia, ...(como || clase ? { como: como || 'orden' } : {}), ...(cliente ? { cliente } : {}) });
      const x = { frase: limpia, ...h };
      if (x.intencion === 'orden')
        try { x.orden = await pide('POST', 'reglas/dictar', { texto: limpia, ...(clase ? { clase } : {}) }); }
        catch (e) { if (e.motivo !== 'no_la_entiendo') throw e; x.intencion = 'no_se_hacer'; }
      if (x.intencion === 'pregunta') {
        if (direccion) x.intencion = 'pregunta_direccion';
        else x.respuesta = await pide('POST', 'preguntas', { texto: limpia });
      }
      await espera;
      ponTurno(x);
      ponFase('dicho');
      if (x.intencion === 'no_se_hacer') refresca('aprendido');
    } catch (e) {
      ponFase('espera');
      ponNota(e.codigo === 'sin_red' ? t('error.sin_red.nota') : e.message || t('error.nota'));
    }
  }
  const corrige = (como) => { descarta(); entiende(turno.frase, como); };

  const confirma = async () => {
    ponFase('piensa');
    try {
      const { regla } = await pide('POST', `reglas/dictadas/${turno.orden.orden}/confirmar`);
      const p = await pide('POST', `reglas/${regla}/probar`);
      ponTurno({ ...turno, regla, prueba: p });
      ponFase('casos');
      refresca('reglas', 'ensename');
    } catch (e) { ponFase('dicho'); avisa(e.message, { tono: 'mal' }); }
  };
  const termina = (clave, ir, datos) => { ponTurno({ ...turno, listo: t(clave, datos), ir }); ponFase('hecho'); toque(14); };
  const activa = () => { gesto({ texto: t('regla.activada'), manda: () => pide('POST', `reglas/${turno.regla}/activar`, {}), alDeshacer: () => ponFase('casos') }); termina(turno.orden.prohibe ? 'habla.limite.listo' : 'habla.orden.lista', ['regla', turno.regla]); };
  const guardaVisita = () => {
    const v = turno.visita;
    gesto({ texto: t('habla.guardado'), manda: () => pide('POST', 'visitas', { dictado: turno.frase, inmueble: v.inmueble || t('habla.piso_sin'), ...(v.cliente || cliente ? { cliente: v.cliente || cliente } : {}) }), alDeshacer: () => ponFase('dicho') });
    termina(v.promesas.length && (v.cliente || cliente) ? 'habla.visita.vigilo' : 'habla.visita.lista', v.cliente || cliente ? ['cliente', v.cliente || cliente] : null);
  };
  const guardaRecuerdo = () => {
    gesto({ texto: t('habla.guardado'), manda: () => pide('POST', 'tareas', { texto: turno.frase }), alDeshacer: () => ponFase('dicho') });
    termina('habla.recuerdo.listo', ['hoy'], { dia: elDia(turno.recordatorio.cuando) });
  };

  const NoEsEso = ({ salvo }) => html`<div class="no-es-eso"><p>${t('habla.no_es_eso')}</p><div>${[['orden', 'habla.es_orden'], ['pregunta', 'habla.es_pregunta'], ['visita', 'habla.es_visita'], ['recordatorio', 'habla.es_recuerdo']]
    .filter(([k]) => k !== salvo && !(direccion && (k === 'visita' || k === 'pregunta'))).map(([k, c]) => html`<button type="button" key=${k} onClick=${() => corrige(k)}>${t(c)}</button>`)}
    <button type="button" onClick=${() => { descarta(); denuevo(turno.frase); setTimeout(() => campo.current?.focus(), 60); }}>${t('habla.cambio_frase')}</button></div></div>`;
  const Dicho = () => html`<p class="habla-frase">«${turno.frase}»</p>`;

  const dicho = {
    orden: () => html`<${Dicho} /><h2>${t(turno.orden.prohibe ? 'habla.limite' : 'habla.entendido')}</h2><${Entendido} e=${turno.orden.entendido} /><${NoEsEso} salvo="orden" />`,
    no_se_hacer: () => html`<${Dicho} /><h2>${t('habla.no_se_hacer')}</h2><p class="habla-nota">${t('habla.no_se_hacer.nota')}</p><${NoEsEso} salvo="orden" />`,
    pregunta: () => html`<${Dicho} /><${Respuesta} datos=${turno.respuesta} /><${NoEsEso} salvo="pregunta" />`,
    pregunta_direccion: () => html`<${Dicho} /><h2>${t('habla.direccion')}</h2><p class="habla-nota">${t('habla.direccion.nota')}</p>`,
    visita: () => {
      const v = turno.visita;
      const nombre = v.nombre || ficha.datos?.nombre;
      return html`<${Dicho} /><h2>${t('habla.visita')}</h2><dl class="entendido">
        <div><dt>${t('habla.visita.piso')}</dt><dd><input id="piso" class="habla-piso" aria-label=${t('habla.visita.piso')} placeholder=${t('habla.visita.que_piso')} value=${v.inmueble || ''} maxlength="120" onInput=${(e) => { v.inmueble = e.target.value; }} /></dd></div>
        ${nombre && html`<div><dt>${t('habla.visita.quien')}</dt><dd>${nombre}</dd></div>`}
        ${!!v.valorado.length && html`<div><dt>${t('visita.bien')}</dt><dd>${v.valorado.map((x) => html`<p key=${x}>${x}</p>`)}</dd></div>`}
        ${!!v.frena.length && html`<div><dt>${t('visita.frena')}</dt><dd>${v.frena.map((x) => html`<p key=${x}>${x}</p>`)}</dd></div>`}
        ${v.promesas.map((p) => html`<div key=${p.texto}><dt>${t('habla.visita.prometiste')}</dt><dd>${p.texto}${p.cuando && html`<small>${t('habla.te_recuerdo', { dia: elDia(p.cuando) })}</small>`}</dd></div>`)}</dl><${NoEsEso} salvo="visita" />`;
    },
    recordatorio: () => html`<${Dicho} /><h2>${turno.recordatorio.texto}</h2><p class="habla-nota">${t('habla.recuerdo.cuando', { dia: elDia(turno.recordatorio.cuando), hora: hora(turno.recordatorio.cuando) })}</p><${NoEsEso} salvo="recordatorio" />`,
    nota: () => html`<${Dicho} /><h2>${t('habla.nota')}</h2><${NoEsEso} />`,
  };

  // Lo que se puede hacer ahora, siempre abajo y siempre como mucho dos botones.
  const otra = [t(turno?.intencion === 'pregunta' ? 'habla.otra_pregunta' : 'habla.otra'), () => denuevo()];
  const acciones = fase === 'dicho'
    ? { orden: [[t('habla.si'), confirma, 'hecho']], visita: [[t('habla.guarda'), guardaVisita, 'hecho']], recordatorio: [[t('habla.vale'), guardaRecuerdo, 'hecho']] }[turno.intencion] || [null, otra]
    : fase === 'casos' ? [[t('habla.activa'), activa, 'hecho'], [t('habla.ahora_no'), () => termina('habla.guardada', ['regla', turno.regla])]]
    : fase === 'hecho' ? [turno.ir && [t(`habla.ver.${turno.ir[0]}`), () => ve(...turno.ir)], otra] : null;

  const ejemplos = leccion ? leccion.ideas || [] : direccion ? [t('habla.ej.limite'), t('habla.ej.orden'), t('habla.ej.recuerdo')]
    : cliente ? [t('habla.ej.visita_con', { nombre: primero(ficha.datos?.nombre) }), t('habla.ej.pregunta_de', { nombre: primero(ficha.datos?.nombre) })]
    : [t('habla.ej.orden'), t('habla.ej.pregunta'), t('habla.ej.visita'), t('habla.ej.recuerdo')];
  const quieta = fase === 'espera' || fase === 'oye' || fase === 'piensa';

  return html`<main class=${`habla fase-${fase}`} data-fase=${fase}>
    <header><button type="button" class="redondo" onClick=${() => vuelve('hoy')} aria-label=${t('cerrar')}><${Icono} de="cierra" /></button></header>
    <div class="habla-cuerpo" ref=${arriba} aria-live="polite">
      ${quieta && html`<h1>${fase === 'oye' ? t('habla.te_oigo') : fase === 'piensa' ? t('habla.pienso') : leccion ? leccion.texto : cliente ? t('habla.de', { nombre: primero(ficha.datos?.nombre) }) : t('habla.titulo')}</h1>
        ${fase === 'espera' && html`<p class="habla-nota">${nota || t(leccion ? 'habla.ensename.nota' : direccion ? 'habla.nota.direccion' : 'habla.nota_corta')}</p>`}`}
      ${fase === 'dicho' && html`<section class="habla-caso" key="dicho">${dicho[turno.intencion]?.() ?? dicho.nota()}</section>`}
      ${fase === 'casos' && html`<section class="habla-caso" key="casos"><h2>${turno.orden.prohibe ? t('habla.casos.limite') : tn('habla.casos', turno.prueba.total)}</h2>
        <p class="habla-nota">${turno.orden.prohibe ? t('habla.casos.limite.nota') : t(turno.prueba.total ? 'habla.casos.nota' : 'habla.casos.ninguno')}</p>
        <${Casos} casos=${turno.prueba.casos.slice(0, 4)} /></section>`}
      ${fase === 'hecho' && html`<section class="habla-caso habla-hecho" key="hecho"><h1>${turno.listo}</h1></section>`}
      ${quieta && html`<${Onda} modo=${fase} />`}
      ${fase === 'oye' && html`<p class="habla-oido">${texto || ' '}</p>`}
      ${fase === 'piensa' && html`<p class="habla-oido">${texto}</p>`}
      ${fase === 'espera' && !!ejemplos.length && html`<div class="habla-ejemplos"><p>${t('habla.ejemplos')}</p>${ejemplos.map((x) => html`<button type="button" key=${x} onClick=${() => entiende(x)}>${x}</button>`)}</div>`}
    </div>
    ${acciones && html`<div class="habla-acciones" key=${`${fase}${turno.intencion}`}>
      ${acciones[1] && html`<${Boton} tipo="piedra" ancho onClick=${acciones[1][1]}>${acciones[1][0]}<//>`}
      ${acciones[0] && html`<${Boton} tipo="oro" icono=${acciones[0][2]} ancho onClick=${acciones[0][1]}>${acciones[0][0]}<//>`}</div>`}
    ${(fase === 'espera' || fase === 'oye') && html`<form class="habla-pie" onSubmit=${(e) => { e.preventDefault(); fase === 'oye' ? voz.para() : entiende(texto); }}>
      ${fase === 'espera' && html`<textarea id="habla" ref=${campo} rows="1" maxlength="2000" enterkeyhint="send" aria-label=${t('habla.escribe')} placeholder=${t('habla.escribe')} value=${texto}
        onInput=${(e) => ponTexto(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); entiende(texto); } }} />`}
      ${texto.trim() && fase === 'espera' ? html`<button type="submit" class="habla-boton" aria-label=${t('habla.manda')}><${Icono} de="sube" tam="26" /></button>`
        : html`<button type="button" class="habla-boton" aria-label=${t(fase === 'oye' ? 'habla.listo' : 'habla.micro')} onClick=${() => { if (fase === 'oye') return voz.para(); ponNota(null); if (Oido && !enMarco) ponFase('oye'); voz.empieza(); }}><${Icono} de=${fase === 'oye' ? 'hecho' : 'micro'} tam="28" /></button>`}</form>`}
  </main>`;
}
