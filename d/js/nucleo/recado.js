// «Recuérdame llamar a Pere el jueves»: lo que se guarda es «Llamar a Pere el jueves». El día no se lee aquí: lo dice el servidor.
const PIDE = /^\s*(recu[eé]rdame|recuerdame|recuerda|recorda['’]?m|recorda|remind me|apunta(me)?)(?![\p{L}])[\s,:;.–-]*((que|de|to|that)\s+)?/iu;
export function sinRecuerdame(frase) {
  const x = frase.replace(PIDE, '').replace(/[.\s]+$/, '').trim();
  return x ? x.charAt(0).toUpperCase() + x.slice(1) : frase.trim();
}
