// Ocho semanas, dos líneas y un mismo cero: lo que pasó por ti baja y lo que Veta hace sola sube.
import { html, useState } from '../vendor/preact-htm.js';
import { t, fechaCorta } from '../nucleo/texto.js';
import { usaMedida } from './veta.js';

const [ALTO, SUELO, TECHO] = [132, 124, 12];
const JUNTAS = 24; // dos rótulos nunca se pisan

export function Ensancha({ semanas, rotuloTu, rotuloVeta }) {
  const [ref, { ancho }] = usaMedida();
  const [i, pon] = useState(semanas.length - 1);
  const tope = Math.max(1, ...semanas.flatMap((x) => [x.contigo, x.sin_ti]));
  const fin = Math.max(60, ancho - 18 - 8.4 * Math.max(...[rotuloTu, rotuloVeta].map((x) => x.length + 3))); // lo que queda a la derecha es de los rótulos
  const xs = semanas.map((_, k) => 4 + ((fin - 4) * k) / Math.max(1, semanas.length - 1));
  const alto = (v) => SUELO - ((SUELO - TECHO) * v) / tope;
  const linea = (campo) => semanas.map((x, k) => `${k ? 'L' : 'M'}${xs[k].toFixed(1)},${alto(x[campo]).toFixed(1)}`).join('');
  const s = semanas[i];
  const ultima = semanas[semanas.length - 1];
  const [yTu, yVeta] = [alto(ultima.contigo), alto(ultima.sin_ti)];
  const aparta = Math.max(0, JUNTAS - Math.abs(yTu - yVeta)) / 2;
  const rotulo = (y, otra) => Math.min(ALTO - 12, Math.max(12, y + (y > otra ? aparta : -aparta)));
  const busca = (e) => {
    const caja = e.currentTarget.getBoundingClientRect();
    const x = ((e.touches ? e.touches[0].clientX : e.clientX) - caja.left) / fin;
    pon(Math.max(0, Math.min(semanas.length - 1, Math.round(x * (semanas.length - 1)))));
  };
  const tecla = (e) => {
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!paso) return;
    e.preventDefault();
    pon((k) => Math.max(0, Math.min(semanas.length - 1, k + paso)));
  };
  return html`<figure class="ensancha">
    <div class="ens-caja" ref=${ref} tabindex="0" role="slider" aria-label=${t('semana.grafico')} aria-valuemin="1" aria-valuemax=${semanas.length} aria-valuenow=${i + 1}
      aria-valuetext=${`${t('semana.del', { dia: fechaCorta(s.desde) })}: ${s.contigo} ${rotuloTu}, ${s.sin_ti} ${rotuloVeta}`}
      onPointerMove=${busca} onPointerDown=${busca} onTouchMove=${busca} onKeyDown=${tecla} onPointerLeave=${() => pon(semanas.length - 1)}>
      ${ancho > 0 && html`<svg width=${ancho} height=${ALTO} aria-hidden="true">
        <path class="ens-linea-tu" d=${linea('contigo')} /><path class="ens-linea-veta" d=${linea('sin_ti')} />
        <circle class="ens-punto-tu" cx=${xs[i]} cy=${alto(s.contigo)} r="5" /><circle class="ens-punto-veta" cx=${xs[i]} cy=${alto(s.sin_ti)} r="5" /></svg>
        <span class="ens-rotulo" style=${{ left: `${fin + 14}px`, top: `${rotulo(yTu, yVeta)}px` }} aria-hidden="true"><b>${s.contigo}</b> ${rotuloTu}</span>
        <span class="ens-rotulo ens-suyo" style=${{ left: `${fin + 14}px`, top: `${rotulo(yVeta, yTu)}px` }} aria-hidden="true"><b>${s.sin_ti}</b> ${rotuloVeta}</span>`}
    </div>
    <p class="ens-pie">${i < semanas.length - 1 && t('semana.del', { dia: fechaCorta(s.desde) })}</p>
    <table class="solo-lector"><caption>${t('semana.grafico')}</caption><thead><tr><th>${t('semana.semana')}</th><th>${rotuloTu}</th><th>${rotuloVeta}</th></tr></thead>
      <tbody>${semanas.map((x) => html`<tr><td>${fechaCorta(x.desde)}</td><td>${x.contigo}</td><td>${x.sin_ti}</td></tr>`)}</tbody></table>
  </figure>`;
}
