// La cartera de la demostración: los pisos, las visitas y por dónde va cada operación.
// Todo cuadra con las conversaciones de mundo.js: si alguien dice «dissabte a les 11», aquí está el sábado a las 11.
import { el, proximo } from './tiempo.js';

export function creaCartera({ L, clientes, cita }) {
  const jueves = proximo(4);
  const sabado = proximo(6);
  const piso = (id, nombre, zona, foto, rasgos, extra) => ({ id, nombre, zona, foto, rasgos, de: null, interesa: [], estado: null, ...extra });
  const pisos = [
    piso('sants', L('Piso de Sants', 'Pis de Sants', 'Sants flat'), 'Sants', 'sants', { hab: 2, metros: 64, ascensor: true }, { interesa: [['sergi', 1], ['laia', 4]] }),
    piso('olla', 'Torrent de l’Olla', 'Gràcia', 'gracia', { hab: 3, metros: 82, luz: true }, { de: 'pere', interesa: [['jordi', 3]] }),
    piso('santgervasi', L('Ático de Sant Gervasi', 'Àtic de Sant Gervasi', 'Sant Gervasi penthouse'), 'Sant Gervasi', 'santgervasi', { hab: 3, metros: 96, terraza: true, ascensor: true }, { interesa: [['elena', 4]], estado: L('Faltan las fotos', 'Falten les fotos', 'Photos pending') }),
    piso('santcugat', L('Casa de Sant Cugat', 'Casa de Sant Cugat', 'Sant Cugat house'), 'Sant Cugat', 'santcugat', { hab: 4, metros: 180, terraza: true }, { interesa: [['oriol', 3]], estado: L('Falta la firma', 'Falta la signatura', 'Signing pending') }),
    piso('poblenou', 'Poblenou', 'Poblenou', 'poblenou', { hab: 2, metros: 88, terraza: true }, { interesa: [['emma', 3]], estado: L('Falta el día', 'Falta el dia', 'Day pending') }),
    piso('verdi', L('Calle Verdi', 'Carrer Verdi', 'Verdi street'), 'Gràcia', 'gracia_balcon', {}, { de: 'marta', estado: L('Por valorar', 'Per valorar', 'To be valued') }),
    piso('local', L('Local de Carme', 'Local de la Carme', 'Carme’s shop'), 'Gràcia', 'local', {}, { de: 'carme', estado: L('Nota simple recibida', 'Nota simple rebuda', 'Registry note in') }),
    piso('albert', L('Piso de Albert', 'Pis de l’Albert', 'Albert’s flat'), null, null, {}, { de: 'albert', estado: L('Falta la cédula', 'Falta la cèdula', 'Permit missing') }),
  ];
  const por = Object.fromEntries(pisos.map((p) => [p.id, p]));
  for (const [cliente, id] of Object.entries({ marta: 'verdi', elena: 'santgervasi', pere: 'olla', jordi: 'olla', laia: 'sants', sergi: 'sants', carme: 'local', emma: 'poblenou', oriol: 'santcugat', albert: 'albert' }))
    clientes[cliente].piso = { id, nombre: typeof por[id].nombre === 'string' ? por[id].nombre : por[id].zona, foto: por[id].foto };

  const visita = (id, cliente, piso_, fecha, con) => ({ id, cliente, nombre: clientes[cliente].nombre, piso: piso_, fecha, con });
  const agenda = [
    visita('ag1', 'sergi', 'sants', el(0, '17:30'), L('Primera visita', 'Primera visita', 'First viewing')),
    visita('ag2', 'laia', 'sants', el(jueves, '18:00'), L('Vuelve con su madre', 'Torna amb la seva mare', 'Back with her mother')),
    visita('ag3', 'jordi', 'olla', el(sabado, '11:00'), L('Vuelve con Clara', 'Torna amb la Clara', 'Back with Clara')),
    visita('ag4', 'emma', 'poblenou', null, L('Quiere volver la semana que viene', 'Vol tornar la setmana que ve', 'Wants to come back next week')),
  ].sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9'));

  // El camino es el mismo para quien vende y para quien compra: 1 empieza · 2 visitas · 3 oferta · 4 arras · 5 firma.
  const operacion = (cliente, tipo, paso, sigue) => ({ id: `op-${cliente}`, cliente, nombre: clientes[cliente].nombre, tipo, paso, piso: clientes[cliente].piso.id, sigue });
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

  // ── Lo que se sirve ──────────────────────────────────────────────────────────────────────
  const corto = (id) => { const p = por[id]; return { id, nombre: p.nombre, zona: p.zona, foto: p.foto }; };
  const proxima = (id) => agenda.find((v) => v.piso === id && v.fecha) || null;
  const conPiso = (x) => ({ ...x, piso: corto(x.piso) });
  const ficha = (p) => ({
    ...corto(p.id), rasgos: p.rasgos, estado: p.estado, visita: proxima(p.id)?.fecha ?? null,
    de: p.de && { cliente: p.de, nombre: clientes[p.de].nombre },
    interesa: p.interesa.map(([c]) => ({ cliente: c, nombre: clientes[c].nombre })),
  });
  const RUTAS = [
    // Lo que tiene visita, primero: es lo que se va a enseñar antes.
    ['GET', 'pisos', () => ({ pisos: pisos.map(ficha).sort((a, b) => (a.visita || '9').localeCompare(b.visita || '9')) })],
    ['GET', 'pisos/:id', ({ id }) => por[id] && {
      ...ficha(por[id]),
      interesa: por[id].interesa.map(([c, i]) => ({ cliente: c, nombre: clientes[c].nombre, cita: cita(c, i) })),
      visitas: agenda.filter((v) => v.piso === id).map(conPiso),
      operacion: operaciones.filter((o) => o.piso === id).map(conPiso).sort((a, b) => b.paso - a.paso)[0] ?? null,
    }],
    ['GET', 'cartera/:id', ({ id }) => ({ operacion: operaciones.filter((o) => o.cliente === id).map(conPiso)[0] ?? null, visita: agenda.filter((v) => v.cliente === id).map(conPiso)[0] ?? null })],
    ['GET', 'agenda', () => ({ visitas: agenda.map(conPiso) })],
    ['GET', 'operaciones', (_, __, s) => (s.sesion?.yo.papel === 'direccion' ? oficina : { operaciones: operaciones.map(conPiso) })],
  ];
  return { RUTAS };
}
