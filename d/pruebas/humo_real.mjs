import { atiende, CENSO } from '../js/demo/real/servidor.js';
const s = (papel, idioma='es') => ({ idioma, sesion: { yo: { papel } } });
const A = s('agente'), D = s('direccion', 'ca');
const g = (r, e=A) => atiende('GET', r, null, e), p = (r, c, e=A) => atiende('POST', r, c, e);
console.log(g('hoy').tarjetas.map(x=>x.nombre+' | '+x.motivo).join('\n'));
console.log('clientes A', g('clientes').clientes.map(x=>`${x.nombre}${x.estado?'*':''}${x.sin_contestar?'!':''}`).join(', '));
console.log('clientes D', g('clientes', D).clientes.map(x=>`${x.nombre}${x.estado?'*':''}`).join(', '));
for (const r of ['cliente','x']) try { g('clientes/toni') } catch(e) { console.log('ajena', e.codigo) }
console.log('reglas A', g('reglas').reglas.map(x=>x.regla).join(), 'D', g('reglas', D).reglas.map(x=>x.regla).join());
console.log(g('reglas/hipoteca', D).puede, g('reglas/hipoteca').puede, g('reglas/dossier').puede);
let o = p('reglas/dictar', { texto: 'Cuando alguien se mude, déjame escrito un mensaje.', clase: 'mudanza_traslado' });
let r = p(`reglas/dictadas/${o.orden}/confirmar`); console.log(o, r.estado, r.puede);
let t = p(`reglas/${r.regla}/probar`); console.log(t.total, t.casos.map(x=>x.nombre));
console.log(p(`reglas/${r.regla}/activar`, { denominador_previsto: 10, disparos_esperados: 4, aciertos_minimos: 3, falsos_positivos_max: 1 }).estado);
let e = p(`reglas/${r.regla}/excepcion`, { mensaje: 'ramon3' }); console.log(e.regla, e.estado, e.excepto, e.aviso);
console.log(p(`reglas/${e.regla}/confirmar`).estado, p(`reglas/${e.regla}/probar`).total);
for (const f of ['A los que pidan valoración, mándales el dossier al día siguiente','Que nadie escriba a un cliente después de las ocho','Si alguien no me contesta en una semana, recuérdamelo','No les mandes el dossier a los que pidan valoración','Cuando prometa algo y no llegue en dos días, déjame escrito un mensaje.','Si el que he promès no arriba en dos dies, prepara’m un seguiment','If something I promised hasn’t arrived in two days, remind me','Quan algú demani una valoració, prepara-li el dossier','Hola'])
  try { const x = p('reglas/dictar', { texto: f }); console.log('ok', x.prohibe, x.hace, '|', f) } catch (x) { console.log('NO', x.motivo, '|', f) }
for (const f of ['¿Quién ha preguntado por una terraza?','¿Qué le prometí a Elena?','¿Quién habla de la hipoteca?','¿Quién busca en Sants?']) { const x = p('preguntas', { texto: f }); console.log(f, '→', x.titular, x.respuestas.map(y=>y.nombre).join(', ')) }
console.log(JSON.stringify(p('visitas/leer', { dictado: 'Vengo de ver el piso de Verdi con Jordi. Le ha gustado la luz, pero le frena el baño. Le mando el plano el jueves' })));
console.log(JSON.stringify(g('decisiones', D).decisiones.map(x=>[x.nombre,x.linea])), p('decisiones/toni/asignar', { a: 'marc' }, D), g('decisiones', D).abiertas);
console.log('evidencia', JSON.stringify(['hipoteca', 'venta'].map((x) => { const e = g(`reglas/${x}/evidencia`, D); return [x, e.casos.length, e.ocultos, e.puede, e.motivo]; })), p('reglas/venta/peldano', { paso: 3 }, D).paso);
console.log(JSON.stringify(g('vigilo').cosas.map(x=>[x.clase,x.nombre,x.dias,x.vencida])), CENSO.length);
console.log('informe', g('clientes/marta/informe').visitas.length, JSON.stringify(g('clientes/pere/informe').borrador), p('clientes/pere/informe').tarjeta, p('clientes/pere/informe').tarjeta, g('hoy').tarjetas.filter((x) => x.id === 'informepere').length);
try { p('clientes/carmen/informe', null, D); console.log('MAL: deja un informe de quien no lleva nadie'); } catch (x) { console.log('informe sin nadie:', x.motivo); }
