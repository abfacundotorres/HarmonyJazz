import { analyzePc, type Chord, chordSymbol, type NoteRole, parseChord, prettyDegree } from '../theory/chords';
import { barDurations } from '../theory/chart';
import type { Grid } from './grid';
import { barLen, barStart, beatLen } from './grid';
import { transponerCifrado } from './acordes';
import type { DetectedNote } from './pitch';

/**
 * Qué hace cada nota del solo sobre el acorde que suena: nota del acorde (3.ª, 7.ª…), tensión (9, 13, #11…), nota de la
 * escala o cromática; si cae en tiempo fuerte; y si es una anticipación del acorde siguiente. Con eso se resume cómo
 * toca la persona sobre la armonía.
 */
export interface TramoAcorde {
  start: number;
  end: number;
  chord: Chord;
}

/**
 * Los acordes de la grilla como tramos de tiempo. `filas` llevan el número de compás de la grilla (desde 1) y el texto
 * en la lectura elegida; `semis` es cuánto se sumó al concierto (+2 en Si♭).
 */
export function tramosDeAcordes(filas: { n: number; texto: string }[], grid: Grid, semis: number): TramoAcorde[] {
  const meter = grid.beats === 3 ? ('3/4' as const) : undefined;
  const out: TramoAcorde[] = [];
  for (const f of filas) {
    const toks = transponerCifrado(f.texto, -semis).trim().split(/\s+/).filter(Boolean);
    const durs = barDurations(toks.length, meter);
    if (!durs) continue;
    const total = durs.reduce((s, d) => s + d, 0);
    let t = barStart(grid, f.n - 1);
    const bar = barLen(grid);
    toks.forEach((tok, k) => {
      const d = (durs[k] / total) * bar;
      try {
        out.push({ start: t, end: t + d, chord: parseChord(tok) });
      } catch {
        /* un acorde que no se entiende deja ese tramo sin análisis */
      }
      t += d;
    });
  }
  return out;
}

export interface NotaFuncion {
  /** Posición de la nota en la lista recibida. */
  i: number;
  t: number;
  midi: number;
  acorde: string;
  /** Grado como se lee (1, 3, ♭7, 9, ♯11, 13…). */
  grado: string;
  rol: NoteRole;
  /** 3.ª o 7.ª del acorde. */
  guia: boolean;
  /** Cae en un tiempo fuerte (1 y 3 en 4/4; 1 en 3/4). */
  fuerte: boolean;
  /** Se adelanta al acorde que viene (suena como parte del siguiente). */
  anticipa: boolean;
}

export interface ResumenFunciones {
  analizadas: number;
  /** Fracción de las notas en cada papel. */
  porRol: Record<NoteRole, number>;
  /** De las notas en tiempo fuerte, cuántas son del acorde. */
  fuerteDelAcorde: number | null;
  fuertes: number;
  /** Grados más usados, de más a menos. */
  grados: { grado: string; n: number }[];
  /** Primeras notas de cada acorde: cuántas son 3.ª o 7.ª. */
  cambios: { total: number; guias: number };
  /** Cuántas notas se adelantan al acorde siguiente. */
  anticipaciones: number;
}

export function funciones(notas: DetectedNote[], tramos: TramoAcorde[], grid: Grid): { notas: NotaFuncion[]; resumen: ResumenFunciones } {
  const bl = beatLen(grid);
  const en = (t: number) => tramos.findIndex((x) => t >= x.start - 1e-6 && t < x.end - 1e-6);
  const out: NotaFuncion[] = [];
  notas.forEach((n, i) => {
    let k = en(n.start);
    if (k < 0) return;
    const pcN = ((n.midi % 12) + 12) % 12;
    let a = analyzePc(tramos[k].chord, pcN);
    // una nota justo antes del cambio que encaja con el acorde que viene y no con el actual es una anticipación
    let anticipa = false;
    const sig = tramos[k + 1];
    if (sig && Math.abs(sig.start - tramos[k].end) < 1e-6 && sig.start - n.start <= 0.55 * bl) {
      const b = analyzePc(sig.chord, pcN);
      if (b.role === 'chord' && a.role !== 'chord') {
        a = b;
        anticipa = true;
        k += 1;
      }
    }
    const pos = (n.start - barStart(grid, Math.floor((n.start - grid.offset) / barLen(grid) + 1e-9))) / bl;
    const b = Math.round(pos);
    const fuerte = Math.abs(pos - b) <= 0.15 && (grid.beats === 3 ? b === 0 : b === 0 || b === 2);
    out.push({ i, t: n.start, midi: n.midi, acorde: chordSymbol(tramos[k].chord, true), grado: prettyDegree(a.degree), rol: a.role, guia: a.guide, fuerte, anticipa });
  });
  const total = out.length;
  const porRol: Record<NoteRole, number> = { chord: 0, tension: 0, scale: 0, chromatic: 0 };
  for (const x of out) porRol[x.rol]++;
  for (const r of Object.keys(porRol) as NoteRole[]) porRol[r] = total ? porRol[r] / total : 0;
  const fuertes = out.filter((x) => x.fuerte);
  const cont = new Map<string, number>();
  for (const x of out) cont.set(x.grado, (cont.get(x.grado) ?? 0) + 1);
  // primera nota de cada tramo de acorde (la que arranca dentro de media negra desde el cambio)
  let cambios = 0;
  let guias = 0;
  for (const t of tramos) {
    const x = out.find((o) => o.t >= t.start - 0.1 * bl && o.t <= t.start + 0.5 * bl);
    if (!x) continue;
    cambios++;
    if (x.guia) guias++;
  }
  return {
    notas: out,
    resumen: {
      analizadas: total,
      porRol,
      fuerteDelAcorde: fuertes.length ? fuertes.filter((x) => x.rol === 'chord').length / fuertes.length : null,
      fuertes: fuertes.length,
      grados: [...cont.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([grado, n]) => ({ grado, n })),
      cambios: { total: cambios, guias },
      anticipaciones: out.filter((x) => x.anticipa).length,
    },
  };
}
