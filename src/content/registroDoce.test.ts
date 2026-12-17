import { describe, expect, it } from 'vitest';
import { midi } from '../theory/notes';
import { FIXTURE_LICKS } from '../exercises/fixtures';
import { FRASES_ARBAN } from './arban';
import { lickEnDoce, tonalidadesDoce } from './lickDoce';
import { lickInKey } from './licks';

// registro típico de la trompeta en Si♭ (en concierto): Mi3 a Si♭5
const opt = { low: 52, high: 82 };

describe('las frases incluidas en las doce tonalidades', () => {
  for (const l of [...FIXTURE_LICKS, ...FRASES_ARBAN]) {
    it(`«${l.id}» cabe en el registro en todas las tonalidades y queda entera`, () => {
      const base = lickInKey(l, l.key, opt).notes.filter((n) => n.pitch);
      const ancho = Math.max(...base.map((n) => midi(n.pitch!))) - Math.min(...base.map((n) => midi(n.pitch!)));
      for (const k of tonalidadesDoce(l.key, 'cuartas')) {
        const ms = lickInKey(l, k, opt).notes.filter((n) => n.pitch).map((n) => midi(n.pitch!));
        expect(ms.length, `${l.id} en ${k}`).toBe(base.length);
        // transportar no cambia el ancho de la frase
        expect(Math.max(...ms) - Math.min(...ms), `${l.id} en ${k}`).toBe(ancho);
        // si la frase cabe en el registro, tiene que caber en todas las tonalidades (con 3 semitonos de margen)
        if (ancho <= opt.high - opt.low - 6) {
          expect(Math.min(...ms), `${l.id} en ${k}`).toBeGreaterThanOrEqual(opt.low - 3);
          expect(Math.max(...ms), `${l.id} en ${k}`).toBeLessThanOrEqual(opt.high + 3);
        }
      }
    });
    it(`«${l.id}» en las doce: una melodía por tonalidad, sin salirse de la grilla`, () => {
      const d = lickEnDoce(l, l.key, 'semitonos', 1, opt);
      expect(d.claves).toHaveLength(12);
      expect(d.chart.bars).toBe(d.compasesPorClave * 12);
    });
  }
});
