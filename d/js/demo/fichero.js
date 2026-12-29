// El CSV de pisos de la demostración, leído con las mismas reglas que el servidor: o entra entero, o dice qué línea falla.
// Cada fallo lleva su código, como los del servidor: la app lo dice en su idioma. Ninguno repite lo que hay en la celda.
const llano = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const COLUMNAS = {
  direccion: ['direccion', 'adreca', 'address'], tipo: ['tipo', 'tipus', 'type'], ref: ['ref', 'referencia', 'reference'], nombre: ['nombre', 'nom', 'name'], zona: ['zona', 'barrio', 'barri', 'zone'],
  habitaciones: ['habitaciones', 'habitacions', 'hab', 'rooms'], metros: ['metros', 'metres', 'm2', 'superficie'], precio: ['precio', 'preu', 'price'], terraza: ['terraza', 'terrassa', 'terrace'], ascensor: ['ascensor', 'lift', 'elevator'], luz: ['luz', 'llum', 'light'],
};
const ALIAS = Object.fromEntries(Object.entries(COLUMNAS).flatMap(([c, xs]) => xs.map((x) => [x, c])));
const SI = ['si', 'yes', 'true', '1', 'x'];
const NO = ['no', 'false', '0'];

/** Las celdas de una línea, con sus comillas. */
const celdas = (linea, sep) => [...`${sep}${linea}`.matchAll(new RegExp(`${sep}(?:"((?:[^"]|"")*)"|([^${sep}]*))`, 'g'))].map((x) => (x[1]?.replace(/""/g, '"') ?? x[2]).trim());
function lee(columna, v) {
  if (['terraza', 'ascensor', 'luz'].includes(columna)) return SI.includes(llano(v)) ? [true] : NO.includes(llano(v)) ? [false] : [null, 'Tiene que ser sí o no.', 'no_es_si_o_no'];
  if (!['habitaciones', 'metros'].includes(columna)) return [v];
  const n = /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(v) ? Number(v.replace(/\./g, '').replace(',', '.')) : null;
  if (n === null) return [null, 'No es un número claro: miles con punto, decimales con coma.', 'numero_no_claro'];
  if (columna === 'habitaciones') return Number.isInteger(n) && n <= 50 ? [n] : [null, 'Tiene que ser un número entero de 0 a 50.', 'habitaciones_fuera'];
  return n >= 5 && n <= 20000 ? [n] : [null, 'Tiene que estar entre 5 y 20.000.', 'metros_fuera'];
}

export function leeFichero(texto, falla) {
  const no = (motivo, mensaje) => falla('datos_mal', mensaje, motivo);
  if (texto.startsWith('PK')) throw no('es_excel', 'Es un Excel. Guárdalo como CSV.');
  const lineas = texto.replace(/^\uFEFF/, '').split(/\r?\n/).map((x, i) => [i + 1, x]).filter(([, x]) => x.trim());
  if (!lineas.length) throw no('fichero_vacio', 'El fichero está vacío.');
  const [[, primera], ...resto] = lineas;
  const sep = primera.includes(';') ? ';' : ',';
  const cabeceras = celdas(primera, sep);
  const columnas = cabeceras.map((x) => ALIAS[llano(x)]);
  const faltan = ['direccion', 'tipo'].filter((x) => !columnas.includes(x)).map((x) => ({ direccion: '«dirección»', tipo: '«tipo»' })[x]);
  if (faltan.length) throw no('falta_columna', `Falta en la primera línea la columna ${faltan.join(' y ')}.`);
  if (!resto.length) throw no('solo_cabecera', 'El fichero solo tiene la primera línea.');
  const filas = [];
  const errores = [];
  const refs = new Set();
  for (const [linea, crudo] of resto) {
    const f = { linea };
    const antes = errores.length;
    celdas(crudo, sep).forEach((v, i) => {
      if (!columnas[i] || columnas[i] === 'precio' || !v) return; // aquí no hay precios
      const [valor, motivo, codigo] = lee(columnas[i], v);
      if (motivo) errores.push({ linea, columna: columnas[i], motivo, codigo });
      else f[columnas[i]] = valor;
    });
    for (const x of ['direccion', 'tipo']) if (!f[x]) errores.push({ linea, columna: x, motivo: 'Falta este dato.', codigo: 'falta_dato' });
    if (f.ref && refs.has(llano(f.ref))) errores.push({ linea, columna: 'ref', motivo: 'Esta referencia ya está más arriba.', codigo: 'ref_repetida' });
    if (f.ref) refs.add(llano(f.ref));
    if (errores.length === antes) filas.push(f);
  }
  return { filas, errores, ignoradas: [...new Set(cabeceras.filter((x, i) => x && !columnas[i]))].slice(0, 10) };
}
