// El único sitio que conoce el servidor de verdad: sus rutas, sus códigos, sus frases cerradas y sus nulos.
// Traduce entre su contrato y el de la app, así que las pantallas son las mismas en las dos versiones.
// Cada puerta dice de qué capacidad es: si esa capacidad no está abierta, la petición no llega a salir.
import { t, tn, mayus, enMasculino, dia, elDia, hora, sinComillas, hay } from './texto.js';
import { puede } from './version.js';
import { sinRecuerdame } from './recado.js';

// ── Lo que dice, dicho como lo diría Veta. Lo que no conozco, no lo afirmo. ──────────────────
const PROMESA = 'Promesa vencida sin cumplir';
const INFORME = 'Informe para el propietario'; // sale de las visitas, no de una frase del chat
const MOTIVOS = {
  [PROMESA]: 'motivo.promesa',
  'Señal fresca (últimos 7 días)': 'motivo.fresca',
  'Relación enfriándose': 'motivo.enfria',
  Seguimiento: 'motivo.sigue',
  'Te lo recomendó otra persona': 'motivo.recomienda',
  'Señal recién detectada': 'motivo.nueva',
};
const quienLoDijo = (motivo) => (motivo === PROMESA ? 'agente' : 'contacto');
const cita = (c, de = 'contacto') => (c ? { ...c, texto: c.texto == null ? null : sinComillas(c.texto), de: c.de || de } : null);
/** El aviso de la orden parada llega en castellano: la frase que conozco se dice en el idioma de la app; otra, tal cual. */
const PARADA = 'La orden que preparó este mensaje está parada. Cambia el texto o descártalo.';
const parada = (p) => p && { ...p, frase: p.frase === PARADA ? t('piedra.parada') : p.frase };
const tarjeta = (x) => x && {
  ...x, orden_parada: parada(x.orden_parada), motivo: null, porque: t(x.cita ? MOTIVOS[x.motivo] || 'motivo.sigue' : x.motivo === INFORME ? 'motivo.informe' : 'motivo.sin_cita'), borrador: x.borrador || '', cita: cita(x.cita, quienLoDijo(x.motivo)),
};
const fila = (c) => ({ ...c, motivo: null, quien_es: null, cita: cita(c.cita || c.sin_contestar_cita, c.cita ? quienLoDijo(c.motivo) : 'contacto') });

const enDias = (n) => (n == null ? null : new Date(Date.now() + n * 86400000).toISOString());
const LINEAS = {
  promesa: (x) => (x.cuando ? t(x.vencida ? 'vigilo.promesa.vencida' : 'vigilo.promesa.para', { dia: elDia(x.cuando) }) : t('vigilo.promesa')),
  espera: (x) => (x.dias == null ? t('vigilo.espera.sin') : tn('vigilo.espera', x.dias, { m: enMasculino(x.dias) })),
  plazo: (x) => (x.cuando ? t('vigilo.plazo', { dia: elDia(x.cuando) }) : t('vigilo.plazo.sin')),
};
const cosa = (x) => ({ ...x, de: x.clase === 'promesa' ? 'yo' : 'cliente', linea: LINEAS[x.clase]?.(x) || t('vigilo.titulo'), cita: cita(x.cita, x.clase === 'promesa' ? 'agente' : 'contacto') });

// Un piso trae el nombre de su foto, no la foto: se pide aparte y con la sesión (`traeFoto`).
export const rutaFoto = (piso, foto) => `pisos/${encodeURIComponent(piso)}/fotos/${encodeURIComponent(foto)}`;
const conFoto = (p) => p && { ...p, foto: p.foto && rutaFoto(p.id, p.foto) };
// La próxima visita llega con quién la hace; el mosaico solo dice cuándo. Apuntada sin día, eso es lo que falta.
const piso = ({ visita: v, ...p }) => ({ ...conFoto(p), visita: v?.fecha ?? null, sin_dia: !!v && !v.fecha });
const conPiso = (x) => x && { ...x, piso: conFoto(x.piso) };

// Sin el día de la visita se sabe solo cuándo la contó: va ese día y se dice (`contada`).
const visita = (v) => ({ ...v, ...(v.piso && { piso: conFoto(v.piso) }), fecha: v.fecha || v.guardada, contada: !v.fecha, valorado: v.resumen?.valorado || [], frena: (v.resumen?.fricciones || []).map((x) => x.replace(/^(pero|però|but)\s+/i, '').replace(/[.\s]+$/, '').replace(/^./, (c) => c.toUpperCase())), promesas: (v.promesas || []).map((p) => ({ ...p, cuando: p.fecha_ambigua ? null : enDias(p.dias) })) });
const caso = (c) => ({ ...c, cita: cita(c.cita, c.de) });
/** Los casos que se pueden leer. Los demás llegan sin nombre y contados en `ocultos`: se dice cuántos son, no se pintan. */
const aLaVista = (casos) => casos.filter((c) => c.nombre || c.cita?.texto).map(caso);
// De una respuesta se enseña lo escrito. Sus rótulos llegan en jerga suya: se dicen como los diría Veta, y lo que no
// conozco se calla. La búsqueda libre trae lo que más se parece, no siempre lo preguntado: se dice así. Y de tus órdenes
// solo llegan códigos: se manda a donde están.
const DICE = {
  promesas: (s) => { const d = s.match(/\((?:era para el|era per al|due) (\d\d\/\d\d)\)\.?$/); return d ? t('respuesta.vencia', { dia: d[1] }) : ''; },
  enfriandose: (s) => { const n = parseInt(s.match(/\d+/)?.[0], 10); return n > 0 ? tn('respuesta.silencio', n) : ''; },
  demanda: (s) => s,
};
const respuesta = (d) => {
  const reglas = d.intencion === 'reglas';
  const propio = reglas ? 'respuesta.reglas' : !d.respuestas.length ? 'respuesta.nada' : d.intencion === 'busqueda' ? 'respuesta.parecido' : 'respuesta.titular';
  return {
    ...d, titular: t(propio, { titular: d.titular }), nota: t('respuesta.nota'),
    respuestas: reglas ? [] : d.respuestas.map((r) => ({ ...caso(r), texto: DICE[d.intencion]?.(r.texto) || '' })),
  };
};
// De una regla solo se ofrece lo que hoy se puede mandar, y si una parte llega como código suyo y no como frase, se calla.
const PIDE = { confirmar: ['orden', 'para'], probar: ['prueba'], activar: ['orden', 'prueba'], excepcion: ['para'], parar: ['para'], reanudar: ['reanuda'], subir: ['escalon'] };
// Sus frases llegan enteras y en el idioma de la app; el rótulo de cada fila ya dice «Cuando», «Antes miro» y «Entonces».
const ROTULO = /(^|[.] )(?:cuando|quan|when|antes miro|abans miro|first i check(?: that)?) (.)/gi;
const NO_SABE = /[_{}]|^—$|^(no sé (contar|explicar)|i can['’]t describe)/i;
const enCristiano = (s) => {
  if (!s || NO_SABE.test(s)) return null;
  const x = s.replace(ROTULO, (_, antes, c) => antes + c.toUpperCase()).replace(/^(PROHÍBE|PROHIBEIX|FORBIDS): /, (_, v) => (v === 'FORBIDS' ? 'don’t ' : 'no ')).replace(/[.]$/, '').replace(/'/g, '’');
  return mayus(x);
};
// Lo que queda fuera: un cliente (sin decir cuál, porque el servidor no lo dice) o una condición.
const FUERA = /^(no incluir a un cliente|no incloure un client|leave out a client)/;
const salvo = (xs) => {
  const clientes = xs.filter((x) => FUERA.test(x)).length;
  return clientes ? [tn('regla.excepto.cliente', clientes)] : [];
};
const partes = (r) => ({
  cuando: enCristiano(r.cuando), comprueba: enCristiano(r.comprueba), hace: enCristiano(r.hace),
  excepto: salvo(r.excepto || []), ademas: (r.excepto || []).filter((x) => !FUERA.test(x)).map(enCristiano).filter(Boolean),
});
// La pregunta y sus dos respuestas no se tocan: la pregunta vuelve tal cual al contestar que sí.
const entendida = ({ orden, frase: f, prohibe, pregunta, si, no, ...e }) => ({ orden, frase: f, prohibe, pregunta, si, no, entendido: partes(e) });
const deRegla = (r) => ({
  ...r, ...partes(r), probada: r.prueba === 'probada' ? true : null,
  puede: r.puede && r.puede.filter((g) => PIDE[g]?.every((capacidad) => puede(capacidad)) && !(r.prohibe && g === 'subir')),
});
// De la historia solo entra lo que es un hecho: visitas, lo prometido y el primer mensaje. Sus señales, estados y
// resultados son lecturas del servidor (y un resultado puede llevar euros que nadie ha escrito).
// Una visita solo se cuenta como hecha si el servidor lo dice; si no lo sabe, no se afirma.
const HECHA = (h) => (h === true ? 'si' : h === false ? 'no' : 'sin_constancia');
const historia = (d) => {
  const dichos = ['mensaje', 'promesa', 'promesa_cumplida'] // el último gana: cumplida manda sobre prometida
    .flatMap((tipo) => d.hechos.filter((h) => h.tipo === tipo && h.cita && !h.cita.oculta))
    .map((h) => [h.cita.mensaje, { tipo: h.tipo, cita: cita(h.cita, h.tipo === 'mensaje' ? h.de || 'contacto' : 'agente') }]);
  return {
    dichos: [...new Map(dichos).values()],
    visitas: d.hechos.filter((h) => h.tipo === 'visita').map((h) => ({ fecha: h.fecha, inmueble: h.detalle, ocurrida: HECHA(h.hecha), valorado: [], frena: [] })),
  };
};
const tema = (clase) => (hay(`tema.${clase}`) ? t(`tema.${clase}`) : null);
const frase = (tipo) => (hay(`cuando.${tipo}`) ? t(`cuando.${tipo}`) : null);
const aprendido = (x) => ({
  id: puede('olvida') ? x.id ?? null : null, desde: x.desde,
  ...(x.clase === 'correccion' ? { texto: t('aprendido.correccion'), cita: x.texto && { texto: sinComillas(x.texto), fecha: x.desde, de: 'agente' } } : { texto: frase(x.tipo) && t(x.sube ? 'aprendido.sube' : 'aprendido.baja', { cuando: frase(x.tipo) }) }),
});
const pregunta = (p) => ({ ...p, texto: tn('ensename.pasa', p.clientes, { tema: tema(p.clase) }), casos: aLaVista(p.casos.filter((c) => c.cita.texto)), ocultos: p.casos.filter((c) => !c.cita.texto).length, ideas: frase(p.clase) ? [t('ensename.idea', { cuando: frase(p.clase) })] : [] });
const decision = (d) => ({ ...d, linea: [d.linea && t('decide.sin_contestar'), d.desde && t('decide.desde', { dia: dia(d.desde), hora: hora(d.desde) })].filter(Boolean).join(' ') });
/** Antes de activar, el servidor pide decir qué se espera. Se propone algo a la vista y la persona lo cambia. */
const vara = (total) => {
  const veces = Math.min(10, Math.max(1, total));
  return { denominador_previsto: 10, disparos_esperados: veces, aciertos_minimos: Math.max(1, veces - 1), falsos_positivos_max: 1 };
};

// ── Las puertas: [método, ruta, capacidad, cómo se lee, cómo se pide] ─────────────────────────
const igual = (x) => x;
const PUERTAS = [
  ['POST', 'sesion', 'entra'],
  ['POST', 'sesion/salir', 'entra'],
  ['GET', 'yo', 'entra'],

  ['GET', 'hoy', 'tareas', (d) => ({ ...d, tarjetas: d.tarjetas.map(tarjeta) })],
  ['GET', 'hoy/:id', 'tareas', tarjeta],
  ['POST', 'hoy/:id/borrador', 'borrador'],
  ['POST', 'hoy/:id/wa-link', 'whatsapp'],
  ['POST', 'hoy/:id/enviado', 'whatsapp'],
  ['POST', 'hoy/:id/aprender', 'whatsapp'],
  ['POST', 'hoy/:id/estado', 'cierra'],
  ['GET', 'hoy/hecho', 'hechas', ({ hechas }) => ({ hechas: hechas.map((x) => ({ ...x, texto: `${t(`hecho.${x.estado}`)} · ${x.texto}` })) })],
  ['POST', 'hoy/:id/deshacer', 'hechas'],
  ['GET', 'veta-hoy', 'cierra'],
  ['POST', 'tareas/leer', 'recordatorio'],
  ['POST', 'tareas', 'recordatorio'],
  ['GET', 'tareas', 'recordatorio'],
  ['POST', 'tareas/:id/cerrar', 'recordatorio'],
  ['GET', 'leido', 'entra'],

  ['GET', 'clientes', 'clientes', (d) => ({ ...d, clientes: d.clientes.map(fila) })],
  ['GET', 'clientes/:id', 'ficha', (d) => ({ ...d, quien_es: null, toca: tarjeta(d.toca), sin_contestar_cita: cita(d.sin_contestar_cita), ultimo: cita(d.ultimo) })],
  ['POST', 'clientes/:id/llamar', 'llama'],
  ['GET', 'chats/:id', 'chat'],
  ['GET', 'chats/:id/mensajes', 'chat', (d) => ({ ...d, mensajes: d.mensajes.map((m) => ({ ...m, texto: m.texto && sinComillas(m.texto) })) })],
  ['GET', 'decisiones', 'sin_dueno', (d) => ({ ...d, decisiones: d.decisiones.map(decision) })],
  ['GET', 'clientes/:id/historia', 'historia', historia],

  // Lo que ya sabe hacer por dentro. Cuando el servidor abra la puerta, basta con cambiar su estado en la lista.
  // `cierres` son despedidas ya contestadas: están en el chat y no hay nada que vigilar en ellas.
  ['GET', 'vigilo', 'vigilo', ({ cierres, ...d }) => ({ ...d, cosas: d.cosas.map(cosa) })],
  ['POST', 'vigilo/:id/cerrar', 'vigilo', igual, (c) => ({ ...c, motivo: c.motivo || t('vigilo.hecho') })],
  ['POST', 'preguntas', 'pregunta', respuesta],
  // No hay una ruta que mire lo que has dicho: se le dice qué es y, si es una visita, la lee sin guardarla.
  ['POST', 'habla', 'orden', igual, null, async (c, pide) => ({
    intencion: c.como, texto: c.texto,
    // El día lo lee el servidor y no se guarda nada hasta que la persona lo ve.
    recordatorio: c.como === 'recordatorio' ? await pide('POST', 'tareas/leer', { texto: sinRecuerdame(c.texto) }) : null,
    visita: c.como === 'visita' ? { inmueble: null, cliente: c.cliente || null, nombre: null, ...visita(await pide('POST', 'visitas/leer', { dictado: c.texto })) } : null,
  })],
  ['GET', 'visitas', 'visita', (d) => ({ ...d, visitas: d.visitas.map(visita) })],
  // `consentimiento` es el sí grabado del cliente: la app no graba a nadie, así que nunca lo da por dado.
  // El texto trae a veces el código interno de una visita: fuera de la vista, y entonces solo se copia (lo que se deja en Hoy lo llevaría).
  ['GET', 'clientes/:id/informe', 'informe'],
  ['POST', 'clientes/:id/informe', 'informe'],
  ['POST', 'voz', 'voz'],
  ['POST', 'visitas', 'visita', visita, (c) => ({ ocurrida: 'si', consentimiento: false, ...c })],
  ['POST', 'reglas/dictar', 'orden', entendida],
  ['POST', 'reglas/dictadas/:id/corregir', 'orden', entendida],
  ['POST', 'reglas/dictadas/:id/confirmar', 'orden', deRegla],
  ['POST', 'reglas/dictadas/:id/descartar', 'orden'],
  ['GET', 'reglas', 'ordenes'],
  ['GET', 'reglas/:id', 'ordenes', deRegla],
  ['POST', 'reglas/:id/confirmar', 'para', deRegla],
  ['POST', 'reglas/:id/probar', 'prueba', (d) => ({ ...d, casos: aLaVista(d.casos), vara: vara(d.total) })],
  ['POST', 'reglas/:id/activar', 'prueba', deRegla],
  ['POST', 'reglas/:id/excepcion', 'para', deRegla],
  ['POST', 'reglas/:id/parar', 'para', deRegla],
  ['POST', 'reglas/:id/reanudar', 'reanuda', deRegla],
  ['GET', 'reglas/:id/evidencia', 'escalon', (d) => ({ ...d, casos: aLaVista(d.casos) })],
  ['POST', 'reglas/:id/peldano', 'escalon', deRegla],
  // Lo que ha visto desde que está en marcha. Un caso sin nombre ni texto no se pinta, pero se cuenta.
  ['GET', 'reglas/:id/ensayo', 'ordenes', (d) => {
    const casos = aLaVista(d.casos);
    return { ...d, casos, ocultos: d.ocultos + d.casos.length - casos.length };
  }],
  // Trae dos cosas: lo que no supe hacer de lo que me pediste (va con las órdenes) y lo aprendido (su propia capacidad).
  ['GET', 'aprendido', 'orden', (d) => ({ aprendido: d.aprendido.map(aprendido).filter((x) => x.texto), sin_entender: d.sin_entender.filter((x, i, xs) => xs.findIndex((y) => y.frase === x.frase) === i) })],
  // Se olvida la corrección, no el envío.
  ['POST', 'aprendido/:id/olvidar', 'olvida'],
  ['GET', 'ensename', 'ensena', (d) => ({ ...d, preguntas: d.preguntas.filter((p) => tema(p.clase)).map(pregunta).filter((p) => p.casos.length) })],
  ['GET', 'semana', 'avisos_semana', (d) => ({ semanas: [], avisos: d.motivo ? null : d.avisos })],
  // La cartera. En la ficha, cada interesado viene con la frase por la que se le unió, si la hay.
  ['GET', 'pisos', 'pisos', (d) => ({ pisos: d.pisos.map(piso) })],
  ['GET', 'pisos/:id', 'pisos', (d) => ({ ...piso(d), interesa: d.interesa.map((x) => ({ ...x, cita: cita(x.cita) })), visitas: d.visitas.map(conPiso), operacion: conPiso(d.operacion), fotos: (d.fotos || []).map((f) => rutaFoto(d.id, f)) })],
  ['POST', 'pisos', 'pisos', piso],
  ['PATCH', 'pisos/:id', 'pisos', piso],
  ['POST', 'pisos/:id/retirar', 'pisos'],
  ['POST', 'pisos/:id/fotos', 'pisos'],
  ['DELETE', 'pisos/:id/fotos/:foto', 'pisos'],
  ['GET', 'pisos/:id/propuestas', 'pisos', (d) => d.map((x) => ({ ...x, cita: cita(x.cita) }))],
  ['POST', 'pisos/fichero/leer', 'pisos'],
  ['POST', 'pisos/fichero', 'pisos'],
  ['POST', 'pisos/:id/uniones', 'pisos'],
  ['DELETE', 'pisos/:id/uniones/:union', 'pisos'],
  ['GET', 'agenda', 'agenda', (d) => ({ visitas: d.visitas.map(conPiso), sin_contar: d.sin_contar.map(conPiso) })],
  ['POST', 'agenda', 'agenda', conPiso],
  ['PATCH', 'agenda/:id', 'agenda', conPiso],
  ['POST', 'agenda/:id/anular', 'agenda', conPiso],
  ['GET', 'operaciones', 'operaciones', (d) => (d.operaciones ? { operaciones: d.operaciones.map(conPiso) } : d)],
  ['POST', 'operaciones', 'operaciones', conPiso],
  ['POST', 'operaciones/:id/paso', 'operaciones', conPiso],
  ['POST', 'operaciones/:id/cerrar', 'operaciones', conPiso],
  ['GET', 'operaciones/:id/propuesta', 'operaciones'],
  ['GET', 'cartera/:id', 'operaciones', (d) => ({ operacion: conPiso(d.operacion), visita: conPiso(d.visita) })],
  ['POST', 'decisiones/:id/asignar', 'reparte'],
  ['GET', 'equipo', 'equipo'],
  ['PUT', 'cuenta/nombre', 'nombre'],
].map(([metodo, molde, capacidad, lee = igual, envia = null, hace = null]) => ({ metodo, trozos: molde.split('/'), capacidad, lee, envia, hace }));
/** Qué ruta abre cada capacidad: la prueba lo compara con las que hay. */
export const RUTAS = PUERTAS.map((x) => [`${x.metodo} ${x.trozos.join('/')}`, x.capacidad]);
const casa = (trozos, ruta) => trozos.length === ruta.length && trozos.every((x, i) => x[0] === ':' || x === ruta[i]);

/** La puerta de una petición, o `null` si hoy no está abierta. */
export function puerta(metodo, camino) {
  const ruta = camino.split('?')[0].split('/');
  const p = PUERTAS.filter((x) => x.metodo === metodo && casa(x.trozos, ruta)).sort((a, b) => a.trozos.join().includes(':') - b.trozos.join().includes(':'))[0];
  return p && puede(p.capacidad) ? p : null;
}
