// La veta: un hilo fino que nace, engorda apenas y se apaga. La misma semilla dibuja siempre el mismo.
// Aquí solo hay geometría: ni colores ni DOM.

const n1 = (x) => Math.round(x * 100) / 100;

/** Un número entre 0 y 1 que solo depende del texto. */
export function semillaDe(texto) {
  let h = 2166136261;
  for (const c of String(texto)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Un hilo horizontal de `largo` px, centrado en y=0: `vuelo` es lo que ondula y `grosor`, su ancho en el centro. */
export function hebra({ semilla = 'veta', largo = 320, grosor = 1.8, vuelo = 3 }) {
  const fase = semillaDe(semilla) * Math.PI * 2;
  const n = Math.max(12, Math.round(largo / 14));
  const arriba = [];
  const abajo = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const y = vuelo * Math.sin(Math.PI * u) * Math.sin(u * Math.PI * 2.4 + fase);
    const g = (grosor / 2) * Math.sin(Math.PI * u) ** 0.7;
    arriba.push(`${n1(u * largo)},${n1(y - g)}`);
    abajo.push(`${n1(u * largo)},${n1(y + g)}`);
  }
  return `M${arriba.join('L')}L${abajo.reverse().join('L')}Z`;
}
