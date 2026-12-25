// La veta que escucha: tres hebras finas. Casi quietas cuando espera, se abren con la voz, corren cuando piensa.
import { html, useEffect, useRef } from '../vendor/preact-htm.js';
import { quieto } from '../nucleo/estado.js';

// [color, grosor, opacidad, cuánto se abre, ondas a lo ancho, velocidad]
const HEBRAS = [['--accion', 1.5, 0.45, 0.72, 7.6, -1.5], ['--oro', 1.25, 0.5, 0.86, 10.4, 2.1], ['--oro', 2.25, 1, 1, 6.2, 1.8]];

export function Onda({ modo = 'espera' }) {
  const lienzo = useRef(null);
  const meta = useRef(modo);
  meta.current = modo;
  useEffect(() => {
    const c = lienzo.current;
    const g = c.getContext('2d');
    let [ancho, alto, dpr] = [0, 0, 1];
    let tintas = [];
    const mide = () => {
      dpr = Math.min(3, window.devicePixelRatio || 1);
      ancho = c.clientWidth;
      alto = c.clientHeight;
      c.width = Math.round(ancho * dpr);
      c.height = Math.round(alto * dpr);
      const estilo = getComputedStyle(c);
      tintas = HEBRAS.map(([color]) => estilo.getPropertyValue(color).trim());
    };
    let fuerza = 0.3;
    const pinta = (ms) => {
      const s = ms / 1000;
      const quiere = { espera: 0.3, oye: 0.5 + 0.5 * Math.abs(Math.sin(s * 2.3) * Math.sin(s * 5.1 + 1)), piensa: 0.36 }[meta.current] ?? 0.3;
      fuerza += (quiere - fuerza) * 0.09;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, ancho, alto);
      g.lineJoin = 'round';
      HEBRAS.forEach(([, grosor, opaca, abre, ondas, prisa], k) => {
        const paso = meta.current === 'piensa' ? prisa * 2.4 : prisa;
        g.beginPath();
        for (let x = 0; x <= ancho; x += 3) {
          const u = x / ancho;
          const caja = Math.sin(Math.PI * u) ** 2; // las puntas siempre quedan en calma
          const y = alto / 2 + Math.sin(u * ondas + s * paso + k * 1.7) * Math.cos(u * 3.1 - s * 0.6) * caja * fuerza * abre * alto * 0.46;
          if (x) g.lineTo(x, y); else g.moveTo(x, y);
        }
        const tinta = g.createLinearGradient(0, 0, ancho, 0);
        tinta.addColorStop(0, `${tintas[k]}00`);
        tinta.addColorStop(0.18, tintas[k]);
        tinta.addColorStop(0.82, tintas[k]);
        tinta.addColorStop(1, `${tintas[k]}00`);
        g.globalAlpha = opaca;
        g.strokeStyle = tinta;
        g.lineWidth = grosor;
        g.stroke();
      });
      g.globalAlpha = 1;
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
