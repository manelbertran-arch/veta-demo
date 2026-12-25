// Ocho semanas, dos líneas y un mismo cero: lo que pasó por ti baja y lo que Veta hace sola sube.
import { html, useState } from '../vendor/preact-htm.js';
import { t, fechaCorta } from '../nucleo/texto.js';
import { usaMedida } from './veta.js';

const [ALTO, SUELO, TECHO] = [140, 132, 10];

export function Ensancha({ semanas, rotuloTu, rotuloVeta }) {
  const [ref, { ancho }] = usaMedida();
  const [i, pon] = useState(semanas.length - 1);
  const tope = Math.max(1, ...semanas.flatMap((x) => [x.contigo, x.sin_ti]));
  const xs = semanas.map((_, k) => 6 + ((ancho - 12) * k) / Math.max(1, semanas.length - 1));
  const alto = (v) => SUELO - ((SUELO - TECHO) * v) / tope;
  const linea = (campo) => semanas.map((x, k) => `${k ? 'L' : 'M'}${xs[k].toFixed(1)},${alto(x[campo]).toFixed(1)}`).join('');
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
      ${ancho > 0 && html`<svg width=${ancho} height=${ALTO} aria-hidden="true">
        ${[TECHO, (SUELO + TECHO) / 2, SUELO].map((y) => html`<line class="ens-regla" x1="0" x2=${ancho} y1=${y} y2=${y} />`)}
        <line class="ens-guia" x1=${xs[i]} x2=${xs[i]} y1=${TECHO} y2=${SUELO} />
        <path class="ens-bajo" d=${`${linea('sin_ti')}L${xs[xs.length - 1]},${SUELO}L${xs[0]},${SUELO}Z`} />
        <path class="ens-linea-tu" d=${linea('contigo')} /><path class="ens-linea-veta" d=${linea('sin_ti')} />
        <circle class="ens-punto-tu" cx=${xs[i]} cy=${alto(s.contigo)} r="5" /><circle class="ens-punto-veta" cx=${xs[i]} cy=${alto(s.sin_ti)} r="5" /></svg>`}
    </div>
    <p class="ens-pie"><span>${fechaCorta(semanas[0].desde)}</span><strong>${i === semanas.length - 1 ? t('semana.ultima') : t('semana.del', { dia: fechaCorta(s.desde) })}</strong></p>
    <table class="solo-lector"><caption>${t('semana.grafico')}</caption><thead><tr><th>${t('semana.semana')}</th><th>${rotuloTu}</th><th>${rotuloVeta}</th></tr></thead>
      <tbody>${semanas.map((x) => html`<tr><td>${fechaCorta(x.desde)}</td><td>${x.contigo}</td><td>${x.sin_ti}</td></tr>`)}</tbody></table>
  </figure>`;
}
