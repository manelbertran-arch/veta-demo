// La veta que escucha: la misma veta, viva. Quieta cuando espera, se abre cuando hablas, late cuando piensa.
import { html, useEffect, useRef } from '../vendor/preact-htm.js';
import { azar } from '../nucleo/trazo.js';
import { quieto } from '../nucleo/estado.js';

const PASO = 9;
export function Onda({ modo = 'espera' }) {
  const lienzo = useRef(null);
  const meta = useRef(modo);
  meta.current = modo;
  useEffect(() => {
    const c = lienzo.current;
    const g = c.getContext('2d');
    const r = azar('onda');
    const grano = Array.from({ length: 260 }, () => r()); // las facetas no se mueven: es piedra, no agua
    let [ancho, alto, dpr] = [0, 0, 1];
    let oro = null;
    const mide = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      ancho = c.clientWidth;
      alto = c.clientHeight;
      c.width = Math.round(ancho * dpr);
      c.height = Math.round(alto * dpr);
      oro = g.createLinearGradient(0, 0, ancho, 0);
      ['#8A6128', '#D9AE62', '#FFF0C9', '#C08D3E', '#F2D59B', '#B07C31', '#E7C584'].forEach((k, i) => oro.addColorStop([0, 0.16, 0.34, 0.5, 0.7, 0.86, 1][i], k));
    };
    let fuerza = 0.08;
    const pinta = (ms) => {
      const s = ms / 1000;
      const quiere = { espera: 0.07, oye: 0.55 + 0.4 * Math.abs(Math.sin(s * 2.3) * Math.sin(s * 5.1 + 1)), piensa: 0.16 }[meta.current] ?? 0.07;
      fuerza += (quiere - fuerza) * 0.09;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, ancho, alto);
      const medio = alto / 2;
      const n = Math.ceil(ancho / PASO) + 2;
      const arriba = [];
      const abajo = [];
      for (let i = -1; i < n; i++) {
        const x = i * PASO + grano[(i + 260) % 260] * 5;
        const u = x / ancho;
        const centro = medio + Math.sin(u * 5.2 + s * 0.5) * 7 + Math.sin(u * 11 - s * 0.35) * 3 + (grano[(i * 3 + 261) % 260] - 0.5) * 5;
        const caja = Math.sin(Math.PI * Math.min(1, Math.max(0, u))) ** 1.3;
        const pulso = meta.current === 'piensa' ? Math.exp(-(((u - ((s * 0.75) % 1.4) + 0.2) * 7) ** 2)) * 0.8 : 0;
        const voz = Math.abs(Math.sin(u * 17 + s * 6.1) * 0.6 + Math.sin(u * 31 - s * 4.3) * 0.4);
        const medioGrueso = 1.5 + grano[(i * 7 + 263) % 260] * 1.6 + caja * (fuerza * (0.25 + voz) + pulso) * alto * 0.4;
        arriba.push([x, centro - medioGrueso * (0.85 + grano[(i + 299) % 260] * 0.3)]);
        abajo.push([x, centro + medioGrueso * (0.85 + grano[(i + 333) % 260] * 0.3)]);
      }
      const traza = (ps) => ps.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.beginPath();
      traza(arriba);
      [...abajo].reverse().forEach(([x, y]) => g.lineTo(x, y));
      g.closePath();
      g.shadowColor = 'rgba(226,169,74,.55)';
      g.shadowBlur = 18 + fuerza * 26;
      g.fillStyle = oro;
      g.fill();
      g.shadowBlur = 0;
      g.beginPath();
      traza(arriba);
      g.strokeStyle = 'rgba(255,247,224,.8)';
      g.lineWidth = 0.8;
      g.stroke();
    };
    mide();
    const ojo = new ResizeObserver(() => { mide(); if (quieto()) pinta(0); });
    ojo.observe(c);
    let raf = 0;
    const bucle = (ms) => { pinta(ms); raf = requestAnimationFrame(bucle); };
    if (quieto()) pinta(0);
    else raf = requestAnimationFrame(bucle);
    return () => { cancelAnimationFrame(raf); ojo.disconnect(); };
  }, []);
  return html`<canvas class="onda" ref=${lienzo} aria-hidden="true" />`;
}
