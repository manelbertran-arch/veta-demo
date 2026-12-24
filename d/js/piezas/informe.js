// El resumen para quien vende: sale de las visitas a su piso que alguien contó. No se envía solo: se deja en Hoy o se copia.
import { html, useState } from '../vendor/preact-htm.js';
import { t, tn, porQue } from '../nucleo/texto.js';
import { usaDatos, pide, refresca } from '../nucleo/datos.js';
import { ve, avisa, abreHoja, cierraHoja } from '../nucleo/estado.js';
import { Boton, Grupo, copiaTexto } from './comunes.js';

/** `sinDia`: de alguna visita nadie dijo qué día fue, y el resumen pone el día en que se contó. */
function Borrador({ id, informe, sinDia }) {
  const [ocupada, pon] = useState(false);
  const copia = async () => avisa(t((await copiaTexto(informe.borrador)) ? 'piedra.copiado' : 'piedra.no_copia'));
  const deja = async () => {
    pon(true);
    try {
      await pide('POST', `clientes/${encodeURIComponent(id)}/informe`);
      refresca('hoy', 'clientes');
      cierraHoja();
      avisa(t('informe.listo'));
      ve('hoy');
    } catch (e) { pon(false); avisa(porQue(e), { tono: 'mal' }); }
  };
  return html`<div class="informe"><p class="informe-texto">${informe.borrador}</p>
    ${sinDia && html`<p class="nota-pie izquierda">${t('informe.sin_dia')}</p>`}
    ${informe.entero && html`<${Boton} tipo="tinta" ancho disabled=${ocupada} onClick=${deja}>${t('informe.deja')}<//>`}
    <${Boton} tipo=${informe.entero ? 'linea' : 'tinta'} icono="copia" ancho onClick=${copia}>${t('piedra.copiar')}<//></div>`;
}

export function Informe({ id, visitas }) {
  const informe = usaDatos(`clientes/${encodeURIComponent(id)}/informe`).datos;
  if (!informe?.borrador || !informe.visitas.length) return null;
  const abre = () => abreHoja({ titulo: t('informe.titulo'), nota: t('informe.nota'), cuerpo: html`<${Borrador} id=${id} informe=${informe} sinDia=${visitas.some((v) => v.contada)} />` });
  return html`<${Grupo} titulo=${t('informe.titulo')} nota=${tn('informe.visitas', informe.visitas.length)}><${Boton} ancho onClick=${abre}>${t('informe.ver')}<//><//>`;
}
