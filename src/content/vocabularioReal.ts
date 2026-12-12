/**
 * Vocabulario real: las células de cuatro y cinco corcheas que más se repiten en los 435 solos (4/4) del Weimar Jazz Database
 * (WJazzD 2.1: transcripciones de grabaciones de Armstrong a Marsalis, ODbL 1.0; ver `tools/wjd/extraer.py`), convertidas en
 * frases para estudiar. No son frases de ningún solista: son células cortas que aparecen en muchos solos de muchos intérpretes.
 */
import { CORPUS } from './corpusReal';
import type { Lick, LickLevel } from './licks';

type Calidad = 'maj' | 'min' | 'dom' | 'hdim' | 'alt';
export interface CelulaReal {
  q: Calidad;
  grados: readonly string[];
  pcs: readonly number[];
  ints: readonly number[];
  solos: number;
  interpretes: number;
  trompeta: number;
  largo: number;
}

export const CELULAS_REALES = CORPUS.celulas as unknown as readonly CelulaReal[];

export const CALIDAD: Record<Calidad, { chord: string; titulo: string; mode: 'major' | 'minor' }> = {
  maj: { chord: 'Cmaj7', titulo: 'Acorde mayor (maj7, 6)', mode: 'major' },
  min: { chord: 'Cm7', titulo: 'Acorde menor (m7)', mode: 'minor' },
  dom: { chord: 'C7', titulo: 'Acorde dominante (7)', mode: 'major' },
  hdim: { chord: 'Cm7b5', titulo: 'Semidisminuido (m7♭5)', mode: 'minor' },
  alt: { chord: 'C7alt', titulo: 'Dominante alterado (7♭9, 7♯9, 7♭13)', mode: 'major' },
};
export const ORDEN_CALIDADES: Calidad[] = ['maj', 'min', 'dom', 'hdim', 'alt'];

const PC_NOMBRE: Record<Calidad, string[]> = (() => {
  const base = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const conSostenido = [...base];
  conSostenido[6] = 'F#';
  return { maj: conSostenido, dom: conSostenido, min: base, hdim: base, alt: base };
})();

/** Nombre de la nota (C4 = 60) para el MIDI dado, deletreada según el tipo de acorde. */
function nombreNota(q: Calidad, midi: number): string {
  return PC_NOMBRE[q][midi % 12] + (Math.floor(midi / 12) - 1);
}

/** Frase en concierto, en do, sobre un compás del acorde. La app la lleva a las 12 tonalidades y la ajusta al registro. */
function aFrase(c: CelulaReal, rank: number, index: number): Lick {
  const q = c.q;
  const midis = [60 + c.pcs[0]];
  c.ints.forEach((d) => midis.push(midis[midis.length - 1] + d));
  const notas = midis.map((m) => nombreNota(q, m)).join(' ');
  const resto = 8 - midis.length;
  const nivel: LickLevel = c.largo === 4 ? (rank < 3 ? 'Esencial' : rank < 6 ? 'Intermedio' : 'Avanzado') : rank < 2 ? 'Intermedio' : 'Avanzado';
  const nombre = c.grados.join('-');
  const chica = c.solos < 10;
  return {
    id: `cr-${c.largo}${q}${index}`,
    name: `${nombre} · ${CALIDAD[q].chord}`,
    key: 'C',
    mode: CALIDAD[q].mode,
    level: nivel,
    tempo: 100,
    chart: `| ${CALIDAD[q].chord} |`,
    line: `${notas} r:${resto}`,
    idea:
      `Célula ${nombre} sobre un acorde ${CALIDAD[q].titulo.toLowerCase()}. Aparece en ${c.solos} de los ${CORPUS.solos} solos del Weimar Jazz Database ` +
      `(${c.interpretes} intérpretes distintos; ${c.trompeta} solos de trompeta o corneta). Intervalos en semitonos: ${c.ints.map((d) => (d > 0 ? '+' : '') + d).join(' ')}. ` +
      (chica ? 'Muestra chica: pocos solos usan este tipo de acorde con corcheas seguidas, tomalo como orientativo. ' : '') +
      'Practicala con swing, en las 12 tonalidades, y probá cerrarla en una nota larga del acorde.',
  };
}

export const FRASES_REALES: Lick[] = (() => {
  const idx: Record<string, number> = {};
  const rank: Record<string, number> = {};
  return CELULAS_REALES.map((c) => {
    const k = `${c.largo}${c.q}`;
    idx[k] = (idx[k] ?? 0) + 1;
    const r = rank[k] ?? 0;
    rank[k] = r + 1;
    return aFrase(c, r, idx[k]);
  });
})();

export const fraseRealById = (id: string): Lick | undefined => FRASES_REALES.find((l) => l.id === id);
export const esFraseReal = (id: string) => id.startsWith('cr-');
