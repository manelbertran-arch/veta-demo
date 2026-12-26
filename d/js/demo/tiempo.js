// Fechas de la demostración: siempre relativas a hoy, en hora de Madrid, para que nunca caduque.
const ZONA = 'Europe/Madrid';
const partes = (d) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(d).map((p) => [p.type, Number(p.value)]),
  );

/** El instante de «hoy + n días a las HH:MM» de Madrid, en ISO. */
export function el(n, hhmm = '10:00') {
  const hoy = partes(new Date());
  const [h, m] = hhmm.split(':').map(Number);
  const pared = Date.UTC(hoy.year, hoy.month - 1, hoy.day + n, h, m);
  const visto = partes(new Date(pared));
  const desfase = Date.UTC(visto.year, visto.month - 1, visto.day, visto.hour, visto.minute) - pared;
  return new Date(pared - desfase).toISOString();
}
const semanaDe = (n) => new Date(el(n, '12:00')).getUTCDay();
const FIESTAS = ['01-01', '01-06', '05-01', '06-24', '08-15', '09-11', '10-12', '11-01', '12-06', '12-08', '12-24', '12-25', '12-26', '12-31'];
const esFiesta = (n) => FIESTAS.includes(el(n, '12:00').slice(5, 10));

/** Los días que faltan hasta el k-ésimo día laborable a partir de mañana. */
export function laborable(k) {
  let n = 0;
  for (let vistos = 0; vistos < k; ) {
    n += 1;
    if (semanaDe(n) % 6 !== 0 && !esFiesta(n)) vistos += 1;
  }
  return n;
}
/** El próximo domingo, contando desde el día `desde`. */
export function domingo(desde = 0) {
  let n = desde + 1;
  while (semanaDe(n) !== 0) n += 1;
  return n;
}
/** Los días que faltan hasta el próximo jueves (4), sábado (6)…, contando desde mañana. */
export function proximo(semana) {
  let n = 1;
  while (semanaDe(n) !== semana) n += 1;
  return n;
}
/** La última semana entera, de lunes a lunes: [desde, hasta]. */
export function semanaCerrada() {
  const lunes = -((semanaDe(0) + 6) % 7);
  return [el(lunes - 7, '00:00'), el(lunes, '00:00')];
}
/** Cómo se llama ese día en el idioma en que escribe la persona. */
export const nombreDia = (n, lengua) =>
  new Intl.DateTimeFormat({ es: 'es-ES', ca: 'ca-ES', en: 'en-GB' }[lengua], { timeZone: ZONA, weekday: 'long' }).format(new Date(el(n, '12:00')));
