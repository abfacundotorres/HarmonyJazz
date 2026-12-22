import { describe, expect, it } from 'vitest';
import { NOTAS_BLEED, veredictoPrueba } from './bleed';

describe('prueba de auriculares', () => {
  it('sin notas detectadas con el acompañamiento sonando, está limpio', () => {
    expect(veredictoPrueba(0, true).estado).toBe('limpio');
    expect(veredictoPrueba(NOTAS_BLEED - 1, true).estado).toBe('limpio');
  });
  it('con varias notas detectadas en silencio, capta el acompañamiento', () => {
    const r = veredictoPrueba(NOTAS_BLEED, true);
    expect(r.estado).toBe('capta');
    expect(r.mensaje).toMatch(/auriculares/);
  });
  it('si el acompañamiento no sonó, la prueba no vale', () => {
    expect(veredictoPrueba(10, false).estado).toBe('sin-acompañamiento');
  });
});
