/**
 * Forma de un tema (coros y secciones A/B) a partir de los compases ya analizados.
 *
 * Cada compás se describe con su cromagrama (qué notas suenan) y los acordes de sus tiempos. La forma sale de ver cada
 * cuántos compases se repite la música: ese período es el coro; después se promedian los coros (así el solista, que
 * cambia en cada vuelta, pesa menos que la base) y se parte en bloques de 8 o de 4 compases, que se etiquetan A, B…
 * (con ′ si se parece pero cambia algo, por ejemplo un final distinto).
 *
 * Limitaciones: la forma se cuenta desde el primer compás analizado (si hay una intro, elegir el tramo desde el primer
 * compás del coro); con menos de un coro y medio no se puede medir el período y se supone que todo es un coro.
 */
export interface CompasForma {
  /** Cromagrama del compás (cualquier escala; se normaliza al comparar). */
  croma: Float64Array;
  /** Acorde de cada tiempo del compás. */
  acordes: string[];
}

export interface Forma {
  /** Compases de un coro. */
  periodo: number;
  /** Cuántos coros (con decimales) hay en el tramo. */
  coros: number;
  /** Compás (desde 0, relativo al tramo) donde empieza cada coro. */
  inicios: number[];
  /** Compases por bloque, y la etiqueta de cada bloque del coro. */
  bloque: number;
  etiquetas: string[];
  texto: string;
  /** Si el período se midió viendo repetirse la música (true) o se supuso que todo el tramo es un coro (false). */
  medido: boolean;
  /** Cuánto más se parece un compás al que está un coro más adelante que al promedio (0..1). */
  fuerza: number;
}

const coseno = (a: Float64Array, b: Float64Array) => {
  let d = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na > 0 && nb > 0 ? d / Math.sqrt(na * nb) : 0;
};
const iguales = (a: string[], b: string[]) => {
  const n = Math.max(a.length, b.length);
  let k = 0;
  for (let i = 0; i < n; i++) if (a[i] !== undefined && a[i] === b[i]) k++;
  return n ? k / n : 0;
};
const similitud = (a: CompasForma, b: CompasForma) => 0.5 * coseno(a.croma, b.croma) + 0.5 * iguales(a.acordes, b.acordes);

const moda = (v: string[]) => {
  const c = new Map<string, number>();
  for (const x of v) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0][0];
};

const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Etiqueta los bloques de `b` compases del coro promedio: igual = misma letra, parecido = letra con ′. */
function etiquetar(coro: CompasForma[], b: number, base: number): { etiquetas: string[]; repetidos: number } {
  const bloques = coro.length / b;
  const sim = (i: number, j: number) => {
    let s = 0;
    for (let k = 0; k < b; k++) s += similitud(coro[i * b + k], coro[j * b + k]);
    // respecto del parecido típico entre dos compases cualquiera (los acordes de una misma tonalidad comparten notas)
    return (s / b - base) / Math.max(0.05, 1 - base);
  };
  const rep: number[] = []; // bloque representante de cada letra
  const etiquetas: string[] = [];
  let repetidos = 0;
  for (let j = 0; j < bloques; j++) {
    let mejor = -1;
    let ms = 0;
    rep.forEach((r, l) => {
      const s = sim(r, j);
      if (s > ms) {
        ms = s;
        mejor = l;
      }
    });
    if (mejor >= 0 && ms >= 0.8) {
      etiquetas.push(LETRAS[mejor]);
      repetidos++;
    } else if (mejor >= 0 && ms >= 0.55) {
      etiquetas.push(LETRAS[mejor] + '′');
      repetidos++;
    } else {
      rep.push(j);
      etiquetas.push(LETRAS[(rep.length - 1) % LETRAS.length]);
    }
  }
  return { etiquetas, repetidos };
}

export function estimarForma(f: CompasForma[]): Forma | null {
  const N = f.length;
  if (N < 8) return null;
  const M = new Float32Array(N * N);
  let suma = 0;
  let cuenta = 0;
  for (let i = 0; i < N; i++)
    for (let j = i; j < N; j++) {
      const s = similitud(f[i], f[j]);
      M[i * N + j] = M[j * N + i] = s;
      if (j - i >= 2) {
        suma += s;
        cuenta++;
      }
    }
  const base = cuenta ? suma / cuenta : 0;
  const puntaje: { P: number; s: number }[] = [];
  for (let P = 4; P <= Math.min(64, Math.floor((2 * N) / 3)); P++) {
    let t = 0;
    let buenos = 0;
    for (let i = 0; i + P < N; i++) {
      t += M[i * N + i + P];
      if (M[i * N + i + P] >= base + 0.5 * (1 - base)) buenos++;
    }
    // sólo cuenta como período si la mayoría de los compases se repite (no si unos pocos coinciden por casualidad)
    if (buenos / (N - P) >= 0.6) puntaje.push({ P, s: t / (N - P) - base });
  }
  const max = Math.max(0, ...puntaje.map((x) => x.s));
  let periodo: number;
  let medido = true;
  let fuerza = max;
  if (max >= 0.25) periodo = puntaje.find((x) => x.s >= max * 0.92)!.P;
  else if (N <= 64 && N % 4 === 0) {
    periodo = N; // no se ve repetirse: se supone un solo coro
    medido = false;
    fuerza = 0;
  } else return null;

  // el coro promedio: cada compás es el promedio de sus apariciones en todos los coros
  const coro: CompasForma[] = [];
  for (let p = 0; p < periodo; p++) {
    const croma = new Float64Array(12);
    const inst: CompasForma[] = [];
    for (let i = p; i < N; i += periodo) inst.push(f[i]);
    for (const c of inst) {
      const n = Math.hypot(...c.croma) || 1;
      for (let k = 0; k < 12; k++) croma[k] += c.croma[k] / n;
    }
    const beats = Math.max(...inst.map((c) => c.acordes.length));
    coro.push({ croma, acordes: Array.from({ length: beats }, (_, t) => moda(inst.map((c) => c.acordes[t]).filter((x) => x !== undefined))) });
  }
  const tamanos = [8, 4].filter((b) => periodo % b === 0 && b < periodo);
  let bloque = periodo;
  let etiquetas = ['A'];
  // se prefiere el bloque más grande en el que algo se repite (8 antes que 4)
  for (const b of tamanos) {
    const r = etiquetar(coro, b, base);
    bloque = b;
    etiquetas = r.etiquetas;
    if (r.repetidos > 0) break;
  }
  const inicios: number[] = [];
  for (let s = 0; s + periodo / 2 <= N; s += periodo) inicios.push(s);
  return { periodo, coros: N / periodo, inicios, bloque, etiquetas, texto: etiquetas.join(''), medido, fuerza };
}
