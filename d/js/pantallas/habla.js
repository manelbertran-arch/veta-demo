// Habla: una orden, una pregunta, una visita o un recordatorio. Veta dice qué ha entendido antes de guardar nada.
import { html, useState, useRef, useEffect } from '../vendor/preact-htm.js';
import { t, tn, claveDe, diasHasta, elDia, fechaLarga, mayus, porQue } from '../nucleo/texto.js';
import { pide, usaDatos, gesto, refresca } from '../nucleo/datos.js';
import { CONECTADA, FUNCIONAL, OTRA, puede } from '../nucleo/version.js';
import { usaEstado, ve, vuelve, avisa, toque } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Aviso, Boton, Elige, primero } from '../piezas/comunes.js';
import { Onda } from '../piezas/onda.js';
import { usaGrabadora } from '../piezas/graba.js';
import { Casos, Respuesta, FaltanCasos } from '../piezas/respuesta.js';
import { Vendra, VetaPorVenir } from '../piezas/vendra.js';
import { Entendido, Vara } from './regla.js';
import { alDia, hoyEnMadrid } from './recados.js';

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
    if (!Oido || enMarco) return alFallar(t('habla.sin_voz'));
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

/** Una idea tocada fuera de aquí entra ya dictada: se abre directamente lo que se ha entendido. */
let porDictar = null;
export const dictaAlAbrir = (frase) => { porDictar = frase; };

/** Lo que entiende solo con la frase: [tema, ejemplo, cómo se reconoce una orden que ya lo hace]. */
const ENTIENDE = [['pidio_valoracion', 'habla.ej.orden.ya', /valora|valua|tasaci|taxaci/i], ['promesa', 'habla.ej.orden.promesa', /prom[eèi][stm]/i]];
/** Lo que entiende si además se le dice de qué va. */
const TEMAS = ['intencion_venta_directa', 'mudanza_traslado', 'herencia_divorcio_cambio_vital', 'menciona_hipoteca_carestia'];

// Recordar lo prometido en una visita es otra cosa que los recordatorios, y el servidor de verdad aún no lo hace.
const RECUERDA_VISITAS = !FUNCIONAL;

const DE_HABLA = ['visita', 'orden', 'recordatorio', 'voz', 'entiende_sola', 'tiempos', 'ordenes_idiomas'];
export const Habla = (x) => (puede('orden') ? html`<${Conversa} ...${x} />` : html`<${Pronto} />`);

/** Mientras no sepa escuchar, lo dice, cuenta qué hará y lleva a verlo. */
function Pronto() {
  return html`<main class="habla habla-pronto" data-fase="pronto"><header><button type="button" class="redondo" onClick=${() => vuelve('hoy')} aria-label=${t('cerrar')}><${Icono} de="cierra" /></button></header>
    <div class="habla-cuerpo"><h1>${t('habla.pronto')}</h1><p class="habla-nota">${t('habla.pronto.nota')}</p><${VetaPorVenir} parte=${0} />
      ${DE_HABLA.map((c) => html`<${Vendra} key=${c} ids=${[c]} clase="suelta" />`)}</div>
    <${Aviso} /><div class="habla-acciones">${OTRA ? html`<${Boton} tipo="piedra" ancho onClick=${() => vuelve('hoy')}>${t('habla.ver.hoy')}<//><a class="boton boton-principal" href=${`${OTRA}#habla`}><span>${t('version.a_completa')}</span></a>`
      : html`<${Boton} tipo="principal" ancho onClick=${() => vuelve('hoy')}>${t('habla.ver.hoy')}<//>`}</div></main>`;
}

/** El último día que admite un recordatorio: dentro de un año. */
const enUnAno = () => new Date(Date.parse(alDia(hoyEnMadrid())) + 365 * 86400000).toISOString().slice(0, 10);
/** Lo que se propone de un recordatorio leído. Solo viene elegido lo que el servidor da por `elegido` (el nombre entero,
 *  de uno solo); si casa algo más flojo se pregunta: `quien` queda sin decidir. */
const recado = (r, suyo) => {
  const clientes = suyo && !r.clientes.some((c) => c.id === suyo.id) ? [suyo, ...r.clientes] : r.clientes;
  const quien = r.elegido || (r.clientes.length ? undefined : suyo?.id || '');
  return { ...r, clientes, quien };
};
function Conversa({ id, extra }) {
  const { idioma, sesion } = usaEstado();
  const direccion = sesion?.yo.papel === 'direccion';
  const clase = id === 'ensename' ? extra : null;
  const cliente = id && id !== 'ensename' ? id : null;
  const cita = cliente ? extra : null; // la visita apuntada que se cuenta: al guardarla, deja de esperar
  const agenda = usaDatos(cita ? 'agenda' : null);
  const apuntada = [...(agenda.datos?.sin_contar || []), ...(agenda.datos?.visitas || [])].find((v) => v.id === cita);
  const ficha = usaDatos(cliente ? `clientes/${cliente}` : null);
  const ensename = usaDatos(clase ? 'ensename' : null);
  const leccion = ensename.datos?.preguntas?.find((p) => p.clase === clase);
  const [fase, ponFase] = useState('espera'); // espera · oye · piensa · dicho · guardada · casos · hecho
  const [texto, ponTexto] = useState('');
  const [turno, ponTurno] = useState(null);
  const [nota, ponNota] = useState(null);
  const [otros, ponOtros] = useState(false); // «No es eso» desplegado
  const [negada, ponNegada] = useState(null); // la orden a la que ha dicho que no: la frase sigue en la caja, y de qué iba, también
  // Hasta que sepa distinguirlo sola, primero se le dice qué es.
  const sola = puede('entiende_sola');
  const [tipo, ponTipo] = useState(cita ? 'visita' : sola ? null : clase ? 'orden' : cliente ? 'visita' : direccion ? 'orden' : null);
  const tipos = (direccion ? ['orden', 'recordatorio'] : ['visita', 'pregunta', 'orden', 'recordatorio']).filter((k) => k !== 'recordatorio' || puede('recordatorio'));
  // Una visita contada desde aquí no sabe de quién es: se ofrece decirlo. Sin cliente no sale en ninguna ficha.
  // Los ejemplos salen de lo que entiende sin ayuda, y no repiten una orden que ya tiene.
  const puestas = usaDatos(!sola && tipo === 'orden' && puede('ordenes') ? 'reglas' : null);
  const mios = usaDatos(!sola && tipo === 'visita' ? 'clientes' : null);
  const eligeAntes = !sola && !tipo;
  const campo = useRef(null);
  const arriba = useRef(null);

  // Con el servidor de verdad se graba, y lo oído se queda escrito para que lo mires antes de mandarlo.
  const sello = useRef(null);
  const alFallar = (x) => { ponFase('espera'); ponNota(x); setTimeout(() => campo.current?.focus(), 60); };
  const graba = usaGrabadora({
    alOir: () => { ponNota(null); ponFase('oye'); },
    alEscribir: () => ponFase('escribe'),
    alLeer: (x) => { sello.current = x.audio; ponTexto(x.texto); alFallar(t('habla.he_oido')); },
    alFallar,
  });
  const dictado = usaVoz({
    idioma,
    alOir: ponTexto,
    alAcabar: (x) => { if (x) return entiende(x); ponFase('espera'); ponNota(t('habla.no_te_oigo')); },
    alFallar,
  });
  const voz = CONECTADA ? graba : dictado;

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

  // La orden entendida y aún sin confirmar: si cambias la frase se corrige, y si la dejas se descarta.
  const pendiente = useRef(null);
  const dictada = (gesto) => `reglas/dictadas/${encodeURIComponent(pendiente.current)}/${gesto}`;
  const descarta = () => { if (!pendiente.current) return; pide('POST', dictada('descartar')).catch(() => {}); pendiente.current = null; };
  useEffect(() => descarta, []);
  useEffect(() => { const f = porDictar; porDictar = null; if (f) entiende(f); }, []);
  const denuevo = (conTexto = '') => { if (!conTexto) sello.current = null; ponNegada(null); ponTurno(null); ponNota(null); ponTexto(conTexto); ponFase('espera'); };

  /** Mira lo que has dicho. `como` es la corrección de la persona: manda más que lo que adivine Veta. */
  async function entiende(frase, como, tema = negada?.clase) {
    const limpia = frase.trim();
    if (!limpia) return;
    const va = tema || clase; // de qué va la orden, si se sabe
    ponTexto(limpia);
    ponNota(null);
    ponOtros(false);
    ponFase('piensa');
    const espera = new Promise((r) => setTimeout(r, CONECTADA ? 0 : 700));
    try {
      const h = await pide('POST', 'habla', { texto: limpia, ...(como || va || tipo ? { como: como || tipo || 'orden' } : {}), ...(cliente ? { cliente } : {}) });
      const x = { frase: limpia, va, ...h };
      if (x.intencion === 'orden')
        try {
          x.orden = await pide('POST', pendiente.current ? dictada('corregir') : 'reglas/dictar', { texto: limpia, ...(va ? { clase: va } : {}), ...(sello.current ? { audio: sello.current } : {}) });
          pendiente.current = x.orden.orden;
        } catch (e) { if (e.motivo !== 'no_la_entiendo') throw e; x.intencion = 'no_se_hacer'; }
      else descarta();
      if (x.intencion === 'pregunta') {
        if (direccion) x.intencion = 'pregunta_direccion';
        else x.respuesta = await pide('POST', 'preguntas', { texto: limpia });
      }
      if (x.intencion === 'recordatorio') x.recordatorio = recado(x.recordatorio, cliente && ficha.datos?.nombre ? { id: cliente, nombre: ficha.datos.nombre } : null);
      if (x.visita && apuntada) Object.assign(x.visita, { inmueble: apuntada.piso.nombre, dia: x.visita.dia || (apuntada.fecha && diasHasta(apuntada.fecha) <= 0 ? claveDe(apuntada.fecha) : '') });
      await espera;
      ponNegada(null);
      ponTurno(x);
      ponFase('dicho');
      if (x.intencion === 'no_se_hacer') refresca('aprendido');
    } catch (e) {
      if (e.motivo === 'audio_no_vale') sello.current = null; // lo escrito sigue ahí: al mandarlo otra vez va sin la grabación
      ponFase('espera');
      ponNota(porQue(e));
    }
  }
  const corrige = (como) => { if (!sola) ponTipo(como); entiende(turno.frase, como); };

  const confirma = async () => {
    const { pregunta } = turno.orden; // vuelve la misma que ha leído: así consta a qué ha dicho que sí
    ponFase('piensa');
    try {
      const { regla } = await pide('POST', dictada('confirmar'), pregunta ? { pregunta } : undefined);
      pendiente.current = null;
      refresca('reglas', 'ensename');
      if (pregunta) ponFase('guardada');
      const [p] = await Promise.all([pide('POST', `reglas/${encodeURIComponent(regla)}/probar`).catch(() => null), pregunta && new Promise((r) => setTimeout(r, 1400))]);
      if (!p) return termina(pregunta ? 'habla.pregunta.si' : 'habla.guardada', ['regla', regla]);
      ponTurno({ ...turno, regla, prueba: p });
      ponFase('casos');
    } catch (e) { if (e.motivo === 'pregunta_no_vista') return otraPregunta(); ponFase('dicho'); avisa(porQue(e), { tono: 'mal' }); }
  };
  /** La pregunta ya no es la que ha leído: se pide otra vez y contesta ella, nunca la app. */
  const otraPregunta = async () => {
    try {
      const orden = await pide('POST', dictada('corregir'), { texto: turno.frase, ...(turno.va ? { clase: turno.va } : {}) });
      pendiente.current = orden.orden;
      ponTurno({ ...turno, orden });
      avisa(t('habla.pregunta.otra'));
    } catch (e) {
      if (e.motivo === 'no_la_entiendo') ponTurno({ ...turno, intencion: 'no_se_hacer' });
      else avisa(porQue(e), { tono: 'mal' });
    }
    ponFase('dicho');
  };
  /** «No, no es eso» no guarda ni prohíbe nada: la frase vuelve a la caja para cambiarla. */
  const niega = () => {
    descarta();
    sello.current = null;
    denuevo(turno.frase);
    ponNegada({ clase: turno.va });
    ponNota(t('habla.pregunta.no'));
    setTimeout(() => campo.current?.focus(), 60);
  };
  const termina = (clave, ir, datos) => { ponTurno({ ...turno, listo: t(clave, datos), ir }); ponFase('hecho'); toque(14); };
  const activa = () => { gesto({ texto: t('regla.activada'), manda: () => pide('POST', `reglas/${encodeURIComponent(turno.regla)}/activar`, turno.prueba.vara || {}), alDeshacer: () => ponFase('casos') }); termina(turno.orden.prohibe ? 'habla.limite.listo' : 'habla.orden.lista', ['regla', turno.regla]); };
  const guardaVisita = () => {
    const v = turno.visita;
    const quien = cita ? cliente : v.cliente || cliente || v.elegido;
    gesto({ texto: t('habla.guardado'), manda: () => pide('POST', 'visitas', { dictado: turno.frase, inmueble: v.inmueble || t('habla.piso_sin'), ocurrida: v.ocurrida || 'si', ...(quien ? { cliente: quien } : {}), ...(cita ? { agenda: cita } : {}), ...(v.dia ? { fecha: v.dia } : {}), ...(v.dueno ? { propietario: v.dueno } : {}) }), alDeshacer: () => ponFase('dicho') });
    // De una visita hecha a su piso sale el resumen para quien vende, y espera en Hoy.
    const dueno = v.ocurrida !== 'no' && mios.datos?.clientes.find((c) => c.cliente === v.dueno);
    if (dueno) return termina('habla.visita.resumen', ['hoy'], { nombre: dueno.nombre || t('sin_nombre') });
    termina(v.promesas.length && quien && RECUERDA_VISITAS ? 'habla.visita.vigilo' : 'habla.visita.lista', quien ? ['cliente', quien] : null);
  };
  const guardaRecuerdo = () => {
    const { texto: que, dia, quien } = turno.recordatorio;
    gesto({ texto: t('habla.guardado'), manda: () => pide('POST', 'tareas', { texto: que, dia, ...(quien ? { cliente: quien } : {}) }), alDeshacer: () => ponFase('dicho') });
    termina('habla.recuerdo.listo', ['hoy'], { dia: elDia(alDia(dia)) });
  };
  const ponRecuerdo = (cambio) => ponTurno((antes) => ({ ...antes, recordatorio: { ...antes.recordatorio, ...cambio } }));

  const reescribe = () => { denuevo(turno.frase); setTimeout(() => campo.current?.focus(), 60); };
  const vivas = (puestas.datos?.reglas || []).filter((r) => r.estado !== 'parada').map((r) => r.frase);
  const libres = puestas.cargando ? [] : ENTIENDE.filter(([, , ya]) => !vivas.some((f) => ya.test(f)));
  /** De qué puede ir una orden: cada tema trae una frase que entiende entera. */
  const temas = [...libres.map(([c, clave]) => [c, t(clave)]), ...TEMAS.map((c) => [c, t('ensename.idea', { cuando: t(`cuando.${c}`) }), c])];
  // Sin intención entendida las opciones se ven solas; acertando, caben en una línea.
  const otrasQue = (salvo) => [['orden', 'habla.es_orden'], ['pregunta', 'habla.es_pregunta'], ['visita', 'habla.es_visita'], ['recordatorio', 'habla.es_recuerdo']]
    .filter(([k]) => k !== salvo && (k !== 'recordatorio' || puede('recordatorio')) && !(direccion && (k === 'visita' || k === 'pregunta')));
  const NoEsEso = ({ salvo }) => html`<div class="no-es-eso">${salvo && html`<button type="button" class="no-es-eso-abre" aria-expanded=${otros} onClick=${() => ponOtros(!otros)}>${t('habla.no_es_eso')}<${Icono} de="baja" tam="16" /></button>`}${(otros || !salvo) && html`<div>${otrasQue(salvo).map(([k, c]) => html`<button type="button" key=${k} onClick=${() => corrige(k)}>${t(c)}</button>`)}
    <button type="button" onClick=${reescribe}>${t('habla.cambio_frase')}</button></div>`}</div>`;
  const Dicho = () => html`<p class="habla-frase">«${turno.frase}»</p>`;

  const dicho = {
    // Antes de guardar nada, pregunta con todas las letras lo que va a hacer. Un límite no se pregunta: se dice.
    orden: () => turno.orden.pregunta ? html`<${Dicho} /><h2 class=${`habla-pregunta${turno.orden.pregunta.length > 240 ? ' habla-pregunta-larga' : ''}`}>${turno.orden.pregunta}</h2><p class="habla-nota">${t('habla.pregunta.nota')}</p>`
      : html`<${Dicho} /><h2>${t(turno.orden.prohibe ? 'habla.limite' : 'habla.entendido')}</h2><${Entendido} e=${turno.orden.entendido} /><${NoEsEso} salvo="orden" />`,
    no_se_hacer: () => html`<${Dicho} /><h2>${t('habla.no_se_hacer')}</h2><p class="habla-nota">${t('habla.no_se_hacer.nota')}</p>
      ${!sola && html`<div class="no-es-eso habla-temas"><h3>${t('habla.de_que_va')}</h3><div>${temas.map(([k, frase, c]) => html`<button type="button" key=${k} onClick=${() => entiende(frase, 'orden', c)}>${mayus(t(`tema.${k}`))}</button>`)}</div></div>`}${(sola || !direccion) && html`<${NoEsEso} salvo="orden" />`}`,
    pregunta: () => html`<${Dicho} /><${Respuesta} datos=${turno.respuesta} /><${NoEsEso} salvo="pregunta" />`,
    pregunta_direccion: () => html`<${Dicho} /><h2>${t('habla.direccion')}</h2><p class="habla-nota">${t('habla.direccion.nota')}</p>`,
    visita: () => {
      const v = turno.visita;
      const nombre = v.nombre || ficha.datos?.nombre;
      return html`<${Dicho} /><h2>${t('habla.visita')}</h2><dl class="entendido">
        <div><dt>${t('habla.visita.piso')}</dt><dd>${apuntada ? apuntada.piso.nombre : html`<input id="piso" class="habla-piso" aria-label=${t('habla.visita.piso')} placeholder=${t('habla.visita.que_piso')} value=${v.inmueble || ''} maxlength="120" onInput=${(e) => { v.inmueble = e.target.value; }} />`}</dd></div>
        ${nombre ? html`<div><dt>${t('habla.visita.quien')}</dt><dd>${nombre}</dd></div>`
          : !!mios.datos?.clientes.length && html`<div><dt>${t('habla.visita.quien')}</dt><dd><select id="quien" class="habla-piso" aria-label=${t('habla.visita.quien')} value=${v.elegido || ''} onChange=${(e) => { v.elegido = e.target.value; }}>
            <option value="">${t('habla.visita.sin_quien')}</option>${mios.datos.clientes.map((c) => html`<option key=${c.cliente} value=${c.cliente}>${c.nombre || t('sin_nombre')}</option>`)}</select></dd></div>`}
        ${FUNCIONAL && html`<div><dt>${t('habla.visita.dia')}</dt><dd><input id="dia" type="date" class="habla-piso" aria-label=${t('habla.visita.dia')} max=${hoyEnMadrid()} value=${v.dia || ''} onInput=${(e) => { v.dia = e.target.value; }} /></dd></div>
        ${puede('informe') && !!mios.datos?.clientes.length && html`<div><dt>${t('habla.visita.dueno')}</dt><dd><select id="dueno" class="habla-piso" aria-label=${t('habla.visita.dueno')} value=${v.dueno || ''} onChange=${(e) => { v.dueno = e.target.value; }}>
          <option value="">${t('habla.visita.sin_dueno')}</option>${mios.datos.clientes.map((c) => html`<option key=${c.cliente} value=${c.cliente}>${c.nombre || t('sin_nombre')}</option>`)}</select></dd></div>`}`}
        <div><dt>${t('habla.visita.ocurrida')}</dt><dd><${Elige} rotulo=${t('habla.visita.ocurrida')} valor=${v.ocurrida || 'si'} de=${[['si', t('habla.visita.hecha')], ['no', t('habla.visita.no_hecha')]]} alElegir=${(o) => ponTurno({ ...turno, visita: { ...v, ocurrida: o } })} /></dd></div>
        ${!!v.valorado.length && html`<div><dt>${t('visita.bien')}</dt><dd>${v.valorado.map((x) => html`<p key=${x}>${x}</p>`)}</dd></div>`}
        ${!!v.frena.length && html`<div><dt>${t('visita.frena')}</dt><dd>${v.frena.map((x) => html`<p key=${x}>${x}</p>`)}</dd></div>`}
        ${v.promesas.map((p) => html`<div key=${p.texto}><dt>${t('habla.visita.prometiste')}</dt><dd>${p.texto}${p.cuando && RECUERDA_VISITAS && html`<small>${t('habla.te_recuerdo', { dia: elDia(p.cuando) })}</small>`}</dd></div>`)}</dl>
        ${!v.valorado.length && !v.frena.length && !v.promesas.length && html`<p class="habla-nota">${t('habla.visita.nada')}</p>`}<${NoEsEso} salvo="visita" />`;
    },
    recordatorio: () => {
      const r = turno.recordatorio;
      const hoy = hoyEnMadrid();
      const tope = enUnAno();
      return html`<${Dicho} /><h2>${r.texto}</h2><p class="habla-nota">${r.dia ? t('habla.recuerdo.cuando', { dia: elDia(alDia(r.dia)) }) : t(`habla.recuerdo.${r.pregunta || 'que_dia'}`)}</p>
        ${!!r.opciones.length && html`<div class="habla-dias">${r.opciones.map((d) => html`<button type="button" key=${d} aria-pressed=${r.dia === d} onClick=${() => ponRecuerdo({ dia: d })}>${mayus(fechaLarga(alDia(d)))}</button>`)}</div>`}
        <dl class="entendido">
          <div><dt>${t('habla.recuerdo.dia')}</dt><dd><input id="recuerdo-dia" type="date" class="habla-piso" aria-label=${t('habla.recuerdo.dia')} min=${hoy} max=${tope} value=${r.dia || undefined} onInput=${(e) => { const d = e.target.value; ponRecuerdo({ dia: d >= hoy && d <= tope ? d : null }); }} /></dd></div>
          ${!!r.clientes.length && html`<div><dt>${t('habla.recuerdo.quien')}</dt><dd><select id="recuerdo-quien" class="habla-piso" aria-label=${t('habla.recuerdo.quien')} value=${r.quien ?? '?'} onChange=${(e) => ponRecuerdo({ quien: e.target.value })}>
            ${r.quien === undefined && html`<option value="?" disabled>${t('habla.recuerdo.elige')}</option>`}
            <option value="">${t('habla.recuerdo.sin_quien')}</option>${r.clientes.map((c) => html`<option key=${c.id} value=${c.id}>${c.nombre}</option>`)}</select></dd></div>`}</dl>
        <${NoEsEso} salvo="recordatorio" />`;
    },
    nota: () => html`<${Dicho} /><h2>${t('habla.nota')}</h2><${NoEsEso} />`,
  };

  // Lo que se puede hacer ahora, siempre abajo y siempre como mucho dos botones.
  const otra = [t(turno?.intencion === 'pregunta' ? 'habla.otra_pregunta' : 'habla.otra'), () => denuevo()];
  const acciones = fase === 'dicho'
    ? { orden: turno.orden?.pregunta ? [[turno.orden.si, confirma], [turno.orden.no, niega]] : [[t('habla.si'), confirma, 'hecho'], [t('habla.dejalo'), () => { descarta(); denuevo(); }]], visita: [[t('habla.guarda'), guardaVisita, 'hecho']], recordatorio: turno.recordatorio?.dia && turno.recordatorio.quien !== undefined && [[t('habla.vale'), guardaRecuerdo, 'hecho']], no_se_hacer: !sola && [[t('habla.cambio_frase'), reescribe], otra] }[turno.intencion] || [null, otra]
    : fase === 'casos' ? [[t('habla.activa'), activa, 'hecho'], [t('habla.ahora_no'), () => termina('habla.guardada', ['regla', turno.regla])]]
    : fase === 'hecho' ? [turno.ir && [t(`habla.ver.${turno.ir[0]}`), () => ve(...turno.ir)], otra] : null;

  const DE_TIPO = { visita: [cliente ? t('habla.ej.visita_con', { nombre: primero(ficha.datos?.nombre) }) : t('habla.ej.visita')], pregunta: [t('habla.ej.vender'), t('habla.ej.prometido')], orden: libres.map(([, clave]) => t(clave)), recordatorio: [t('habla.ej.recuerdo')] };
  const ejemplos = !sola && !leccion ? DE_TIPO[tipo] || [] : leccion ? leccion.ideas || [] : direccion ? [t('habla.ej.limite'), t('habla.ej.orden'), t('habla.ej.recuerdo')]
    : cliente ? [t('habla.ej.visita_con', { nombre: primero(ficha.datos?.nombre) }), t('habla.ej.pregunta_de', { nombre: primero(ficha.datos?.nombre) })]
    : [t('habla.ej.orden'), t('habla.ej.pregunta'), t('habla.ej.visita'), t('habla.ej.recuerdo')];
  // Las dos respuestas pesan lo mismo: ninguna viene marcada.
  const iguales = fase === 'dicho' && turno.intencion === 'orden' && !!turno.orden.pregunta;
  const quieta = fase === 'espera' || fase === 'oye' || fase === 'escribe' || fase === 'piensa' || fase === 'guardada';

  return html`<main class=${`habla fase-${fase}`} data-fase=${fase}>
    <header><button type="button" class="redondo" onClick=${() => vuelve('hoy')} aria-label=${t('cerrar')}><${Icono} de="cierra" /></button></header>
    <div class="habla-cuerpo" ref=${arriba} aria-live="polite">
      ${quieta && html`<h1>${fase === 'oye' ? t('habla.te_oigo') : fase === 'escribe' ? t('habla.escribo') : fase === 'piensa' ? t('habla.pienso') : fase === 'guardada' ? t('habla.pregunta.si') : leccion ? leccion.texto : cliente ? t('habla.de', { nombre: primero(ficha.datos?.nombre) }) : !sola && tipo ? t(`habla.${tipo}.titulo`) : t('habla.titulo')}</h1>
        ${fase === 'espera' && html`<p class="habla-nota">${nota || t(!sola && tipo && !leccion ? `habla.abre.${tipo}.nota` : leccion ? 'habla.ensename.nota' : direccion ? 'habla.nota.direccion' : 'habla.nota_corta')}</p>`}`}
      ${fase === 'dicho' && html`<section class="habla-caso" key="dicho">${dicho[turno.intencion]?.() ?? dicho.nota()}</section>`}
      ${fase === 'casos' && html`<section class="habla-caso" key="casos"><h2>${turno.orden.prohibe ? t('habla.casos.limite') : tn('habla.casos', turno.prueba.total)}</h2>
        <p class="habla-nota">${turno.orden.prohibe ? t('habla.casos.limite.nota') : t(turno.prueba.total ? 'habla.casos.nota' : 'habla.casos.ninguno')}</p>
        <${Casos} casos=${turno.prueba.casos.slice(0, 4)} anonimo=${direccion} /><${FaltanCasos} de=${turno.prueba} />${turno.prueba.vara && !turno.orden.prohibe && html`<${Vara} de=${turno.prueba.vara} />`}</section>`}
      ${fase === 'hecho' && html`<section class="habla-caso habla-hecho" key="hecho"><h1>${turno.listo}</h1></section>`}
      ${fase === 'espera' && eligeAntes && html`<div class="habla-tipos">${tipos.map((k) => html`<button type="button" key=${k} onClick=${() => { ponTipo(k); setTimeout(() => campo.current?.focus(), 60); }}><strong>${t(`habla.abre.${k}`)}</strong><em>${t(`habla.abre.${k}.nota`)}</em></button>`)}</div>
        <${Vendra} ids=${['recordatorio', 'entiende_sola', 'voz', 'tiempos', 'ordenes_idiomas']} />`}
      ${fase === 'espera' && !sola && tipo && !leccion && tipos.length > 1 && html`<${Elige} rotulo=${t('habla.tipo')} valor=${tipo} de=${tipos.map((k) => [k, t(`habla.tipo.${k}`)])} alElegir=${ponTipo} />`}
      ${quieta && fase !== 'espera' && html`<${Onda} modo=${fase === 'escribe' || fase === 'guardada' ? 'piensa' : fase} />`}
      ${fase === 'oye' && (CONECTADA ? html`<p class="habla-nota">${t('habla.toca_al_acabar')}</p>` : html`<p class="habla-oido">${texto || ' '}</p>`)}
      ${fase === 'piensa' && html`<p class="habla-oido">${texto}</p>`}
      ${fase === 'espera' && negada && sola && html`<div class="no-es-eso"><div>${otrasQue('orden').map(([k, c]) => html`<button type="button" key=${k} onClick=${() => entiende(texto, k)}>${t(c)}</button>`)}</div></div>`}
      ${fase === 'espera' && !negada && !!ejemplos.length && html`<div class="habla-ejemplos"><p>${t('habla.ejemplos')}</p>${ejemplos.map((x) => html`<button type="button" key=${x} onClick=${() => entiende(x)}>${x}</button>`)}</div>`}
    </div>
    <${Aviso} />
    ${acciones && html`<div class="habla-acciones" key=${`${fase}${turno.intencion}`}>
      ${acciones[1] && html`<${Boton} tipo="piedra" ancho onClick=${acciones[1][1]}>${acciones[1][0]}<//>`}
      ${acciones[0] && html`<${Boton} tipo=${iguales ? 'piedra' : 'principal'} icono=${acciones[0][2]} ancho onClick=${acciones[0][1]}>${acciones[0][0]}<//>`}</div>`}
    ${(fase === 'espera' || fase === 'oye') && !eligeAntes && html`<form class="habla-pie" onSubmit=${(e) => { e.preventDefault(); fase === 'oye' ? voz.para() : entiende(texto); }}>
      ${fase === 'espera' && html`<textarea id="habla" ref=${campo} rows="1" maxlength="2000" enterkeyhint="send" aria-label=${t('habla.escribe')} placeholder=${t('habla.escribe')} value=${texto}
        onInput=${(e) => { if (!e.target.value.trim()) sello.current = null; ponTexto(e.target.value); }} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); entiende(texto); } }} />`}
      ${texto.trim() && fase === 'espera' ? html`<button type="submit" class="habla-boton" aria-label=${t('habla.manda')}><${Icono} de="sube" tam="26" /></button>`
        : html`<button type="button" class="habla-boton" aria-label=${t(fase === 'oye' ? 'habla.listo' : 'habla.micro')} onClick=${() => { if (fase === 'oye') return voz.para(); ponNota(null); if (!CONECTADA && Oido && !enMarco) ponFase('oye'); voz.empieza(); }}><${Icono} de=${fase === 'oye' ? 'hecho' : 'micro'} tam="28" /></button>`}</form>`}
  </main>`;
}
