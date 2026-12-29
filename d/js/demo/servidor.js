// El servidor de la demostración: la misma forma que `/api/v1`, en memoria y sin red.
import { creaMundo, L } from './mundo.js';
import { el } from './tiempo.js';
import { leeDia, rutasRecados } from './recados.js';
import { rutasCartera, pisoDe as pisoEn } from './cartera.js';
import { sinRecuerdame } from '../nucleo/recado.js';
import { intencion, interpreta, responde, acta, FAMILIAS, SI, NO, llano } from './entiende.js';

let m = creaMundo();
export const reinicia = () => {
  m = creaMundo();
};
/** Lo que se sube, abierto como lo leería un servidor: una foto queda en este aparato; un fichero, en su texto. */
export const abre = async (cuerpo) => Object.fromEntries(await Promise.all([...cuerpo].map(async ([k, v]) => [k, typeof v === 'string' ? v : k === 'foto' ? URL.createObjectURL(v) : await v.text()])));
/** La foto del mundo entero antes de un gesto, para poder deshacerlo. */
export const foto = () => copia(m);
export const restaura = (f) => {
  m = f;
};
/** Las fotos son de la demostración, no del contrato: el servidor real no las tiene. */
export const fotoDe = (nombre) => {
  const c = [...Object.values(m.clientes), ...m.equipo].find((x) => x.nombre === nombre);
  return c?.foto ? `assets/perfiles/${c.foto}.webp` : null;
};
export const pisoDe = (cliente) => pisoEn(m.cartera, cliente);

const falla = (codigo, mensaje, motivo) => Object.assign(new Error(mensaje || codigo), { codigo, motivo });
const noExiste = () => falla('no_existe', 'No existe o no es tuyo.');
const ahora = () => new Date().toISOString();

/** Elige el idioma de lo que dice Veta. Lo que escribió un cliente no lleva marca y pasa igual. */
const enIdioma = (x, i) =>
  x === null || typeof x !== 'object' ? x : Array.isArray(x) ? x.map((y) => enIdioma(y, i)) : x.__l ? x.__l[i] : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, enIdioma(v, i)]));
const copia = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

// Laura ve su cartera; dirección, la suya y lo que no lleva nadie. Nunca lo de otra persona.
const deDireccion = (s) => s.sesion?.yo.papel === 'direccion';
const seVe = (c, s) => c.lleva === (deDireccion(s) ? 'montse' : 'laura') || (deDireccion(s) && c.lleva === null);
const suyos = (s) => Object.values(m.clientes).filter((c) => seVe(c, s));
// A quien no lleva nadie, dirección lo ve sin lo que ha escrito: qué pasa y desde cuándo, nunca la frase.
const deNadie = (c, s) => deDireccion(s) && c.lleva === null;
const calla = (x) => x && { ...x, texto: null, oculta: 'no_ves_sus_chats' };
const suMundo = (s) => ({ ...m, clientes: Object.fromEntries(suyos(s).map((c) => [c.id, c])) });
const suyo = (id, s) => {
  const c = m.clientes[id];
  if (!c || !seVe(c, s)) throw noExiste();
  return c;
};
const ultimo = (id) => m.mensajes[id][m.mensajes[id].length - 1];
const cita = (chat, msg) => ({ texto: msg.texto, fecha: msg.fecha, mensaje: msg.id, chat, de: msg.de });
/** Un mensaje que escribió una orden que ahora está parada, mientras siga con el texto de Veta. */
const FRENADA = L('La orden que preparó este mensaje está parada. Cambia el texto o descártalo.', 'L’ordre que va preparar aquest missatge està aturada. Canvia’n el text o descarta’l.', 'The order that prepared this message is paused. Change the text or discard it.');
const parada = (x) => (!x.propio && m.reglas.some((r) => r.regla === x.regla && r.estado === 'parada') ? { marca: `parada-${x.regla}`, frase: FRENADA } : null);
const enHoy = ({ regla: _, propio: __, ...x }, orden) => ({ ...x, orden });
const pendientes = () => m.hoy.filter((x) => x.estado === 'pendiente').map((x, i) => ({ ...enHoy(x, i + 1), orden_parada: parada(x) }));

const filaCliente = (c, s) => {
  const callada = deNadie(c, s);
  const toca = pendientes().find((x) => x.id === c.id);
  const u = ultimo(c.id);
  const nadie = c.lleva === null && u.de === 'contacto';
  return {
    cliente: c.id, nombre: c.nombre, quien_es: callada ? null : c.quien_es, estado: toca || nadie ? 'te_toca' : null, motivo: toca ? c.necesita : null,
    sin_contestar: u.de === 'contacto' && (!!toca || nadie), cita: toca?.cita ?? (nadie ? (callada ? calla : (x) => x)(cita(c.id, u)) : null), sin_contestar_cita: null, chats: [c.id], ultimo: u.fecha,
  };
};
const regla = (r, larga) => {
  const { casos, cuando, comprueba, hace, excepto, ...x } = r;
  return larga ? { ...x, cuando, comprueba, hace, excepto, casos, probada: r.probada ?? casos.length } : x;
};
const cierraTarjeta = (id, estado) => {
  const x = m.hoy.find((y) => y.id === id);
  if (!x) throw noExiste();
  const antes = x.estado;
  x.estado = estado;
  if (antes === 'pendiente' && ['hecha', 'enviada'].includes(estado))
    m.hechas.unshift({ id, nombre: x.nombre, fecha: ahora(), texto: estado === 'enviada' ? L('Mensaje enviado', 'Missatge enviat', 'Message sent') : L('Lo llevaste por tu cuenta', 'Ho vas portar pel teu compte', 'You handled it yourself') });
  return { id, estado };
};
const yo = (papel) => ({ nombre: papel === 'direccion' ? 'Montse Ribas' : 'Laura Martí', papel, papeles: papel === 'direccion' ? ['agente', 'direccion'] : ['agente'], oficina: 'Oficina de Gràcia' });

const RUTAS = [
  ['POST', 'sesion', (_, c) => ({ token: 'demo', yo: yo(c.papel) })],
  ['POST', 'sesion/salir', () => ({ cerrada: true })],
  ['GET', 'yo', (_, __, s) => s.sesion?.yo],

  // Hoy
  ['GET', 'hoy', () => ({ actualizado: ahora(), hay_mas: false, tarjetas: pendientes() })],
  ['GET', 'hoy/hecho', () => ({ hechas: m.hechas.map((h) => ({ ...h, puede_deshacer: m.hoy.some((x) => x.id === h.id && x.estado === 'hecha') })) })],
  ['GET', 'hoy/:id', ({ id }) => {
    const x = pendientes().find((y) => y.id === id);
    if (!x) throw noExiste();
    return x;
  }],
  ['POST', 'hoy/:id/deshacer', ({ id }) => {
    const x = m.hoy.find((y) => y.id === id);
    if (!x) throw noExiste();
    if (x.estado === 'enviada') throw falla('conflicto', 'Ya se envió: no se puede recoger.', 'enviada');
    x.estado = 'pendiente';
    m.hechas = m.hechas.filter((h) => h.id !== id);
    return { id, estado: 'pendiente', actualizado: ahora() };
  }],
  ['POST', 'hoy/:id/borrador', ({ id }, c) => {
    const x = m.hoy.find((y) => y.id === id);
    if (!x) throw noExiste();
    if (c.sello !== x.borrador_sello) throw falla('conflicto', 'El mensaje ha cambiado. Vuelve a abrirlo.', 'borrador_cambiado');
    if (parada(x) && c.orden_parada_vista !== parada(x).marca) throw falla('conflicto', '', 'orden_parada');
    const limpio = (s) => s.replace(/\s+/g, ' ').trim();
    if (parada(x) && limpio(c.texto) === limpio(x.borrador)) throw falla('conflicto', '', 'orden_parada_mismo_texto');
    x.propio = true;
    x.borrador = c.texto;
    x.borrador_sello = `sello-${id}-${Number(x.borrador_sello.split('-')[2]) + 1}`;
    return x;
  }],
  ['POST', 'hoy/:id/wa-link', ({ id }) => ({ abrir: 'demo', vale: id })],
  ['POST', 'hoy/:id/enviado', ({ id }) => {
    const x = m.hoy.find((y) => y.id === id);
    const r = cierraTarjeta(id, 'enviada');
    m.mensajes[id]?.push({ id: `${id}e${m.mensajes[id].length}`, de: 'agente', fecha: ahora(), tipo: 'texto', texto: x.borrador });
    const linea = id === 'elena' ? L('Le mandaste las fotos. Miro si le encajan', 'Li vas enviar les fotos. Miro si li encaixen', 'You sent the photos. Watching for her reply') : L('Espero su respuesta', 'Espero la seva resposta', 'Waiting for the reply');
    const u = ultimo(id);
    m.vigilo.unshift({ id: `v${id}`, clase: 'silencio', de: 'cliente', cliente: id, nombre: x.nombre, linea, cuando: el(2, '10:00'), vencida: false, cita: cita(id, u), puede: ['cumplida', 'ya_no_aplica'] });
    return r;
  }],
  ['POST', 'hoy/:id/estado', ({ id }, c) => cierraTarjeta(id, { hecha: 'hecha', 'para-manana': 'aplazada', mal: 'mal', 'no-hace-falta': 'cerrada', resuelto: 'hecha' }[c.estado])],
  ['POST', 'hoy/:id/aprender', ({ id }, c) => {
    const x = m.hoy.find((y) => y.id === id);
    if (c.alcance !== 'vez')
      m.aprendido.unshift({ id: `a${Date.now()}`, clase: c.alcance === 'siempre' ? 'tono' : 'persona', veces: 1, desde: ahora(), texto: c.alcance === 'siempre' ? L('Escribo como corregiste hoy', 'Escric com vas corregir avui', 'I write the way you corrected today') : L(`Con ${x.nombre.split(' ')[0]}, como lo corregiste hoy`, `Amb ${x.nombre.split(' ')[0]}, com ho vas corregir avui`, `With ${x.nombre.split(' ')[0]}, the way you corrected today`) });
    return { id, alcance: c.alcance, registrado: true };
  }],
  ['GET', 'veta-hoy', () => ({ cerradas: m.hechas.length, vigiladas: m.vigilo.length })],
  ['GET', 'leido', () => ({ canales: [{ nombre: 'WhatsApp Business', hace: new Date(Date.now() - 4 * 60000).toISOString() }], hoy: { chats: 12, audios: 2, porEscuchar: 0 } })],

  // Vigilo
  ['GET', 'vigilo', () => ({ actualizado: ahora(), cosas: [...m.vigilo].sort((a, b) => (a.cuando || '9').localeCompare(b.cuando || '9')), sin_cita: 0 })],
  ['POST', 'vigilo/:id/cerrar', ({ id }, c) => {
    const x = m.vigilo.find((y) => y.id === id);
    if (!x) throw noExiste();
    m.vigilo = m.vigilo.filter((y) => y !== x);
    if (c.como === 'cumplida') m.hechas.unshift({ id: `h${id}`, nombre: x.nombre, texto: L('Se cumplió', 'S’ha complert', 'Done as agreed'), fecha: ahora() });
    return { id, estado: c.como };
  }],

  // Clientes
  ['GET', 'clientes', (_, __, sesion, q) => {
    const s = llano(q.get('q') || '');
    const filas = suyos(sesion).map((c) => filaCliente(c, sesion)).filter((f) => !s || llano(f.nombre).includes(s) || (f.quien_es && (llano(Object.values(f.quien_es.__l).join(' ')).includes(s) || m.mensajes[f.cliente].some((x) => llano(x.texto).includes(s)))));
    filas.sort((a, b) => (b.estado ? 1 : 0) - (a.estado ? 1 : 0) || b.ultimo.localeCompare(a.ultimo));
    return { cuentas: null, clientes: filas, siguiente: null, tope_superado: false, clientes_sin_mirar: 0 };
  }],
  ['GET', 'clientes/:id', ({ id }, _, s) => {
    const c = suyo(id, s);
    const u = ultimo(id);
    if (deNadie(c, s)) return { cliente: id, nombre: c.nombre, tiene_telefono: true, puede_llamar: false, quien_es: null, toca: null, sin_contestar: u.de === 'contacto', sin_contestar_cita: null, ultimo: calla(cita(id, u)), chats: [id], se: [] };
    return { cliente: id, nombre: c.nombre, tiene_telefono: true, puede_llamar: true, quien_es: c.quien_es, toca: pendientes().find((x) => x.id === id) ?? null, sin_contestar: u.de === 'contacto', sin_contestar_cita: null, ultimo: cita(id, u), chats: [id], se: c.se };
  }],
  ['GET', 'chats/:id', ({ id }, _, s) => {
    return { chat: id, nombre: suyo(id, s).nombre, lleva: null, desde: m.mensajes[id][0].fecha, hasta: ultimo(id).fecha };
  }],
  ['GET', 'chats/:id/mensajes', ({ id }, _, s, q) => {
    const callado = deNadie(suyo(id, s), s);
    const marca = q.get('alrededor');
    return { chat: id, mensajes: m.mensajes[id].map((x) => ({ ...(callado ? calla(x) : x), marcado: x.id === marca })), anterior: null, siguiente: null };
  }],

  // Lo que hace y lo que aprende
  ['GET', 'reglas', () => ({ reglas: m.reglas.map((r) => regla(r)), dictadas: Object.values(m.dictadas).filter((d) => d.estado === 'pendiente') })],
  ['GET', 'reglas/:id', ({ id }) => {
    const r = m.reglas.find((x) => x.regla === id);
    if (!r) throw noExiste();
    return regla(r, true);
  }],
  ['POST', 'reglas/dictar', (_, c) => {
    const e = interpreta(c.texto, c.clase);
    if (!e) {
      m.sinEntender = [{ frase: c.texto, fecha: ahora() }, ...(m.sinEntender || [])];
      throw falla('datos_mal', 'Esto todavía no lo sé hacer.', 'no_la_entiendo');
    }
    const orden = `o${Object.keys(m.dictadas).length + 1}`;
    const { pregunta = null, ...entendido } = e;
    m.dictadas[orden] = { orden, frase: c.texto, fecha: ahora(), entendido, prohibe: !!e.prohibe, estado: 'pendiente', clase: c.clase || null, pregunta, si: pregunta && SI, no: pregunta && NO };
    return m.dictadas[orden];
  }],
  ['POST', 'reglas/dictadas/:id/corregir', ({ id }, c, s) => {
    if (m.dictadas[id]) m.dictadas[id].estado = 'corregida';
    return atiende('POST', 'reglas/dictar', c, s);
  }],
  ['POST', 'reglas/dictadas/:id/confirmar', ({ id }, c) => {
    const d = m.dictadas[id];
    if (!d) throw noExiste();
    if (d.pregunta && !Object.values(d.pregunta.__l).includes(c.pregunta)) throw falla('conflicto', '', 'pregunta_no_vista');
    d.estado = 'confirmada';
    const casos = [];
    for (const c of Object.values(m.clientes).filter((c) => c.lleva === 'laura')) {
      const x = [...m.mensajes[c.id]].reverse().find((y) => y.de === 'contacto' && FAMILIAS[d.entendido.familia]?.test(llano(y.texto)));
      if (x) casos.push({ cliente: c.id, nombre: c.nombre, cita: cita(c.id, x) });
    }
    casos.sort((a, b) => b.cita.fecha.localeCompare(a.cita.fecha));
    const { familia, prohibe, ...e } = d.entendido;
    m.reglas.unshift({ regla: `r${id}`, frase: d.frase, dictada: d.fecha, por: 'Laura', paso: prohibe ? null : 2, estado: 'confirmada', prohibe: !!prohibe, veces: 0, oficina: false, ...e, casos });
    if (d.clase) m.ensename = m.ensename.filter((x) => x.clase !== d.clase);
    return { regla: `r${id}` };
  }],
  ['POST', 'reglas/dictadas/:id/descartar', ({ id }) => {
    if (m.dictadas[id]) m.dictadas[id].estado = 'descartada';
    return { orden: id, estado: 'descartada' };
  }],
  ['POST', 'reglas/:id/probar', ({ id }) => {
    const r = m.reglas.find((x) => x.regla === id);
    if (!r) throw noExiste();
    r.probada = r.casos.length;
    return { regla: id, total: r.casos.length, casos: r.casos, sin_poder_mirar: 0 };
  }],
  ['POST', 'reglas/:id/activar', ({ id }) => cambiaRegla(id, 'activa')],
  ['GET', 'reglas/:id/ensayo', ({ id }) => {
    const r = m.reglas.find((x) => x.regla === id);
    if (!r) throw noExiste();
    return { regla: id, desde: r.dictada, se_apunta: true, hace: r.hace, casos: r.ensayados ?? (r.veces ? r.casos : []), ocultos: 0, sin_cita: 0 };
  }],
  ['POST', 'reglas/:id/parar', ({ id }) => cambiaRegla(id, 'parada')],
  ['POST', 'reglas/:id/reanudar', ({ id }) => cambiaRegla(id, 'por_confirmar')],
  ['POST', 'reglas/:id/confirmar', ({ id }) => cambiaRegla(id, 'por_activar')],
  ['POST', 'reglas/:id/excepcion', ({ id }, c) => {
    const r = m.reglas.find((x) => x.regla === id);
    if (!r) throw noExiste();
    const caso = r.casos.find((x) => x.cita.mensaje === c.mensaje);
    if (caso) {
      r.casos = r.casos.filter((x) => x !== caso);
      r.excepto = [...r.excepto, { cliente: caso.cliente, nombre: caso.nombre }];
    }
    return regla(r, true);
  }],
  ['POST', 'reglas/:id/peldano', ({ id }, c) => {
    const r = m.reglas.find((x) => x.regla === id);
    if (!r) throw noExiste();
    r.paso = c.paso;
    m.decisiones = m.decisiones.filter((d) => d.regla !== id);
    return regla(r, true);
  }],
  ['GET', 'aprendido', (_, __, s) => ({ aprendido: deDireccion(s) ? [] : m.aprendido, sin_entender: m.sinEntender || [] })],
  ['POST', 'aprendido/:id/olvidar', ({ id }) => {
    m.aprendido = m.aprendido.filter((x) => x.id !== id);
    return { id, estado: 'olvidado' };
  }],
  ['GET', 'ensename', (_, __, s) => ({ preguntas: deDireccion(s) ? [] : m.ensename })],
  ['GET', 'semana', (_, __, s) => {
    const dir = s.sesion?.yo.papel === 'direccion';
    const filas = (dir ? m.semanasOficina : m.semanas).map(([contigo, sin_ti], i, t) => ({ desde: el(-7 * (t.length - i), '00:00'), contigo, sin_ti }));
    return { semanas: filas, veredicto: 'encoge', motivo: null, ...(dir ? m.oficina : {}) };
  }],

  ['PUT', 'cuenta/nombre', (_, c) => ({ nombre: c.nombre.trim() })],

  // Hablar
  // Mira lo que has dicho y no guarda nada. `como` es la corrección de la persona.
  ['POST', 'habla', (_, c, s) => {
    const i = c.como || intencion(c.texto);
    const visita = i === 'visita' ? acta(c.texto, suMundo(s)) : null;
    if (visita && !visita.cliente && c.cliente) Object.assign(visita, { cliente: c.cliente, nombre: m.clientes[c.cliente]?.nombre ?? null });
    return { intencion: i, texto: c.texto, visita, recordatorio: i === 'recordatorio' ? atiende('POST', 'tareas/leer', { texto: sinRecuerdame(c.texto) }, s) : null };
  }],
  ['POST', 'preguntas', (_, c, s) => {
    const r = responde(c.texto, suMundo(s));
    return { ...r, respuestas: r.respuestas.map((x) => (deNadie(m.clientes[x.cliente], s) ? { ...x, cita: calla(x.cita) } : x)) };
  }],
  ['POST', 'visitas', (_, c, s) => {
    const a = acta(c.dictado, suMundo(s));
    if (!a.cliente && c.cliente) Object.assign(a, { cliente: c.cliente, nombre: m.clientes[c.cliente]?.nombre ?? null });
    const v = { id: `vis${m.visitas.length + 1}`, fecha: ahora(), ...a, inmueble: c.inmueble || a.inmueble };
    m.visitas.unshift(v);
    if (a.cliente)
      a.promesas.forEach((p, i) => m.vigilo.unshift({ id: `vp${m.visitas.length}${i}`, clase: 'promesa', de: 'yo', cliente: a.cliente, nombre: a.nombre, linea: L('Lo dijiste al volver de la visita', 'Ho vas dir en tornar de la visita', 'You said it after the visit'), cuando: p.cuando, vencida: false, cita: { texto: p.texto, fecha: ahora(), mensaje: '', chat: '', de: 'agente' }, puede: ['cumplida', 'ya_no_aplica'] }));
    return { ...v, vigiladas: a.cliente ? a.promesas.length : 0 };
  }],
  ['GET', 'visitas', (_, __, ___, q) => ({ visitas: m.visitas.filter((v) => !q.get('cliente') || v.cliente === q.get('cliente')) })],
  ...rutasRecados({ lista: () => (m.recados ||= []), pon: (xs) => { m.recados = xs; }, suyos: (s) => suyos(s), falla: (...x) => falla(...x) }),

  ...rutasCartera({ m: () => m, suyos: (s) => suyos(s), falla: (...x) => falla(...x) }).RUTAS,

  // Dirección
  ['GET', 'decisiones', () => ({ abiertas: m.decisiones.length, decididas_hoy: null, decisiones: m.decisiones, siguiente: null })],
  ['POST', 'decisiones/:id/dejar', ({ id }) => {
    m.decisiones = m.decisiones.filter((x) => x.asunto !== id);
    return { asunto: id, estado: 'dejado' };
  }],
  ['POST', 'decisiones/:id/asignar', ({ id }, c) => {
    const d = m.decisiones.find((x) => x.asunto === id);
    if (!d) throw noExiste();
    m.decisiones = m.decisiones.filter((x) => x !== d);
    if (d.tipo === 'contacto_sin_dueno' && m.clientes[id]) m.clientes[id].lleva = c.a;
    return { asunto: id, estado: 'asignado' };
  }],
  ['GET', 'equipo', () => ({ personas: m.equipo.map((p) => ({ persona: p.persona, nombre: p.nombre, zona: p.zona })) })],
];
function cambiaRegla(id, estado) {
  const r = m.reglas.find((x) => x.regla === id);
  if (!r) throw noExiste();
  r.estado = estado;
  return { regla: id, estado };
}

const casa = (molde, ruta) => {
  const a = molde.split('/');
  const b = ruta.split('/');
  if (a.length !== b.length) return null;
  const p = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i][0] === ':') p[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return p;
};
/** Las rutas que sirve la demostración: lo compara con el contrato `pruebas/contrato.test.mjs`. */
export const CENSO = RUTAS.map(([metodo, molde]) => `${metodo} ${molde}`);

export function atiende(metodo, camino, cuerpo, estado) {
  const [ruta, consulta] = camino.split('?');
  // Las rutas fijas ganan a las que llevan un hueco (`hoy/hecho` antes que `hoy/:id`).
  for (const [me, molde, hace] of [...RUTAS].sort((x, y) => x[1].includes(':') - y[1].includes(':'))) {
    if (me !== metodo) continue;
    const p = casa(molde, ruta);
    if (p) return enIdioma(copia(hace(p, cuerpo || {}, estado, new URLSearchParams(consulta))), estado.idioma);
  }
  throw noExiste();
}
