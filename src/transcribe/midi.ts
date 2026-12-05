import type { DetectedNote } from './pitch';

/**
 * Archivo MIDI estándar (formato 0, una pista) con las notas detectadas, para abrirlas en MuseScore, un DAW o cualquier
 * programa de partituras. Las notas quedan donde sonaron: no se redondean a ninguna figura; el tempo (de la grilla o 120)
 * sólo fija cuántos pulsos por segundo hay para que la partitura que muestre el programa tenga sentido.
 */
export interface OpcionesMidi {
  /** Tempo en negras por minuto. */
  bpm: number;
  /** Segundo del audio que pasa a ser el comienzo del archivo. */
  t0: number;
  /** Semitonos que se suman a todas las notas (+2 = escrito para trompeta en Si♭). */
  transponer?: number;
  /** Nombre de la pista. */
  nombre?: string;
  /** Tiempos por compás (4 si falta). */
  compas?: number;
}

const PPQ = 480;

const vlq = (n: number): number[] => {
  const out = [n & 0x7f];
  for (n >>= 7; n > 0; n >>= 7) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
const ascii = (s: string) => Array.from(new TextEncoder().encode(s));

export function aMidi(notas: DetectedNote[], o: OpcionesMidi): Uint8Array<ArrayBuffer> {
  const bpm = Math.max(20, Math.min(400, o.bpm || 120));
  const tick = (s: number) => Math.max(0, Math.round(((s - o.t0) * bpm * PPQ) / 60));
  const trans = o.transponer ?? 0;
  type Ev = { t: number; orden: number; bytes: number[] };
  const eventos: Ev[] = [];
  for (const n of notas) {
    const m = Math.round(n.midi + trans);
    if (m < 0 || m > 127) continue;
    const a = tick(n.start);
    const b = Math.max(a + 1, tick(n.end));
    const vel = Math.max(30, Math.min(127, Math.round(40 + 87 * Math.max(0, Math.min(1, n.strength)))));
    eventos.push({ t: a, orden: 1, bytes: [0x90, m, vel] }, { t: b, orden: 0, bytes: [0x80, m, 0] });
  }
  // a igual instante, primero se apaga lo que termina y después se enciende lo nuevo
  eventos.sort((x, y) => x.t - y.t || x.orden - y.orden);

  const pista: number[] = [];
  const nombre = ascii((o.nombre ?? 'HarmonyJazz').slice(0, 120));
  pista.push(0, 0xff, 0x03, ...vlq(nombre.length), ...nombre);
  const us = Math.round(60_000_000 / bpm);
  pista.push(0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255);
  const nn = Math.max(1, Math.min(16, o.compas ?? 4));
  pista.push(0, 0xff, 0x58, 4, nn, 2, 24, 8);
  pista.push(0, 0xc0, 56); // programa: trompeta
  let prev = 0;
  for (const e of eventos) {
    pista.push(...vlq(e.t - prev), ...e.bytes);
    prev = e.t;
  }
  pista.push(0, 0xff, 0x2f, 0);
  return new Uint8Array([...ascii('MThd'), ...u32(6), ...u16(0), ...u16(1), ...u16(PPQ), ...ascii('MTrk'), ...u32(pista.length), ...pista]);
}
