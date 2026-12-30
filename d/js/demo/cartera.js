// La cartera de la demostración: los pisos, las visitas y por dónde va cada operación.
// Todo cuadra con las conversaciones de mundo.js: si alguien dice «dissabte a les 11», aquí está el sábado a las 11.
// Es estado como lo demás: se copia antes de cada gesto y se puede deshacer. Las rutas van al final.
import { el, proximo } from './tiempo.js';
import { leeFichero } from './fichero.js';

export function creaCartera({ L, clientes, cita }) {
  const jueves = proximo(4);
  const sabado = proximo(6);
  // `de` e `interesa` son [cliente, el mensaje en que lo dice].
  const piso = (id, nombre, zona, fotos, rasgos, { de = null, interesa = [], ...extra }) => ({
    id, nombre, zona, fotos, rasgos, estado: null, ref: null, tipo: 'piso', direccion: null, retirado: false, ...extra,
    uniones: [...(de ? [['vende', de]] : []), ...interesa.map((x) => ['pregunta', x])].map(([papel, [cliente, i]]) => ({ union: `u-${id}-${cliente}`, cliente, papel, cita: i ? cita(cliente, i) : null })),
  });
  const pisos = [
    piso('sants', L('Piso de Sants', 'Pis de Sants', 'Sants flat'), 'Sants', ['sants', 'sants_cocina', 'sants_ventana'], { hab: 2, metros: 64, ascensor: true }, { direccion: 'Carrer de Sants 118', interesa: [['sergi', 1], ['laia', 4]] }),
    piso('olla', 'Torrent de l’Olla', 'Gràcia', ['gracia', 'gracia_mueble'], { hab: 3, metros: 82, luz: true }, { direccion: 'Torrent de l’Olla 40', de: ['pere', 3], interesa: [['jordi', 3]] }),
    piso('santgervasi', L('Ático de Sant Gervasi', 'Àtic de Sant Gervasi', 'Sant Gervasi penthouse'), 'Sant Gervasi', ['santgervasi'], { hab: 3, metros: 96, terraza: true, ascensor: true }, { tipo: 'ático', direccion: 'Carrer de Santaló 72', interesa: [['elena', 4]], estado: L('Faltan las fotos', 'Falten les fotos', 'Photos pending') }),
    piso('santcugat', L('Casa de Sant Cugat', 'Casa de Sant Cugat', 'Sant Cugat house'), 'Sant Cugat', ['santcugat'], { hab: 4, metros: 180, terraza: true }, { tipo: 'casa', direccion: 'Avinguda de Can Ficció 9', interesa: [['oriol', 3]], estado: L('Falta la firma', 'Falta la signatura', 'Signing pending') }),
    piso('poblenou', 'Poblenou', 'Poblenou', ['poblenou'], { hab: 2, metros: 88, terraza: true }, { direccion: 'Rambla del Poblenou 61', interesa: [['emma', 3], ['nuria', 1]] }),
    piso('verdi', L('Calle Verdi', 'Carrer Verdi', 'Verdi street'), 'Gràcia', ['gracia_balcon'], {}, { direccion: 'Carrer Verdi 212', de: ['marta', 5], estado: L('Por valorar', 'Per valorar', 'To be valued') }),
    piso('local', L('Local de Carme', 'Local de la Carme', 'Carme’s shop'), 'Gràcia', ['local'], {}, { tipo: 'local', direccion: 'Travessera de Gràcia 303', de: ['carme', 1], estado: L('Nota simple recibida', 'Nota simple rebuda', 'Registry note in') }),
    piso('albert', L('Piso de Albert', 'Pis de l’Albert', 'Albert’s flat'), null, [], {}, { direccion: 'Carrer de la Ficció 14', de: ['albert', 2], estado: L('Falta la cédula', 'Falta la cèdula', 'Permit missing') }),
  ];
  const visita = (id, cliente, piso_, fecha, con) => ({ id, cliente, piso: piso_, fecha, con, version: 1 });
  const agenda = [
    visita('ag1', 'sergi', 'sants', el(0, '17:30'), L('Primera visita', 'Primera visita', 'First viewing')),
    visita('ag2', 'laia', 'sants', el(jueves, '18:00'), L('Vuelve con su madre', 'Torna amb la seva mare', 'Back with her mother')),
    visita('ag3', 'jordi', 'olla', el(sabado, '11:00'), L('Vuelve con Clara', 'Torna amb la Clara', 'Back with Clara')),
    visita('ag4', 'emma', 'poblenou', null, L('Quiere volver la semana que viene', 'Vol tornar la setmana que ve', 'Wants to come back next week')),
  ].sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9'));

  // El camino es el mismo para quien vende y para quien compra: 1 empieza · 2 visitas · 3 oferta · 4 arras · 5 firma.
  const PISOS = { marta: 'verdi', elena: 'santgervasi', pere: 'olla', jordi: 'olla', laia: 'sants', sergi: 'sants', carme: 'local', emma: 'poblenou', oriol: 'santcugat', albert: 'albert' };
  const operacion = (cliente, tipo, paso, sigue) => ({ id: `op-${cliente}`, cliente, tipo, paso, piso: PISOS[cliente], sigue, version: 1, pasos: [] });
  const operaciones = [
    operacion('oriol', 'compra', 5, L('Falta la hora del notario', 'Falta l’hora del notari', 'Notary time pending')),
    operacion('sergi', 'compra', 2, L('Lo ve hoy a las 17:30', 'El veu avui a les 17:30', 'Viewing today at 17:30')),
    operacion('laia', 'compra', 2, L('Espera al banco', 'Espera el banc', 'Waiting for the bank')),
    operacion('jordi', 'compra', 2, L('Vuelve el sábado', 'Torna dissabte', 'Back on Saturday')),
    operacion('pere', 'venta', 2, L('Lo han visto dos familias', 'L’han vist dues famílies', 'Two families have seen it')),
    operacion('elena', 'compra', 2, L('Espera las fotos', 'Espera les fotos', 'Waiting for photos')),
    operacion('emma', 'compra', 2, L('Falta poner día', 'Falta posar dia', 'Needs a day')),
    operacion('carme', 'venta', 1, L('Nota simple recibida', 'Nota simple rebuda', 'Registry note in')),
    operacion('marta', 'venta', 1, L('Falta valorarlo', 'Falta valorar-lo', 'Needs a valuation')),
    operacion('albert', 'venta', 1, L('Falta la cédula', 'Falta la cèdula', 'Permit missing')),
  ];
  // Lo que ve dirección: cuántas van por cada paso y qué pisos no pueden salir. Sin nombres de quien las lleva.
  const oficina = {
    camino: [11, 24, 6, 5, 3],
    parados: [
      { id: 'par1', nombre: L('Passeig de Sant Joan', 'Passeig de Sant Joan', 'Passeig de Sant Joan'), foto: 'poblenou', falta: L('Falta la cédula', 'Falta la cèdula', 'Permit missing') },
      { id: 'par2', nombre: L('Calle Escorial', 'Carrer Escorial', 'Escorial street'), foto: 'gracia_balcon', falta: L('Falta la cédula', 'Falta la cèdula', 'Permit missing') },
      { id: 'par3', nombre: L('Casa de Vallvidrera', 'Casa de Vallvidrera', 'Vallvidrera house'), foto: 'santcugat', falta: L('Falta el certificado', 'Falta el certificat', 'Certificate missing') },
    ],
  };

  return { pisos, agenda, operaciones, oficina, n: 0 };
}

// ── Lo que se sirve ────────────────────────────────────────────────────────────────────────
const llano = (x) => (x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
/** El nombre de la calle, sin lo que llevan todas: con eso se sabe si alguien habla de ese piso. */
const COMUN = /^(calle|carrer|avenida|avinguda|av|plaza|placa|paseo|passeig|rambla|ronda|travessera|street|de|del|dels|la|les|los|las|el|els|l|d|en|i|y|\d+.*)$/;
const calle = (x) => llano(x).split(/[^a-z0-9]+/).filter((p) => p && !COMUN.test(p)).join(' ');
const MAX_FOTOS = 12;
const RASGOS = ['hab', 'metros', 'terraza', 'ascensor', 'luz'];

/** `m()` es el mundo de ahora mismo; `suyos(s)`, los clientes que ve quien mira. */
export function rutasCartera({ m, suyos, falla }) {
  const c = () => m().cartera;
  const noEsta = () => falla('no_existe', 'No existe o no es tuyo.');
  const elPiso = (id) => { const p = c().pisos.find((x) => x.id === id && !x.retirado); if (!p) throw noEsta(); return p; };
  const una = (xs, id) => { const x = xs.find((y) => y.id === id); if (!x) throw noEsta(); return x; };
  const nuevo = (letra) => `${letra}${(c().n += 1)}`;
  const persona = (id) => ({ cliente: id, nombre: m().clientes[id].nombre });
  const corto = (id) => { const { nombre, zona, fotos, tipo } = c().pisos.find((p) => p.id === id); return { id, nombre, tipo, zona, foto: fotos[0] ?? null }; };
  const conPiso = ({ pasos: _, ...x }) => ({ ...x, nombre: m().clientes[x.cliente].nombre, piso: corto(x.piso) });
  const porFecha = (a, b) => (a.fecha || '9').localeCompare(b.fecha || '9');
  const suyas = (id) => c().agenda.filter((v) => v.piso === id);
  const unido = (p, papel, conCita) => p.uniones.filter((u) => u.papel === papel).map((u) => ({ ...persona(u.cliente), ...(conCita && { union: u.union, cita: u.cita }) }));
  const ficha = (p, conCita) => {
    const v = suyas(p.id).sort(porFecha)[0];
    return {
      ...corto(p.id), direccion: p.direccion, rasgos: p.rasgos, estado: p.estado ?? (p.fotos.length ? null : 'sin_fotos'),
      visita: v?.fecha ?? null, sin_dia: !!v && !v.fecha, de: unido(p, 'vende', conCita)[0] ?? null, interesa: unido(p, 'pregunta', conCita),
    };
  };
  const pon = (p, x) => {
    for (const k of ['direccion', 'tipo']) if (k in x && !x[k]?.trim()) throw falla('datos_mal', 'Falta este dato.');
    if ('direccion' in x) { if (!p.nombre || p.nombre === p.direccion) p.nombre = x.direccion.trim(); p.direccion = x.direccion.trim(); }
    for (const k of ['tipo', 'nombre', 'zona', 'ref']) if (x[k] != null) p[k] = x[k];
    for (const k of RASGOS) if (k in x) p.rasgos[k] = x[k];
  };
  const crea = (x) => {
    const p = { id: nuevo('n'), nombre: null, zona: null, fotos: [], rasgos: {}, estado: null, ref: null, tipo: null, direccion: null, retirado: false, uniones: [] };
    pon(p, x);
    c().pisos.unshift(p);
    return p;
  };
  const cuando = ({ dia, hora }) => {
    if (!dia !== !hora) throw falla('datos_mal', 'Falta la hora de ese día.', dia ? 'falta_la_hora' : 'falta_el_dia');
    return dia ? el(Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${el(0, '12:00').slice(0, 10)}T12:00:00Z`)) / 864e5), hora) : null;
  };
  const alDia = (x, version, motivo) => { if (x.version !== version) throw falla('conflicto', '', motivo); };
  const mensajesDe = (id) => m().mensajes[id].filter((x) => x.de === 'contacto');
  const citaDe = (chat, x) => ({ texto: x.texto, fecha: x.fecha, mensaje: x.id, chat, de: x.de });
  const plan = ({ fichero }) => {
    const { filas, errores, ignoradas } = leeFichero(fichero, falla);
    const ya = (f) => f.ref && c().pisos.find((p) => p.ref === f.ref);
    for (const f of filas) if (ya(f)?.retirado) errores.push({ linea: f.linea, columna: 'ref', motivo: 'Ese piso está retirado.', codigo: 'piso_retirado' });
    const nuevos = filas.filter((f) => !ya(f));
    const calles = new Set(c().pisos.filter((p) => !p.retirado).map((p) => llano(p.direccion || p.nombre)));
    const nada = errores.length > 0;
    return { nuevos, cambios: filas.filter(ya).map((f) => [ya(f), f]), errores, avisos: {
      sin_referencia: nada ? 0 : nuevos.filter((f) => !f.ref).length, direccion_repetida: nada ? 0 : nuevos.filter((f) => calles.has(llano(f.direccion))).length, columnas_ignoradas: ignoradas } };
  };
  const datos = ({ habitaciones: hab, linea: _, ...f }) => ({ ...f, ...(hab !== undefined && { hab }) });

  const RUTAS = [
    // Lo que tiene visita, primero: es lo que se va a enseñar antes.
    ['GET', 'pisos', () => ({ pisos: c().pisos.filter((p) => !p.retirado).map((p) => ficha(p)).sort((a, b) => (a.visita || '9').localeCompare(b.visita || '9')) })],
    ['GET', 'pisos/:id', ({ id }) => {
      const p = elPiso(id);
      return { ...ficha(p, true), uniones_sin_frase: 0, fotos: p.fotos, visitas: suyas(id).sort(porFecha).map(conPiso), operacion: c().operaciones.filter((o) => o.piso === id).map(conPiso).sort((a, b) => b.paso - a.paso)[0] ?? null };
    }],
    ['POST', 'pisos', (_, x) => ficha(crea(x))],
    ['PATCH', 'pisos/:id', ({ id }, x) => { const p = elPiso(id); pon(p, x); return ficha(p); }],
    ['POST', 'pisos/:id/retirar', ({ id }) => {
      const p = elPiso(id);
      if (c().operaciones.some((o) => o.piso === id)) throw falla('conflicto', 'Este piso tiene una operación abierta: ciérrala antes de retirarlo.', 'operacion_abierta');
      p.retirado = true;
      return ficha(p);
    }],
    ['POST', 'pisos/:id/fotos', ({ id }, { foto }) => {
      const p = elPiso(id);
      if (p.fotos.length >= MAX_FOTOS) throw falla('conflicto', '', 'demasiadas_fotos');
      p.fotos.push(foto);
      return { id: foto };
    }],
    ['DELETE', 'pisos/:id/fotos/:foto', ({ id, foto }) => { const p = elPiso(id); p.fotos = p.fotos.filter((f) => f !== foto); return { estado: 'borrada' }; }],
    ['POST', 'pisos/fichero/leer', (_, x) => { const { nuevos, cambios, errores, avisos } = plan(x); return { nuevos: nuevos.length, actualizados: cambios.length, errores, ...avisos }; }],
    ['POST', 'pisos/fichero', (_, x) => {
      const { nuevos, cambios, errores, avisos } = plan(x);
      if (errores.length) return { nuevos: 0, actualizados: 0, errores, ...avisos };
      [...nuevos].reverse().forEach((f) => crea(datos(f)));
      cambios.forEach(([p, f]) => pon(p, datos(f)));
      return { nuevos: nuevos.length, actualizados: cambios.length, errores, ...avisos };
    }],

    // Quién ha nombrado su calle. Se propone; unir lo hace siempre una persona, y con la frase.
    ['GET', 'pisos/:id/propuestas', ({ id }, _, s) => {
      const p = elPiso(id);
      const busco = calle(p.direccion);
      if (!busco) return [];
      return suyos(s).filter((x) => !p.uniones.some((u) => u.cliente === x.id)).map((x) => [x, mensajesDe(x.id).reverse().find((y) => ` ${calle(y.texto)} `.includes(` ${busco} `))])
        .filter(([, y]) => y).map(([x, y]) => ({ ...persona(x.id), cita: citaDe(x.id, y) }));
    }],
    ['POST', 'pisos/:id/uniones', ({ id }, x) => {
      const p = elPiso(id);
      const y = m().mensajes[x.cliente]?.find((z) => z.id === x.mensaje && z.de === 'contacto');
      if (!y) throw noEsta();
      if (p.uniones.some((u) => u.cliente === x.cliente && u.papel === x.papel)) throw falla('conflicto', '', 'ya_unidos');
      const u = { union: nuevo('u'), cliente: x.cliente, papel: x.papel, cita: citaDe(x.cliente, y) };
      p.uniones.push(u);
      return { ...u, ...persona(x.cliente) };
    }],
    ['DELETE', 'pisos/:id/uniones/:union', ({ id, union }) => {
      const p = elPiso(id);
      const u = p.uniones.find((x) => x.union === union);
      if (!u) throw noEsta();
      if (c().operaciones.some((o) => o.piso === id && o.cliente === u.cliente)) throw falla('conflicto', '', 'operacion_abierta');
      p.uniones = p.uniones.filter((x) => x !== u);
      return { estado: 'separada' };
    }],

    ['GET', 'agenda', () => ({ visitas: [...c().agenda].sort(porFecha).map(conPiso), sin_contar: [] })],
    ['POST', 'agenda', (_, x) => {
      elPiso(x.piso);
      const v = { id: nuevo('v'), cliente: x.cliente, piso: x.piso, fecha: cuando(x), con: x.con || null, version: 1 };
      c().agenda.push(v);
      return conPiso(v);
    }],
    ['PATCH', 'agenda/:id', ({ id }, x) => {
      const v = una(c().agenda, id);
      alDia(v, x.version, 'cita_cambiada');
      if ('dia' in x || 'hora' in x) v.fecha = cuando(x);
      v.version += 1;
      return conPiso(v);
    }],
    ['POST', 'agenda/:id/anular', ({ id }, x) => {
      const v = una(c().agenda, id);
      alDia(v, x.version, 'cita_cambiada');
      c().agenda = c().agenda.filter((y) => y !== v);
      return conPiso(v);
    }],

    ['GET', 'operaciones', (_, __, s) => (s.sesion?.yo.papel === 'direccion' ? c().oficina : { operaciones: c().operaciones.map(conPiso) })],
    ['POST', 'operaciones', (_, x) => {
      const p = elPiso(x.piso);
      if (!p.uniones.some((u) => u.cliente === x.cliente && u.papel === (x.tipo === 'venta' ? 'vende' : 'pregunta'))) throw falla('conflicto', '', 'sin_union');
      if (c().operaciones.some((o) => o.piso === x.piso && o.cliente === x.cliente && o.tipo === x.tipo)) throw falla('conflicto', '', 'ya_abierta');
      const o = { id: nuevo('o'), cliente: x.cliente, piso: x.piso, tipo: x.tipo, paso: 1, sigue: null, version: 1, pasos: [] };
      c().operaciones.unshift(o);
      return conPiso(o);
    }],
    // El paso solo se mueve aquí, y cada movimiento queda escrito con el día que dice ella.
    ['POST', 'operaciones/:id/paso', ({ id }, { de, a, dia, sigue = null, version }) => {
      const o = una(c().operaciones, id);
      if (o.paso !== de) throw falla('conflicto', '', 'paso_cambiado');
      alDia(o, version, 'operacion_cambiada');
      Object.assign(o, { paso: a, sigue, version: version + 1 });
      o.pasos.push({ de, a, dia });
      if (o.tipo === 'venta') c().pisos.find((p) => p.id === o.piso).estado = sigue;
      return conPiso(o);
    }],
    // Cerrada, deja de salir; la persona y el piso se quedan.
    ['POST', 'operaciones/:id/cerrar', ({ id }, { cierre, version }) => {
      const o = una(c().operaciones, id);
      alDia(o, version, 'operacion_cambiada');
      if (cierre === 'firmada' && o.paso < 5) throw falla('conflicto', '', 'aun_no_en_firma');
      c().operaciones = c().operaciones.filter((x) => x !== o);
      if (o.tipo === 'venta') c().pisos.find((p) => p.id === o.piso).estado = null;
      return conPiso({ ...o, version: version + 1 });
    }],
    ['GET', 'operaciones/:id/propuesta', ({ id }) => {
      const o = una(c().operaciones, id), v = o.paso === 1 && m().visitas.find((x) => x.cliente === o.cliente);
      return v ? { a: 2, porque: 'visita_hecha', fecha: v.fecha ?? v.cuando } : null;
    }],
    ['GET', 'cartera/:id', ({ id }) => ({ operacion: c().operaciones.filter((o) => o.cliente === id).map(conPiso)[0] ?? null, visita: c().agenda.filter((v) => v.cliente === id).sort(porFecha).map(conPiso)[0] ?? null })],
  ];
  return { RUTAS };
}
/** El piso del que se habla con ese cliente: el de su operación, el de su visita o el que vende. */
export function pisoDe({ pisos, operaciones, agenda }, cliente) {
  const suyo = (xs) => xs.find((x) => x.cliente === cliente)?.piso;
  const p = pisos.find((x) => x.id === (suyo(operaciones) || suyo(agenda)) && !x.retirado) || pisos.find((x) => !x.retirado && x.uniones.some((u) => u.cliente === cliente && u.papel === 'vende'));
  return p ? { id: p.id, nombre: typeof p.nombre === 'string' ? p.nombre : p.zona, foto: p.fotos[0] ?? null } : null;
}
