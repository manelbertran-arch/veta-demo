// La veta se ensancha: ocho semanas, la misma escala para los dos. El grosor es la cantidad.
// Los bordes son exactos en cada semana; entre semanas solo llevan un mordisco de un píxel, que es textura.
import { html, useState, useMemo } from '../vendor/preact-htm.js';
import { azar } from '../nucleo/trazo.js';
import { t, fechaCorta } from '../nucleo/texto.js';
import { Oro, usaMedida } from './veta.js';

const n1 = (x) => Math.round(x * 10) / 10;
function banda(valores, xs, eje, escala, semilla) {
  const r = azar(semilla);
  const lado = (s) => {
    const ps = [];
    valores.forEach((v, i) => {
      const y = eje + (s * v * escala) / 2;
      ps.push([xs[i], y]);
      if (i === valores.length - 1) return;
      const y2 = eje + (s * valores[i + 1] * escala) / 2;
      for (const k of [0.3, 0.62]) ps.push([xs[i] + (xs[i + 1] - xs[i]) * (k + r() * 0.12), y + (y2 - y) * k + (r() - 0.5) * 2]);
    });
    return ps;
  };
  const a = lado(-1);
  const b = lado(1);
  const d = (ps) => ps.map((p) => p.map(n1).join(',')).join('L');
  return { area: `M${d(a)}L${d([...b].reverse())}Z`, canto: `M${d(a)}L${d([...xs].reverse().map((x) => [x, eje]))}Z`, luz: `M${d(a)}` };
}

export function Ensancha({ semanas, rotuloTu, rotuloVeta }) {
  const [ref, { ancho }] = usaMedida();
  const [i, pon] = useState(semanas.length - 1);
  const id = useMemo(() => `ens${Math.random().toString(36).slice(2, 7)}`, []);
  const contigo = semanas.map((s) => s.contigo);
  const sinTi = semanas.map((s) => s.sin_ti);
  const tope = Math.max(...contigo, ...sinTi, 1);
  const escala = 62 / tope;
  const [izq, der] = [2, 2];
  const xs = semanas.map((_, k) => izq + ((ancho - izq - der) * k) / Math.max(1, semanas.length - 1));
  const [ejeTu, ejeVeta, alto] = [38, 116, 152];
  const tu = ancho > 0 && banda(contigo, xs, ejeTu, escala, 'tu');
  const v = ancho > 0 && banda(sinTi, xs, ejeVeta, escala, 'veta');
  const s = semanas[i];
  const busca = (e) => {
    const caja = e.currentTarget.getBoundingClientRect();
    const x = ((e.touches ? e.touches[0].clientX : e.clientX) - caja.left) / caja.width;
    pon(Math.max(0, Math.min(semanas.length - 1, Math.round(x * (semanas.length - 1)))));
  };
  const tecla = (e) => {
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!paso) return;
    e.preventDefault();
    pon((k) => Math.max(0, Math.min(semanas.length - 1, k + paso)));
  };
  return html`<figure class="ensancha">
    <figcaption><span class="ens-tu"><b>${s.contigo}</b> ${rotuloTu}</span><span class="ens-veta"><b>${s.sin_ti}</b> ${rotuloVeta}</span></figcaption>
    <div class="ens-caja" ref=${ref} tabindex="0" role="slider" aria-label=${t('semana.grafico')} aria-valuemin="1" aria-valuemax=${semanas.length} aria-valuenow=${i + 1}
      aria-valuetext=${`${t('semana.del', { dia: fechaCorta(s.desde) })}: ${s.contigo} ${rotuloTu}, ${s.sin_ti} ${rotuloVeta}`}
      onPointerMove=${busca} onPointerDown=${busca} onTouchMove=${busca} onKeyDown=${tecla} onPointerLeave=${() => pon(semanas.length - 1)}>
      ${v && html`<svg width=${ancho} height=${alto} aria-hidden="true"><defs><${Oro} id=${id} x2=${ancho} y2="24" /></defs>
        <line class="ens-guia" x1=${xs[i]} x2=${xs[i]} y1="0" y2=${alto} />
        <path class="ens-roca" d=${tu.area} /><path class="ens-roca-luz" d=${tu.luz} />
        <path d=${v.area} fill=${`url(#${id})`} /><path class="veta-canto" d=${v.canto} /><path class="veta-luz" d=${v.luz} />
        ${[[ejeTu, contigo], [ejeVeta, sinTi]].map(([eje, val]) => html`<line class="ens-marca" x1=${xs[i]} x2=${xs[i]} y1=${eje - (val[i] * escala) / 2 - 3} y2=${eje + (val[i] * escala) / 2 + 3} />`)}</svg>`}
    </div>
    <p class="ens-pie"><span>${fechaCorta(semanas[0].desde)}</span><strong>${i === semanas.length - 1 ? t('semana.ultima') : t('semana.del', { dia: fechaCorta(s.desde) })}</strong></p>
    <table class="solo-lector"><caption>${t('semana.grafico')}</caption><thead><tr><th>${t('semana.semana')}</th><th>${rotuloTu}</th><th>${rotuloVeta}</th></tr></thead>
      <tbody>${semanas.map((x) => html`<tr><td>${fechaCorta(x.desde)}</td><td>${x.contigo}</td><td>${x.sin_ti}</td></tr>`)}</tbody></table>
  </figure>`;
}
