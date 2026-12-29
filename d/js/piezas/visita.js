// Una visita apuntada: se cambia, se anula o se va a verla, desde donde se toque.
import { html, useState } from '../vendor/preact-htm.js';
import { t, claveEn, porQue, dia, hora } from '../nucleo/texto.js';
import { usaDatos, pide, anade, quita, refresca } from '../nucleo/datos.js';
import { abreHoja, cierraHoja, avisa, ve } from '../nucleo/estado.js';
import { Icono } from '../nucleo/iconos.js';
import { Avatar, Boton } from './comunes.js';
import { Foto } from './pisos.js';
import { Cuando, falta, cuandoDe } from './elige.js';

/** Como la pide el servidor: el día y la hora que se leen en el reloj, los dos o ninguno. */
export const enElReloj = ({ n, hora, sin }) => ({ dia: sin || n == null ? null : claveEn(n), hora: sin || n == null ? null : hora });
const ruta = (v) => `agenda/${encodeURIComponent(v.id)}`;
/** Si otra mano la ha cambiado, se dice y se trae cómo ha quedado. Lo de un campo ya llega dicho en su idioma. */
export const noHaPodido = (e) => {
  if (e.codigo === 'conflicto' || e.codigo === 'no_existe') refresca();
  avisa(e.campos?.[0]?.mensaje || porQue(e), { tono: 'mal', segundos: 5 });
};
const diceCuando = (v) => (v.fecha ? `${dia(v.fecha)}, ${hora(v.fecha)}` : t('visitas.sin_dia'));

function Cuerpo({ v }) {
  const antes = cuandoDe(v.fecha);
  const [cambia, ponCambia] = useState(!v.fecha);
  const [valor, pon] = useState({ ...antes, sin: false });
  const [manda, ponManda] = useState(false);
  const agenda = usaDatos('agenda').datos?.visitas;
  const igual = v.fecha ? !valor.sin && valor.n === antes.n && valor.hora === antes.hora : valor.sin;
  const guarda = async () => {
    if (falta(valor)) return;
    if (igual) return cierraHoja();
    ponManda(true);
    try {
      await anade({
        texto: t('visita.cambiada'), manda: () => pide('PATCH', ruta(v), { version: v.version, ...enElReloj(valor) }),
        deshace: (x) => pide('PATCH', ruta(v), { version: x.version, ...enElReloj({ ...antes, sin: !v.fecha }) }),
      });
      cierraHoja();
    } catch (e) { cierraHoja(); noHaPodido(e); }
  };
  const anula = () => { cierraHoja(); quita({ id: v.id, texto: t('visita.anulada'), manda: () => pide('POST', `${ruta(v)}/anular`, { version: v.version }) }); };
  const va = (donde, id) => { cierraHoja(); ve(donde, id); };
  return html`<div class="visita-hoja">
    <button type="button" class="visita-de" onClick=${() => va('piso', v.piso.id)}><${Foto} de=${v.piso.foto} pronto /><span><strong>${v.piso.nombre}</strong><em>${diceCuando(v)}</em></span><${Icono} de="sigue" tam="18" /></button>
    <button type="button" class="visita-de" onClick=${() => va('cliente', v.cliente)}><${Avatar} nombre=${v.nombre} tam="56" /><span><strong>${v.nombre || t('sin_nombre')}</strong>${v.con && html`<em>${v.con}</em>`}</span><${Icono} de="sigue" tam="18" /></button>
    ${cambia ? html`<${Cuando} valor=${valor} alPoner=${pon} visitas=${agenda} /><${Boton} tipo=${falta(valor) ? 'linea' : 'principal'} ancho disabled=${manda} onClick=${guarda}>${t(falta(valor) || 'visita.guardar')}<//>`
      : html`<${Boton} tipo="principal" icono="calendario" ancho onClick=${() => ponCambia(true)}>${t('visita.cambiar')}<//>`}
    <button type="button" class="enlace alta-aparte" onClick=${anula}>${t('visita.anular')}</button></div>`;
}
export const abreVisita = (v) => abreHoja({ titulo: t('visita.una'), clase: 'hoja-visita', cuerpo: html`<${Cuerpo} key=${v.id} v=${v} />` });
