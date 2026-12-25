/**
 * Las pistas separadas en un archivo chico, para mandarlas a otro equipo: cada una va en Opus (unas diez veces menos que en 16 bits).
 * Si se sacó al solista, «Otros» viaja ya sin él y se vuelve a sumar al abrir: restarlo después de comprimir dejaría un fantasma del solo.
 *
 * Archivo: «HJP1», largo del encabezado (u32), encabezado JSON y los paquetes de cada pista, cada uno con su largo adelante (u16).
 */
import { EXTRA_IDS, type ExtraId, idsDe, PISTA_IDS, type PistaId, type Separado } from './mezcla';
import { remuestreo } from './remuestreo';

const OPUS = 48000;
const MARCA = 'HJP1';
/** Muestras que Opus agrega al principio cuando el navegador no lo dice. */
const DEMORA = 312;

interface PistaCompacta {
  id: string;
  canales: 1 | 2;
  demora: number;
  paquetes: number;
  bytes: number;
}
interface Encabezado {
  sampleRate: number;
  total: number;
  desde: number;
  largo: number;
  info?: Separado['info'];
  instrumento?: string;
  pistas: PistaCompacta[];
}
export type Avance = (fraccion: number) => void;

export const puedeComprimir = () => typeof AudioEncoder !== 'undefined' && typeof AudioDecoder !== 'undefined' && typeof AudioData !== 'undefined';
const SIN_CODEC = 'Este navegador no puede comprimir ni abrir las pistas. Probá con Chrome actualizado.';
const respiro = () => new Promise((r) => setTimeout(r, 0));

async function codificar(canales: Int16Array[], sampleRate: number, avance: Avance, corte?: AbortSignal): Promise<{ demora: number; paquetes: Uint8Array[] }> {
  const paquetes: Uint8Array[] = [];
  let demora = DEMORA;
  const estado: { falla: Error | null } = { falla: null };
  const enc = new AudioEncoder({
    output: (c, m) => {
      const d = m?.decoderConfig?.description;
      if (d) {
        const b = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d as ArrayBuffer);
        if (b.length >= 12) demora = b[10] + b[11] * 256;
      }
      const x = new Uint8Array(c.byteLength);
      c.copyTo(x);
      paquetes.push(x);
    },
    error: (e) => (estado.falla = e),
  });
  try {
    enc.configure({ codec: 'opus', sampleRate: OPUS, numberOfChannels: canales.length, bitrate: canales.length === 2 ? 128000 : 96000 });
    const rs = remuestreo(sampleRate, OPUS);
    // un poco de silencio al final, para que lo que retiene el códec salga entero
    const n = rs.largo(canales[0].length) + 1920;
    for (let i = 0; i < n; i += OPUS) {
      if (corte?.aborted) throw new DOMException('Cancelado', 'AbortError');
      if (estado.falla) throw estado.falla;
      const m = Math.min(OPUS, n - i);
      const data = new Float32Array(m * canales.length);
      canales.forEach((x, c) => rs.tramo(x, i, data.subarray(c * m, (c + 1) * m), 1 / 32768));
      const a = new AudioData({ format: 'f32-planar', sampleRate: OPUS, numberOfFrames: m, numberOfChannels: canales.length, timestamp: Math.round((i / OPUS) * 1e6), data });
      enc.encode(a);
      a.close();
      avance(i / n);
      do await respiro(); while (enc.encodeQueueSize > 8 && !estado.falla);
    }
    await enc.flush();
    if (estado.falla) throw estado.falla;
  } finally {
    if (enc.state !== 'closed') enc.close();
  }
  return { demora, paquetes };
}

export async function empaquetar(s: Separado, avance: Avance = () => undefined, corte?: AbortSignal): Promise<Blob> {
  if (!puedeComprimir()) throw new Error(SIN_CODEC);
  const ids = idsDe(s.pistas);
  const lista: { id: string; canales: () => Int16Array[] }[] = ids.map((id) => ({
    id,
    canales: () => {
      const p = s.pistas[id]!;
      const sol = id === 'other' ? s.solista?.datos : undefined;
      if (!sol) return [p.left, p.right];
      const sin = (x: Int16Array) => x.map((v, i) => Math.max(-32768, Math.min(32767, v - sol[i])));
      return [sin(p.left), sin(p.right)];
    },
  }));
  if (s.solista) lista.push({ id: 'solista', canales: () => [s.solista!.datos] });
  const cuerpo: BlobPart[] = [];
  const pistas: PistaCompacta[] = [];
  for (const [i, x] of lista.entries()) {
    const canales = x.canales();
    const r = await codificar(canales, s.sampleRate, (f) => avance((i + f) / lista.length), corte);
    const bytes = r.paquetes.reduce((n, p) => n + p.length + 2, 0);
    const b = new Uint8Array(bytes);
    let o = 0;
    for (const p of r.paquetes) {
      b[o] = p.length & 255;
      b[o + 1] = p.length >> 8;
      b.set(p, o + 2);
      o += p.length + 2;
    }
    cuerpo.push(b);
    pistas.push({ id: x.id, canales: canales.length as 1 | 2, demora: r.demora, paquetes: r.paquetes.length, bytes });
  }
  const cab: Encabezado = { sampleRate: s.sampleRate, total: s.total, desde: s.desde, largo: s.pistas.drums.left.length, info: s.info, instrumento: s.solista?.instrumento, pistas };
  const j = new TextEncoder().encode(JSON.stringify(cab));
  const pre = new Uint8Array(8);
  pre.set(new TextEncoder().encode(MARCA));
  new DataView(pre.buffer).setUint32(4, j.length, true);
  return new Blob([pre, j, ...cuerpo]);
}

async function decodificar(b: Uint8Array, p: PistaCompacta, sampleRate: number, largo: number, avance: Avance): Promise<Int16Array[]> {
  const rs = remuestreo(OPUS, sampleRate);
  const n48 = remuestreo(sampleRate, OPUS).largo(largo) + 64;
  const crudo = Array.from({ length: p.canales }, () => new Float32Array(n48));
  const estado: { falla: Error | null } = { falla: null };
  let pos = -p.demora;
  const dec = new AudioDecoder({
    output: (a) => {
      const n = a.numberOfFrames;
      if (a.sampleRate !== OPUS) estado.falla = new Error(SIN_CODEC);
      const t = new Float32Array(n);
      for (let c = 0; c < p.canales; c++) {
        a.copyTo(t, { planeIndex: Math.min(c, a.numberOfChannels - 1), format: 'f32-planar' });
        const lo = Math.max(0, -pos);
        const hi = Math.min(n, n48 - pos);
        if (hi > lo) crudo[c].set(t.subarray(lo, hi), pos + lo);
      }
      pos += n;
      a.close();
    },
    error: (e) => (estado.falla = e),
  });
  try {
    dec.configure({ codec: 'opus', sampleRate: OPUS, numberOfChannels: p.canales });
    let o = 0;
    for (let i = 0; i < p.paquetes; i++) {
      const l = b[o] + b[o + 1] * 256;
      if (o + 2 + l > b.length) throw new Error('El archivo de las pistas llegó incompleto.');
      dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: i * 20000, duration: 20000, data: b.subarray(o + 2, o + 2 + l) }));
      o += l + 2;
      if (i % 100 === 0) {
        avance(i / p.paquetes);
        do await respiro(); while (dec.decodeQueueSize > 200 && !estado.falla);
        if (estado.falla) throw estado.falla;
      }
    }
    await dec.flush();
    if (estado.falla) throw estado.falla;
  } finally {
    if (dec.state !== 'closed') dec.close();
  }
  const out: Int16Array[] = [];
  for (const x of crudo) {
    const y = new Int16Array(largo);
    const t = new Float32Array(sampleRate);
    for (let i = 0; i < largo; i += t.length) {
      const m = Math.min(t.length, largo - i);
      rs.tramo(x, i, m === t.length ? t : t.subarray(0, m), 32768);
      for (let k = 0; k < m; k++) y[i + k] = Math.max(-32768, Math.min(32767, Math.round(t[k])));
      if (i % (t.length * 4) === 0) await respiro();
    }
    out.push(y);
  }
  return out;
}

const entero = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

export async function desempaquetar(archivo: Blob, avance: Avance = () => undefined): Promise<Separado> {
  if (!puedeComprimir()) throw new Error(SIN_CODEC);
  const b = new Uint8Array(await archivo.arrayBuffer());
  const malo = () => new Error('El archivo de las pistas está dañado.');
  if (b.length < 8 || new TextDecoder().decode(b.subarray(0, 4)) !== MARCA) throw malo();
  const lj = new DataView(b.buffer).getUint32(4, true);
  let cab: Encabezado;
  try {
    cab = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + lj))) as Encabezado;
  } catch {
    throw malo();
  }
  const MAX = 48000 * 3600;
  if (!entero(cab.sampleRate, 96000) || cab.sampleRate < 8000 || !entero(cab.total, MAX) || !entero(cab.desde, MAX) || !entero(cab.largo, MAX) || cab.desde + cab.largo > cab.total || !Array.isArray(cab.pistas)) throw malo();
  const ids = new Set(cab.pistas.map((p) => p.id));
  if (!PISTA_IDS.every((i) => ids.has(i))) throw malo();
  const pistas: Partial<Separado['pistas']> = {};
  let solista: Separado['solista'];
  let o = 8 + lj;
  for (const [i, p] of cab.pistas.entries()) {
    if (!entero(p.bytes, b.length - o) || !entero(p.demora, 5000) || !entero(p.paquetes, 1e6) || (p.canales !== 1 && p.canales !== 2)) throw malo();
    const c = await decodificar(b.subarray(o, o + p.bytes), p, cab.sampleRate, cab.largo, (f) => avance((i + f) / cab.pistas.length));
    o += p.bytes;
    if (p.id === 'solista') solista = { datos: c[0], instrumento: String(cab.instrumento ?? 'trompeta') };
    else if ([...PISTA_IDS, ...EXTRA_IDS].includes(p.id as PistaId)) pistas[p.id as PistaId | ExtraId] = { left: c[0], right: c[1] ?? c[0] };
  }
  if (solista) {
    for (const x of [pistas.other!.left, pistas.other!.right]) for (let i = 0; i < x.length; i++) x[i] = Math.max(-32768, Math.min(32767, x[i] + solista.datos[i]));
  }
  return { sampleRate: cab.sampleRate, total: cab.total, desde: cab.desde, pistas: pistas as Separado['pistas'], ...(cab.info ? { info: cab.info } : {}), ...(solista ? { solista } : {}) };
}
