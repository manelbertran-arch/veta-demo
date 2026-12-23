// La veta: un trazo quebrado con grosor variable. La misma semilla dibuja siempre la misma veta.
// Aquí solo hay geometría: ni colores ni DOM. Lo prueba `pruebas/trazo.test.mjs`.

/** Generador determinista (mulberry32) a partir de un texto o de un número. */
export function azar(semilla) {
  let h = 2166136261;
  for (const c of String(semilla)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n1 = (x) => Math.round(x * 10) / 10;
const pt = (p) => `${n1(p[0])},${n1(p[1])}`;
const cerrado = (ps) => (ps.length ? `M${ps.map(pt).join('L')}Z` : '');
const abierto = (ps) => (ps.length ? `M${ps.map(pt).join('L')}` : '');

/** Los puntos del eje: avanza en `largo` y se quiebra a los lados hasta `vuelo`. */
function eje(r, largo, { paso, vuelo, desde = 0, hasta = 0 }) {
  const ps = [[0, desde]];
  let x = 0;
  let y = 0;
  let lado = r() < 0.5 ? -1 : 1;
  while (x < largo) {
    const escalon = r() < 0.3; // un salto corto y empinado: una grieta no tiene ritmo
    x += paso * (escalon ? 0.16 + r() * 0.2 : 0.5 + r() * 1.15);
    if (x >= largo - paso * 0.3) break;
    if (escalon) y += lado * vuelo * (0.45 + r() * 0.5);
    else y = y * 0.45 + lado * vuelo * (0.1 + r() * 0.65);
    if (r() < 0.72 || Math.abs(y) > vuelo) lado = -Math.sign(y || lado);
    y = Math.max(-vuelo, Math.min(vuelo, y));
    ps.push([x, desde + (hasta - desde) * (x / largo) + y]);
  }
  ps.push([largo, hasta]);
  return ps;
}

/** Un borde con mordiscos: entre dos quiebros, la piedra no rompe en línea recta. */
function muerde(r, ps, fuerza) {
  const fuera = [];
  ps.forEach((p, i) => {
    fuera.push(p);
    const q = ps[i + 1];
    if (!q) return;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const trozos = Math.min(4, Math.floor(l / 9));
    for (let k = 1; k <= trozos; k++) {
      const t = (k - 0.25 + r() * 0.5) / (trozos + 1);
      const d = (r() - 0.5) * fuerza;
      fuera.push([
        p[0] + (q[0] - p[0]) * t - ((q[1] - p[1]) / l) * d,
        p[1] + (q[1] - p[1]) * t + ((q[0] - p[0]) / l) * d,
      ]);
    }
  });
  return fuera;
}

/** Da cuerpo a un eje: ancho propio en cada quiebro, bordes mordidos y puntas afiladas. */
function cuerpo(r, ps, grosor, { punta = 0.25, cola = 0.25 } = {}) {
  const arriba = [];
  const abajo = [];
  const fin = ps.length - 1;
  ps.forEach((p, i) => {
    const a = ps[Math.max(0, i - 1)];
    const b = ps[Math.min(fin, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l;
    const ny = (b[0] - a[0]) / l;
    const extremo = i === 0 ? punta : i === fin ? cola : 1;
    const g = grosor * extremo * (0.3 + r() * 1.15);
    const reparto = 0.3 + r() * 0.4;
    arriba.push([p[0] - nx * g * reparto, p[1] - ny * g * reparto]);
    abajo.push([p[0] + nx * g * (1 - reparto), p[1] + ny * g * (1 - reparto)]);
  });
  const mordisco = grosor * 0.42;
  const s = muerde(r, arriba, mordisco);
  const i = muerde(r, abajo, mordisco);
  return { arriba: s, abajo: i, contorno: [...s, ...[...i].reverse()], canto: [...s, ...[...ps].reverse()] };
}

/** Una veta horizontal de `largo` px, centrada en y=0. */
export function veta({
  semilla = 'veta',
  largo = 320,
  grosor = 5,
  vuelo = 14,
  paso = 34,
  desde = 0,
  hasta = 0,
  ramas = 0.45,
  punta,
  cola,
} = {}) {
  const r = azar(semilla);
  const ps = eje(r, largo, { paso, vuelo, desde, hasta });
  const c = cuerpo(r, ps, grosor, { punta, cola });
  const hilos = [];
  const motas = [];
  for (let i = 1; i < ps.length - 1; i++) {
    if (r() > ramas) continue;
    const [x, y] = ps[i];
    const sube = ps[i][1] < (ps[i - 1][1] + ps[i + 1][1]) / 2 ? -1 : 1; // sale por el vértice, como una grieta
    const ang = (0.35 + r() * 0.75) * sube;
    const l = vuelo * (0.7 + r() * r() * 2.6);
    const rama = eje(r, l, { paso: l / 3, vuelo: l * 0.16 }).map(([u, v]) => [
      x + u * Math.cos(ang) - v * Math.sin(ang),
      y + u * Math.sin(ang) + v * Math.cos(ang),
    ]);
    hilos.push(cerrado(cuerpo(r, rama, Math.min(grosor * 0.4, 3.2), { punta: 1, cola: 0.05 }).contorno));
    if (r() < 0.55) {
      const [mx, my] = rama[rama.length - 1];
      const m = 0.5 + r() * grosor * 0.16;
      const dx = (r() - 0.3) * 9;
      motas.push(cerrado([[mx + dx, my - m], [mx + dx + m * 1.4, my + m * 0.3], [mx + dx - m * 0.5, my + m]]));
    }
  }
  return {
    eje: ps,
    linea: abierto(ps),
    cuerpo: cerrado(c.contorno),
    canto: cerrado(c.canto), // la mitad de arriba: la que recibe la luz
    luz: abierto(c.arriba),
    hilos: hilos.join(''),
    motas: motas.join(''),
  };
}

/** La misma veta puesta de pie: `alto` px hacia abajo, centrada en x=0. */
export function vetaDePie(op = {}) {
  const v = veta({ ...op, largo: op.alto ?? op.largo });
  const gira = (d) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${b},${a}`);
  return {
    eje: v.eje.map(([a, b]) => [b, a]),
    linea: gira(v.linea),
    cuerpo: gira(v.cuerpo),
    canto: gira(v.canto),
    luz: gira(v.luz),
    hilos: gira(v.hilos),
    motas: gira(v.motas),
  };
}
