import { describe, expect, it } from 'vitest';
import { FORMAS } from '../exercises/generators';
import { MANERAS_DE_PRACTICAR, PRACTICA_FORMAS, SECUENCIA_DE_ESTUDIO } from './formasPractica';

describe('cómo practicar las formas', () => {
  it('cada forma tiene qué trabaja, para qué sirve y al menos 3 pasos', () => {
    for (const f of FORMAS) {
      const p = PRACTICA_FORMAS[f.id];
      expect(p.trabaja.length).toBeGreaterThan(20);
      expect(p.sirve.length).toBeGreaterThan(20);
      expect(p.pasos.length).toBeGreaterThanOrEqual(3);
      expect(new Set(p.pasos).size).toBe(p.pasos.length);
    }
  });
  it('hay maneras generales y secuencia sin repetir', () => {
    expect(MANERAS_DE_PRACTICAR.length).toBeGreaterThanOrEqual(6);
    expect(new Set(MANERAS_DE_PRACTICAR.map((m) => m.titulo)).size).toBe(MANERAS_DE_PRACTICAR.length);
    expect(SECUENCIA_DE_ESTUDIO.length).toBeGreaterThan(3);
  });
});
