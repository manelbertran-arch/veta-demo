// El servidor de la demostración: la misma forma que `/api/v1`, en memoria y sin red.
// Lo que sirve se compara con los modelos del servidor real en `pruebas/contrato.test.mjs`.
import { creaMundo, FOTOS, L } from './mundo.js';
import { el } from '../tiempo.js';
import { rutasRecados } from '../recados.js';
import { rutasCartera } from '../cartera.js';
import { interpreta, responde, lee, FAMILIAS, llano } from './entiende.js';

let m = creaMundo();
export const reinicia = () => { m = creaMundo(); };
/** La foto del mundo entero antes de un gesto, para poder deshacerlo. */
export const foto = () => copia(m);
export const restaura = (f) => { m = f; };
export const fotoDe = (nombre) => (FOTOS[nombre] ? `assets/perfiles/${FOTOS[nombre]}.webp` : null);

const falla = (codigo, mensaje, motivo) => Object.assign(new Error(mensaje || codigo), { codigo, motivo });
const noExiste = () => falla('no_existe', 'No existe o no es tuyo.');
const ahora = () => new Date().toISOString();
const halla = (lista, prueba) => {
  const x = lista.find(prueba);
  if (!x) throw noExiste();
  return x;
};

/** Elige el idioma de lo que dice Veta. Lo que escribió un cliente no lleva marca y pasa igual. */
const enIdioma = (x, i) =>
  x === null || typeof x !== 'object' ? x : Array.isArray(x) ? x.map((y) => enIdioma(y, i)) : x.__l ? x.__l[i] : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, enIdioma(v, i)]));
const copia = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
const solo = (x, ...claves) => Object.fromEntries(claves.map((k) => [k, x[k] ?? null]));

// ── Quién mira ───────────────────────────────────────────────────────────────────────────────
// Laura ve su cartera; Montse, la suya y lo que no lleva nadie. Nunca lo de otra persona.
const deDireccion = (s) => s.sesion?.yo.papel === 'direccion';
const quienMira = (s) => (deDireccion(s) ? 'montse' : 'laura');
const seVe = (c, s) => c.lleva === quienMira(s) || (deDireccion(s) && c.lleva === null);
const suyos = (s) => Object.values(m.clientes).filter((c) => seVe(c, s));
const suyo = (id, s) => {
  const c = m.clientes[id];
  if (!c || !seVe(c, s)) throw noExiste();
  return c;
};
// A quien no lleva nadie, dirección lo ve sin lo que ha escrito: qué pasa y desde cuándo, nunca la frase.
const deNadie = (id, s) => deDireccion(s) && m.clientes[id]?.lleva === null;
const calla = (x) => x && { ...x, texto: null, oculta: 'no_ves_sus_chats' };
const segun = (x, id, s) => (deNadie(id, s) ? calla(x) : x);
const yo = (papel) => ({ nombre: papel === 'direccion' ? 'Montse Ribas' : 'Laura Martí', papel, papeles: papel === 'direccion' ? ['agente', 'direccion'] : ['agente'], oficina: 'Oficina de Gràcia' });

const ultimo = (id) => m.mensajes[id][m.mensajes[id].length - 1];
const cita = (chat, x) => ({ texto: `«${x.texto}»`, fecha: x.fecha, mensaje: x.id, chat });
const tarjetas = (s) => m.hoy.filter((x) => x.estado === 'pendiente' && seVe(m.clientes[x.cliente || x.id], s)).map(({ cliente, cerrada, quitadas, ...x }, i) => ({ ...x, cita: segun(x.cita, cliente || x.id, s), orden: i + 1 }));
const vigiladas = (s) => m.vigilo.filter((x) => seVe(m.clientes[x.cliente], s)).map((x) => ({ ...x, cita: segun(x.cita, x.cliente, s) }));
/** La petición del cliente que nadie ha contestado, si la hay. */
const sinContestar = (id) => {
  const u = ultimo(id);
  const suya = [...m.mensajes[id]].reverse().find((x) => x.de === 'contacto' && /\?/.test(x.texto));
  return u.de === 'contacto' && suya && m.mensajes[id].slice(m.mensajes[id].indexOf(suya)).every((x) => x.de === 'contacto') ? suya : null;
};
/** El resumen para quien vende: las visitas a su piso, con su día. */
const visitasA = (id) => m.visitas.filter((v) => v.propietario === id);
const resumenDe = (visitas) => ['Informe de Oficina de Gràcia', '', 'Visitas registradas:', ...(visitas.length ? visitas.map((v) => `- ${v.fecha ? `${v.fecha.split('-').reverse().join('/')} · ` : ''}${v.inmueble}`) : ['Sin actas de visita enlazadas a este propietario.'])].join('\n');
/** El resumen espera en Hoy como borrador. Hay uno por cliente, y lo que ya cambió una persona no se pisa. */
const dejaResumen = (id) => {
  let x = m.hoy.find((y) => y.id === `informe${id}` && y.estado === 'pendiente');
  if (!x) {
    m.hoy = m.hoy.filter((y) => y.id !== `informe${id}`);
    x = { id: `informe${id}`, cliente: id, orden: 0, tipo: 'seller', nombre: m.clientes[id].nombre, motivo: 'Informe para el propietario', estado: 'pendiente', cita: null, borrador_integro: true, borrador_sello: `sello-informe${id}-1`, audio_revisado: null };
    m.hoy.push(x);
  }
  if (!x.corregido) x.borrador = resumenDe(visitasA(id));
  return { tarjeta: x.id, borrador: x.borrador };
};
const filaCliente = (c, s) => {
  const toca = tarjetas(s).find((x) => x.id === c.id);
  const pide = sinContestar(c.id);
  return {
    cliente: c.id, nombre: c.nombre, estado: toca || pide ? 'te_toca' : null, motivo: toca?.motivo ?? null, sin_contestar: !!pide,
    cita: toca?.cita ?? (pide ? segun(cita(c.id, pide), c.id, s) : null), sin_contestar_cita: pide ? segun(cita(c.id, pide), c.id, s) : null, chats: [c.id], ultimo: ultimo(c.id).fecha,
  };
};

// ── Hoy ─────────────────────────────────────────────────────────────────────────────────────
const cierraTarjeta = (id, estado, s) => {
  const x = halla(m.hoy, (y) => y.id === id && seVe(m.clientes[y.cliente || id], s));
  if (x.estado === 'pendiente' && ['hecha', 'enviada'].includes(estado) && !x.cliente && sinContestar(id)) m.cerradas += 1;
  x.estado = estado;
  x.cerrada = ahora();
  x.quitadas = estado === 'para-manana' ? [] : m.vigilo.filter((v) => v.cita.mensaje === x.cita?.mensaje);
  m.vigilo = m.vigilo.filter((v) => !x.quitadas.includes(v));
  return { id, estado, actualizado: x.cerrada };
};
/** Lo que quien mira ha cerrado hoy; lo enviado no se recoge. */
const hechas = (s) => m.hoy.filter((x) => x.cerrada && seVe(m.clientes[x.cliente || x.id], s)).sort((a, b) => b.cerrada.localeCompare(a.cerrada))
  .map((x) => ({ id: x.id, nombre: x.nombre, estado: x.estado, texto: x.borrador, fecha: x.cerrada, puede_deshacer: x.estado !== 'enviada' }));
const deshaceTarjeta = (id, s) => {
  const x = halla(m.hoy, (y) => y.id === id && seVe(m.clientes[y.cliente || id], s));
  if (x.estado === 'enviada') throw falla('conflicto', 'Ya se envió: no se puede recoger.', 'enviada');
  if (x.estado !== 'pendiente') {
    m.vigilo.push(...x.quitadas);
    x.estado = 'pendiente';
    delete x.cerrada;
    delete x.quitadas;
  }
  return { id, estado: 'pendiente', actualizado: ahora() };
};

// ── Reglas ──────────────────────────────────────────────────────────────────────────────────
/** Una orden entendida y sin confirmar, de quien la dictó. Ya resuelta, no se toca. */
const pendiente = (id, s) => {
  const d = halla(Object.values(m.dictadas), (x) => x.orden === id && x.duena === quienMira(s));
  if (d.estado !== 'pendiente') throw falla('conflicto', 'Esta orden ya está resuelta.', 'ya_resuelta');
  return d;
};
/** Se entiende y se guarda aparte: no es una regla hasta que se confirma. Lo que no se entiende queda apuntado. */
const dicta = (c, s) => {
  const e = interpreta(c.texto, c.clase);
  if (!e) {
    m.sinEntender = [{ frase: c.texto, fecha: ahora(), motivo: null, de: quienMira(s) }, ...m.sinEntender];
    throw falla('datos_mal', 'Esto todavía no lo sé hacer.', 'no_la_entiendo');
  }
  const orden = `o${Object.keys(m.dictadas).length + 1}`;
  m.dictadas[orden] = { orden, frase: c.texto, fecha: ahora(), duena: quienMira(s), estado: 'pendiente', aprende: !!c.clase, ...e };
  return solo(m.dictadas[orden], 'orden', 'frase', 'prohibe', 'cuando', 'comprueba', 'hace', 'excepto');
};
const ultima = (r) => !m.reglas.some((x) => x.familia === r.familia && x.version > r.version); // una fila por regla: su última versión
const reglasDe = (s) => m.reglas.filter((r) => (r.duena === quienMira(s) || r.oficina) && ultima(r));
const manda = (r, s) => r.duena === quienMira(s);
const puede = (r, s) => (!manda(r, s) ? [] : r.estado === 'parada' ? ['reanudar'] : {
  por_confirmar: ['confirmar', 'parar'], por_activar: ['probar', ...(r.prueba === 'probada' ? ['activar'] : []), 'excepcion', 'parar'],
  activa: ['probar', 'excepcion', 'parar', ...(deDireccion(s) && r.paso && !visto(r, s).motivo ? ['subir'] : [])],
}[r.estado]);
const casosDe = (r, de) => {
  const casos = [];
  for (const c of de) {
    if (r.excepto.includes(c.nombre)) continue;
    const x = [...m.mensajes[c.id]].reverse().find((y) => y.de === (r.clase === 'promesa' ? 'agente' : 'contacto') && FAMILIAS[r.clase].test(llano(y.texto)));
    if (x) casos.push({ cliente: c.id, nombre: c.nombre, cita: cita(c.id, x), de: x.de });
  }
  return casos.sort((a, b) => b.cita.fecha.localeCompare(a.cita.fecha));
};
/** Lo que ha hecho saltar una orden en marcha, y qué le falta para subir (nada, si `motivo` es null). */
const visto = (r, s) => {
  const casos = casosDe(r, Object.values(m.clientes).filter((c) => r.oficina || c.lleva === r.duena));
  const suyosYa = casos.filter((x) => m.clientes[x.cliente].lleva === quienMira(s));
  const ocultos = casos.length - suyosYa.length;
  return { casos: suyosYa, ocultos, motivo: r.paso >= 4 ? 'tope' : r.estado !== 'activa' ? 'sin_activar' : ocultos ? 'casos_ocultos' : null };
};
const reglaSuya = (id, s) => halla(m.reglas, (r) => r.regla === id && manda(r, s));
const enLista = (r) => solo(r, 'regla', 'frase', 'dictada', 'paso', 'estado', 'prohibe', 'veces', 'oficina');
const entera = (r, s) => ({ ...enLista(r), ...solo(r, 'cuando', 'comprueba', 'hace', 'excepto', 'prueba'), puede: puede(r, s) });

const RUTAS = [
  ...rutasCartera({ m: () => m, suyos: (s) => suyos(s), falla: (...x) => falla(...x) }).RUTAS,
  ['POST', 'sesion', (_, c) => ({ token: 'demo', yo: yo(c.papel) })],
  ['POST', 'sesion/salir', () => ({ cerrada: true })],
  ['GET', 'yo', (_, __, s) => s.sesion?.yo],

  ['GET', 'hoy', (_, __, s) => ({ actualizado: ahora(), hay_mas: false, tarjetas: tarjetas(s) })],
  ['POST', 'hoy/:id/borrador', ({ id }, c) => {
    const x = halla(m.hoy, (y) => y.id === id);
    if (c.sello !== x.borrador_sello) throw falla('conflicto', 'El mensaje ha cambiado. Vuelve a abrirlo.', 'borrador_cambiado');
    x.corregido = x.corregido || c.texto !== x.borrador;
    x.borrador = c.texto;
    x.borrador_sello = `sello-${id}-${Number(x.borrador_sello.split('-')[2]) + 1}`;
    return { id, borrador_integro: true, borrador_sello: x.borrador_sello };
  }],
  ['POST', 'hoy/:id/wa-link', ({ id }) => ({ abrir: 'demo', vale: id })],
  ['POST', 'hoy/:id/enviado', ({ id }, _, s) => {
    const r = cierraTarjeta(id, 'enviada', s);
    const x = m.hoy.find((y) => y.id === id);
    const chat = x.cliente || id;
    if (x.corregido) m.aprendido.unshift({ id: `c${id}`, clase: 'correccion', tipo: x.tipo, sube: null, texto: `«${x.borrador}»`, desde: ahora() });
    m.mensajes[chat].push({ id: `${chat}e${m.mensajes[chat].length}`, de: 'agente', fecha: ahora(), tipo: 'texto', texto: x.borrador, transcrito: false, omitido: false, borrado: false, marcado: false });
    return r;
  }],
  ['POST', 'hoy/:id/estado', ({ id }, c, s) => cierraTarjeta(id, c.estado, s)],
  ['GET', 'hoy/hecho', (_, __, s) => ({ hechas: hechas(s) })],
  ['POST', 'hoy/:id/deshacer', ({ id }, _, s) => deshaceTarjeta(id, s)],
  ['POST', 'hoy/:id/aprender', ({ id }, c) => ({ id, alcance: c.alcance, registrado: c.alcance !== 'vez' })],
  ['GET', 'veta-hoy', (_, __, s) => ({ cerradas: deDireccion(s) ? 0 : m.cerradas, vigiladas: vigiladas(s).length })],
  ...rutasRecados({ lista: () => (m.recados ||= []), pon: (xs) => { m.recados = xs; }, suyos: (s) => suyos(s), falla: (...x) => falla(...x) }),
  ['GET', 'leido', () => ({ canales: [{ nombre: 'WhatsApp de la oficina', hace: new Date(Date.now() - 4 * 60000).toISOString() }], hoy: { chats: 12, audios: 2, porEscuchar: 0 } })],

  ['GET', 'vigilo', (_, __, s) => ({ actualizado: ahora(), cosas: vigiladas(s), cierres: [], sin_cita: 0 })],
  ['POST', 'vigilo/:id/cerrar', ({ id }, c, s) => {
    const x = halla(m.vigilo, (y) => y.id === id && seVe(m.clientes[y.cliente], s));
    if (!c.motivo?.trim()) throw falla('datos_mal', 'Dime por qué, en una frase.');
    m.vigilo = m.vigilo.filter((y) => y !== x);
    return { id, estado: c.como };
  }],

  ['GET', 'clientes', (_, __, s, q) => {
    const busca = llano(q.get('q') || '');
    const filas = suyos(s).map((c) => filaCliente(c, s)).filter((f) => (!busca || llano(f.nombre).includes(busca)) && (q.get('filtro') !== 'te_necesitan' || f.estado));
    filas.sort((a, b) => (b.estado ? 1 : 0) - (a.estado ? 1 : 0) || b.ultimo.localeCompare(a.ultimo));
    return { cuentas: null, clientes: filas, siguiente: null, tope_superado: false, clientes_sin_mirar: 0 };
  }],
  ['GET', 'clientes/:id', ({ id }, _, s) => {
    const c = suyo(id, s);
    const f = filaCliente(c, s);
    const u = ultimo(id);
    return { cliente: id, nombre: c.nombre, tiene_telefono: true, puede_llamar: c.lleva === quienMira(s), quien_es: null, toca: tarjetas(s).find((x) => x.id === id) ?? null, ...solo(f, 'sin_contestar', 'sin_contestar_cita'), ultimo: { ...segun(cita(id, u), id, s), de: u.de }, chats: [id] };
  }],
  ['GET', 'clientes/:id/historia', ({ id }, _, s) => {
    const c = suyo(id, s);
    const [x] = m.mensajes[id];
    const hechos = [
      { tipo: 'mensaje', fecha: x.fecha, titulo: 'Primer mensaje de la relación', de: x.de, detalle: null, cita: cita(id, x) },
      ...m.vigilo.filter((v) => v.cliente === id && v.clase === 'promesa' && v.cita.mensaje).map((v) => ({ tipo: 'promesa', fecha: v.cita.fecha, titulo: 'Promesa del equipo', de: null, detalle: null, cita: v.cita })),
      ...m.visitas.filter((v) => v.cliente === id).map((v) => ({ tipo: 'visita', fecha: v.fecha || v.guardada, titulo: v.ocurrida === 'no' ? 'Visita que no se hizo' : 'Visita', de: null, detalle: v.inmueble, cita: null, hecha: { si: true, no: false }[v.ocurrida] ?? null })),
    ].map((h) => ({ ...h, cita: segun(h.cita, id, s) })).sort((a, b) => a.fecha.localeCompare(b.fecha));
    return { cliente: id, nombre: c.nombre, hechos, sin_fecha: 0 };
  }],
  ['POST', 'voz', () => { throw falla('datos_mal', 'Ahora no puedo pasar la voz a texto. Escríbelo.', 'sin_voz'); }],
  ['GET', 'clientes/:id/informe', ({ id }, _, s) => {
    const { nombre } = suyo(id, s);
    const visitas = visitasA(id);
    return { cliente: id, nombre, borrador: resumenDe(visitas), visitas: visitas.map((v) => ({ fecha: v.fecha, inmueble: v.inmueble, hubo_interes: false, avisos: [] })), compromisos: [], documentos: [], sin_fecha: 0 };
  }],
  ['POST', 'clientes/:id/informe', ({ id }, _, s) => {
    if (suyo(id, s).lleva === null && deDireccion(s)) throw falla('conflicto', 'Este cliente no lo lleva nadie.', 'sin_responsable');
    return dejaResumen(id);
  }],
  ['GET', 'chats/:id', ({ id }, _, s) => ({ chat: id, nombre: suyo(id, s).nombre, lleva: null, desde: m.mensajes[id][0].fecha, hasta: ultimo(id).fecha })],
  ['GET', 'chats/:id/mensajes', ({ id }, _, s, q) => {
    suyo(id, s);
    return { chat: id, mensajes: m.mensajes[id].map((x) => ({ ...x, autor: x.de === 'contacto' ? m.clientes[id].nombre : null, ...segun({ texto: `«${x.texto}»` }, id, s), marcado: x.id === q.get('alrededor') })), anterior: null, siguiente: null };
  }],

  ['GET', 'reglas', (_, __, s) => ({ reglas: reglasDe(s).map(enLista) })],
  ['GET', 'reglas/:id', ({ id }, _, s) => entera(halla(m.reglas, (r) => r.regla === id && (manda(r, s) || r.oficina)), s)],
  ['POST', 'reglas/dictar', (_, c, s) => dicta(c, s)],
  ['POST', 'reglas/dictadas/:id/corregir', ({ id }, c, s) => {
    const antes = pendiente(id, s);
    const nueva = dicta(c, s);
    antes.estado = 'descartada';
    return nueva;
  }],
  ['POST', 'reglas/dictadas/:id/confirmar', ({ id }, _, s) => {
    const d = pendiente(id, s);
    d.estado = 'confirmada';
    m.reglas.unshift({ ...solo(d, 'frase', 'clase', 'duena', 'prohibe', 'cuando', 'comprueba', 'hace', 'excepto'), regla: `r${id}`, familia: `r${id}`, version: 1, dictada: d.fecha, paso: d.prohibe ? null : 2, estado: 'por_activar', prueba: 'sin_probar', veces: null, oficina: false });
    m.ensename = m.ensename.filter((x) => x.clase !== d.clase);
    return entera(halla(m.reglas, (r) => r.regla === `r${id}`), s);
  }],
  ['POST', 'reglas/dictadas/:id/descartar', ({ id }, _, s) => {
    pendiente(id, s).estado = 'descartada';
    return { orden: id, descartada: true };
  }],
  ['POST', 'reglas/:id/confirmar', ({ id }, _, s) => {
    const r = reglaSuya(id, s);
    if (r.estado === 'por_confirmar') r.estado = 'por_activar';
    return entera(r, s);
  }],
  ['POST', 'reglas/:id/probar', ({ id }, _, s) => {
    const r = reglaSuya(id, s);
    r.prueba = 'probada';
    const casos = casosDe(r, suyos(s).filter((c) => !deNadie(c.id, s)));
    return { regla: id, total: casos.length, casos, ocultos: 0, sin_poder_mirar: 0 };
  }],
  ['POST', 'reglas/:id/activar', ({ id }, c, s) => {
    const r = reglaSuya(id, s);
    if (r.prueba !== 'probada') throw falla('conflicto', 'Antes de ponerla en marcha hay que probarla.', 'sin_probar');
    if (!(c.disparos_esperados <= c.denominador_previsto && c.aciertos_minimos >= 1 && c.aciertos_minimos <= c.disparos_esperados && c.falsos_positivos_max <= c.disparos_esperados)) throw falla('datos_mal', 'Esos números no cuadran entre sí.');
    r.estado = 'activa';
    r.esperado = c;
    m.reglas = m.reglas.filter((x) => x === r || x.familia !== r.familia);
    return entera(r, s);
  }],
  // Una excepción no toca la regla que manda: deja escrita una versión nueva, sin confirmar.
  ['POST', 'reglas/:id/excepcion', ({ id }, c, s) => {
    const r = reglaSuya(id, s);
    const de = Object.values(m.clientes).find((x) => m.mensajes[x.id].some((y) => y.id === c.mensaje));
    if (!de) throw noExiste();
    const nueva = { ...copia(r), regla: `${r.familia}v${r.version + 1}`, version: r.version + 1, excepto: [...r.excepto, de.nombre], estado: 'por_confirmar', prueba: 'sin_probar', veces: null };
    m.reglas = m.reglas.filter((x) => x.familia !== r.familia || x === r);
    m.reglas.splice(m.reglas.indexOf(r), 0, nueva);
    return { ...entera(nueva, s), aviso: L('Hasta que la actives, sigue mandando la de antes.', 'Fins que l’engeguis, segueix manant la d’abans.', 'Until you turn it on, the previous one still applies.') };
  }],
  ['POST', 'reglas/:id/parar', ({ id }, _, s) => {
    const r = reglaSuya(id, s);
    for (const x of m.reglas) if (x.familia === r.familia) x.estado = 'parada'; // todas sus versiones
    return entera(r, s);
  }],
  // La parada queda parada: vuelve una versión nueva, sin confirmar ni probar.
  ['POST', 'reglas/:id/reanudar', ({ id }, _, s) => {
    const r = reglaSuya(id, s);
    const familia = m.reglas.filter((x) => x.familia === r.familia);
    const viva = familia.find((x) => x.estado !== 'parada');
    if (viva) return entera(viva, s);
    const vieja = familia.reduce((a, b) => (b.version > a.version ? b : a));
    const nueva = { ...copia(vieja), regla: `${r.familia}v${vieja.version + 1}`, version: vieja.version + 1, estado: 'por_confirmar', prueba: 'sin_probar', veces: null, paso: vieja.prohibe ? null : Math.min(vieja.paso, 2) };
    m.reglas.splice(m.reglas.indexOf(vieja), 0, nueva);
    return entera(nueva, s);
  }],
  // Lo que ha visto desde que está en marcha. Sube solo quien puede leer todos los casos.
  ['GET', 'reglas/:id/evidencia', ({ id }, _, s) => {
    if (!deDireccion(s)) throw falla('sin_permiso', 'Esto lo decide dirección.');
    const r = reglaSuya(id, s);
    const { casos, ocultos, motivo } = visto(r, s);
    return { regla: id, paso: r.paso, siguiente: r.paso && r.paso < 4 ? r.paso + 1 : null, predicho: r.esperado || null, casos, ocultos, puede: !motivo, motivo };
  }],
  ['POST', 'reglas/:id/peldano', ({ id }, c, s) => {
    const r = reglaSuya(id, s);
    if (!deDireccion(s)) throw falla('sin_permiso', 'Esto lo decide dirección.');
    if (c.paso !== r.paso + 1 || c.paso > 4) throw falla('conflicto', 'Se sube un paso cada vez.', 'de_uno_en_uno');
    const { motivo } = visto(r, s);
    if (motivo) throw falla('conflicto', 'Hay casos que no puedes leer: así no se sube.', motivo);
    r.paso = c.paso;
    return entera(r, s);
  }],
  ['GET', 'aprendido', (_, __, s) => ({ aprendido: deDireccion(s) ? [] : m.aprendido, sin_entender: m.sinEntender.filter((x) => x.de === quienMira(s)).map((x) => solo(x, 'frase', 'fecha', 'motivo')) })],
  ['POST', 'aprendido/:id/olvidar', ({ id }, _, s) => {
    if (deDireccion(s)) throw noExiste();
    m.aprendido = m.aprendido.filter((x) => x.id !== id);
    return { id, olvidado: true };
  }],
  ['GET', 'ensename', (_, __, s) => ({ preguntas: deDireccion(s) ? [] : m.ensename })],
  ['GET', 'semana', () => m.semana],
  ['PUT', 'cuenta/nombre', (_, c) => ({ nombre: c.nombre.trim() })],

  ['POST', 'preguntas', (_, c, s) => {
    const r = responde(c.texto, suyos(s), m.mensajes);
    return { ...r, respuestas: r.respuestas.map((x) => ({ ...x, cita: segun(x.cita, x.cliente, s) })) };
  }],
  ['POST', 'visitas/leer', (_, c) => ({ ...lee(c.dictado), aviso: null })],
  ['POST', 'visitas', (_, c, s) => {
    if (typeof c.consentimiento !== 'boolean') throw falla('datos_mal', 'Falta un dato.');
    const a = lee(c.dictado);
    const quien = c.cliente ? suyo(c.cliente, s) : null;
    const id = `vis${m.visitas.length + 1}`;
    m.visitas.unshift({ id, inmueble: c.inmueble, fecha: c.fecha || null, guardada: ahora(), propietario: c.propietario || null, cliente: c.cliente || null, nombre: quien?.nombre ?? null, ocurrida: c.ocurrida, ...a });
    if (c.propietario && c.ocurrida === 'si' && !(deDireccion(s) && m.clientes[c.propietario].lleva === null)) dejaResumen(c.propietario);
    return { id, inmueble: c.inmueble, fecha: c.fecha || null, guardada: ahora(), ...a, aviso: null };
  }],
  ['GET', 'visitas', (_, __, s, q) => ({ visitas: m.visitas.filter((v) => (!v.cliente || seVe(m.clientes[v.cliente], s)) && (!q.get('cliente') || [v.cliente, v.propietario].includes(q.get('cliente')))) })],

  // Dirección: lo que no lleva nadie, y a quién se lo da. Nada por persona.
  ['GET', 'decisiones', (_, __, s) => {
    if (!deDireccion(s)) throw falla('sin_permiso', 'Esto lo decide dirección.');
    const d = Object.values(m.clientes).filter((c) => c.lleva === null).map((c) => ({ asunto: c.id, tipo: 'contacto_sin_dueno', nombre: c.nombre, linea: sinContestar(c.id) ? 'Nadie le ha contestado.' : null, nadie_la_lleva: true, lleva: null, propuesta: null, desde: ultimo(c.id).fecha }));
    d.sort((a, b) => a.desde.localeCompare(b.desde));
    return { abiertas: d.length, decididas_hoy: null, decisiones: d, siguiente: null };
  }],
  ['POST', 'decisiones/:id/asignar', ({ id }, c, s) => {
    if (!deDireccion(s)) throw falla('sin_permiso', 'Esto lo decide dirección.');
    const p = halla(m.equipo, (x) => x.persona === c.a);
    const x = m.clientes[id];
    if (!x || x.lleva !== null) throw falla('conflicto', 'Ya lo lleva otra persona.', 'ya_tiene');
    x.lleva = p.persona;
    return { asunto: id, lleva: p.persona };
  }],
  ['GET', 'equipo', (_, __, s) => ({ personas: m.equipo.map((p) => ({ ...p, soy_yo: p.persona === quienMira(s) })), sin_nombre: m.sinNombre })],
];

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
// Las rutas fijas ganan a las que llevan un hueco (`reglas/dictar` antes que `reglas/:id`).
const EN_ORDEN = [...RUTAS].sort((x, y) => x[1].includes(':') - y[1].includes(':'));

export function atiende(metodo, camino, cuerpo, estado) {
  const [ruta, consulta] = camino.split('?');
  for (const [me, molde, hace] of EN_ORDEN) {
    if (me !== metodo) continue;
    const p = casa(molde, ruta);
    if (p) return enIdioma(copia(hace(p, cuerpo || {}, estado, new URLSearchParams(consulta))), estado.idioma);
  }
  throw noExiste();
}
