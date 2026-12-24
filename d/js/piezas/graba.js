// Lo que se dice de viva voz, con el servidor de verdad: se graba, se pasa a texto y se enseña. No se usa hasta que la persona lo manda.
import { useRef, useEffect } from '../vendor/preact-htm.js';
import { t, porQue } from '../nucleo/texto.js';
import { pide } from '../nucleo/datos.js';
import { toque } from '../nucleo/estado.js';

const TOPE = 120000; // dos minutos: más largo no cabe en una orden
const FORMATOS = ['audio/webm', 'audio/mp4', 'audio/ogg'];

/** `alLeer({texto, audio})`: `audio` dice que la frase vino de una grabación; vale un rato y viaja con la orden. */
export function usaGrabadora({ alOir, alEscribir, alLeer, alFallar }) {
  const viva = useRef(true);
  const cinta = useRef(null);
  const pidiendo = useRef(false); // tocar dos veces mientras se pide permiso no graba dos
  const reloj = useRef(0);
  const suelta = () => { clearTimeout(reloj.current); cinta.current?.stream.getTracks().forEach((x) => x.stop()); cinta.current = null; };
  const para = () => { if (cinta.current?.state === 'recording') cinta.current.stop(); };

  const lee = async (trozos, tipo) => {
    alEscribir();
    const cuerpo = new FormData();
    cuerpo.append('audio', new Blob(trozos, { type: tipo }), 'voz');
    try {
      const x = await pide('POST', 'voz', cuerpo);
      if (viva.current) alLeer(x);
    } catch (e) { if (viva.current) alFallar(porQue(e)); }
  };
  const empieza = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return alFallar(t('habla.sin_voz'));
    if (pidiendo.current || cinta.current) return;
    pidiendo.current = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!viva.current) return stream.getTracks().forEach((x) => x.stop());
      const trozos = [];
      const r = new MediaRecorder(stream, { mimeType: FORMATOS.find((x) => MediaRecorder.isTypeSupported(x)), audioBitsPerSecond: 32000 });
      r.ondataavailable = (e) => e.data.size && trozos.push(e.data);
      r.onstop = () => { suelta(); if (viva.current) lee(trozos, r.mimeType.split(';')[0]); };
      cinta.current = r;
      r.start();
      reloj.current = setTimeout(para, TOPE);
      toque();
      alOir();
    } catch (e) {
      stream?.getTracks().forEach((x) => x.stop());
      if (viva.current) alFallar(t(e.name === 'NotAllowedError' ? 'habla.sin_permiso' : 'habla.sin_voz'));
    } finally { pidiendo.current = false; }
  };
  // Si se cierra a medias, se apaga el micrófono y la grabación se tira.
  useEffect(() => { viva.current = true; return () => { viva.current = false; para(); suelta(); }; }, []);
  return { empieza, para };
}
