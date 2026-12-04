import type { DetectedNote } from './pitch';

/**
 * Revisión de las notas detectadas con el contexto del propio audio (sin cifrado ni tema).
 *
 * Propone cambios, no los hace solo: en jazz hay notas «ajenas» a la escala a propósito (cromatismos, notas de paso).
 *  - octava: una nota muy lejos de las vecinas que, una o dos octavas más allá, cae donde toca la línea (error típico del detector);
 *  - ruido: una nota cortísima y floja;
 *  - unión: la misma nota repetida con un huequito, que suele ser una sola;
 *  - fuera de la escala: una nota corta y floja que no pertenece a la tonalidad estimada; se ofrece la más cercana que sí.
 */
export type TipoSugerencia = 'octava' | 'ruido' | 'union' | 'escala';

export interface Sugerencia {
  tipo: TipoSugerencia;
  /** Posición de la nota en la lista recibida. */
  indice: number;
  /** Nota MIDI propuesta (octava y escala). */
  midi?: number;
  /** Clave estable para recordar que se descartó. */
  clave: string;
}

export interface Tonalidad {
  /** Tónicas (0 = Do) de las escalas mayores que mejor calzan; si hay empate (una línea sin las notas que distinguen) vienen todas. La menor relativa comparte las notas. */
  tonicas: number[];
  /** Clases de nota que se aceptan como «de la escala» (la unión de las escalas empatadas). */
  pcs: boolean[];
  /** Fracción (0..1) del peso de las notas que cae dentro de la escala. */
  cobertura: number;
}

const MAYOR = [0, 2, 4, 5, 7, 9, 11];
const pc = (midi: number) => ((midi % 12) + 12) % 12;
const peso = (n: DetectedNote) => Math.max(0.02, n.end - n.start) * Math.max(0.05, n.strength);
const enEscala = (midi: number, ton: Tonalidad) => ton.pcs[pc(midi)];

/** La escala mayor (o su relativa menor) que contiene más del peso de las notas; null si hay pocas notas o ninguna calza bien. */
export function estimarTonalidad(notas: DetectedNote[], minNotas = 8, minCobertura = 0.85): Tonalidad | null {
  if (notas.length < minNotas) return null;
  const total = notas.reduce((s, n) => s + peso(n), 0);
  const cob = Array.from({ length: 12 }, (_, t) => notas.reduce((s, n) => s + (MAYOR.includes(pc(n.midi - t)) ? peso(n) : 0), 0) / total);
  const max = Math.max(...cob);
  if (max < minCobertura) return null;
  const tonicas = cob.flatMap((c, t) => (c >= max - 1e-9 ? [t] : []));
  const pcs = Array.from({ length: 12 }, (_, k) => tonicas.some((t) => MAYOR.includes(pc(k - t))));
  return { tonicas, pcs, cobertura: max };
}

const mediana = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};

export function revisar(notas: DetectedNote[], ton: Tonalidad | null = estimarTonalidad(notas)): Sugerencia[] {
  const out: Sugerencia[] = [];
  const fuerzaTipica = mediana(notas.map((n) => n.strength));
  const clave = (tipo: string, n: DetectedNote) => `${tipo}:${n.start.toFixed(3)}:${n.midi}`;
  notas.forEach((n, i) => {
    const prev = notas[i - 1];
    const next = notas[i + 1];
    const dur = n.end - n.start;
    // 1. ruido
    if (dur < 0.06 && n.strength < 0.5) return void out.push({ tipo: 'ruido', indice: i, clave: clave('ruido', n) });
    // 2. repetición con un huequito
    if (prev && prev.midi === n.midi && n.start - prev.end >= -0.01 && n.start - prev.end < 0.08) return void out.push({ tipo: 'union', indice: i, clave: clave('union', n) });
    // 3. salto de octava aislado
    const vecinas = [prev, next].filter((v): v is DetectedNote => !!v && (v === prev ? n.start - v.end : v.start - n.end) < 1);
    if (vecinas.length && (vecinas.length < 2 || Math.abs(vecinas[0].midi - vecinas[1].midi) <= 7)) {
      const ref = mediana(vecinas.map((v) => v.midi));
      if (Math.abs(n.midi - ref) >= 10) {
        const s = [-12, 12, -24, 24].find((d) => Math.abs(n.midi + d - ref) <= 5);
        if (s !== undefined) return void out.push({ tipo: 'octava', indice: i, midi: n.midi + s, clave: clave('octava', n) });
      }
    }
    // 4. nota corta y floja fuera de la escala, entre notas que sí están dentro
    if (ton && !enEscala(n.midi, ton) && dur < 0.2 && n.strength < fuerzaTipica && (!prev || enEscala(prev.midi, ton)) && (!next || enEscala(next.midi, ton))) {
      const cerca = [-1, 1].map((d) => n.midi + d).filter((m) => enEscala(m, ton));
      if (cerca.length) {
        const ref = prev?.midi ?? next?.midi ?? n.midi;
        cerca.sort((a, b) => Math.abs(a - ref) - Math.abs(b - ref));
        out.push({ tipo: 'escala', indice: i, midi: cerca[0], clave: clave('escala', n) });
      }
    }
  });
  return out;
}

/** Aplica las sugerencias dadas (índices de la lista original) y devuelve la lista nueva. */
export function aplicar(notas: DetectedNote[], sugs: Sugerencia[]): DetectedNote[] {
  const por = new Map(sugs.map((s) => [s.indice, s]));
  const out: DetectedNote[] = [];
  notas.forEach((n, i) => {
    const s = por.get(i);
    if (!s) return void out.push(n);
    if (s.tipo === 'ruido') return;
    if (s.tipo === 'union') {
      const p = out[out.length - 1];
      if (p && p.midi === n.midi) p.end = Math.max(p.end, n.end);
      else out.push(n);
      return;
    }
    out.push({ ...n, midi: s.midi ?? n.midi });
  });
  return out.map((n) => ({ ...n }));
}
