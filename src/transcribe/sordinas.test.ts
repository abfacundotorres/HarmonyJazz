import { describe, expect, it } from 'vitest';
import { midiToHz } from './fft';
import { detectNotes } from './pitch';
import { opcionesSolista } from './solista';
import { SORDINAS, sintetizar } from '../pitch/timbres';

const SR = 11025;
const NOTAS = [55, 60, 64, 67, 72, 76, 79, 84]; // de Sol2... en concierto: de G3 a C6 sería 55–84

/** Una melodía de notas de 0,5 s con silencio entre medio, con el timbre de cada sordina. */
function melodia(sordina: (typeof SORDINAS)[number]) {
  const nota = Math.round(0.5 * SR);
  const hueco = Math.round(0.15 * SR);
  const x = new Float32Array(NOTAS.length * (nota + hueco) + SR / 2);
  NOTAS.forEach((m, k) => {
    const s = sintetizar(midiToHz(m), SR, nota, sordina, { semilla: k + 1 });
    const a = k * (nota + hueco) + Math.round(0.1 * SR);
    for (let i = 0; i < nota; i++) x[a + i] = s[i] * Math.min(1, i / 300) * Math.min(1, (nota - i) / 300);
  });
  return x;
}

describe('transcribir notas con sordinas (timbres sintetizados)', () => {
  for (const s of SORDINAS) {
    it(`${s}: encuentra cada nota de la melodía en su altura`, () => {
      const x = melodia(s);
      const notas = detectNotes(x, SR, 0, x.length / SR, opcionesSolista({ inst: 'trompetaSordina', decae: false }));
      const midis = notas.map((n) => n.midi);
      for (const m of NOTAS) expect(midis, `${s}: falta ${m} en ${midis.join(',')}`).toContain(m);
      // y nada de octavas ni notas de más
      expect(midis.filter((m) => !NOTAS.includes(m)), `${s}: sobran ${midis.join(',')}`).toEqual([]);
    });
  }
});

describe('el ajuste para sordinas no cambia lo de siempre', () => {
  it('sin sordina, el detector de siempre sigue leyendo bien (trompeta abierta)', () => {
    const x = melodia('ninguna');
    const midis = detectNotes(x, SR, 0, x.length / SR, opcionesSolista({ inst: 'trompeta', decae: false })).map((n) => n.midi);
    for (const m of NOTAS) expect(midis).toContain(m);
  });
  it('el ajuste de sordina es sólo del preset de sordina', () => {
    expect(opcionesSolista({ inst: 'trompeta', decae: false }).armonicos).toBeUndefined();
    expect(opcionesSolista({ inst: 'trompetaSordina', decae: false }).armonicos).toBe(16);
  });
  it('sin el ajuste, el harmon grave se lee mal (por eso existe el preset)', () => {
    const x = melodia('harmon');
    const midis = detectNotes(x, SR, 0, x.length / SR, opcionesSolista({ inst: 'trompeta', decae: false })).map((n) => n.midi);
    expect(NOTAS.every((m) => midis.includes(m))).toBe(false);
  });
});
