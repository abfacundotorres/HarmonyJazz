/** La ficha de un tema para llevar a una jam: lo que se dice antes de contar. */
import { chordSymbol, type Chord } from '../theory/chords';
import { parseChart } from '../theory/chart';
import { docLayout } from './chartDoc';
import { type Parte, partesDe } from './partes';
import type { Progression } from './progressions';
import { acordesSeguidos } from './quizAcordes';

export interface FichaJam {
  id: string;
  nombre: string;
  /** Concierto; null si recorre varias tonalidades. */
  key: string | null;
  menor: boolean;
  compases: number;
  /** «A A B A», o null si no hay partes escritas. */
  forma: string | null;
  primero: Chord;
  /** Los últimos acordes de la forma: por ahí se vuelve al comienzo. */
  final: Chord[];
  tempo: number;
  /** ¿Empieza en la tónica? Si no, hay que avisarlo o contarlo. */
  enTonica: boolean | null;
}
export function partesDeTema(p: Progression): Parte[] {
  const layout = p.doc ? docLayout(p.doc) : null;
  return partesDe(parseChart(p.chart).bars, layout, layout?.order);
}
export function fichaJam(p: Progression): FichaJam | null {
  try {
    const chart = parseChart(p.chart);
    const seg = acordesSeguidos(chart);
    if (!seg.length) return null;
    const conPartes = p.doc?.bars.some((b) => b.section);
    const raiz = chordSymbol(seg[0].chord).match(/^[A-G][b#]?/)?.[0];
    return {
      id: p.id, nombre: p.name, key: p.key, menor: p.mode === 'minor', compases: chart.bars, tempo: p.tempo,
      forma: conPartes ? partesDeTema(p).map((x) => x.nombre.split(' ')[0]).join(' ') : null,
      primero: seg[0].chord,
      final: seg.slice(-3).map((x) => x.chord),
      enTonica: p.key ? raiz === p.key : null,
    };
  } catch {
    return null;
  }
}
