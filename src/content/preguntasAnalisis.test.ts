import { describe, expect, it } from 'vitest';
import { parseChart } from '../theory/chart';
import { mapaArmonico } from './mapaArmonico';
import { preguntaAnalisis } from './preguntasAnalisis';

const mapa = mapaArmonico(parseChart('Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7'), { tonica: { pc: 0, menor: false } });

describe('preguntaAnalisis', () => {
  it('genera preguntas válidas: la correcta está entre las opciones, sin repetidas', () => {
    for (let k = 0; k < 300; k++) {
      const r = preguntaAnalisis(mapa);
      expect(r).not.toBeNull();
      const { q } = r!;
      expect(q.opciones.length).toBeGreaterThanOrEqual(3);
      expect(new Set(q.opciones).size).toBe(q.opciones.length);
      expect(q.acierto).toBeGreaterThanOrEqual(0);
      expect(q.explicacion.length).toBeGreaterThan(5);
    }
  });
  it('una pregunta de centro tiene como correcta el centro del hallazgo', () => {
    let visto = false;
    for (let k = 0; k < 300 && !visto; k++) {
      const { q } = preguntaAnalisis(mapa)!;
      if (q.texto.includes('centro tonal')) {
        visto = true;
        expect(['C', 'Dm', 'G', 'D']).toContain(q.opciones[q.acierto]);
      }
    }
    expect(visto).toBe(true);
  });
  it('sin hallazgos no hay pregunta', () => {
    expect(preguntaAnalisis(mapaArmonico(parseChart('Cmaj7 | Cmaj7')))).toBeNull();
  });
});
