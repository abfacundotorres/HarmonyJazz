import { PISTA_IDS, a16, type Calidad, type InfoSeparacion, type Pista16, type PistaId } from './mezcla';
import { SAMPLE_RATE, SEGMENTO, separarTrozo, type Ort, type Resultado, type Sesion } from './demucs/demucs';

/** Se separa en tandas de un minuto (con 2 s de margen a cada lado) para no tener cuatro pistas en coma flotante de todo el disco. */
export const TANDA = 60 * SAMPLE_RATE;
export const MARGEN = 2 * SAMPLE_RATE;

/**
 * Calidad = cuánto se cuida cada tramo a cambio de tiempo:
 *  - normal: ventanas del modelo con 25 % de solapamiento (lo habitual de Demucs).
 *  - alta: 50 % de solapamiento (~2× más lento): menos empalmes audibles entre ventanas.
 *  - máxima: además se promedian dos pasadas con el audio corrido (~4×): lo que más baja el error, como el «shifts» de Demucs.
 */
export const PERFILES: Record<Calidad, { solape: number; pasadas: number; costo: number }> = {
  normal: { solape: 0.25, pasadas: 1, costo: 1 },
  alta: { solape: 0.5, pasadas: 1, costo: 2 },
  maxima: { solape: 0.5, pasadas: 2, costo: 4 },
};
/** Cuánto se corre el audio en la segunda pasada de «máxima» (un número que no divide a la ventana, para que los empalmes caigan en otro lado). */
const CORRIMIENTO = Math.floor(SEGMENTO * 0.37);

export interface Pedido {
  /** El modelo (.onnx). */
  modelo: Blob;
  /** El audio a separar (44,1 kHz). */
  l: Float32Array;
  r: Float32Array;
  /** Dónde están los archivos del motor (ruta absoluta, termina en «/»). */
  base: string;
  /** ¿Probar WebGPU antes que wasm? */
  gpu: boolean;
  calidad: Calidad;
}

export interface Salida {
  /** Una tanda lista: muestras [a, a + largo) del trozo. */
  tanda(k: number, a: number, pistas: Record<PistaId, Pista16>): void;
  progreso(fraccion: number, texto: string): void;
  cancelado?(): boolean;
}

interface OrtCompleto extends Ort {
  env: { wasm: { wasmPaths?: unknown; numThreads?: number }; webgpu?: { device?: unknown } };
  InferenceSession: { create(buf: ArrayBuffer, opt: Record<string, unknown>): Promise<Sesion> };
}

export interface Escala {
  media: number;
  desvio: number;
}

/** Media y desvío de la mezcla a mono (lo que usa Demucs para llevar el audio a la escala con la que se entrenó). */
export function escalaDe(l: Float32Array, r: Float32Array): Escala {
  let s = 0;
  const n = l.length;
  for (let i = 0; i < n; i++) s += (l[i] + r[i]) / 2;
  const media = n ? s / n : 0;
  let v = 0;
  for (let i = 0; i < n; i++) {
    const d = (l[i] + r[i]) / 2 - media;
    v += d * d;
  }
  return { media, desvio: Math.max(1e-4, Math.sqrt(n ? v / n : 0)) };
}

const cadaUno = (x: Float32Array, f: (v: number) => number) => {
  const o = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) o[i] = f(x[i]);
  return o;
};

/** Separa un trozo; con `escala` el audio entra normalizado y las pistas vuelven a la escala original. */
async function trozo(ort: Ort, ses: Sesion, l: Float32Array, r: Float32Array, solape: number, escala: Escala | null, ventana?: (h: number, n: number) => void): Promise<Resultado> {
  const { media, desvio } = escala ?? { media: 0, desvio: 1 };
  const nl = escala ? cadaUno(l, (v) => (v - media) / desvio) : l;
  const nr = escala ? cadaUno(r, (v) => (v - media) / desvio) : r;
  const res = await separarTrozo(ort, ses, nl, nr, { solape, ventana });
  if (escala) {
    // Demucs le suma la media a cada pista; acá se reparte entre las cuatro para que sumen exactamente la mezcla
    for (const id of PISTA_IDS) {
      const c = res[id];
      for (let i = 0; i < c.left.length; i++) {
        c.left[i] = c.left[i] * desvio + media / 4;
        c.right[i] = c.right[i] * desvio + media / 4;
      }
    }
  }
  return res;
}

/** Con `pasadas` = 2 se promedia con una segunda separación del audio corrido. */
async function trozoConPasadas(ort: Ort, ses: Sesion, l: Float32Array, r: Float32Array, perfil: (typeof PERFILES)[Calidad], escala: Escala | null, ventana?: (hecho: number) => void): Promise<Resultado> {
  let acc: Resultado | null = null;
  for (let p = 0; p < perfil.pasadas; p++) {
    const off = p * CORRIMIENTO;
    const pl = off ? concat(new Float32Array(off), l) : l;
    const pr = off ? concat(new Float32Array(off), r) : r;
    const res = await trozo(ort, ses, pl, pr, perfil.solape, escala, (h, n) => ventana?.((p + h / n) / perfil.pasadas));
    const sacar = (c: { left: Float32Array; right: Float32Array }) => ({ left: c.left.subarray(off), right: c.right.subarray(off) });
    if (!acc) {
      acc = {} as Resultado;
      for (const id of PISTA_IDS) acc[id] = off ? { left: res[id].left.slice(off), right: res[id].right.slice(off) } : res[id];
    } else {
      for (const id of PISTA_IDS) {
        const c = sacar(res[id]);
        for (let i = 0; i < acc[id].left.length; i++) {
          acc[id].left[i] = (acc[id].left[i] * p + c.left[i]) / (p + 1);
          acc[id].right[i] = (acc[id].right[i] * p + c.right[i]) / (p + 1);
        }
      }
    }
  }
  return acc as Resultado;
}

function concat(a: Float32Array, b: Float32Array) {
  const o = new Float32Array(a.length + b.length);
  o.set(a, 0);
  o.set(b, a.length);
  return o;
}

/** Error de reconstrucción en dB: cuánto se aparta la suma de las pistas de la mezcla original (0 dB = nada en común; −40 dB = casi igual). */
export function residuoDb(l: Float32Array, r: Float32Array, res: Resultado): number {
  let e = 0;
  let m = 0;
  for (let i = 0; i < l.length; i++) {
    let sl = 0;
    let sr = 0;
    for (const id of PISTA_IDS) {
      sl += res[id].left[i];
      sr += res[id].right[i];
    }
    e += (l[i] - sl) ** 2 + (r[i] - sr) ** 2;
    m += l[i] ** 2 + r[i] ** 2;
  }
  return m > 0 ? 10 * Math.log10(Math.max(e, 1e-20) / m) : 0;
}

/**
 * ¿El modelo anda mejor con el audio normalizado (como se entrena Demucs) o crudo? No se sabe si el .onnx ya normaliza por dentro:
 * se prueba una ventana del medio de las dos maneras y se queda la que mejor reconstruye la mezcla (la suma de las cuatro pistas
 * tendría que dar el original). Si empatan o casi, se usa la normalizada. Es un indicador, no una medida de la calidad de la separación.
 */
export async function calibrar(ort: Ort, ses: Sesion, l: Float32Array, r: Float32Array, escala: Escala): Promise<{ uso: 'normalizada' | 'cruda'; normalizada: number; cruda: number } | null> {
  const a = Math.max(0, Math.floor(l.length / 2 - SEGMENTO / 2));
  const b = Math.min(l.length, a + SEGMENTO);
  if (b - a < 2 * SAMPLE_RATE) return null;
  const wl = l.subarray(a, b);
  const wr = r.subarray(a, b);
  const n = residuoDb(wl, wr, await trozo(ort, ses, wl, wr, 0.25, escala));
  const c = residuoDb(wl, wr, await trozo(ort, ses, wl, wr, 0.25, null));
  // por debajo de −40 dB las dos reconstruyen casi perfecto y la diferencia es ruido de redondeo: gana la normalizada
  return { uso: n > -40 && c < n - 1 ? 'cruda' : 'normalizada', normalizada: n, cruda: c };
}

const nivelDb = (x: Int16Array, y: Int16Array) => {
  let e = 0;
  for (let i = 0; i < x.length; i++) e += (x[i] / 32768) ** 2 + (y[i] / 32768) ** 2;
  return x.length ? 10 * Math.log10(Math.max(e / (2 * x.length), 1e-12)) : -120;
};

/** Todo el trabajo pesado: cargar el modelo, calibrar y separar por tandas. Corre en un Web Worker (o en el hilo principal si no hay). */
export async function correr(ort: OrtCompleto, p: Pedido, s: Salida): Promise<InfoSeparacion> {
  const t0 = Date.now();
  ort.env.wasm.wasmPaths = { mjs: `${p.base}ort-wasm-simd-threaded.jsep.mjs`, wasm: `${p.base}ort-wasm-simd-threaded.jsep.wasm` };
  // varios hilos sólo si la página está aislada (el service worker pone los encabezados); la mitad de los núcleos, tope 4:
  // más hilos que eso rinden poco y dejan el aparato trabado
  const aislado = (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true && typeof SharedArrayBuffer !== 'undefined';
  const hilos = aislado ? Math.min(4, Math.max(1, Math.floor((globalThis.navigator?.hardwareConcurrency ?? 2) / 2))) : 1;
  ort.env.wasm.numThreads = hilos;
  s.progreso(0, 'Preparando el modelo (la primera vez tarda)…');
  const buf = await p.modelo.arrayBuffer();
  const sesion = await ort.InferenceSession.create(buf, { executionProviders: p.gpu ? ['webgpu', 'wasm'] : ['wasm'], graphOptimizationLevel: 'basic' });
  const perfil = PERFILES[p.calidad];
  const escala = escalaDe(p.l, p.r);
  s.progreso(0, 'Calibrando la entrada del modelo…');
  const cal = await calibrar(ort, sesion, p.l, p.r, escala);
  const entrada = cal?.uso ?? 'normalizada';
  const largo = p.l.length;
  const tandas = Math.ceil(largo / TANDA);
  const acumulado = Object.fromEntries(PISTA_IDS.map((id) => [id, 0])) as Record<PistaId, number>;
  const tInicio = Date.now();
  for (let k = 0; k < tandas; k++) {
    if (s.cancelado?.()) throw new Error('Cancelado.');
    const a = k * TANDA;
    const b = Math.min(largo, a + TANDA);
    const ia = Math.max(0, a - MARGEN);
    const ib = Math.min(largo, b + MARGEN);
    const res = await trozoConPasadas(ort, sesion, p.l.subarray(ia, ib), p.r.subarray(ia, ib), perfil, entrada === 'normalizada' ? escala : null, (h) => {
      const f = (k + h) / tandas;
      const resto = f > 0.02 ? ((Date.now() - tInicio) / f) * (1 - f) / 1000 : 0;
      s.progreso(f, `Separando… tanda ${k + 1} de ${tandas}${resto ? ` (faltan ~${Math.max(1, Math.round(resto / 60))} min)` : ''}`);
    });
    const pistas = {} as Record<PistaId, Pista16>;
    for (const id of PISTA_IDS) {
      pistas[id] = { left: a16(res[id].left.subarray(a - ia, b - ia)), right: a16(res[id].right.subarray(a - ia, b - ia)) };
      const e = 10 ** (nivelDb(pistas[id].left, pistas[id].right) / 10);
      acumulado[id] += e * (b - a);
    }
    s.tanda(k, a, pistas);
    // en el hilo principal esto deja respirar a la pantalla entre tandas
    await new Promise((r) => setTimeout(r, 0));
  }
  const niveles = Object.fromEntries(PISTA_IDS.map((id) => [id, 10 * Math.log10(Math.max(acumulado[id] / largo, 1e-12))])) as Record<PistaId, number>;
  return {
    motor: p.gpu && ort.env.webgpu?.device ? 'webgpu' : 'wasm',
    hilos,
    aislado,
    segundos: (Date.now() - t0) / 1000,
    audio: largo / SAMPLE_RATE,
    calidad: p.calidad,
    entrada,
    reconstruccion: cal ? { normalizada: cal.normalizada, cruda: cal.cruda } : undefined,
    niveles,
  };
}
