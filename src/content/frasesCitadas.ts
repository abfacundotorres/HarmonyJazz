/**
 * Frases reales en contexto armónico: citas cortas (de 6 a 24 notas, hasta cuatro compases) de solos del Weimar Jazz Database
 * (WJazzD 2.1, ODbL 1.0), tocadas sobre un ii–V, ii–V–I, ii–V menor o una cadena de dominantes, con el cifrado que tenía
 * el solo en ese lugar. Se eligieron las de trompeta y corneta, las que llegan a una nota del acorde y las que se mueven
 * sobre todo por grado conjunto (ver `tools/wjd/frases.py`). Cada una se puede llevar a las 12 tonalidades.
 */
import { FRASES_CITADAS } from './frasesReales';
import type { Lick } from './licks';

export type CadenciaCitada = 'iiV' | 'iiVI' | 'iiVm' | 'iiVi' | 'dom';
export const CADENCIAS: { id: CadenciaCitada; titulo: string; ayuda: string }[] = [
  { id: 'iiV', titulo: 'ii–V mayor', ayuda: 'Menor 7 → dominante. Fijate dónde apoya la frase al llegar al dominante.' },
  { id: 'iiVI', titulo: 'ii–V–I mayor', ayuda: 'La cadencia completa: la frase cruza los tres acordes y suele caer en la 3ª o la 5ª del I.' },
  { id: 'iiVm', titulo: 'ii–V menor', ayuda: 'm7♭5 → dominante, hacia una tónica menor. Aparecen la ♭9 y la ♭13 del dominante.' },
  { id: 'iiVi', titulo: 'ii–V–i menor', ayuda: 'Cadencia menor resuelta: la frase termina sobre un acorde menor.' },
  { id: 'dom', titulo: 'Dominantes en cadena', ayuda: 'Dominante → dominante a una cuarta: cada acorde tiene su propia 3ª y 7ª.' },
];

export interface CitaInfo {
  perf: string;
  inst: string;
  melid: number;
  bar: number;
  notes: number;
  kind: CadenciaCitada;
}

const INFO: Record<string, CitaInfo> = {};

export const FRASES_CITADAS_LICKS: Lick[] = FRASES_CITADAS.map((f) => {
  INFO[f.id] = { perf: f.perf, inst: f.inst, melid: f.melid, bar: f.bar, notes: f.notes, kind: f.kind };
  return {
    id: f.id,
    name: f.name,
    key: f.key,
    mode: f.minor ? 'minor' : 'major',
    level: f.level,
    tempo: f.tempo,
    chart: f.chart,
    line: f.line,
    idea:
      `Frase real de ${f.perf} (${f.inst}): ${f.notes} notas del solo n.º ${f.melid} del Weimar Jazz Database, compás ${f.bar + 1} del solo. ` +
      `Cifrado en el solo: ${f.chart.replace(/\|/g, '·').trim()}. ` +
      'Tocala despacio con el cifrado, fijate en qué nota del acorde apoya en cada cambio y después llevala a otras tonalidades. ' +
      'Es una cita para estudiar cómo se ata la melodía con la armonía; no la tomes como molde: sacá lo que te sirva y armá la tuya.',
  };
});

export const citaInfo = (id: string): CitaInfo | undefined => INFO[id];
export const fraseCitadaById = (id: string): Lick | undefined => FRASES_CITADAS_LICKS.find((l) => l.id === id);
