import { describe, expect, it } from 'vitest';
import { compasesDesparejos, resumirDesvios, textoDesvio, type Ataque } from './desvios';

const mk = (chorus: number, compas: number, ms: number): Ataque => ({ chorus, compas, ms });

describe('resumirDesvios', () => {
  it('con pocos ataques no resume', () => {
    expect(resumirDesvios([mk(0, 0, 10)])).toBeNull();
  });
  it('un desvío parejo es latencia: el relativo queda en cero', () => {
    const a = Array.from({ length: 16 }, (_, i) => mk(i % 2, i % 4, 90));
    const r = resumirDesvios(a)!;
    expect(r.general).toBe(90);
    expect(r.dispersion).toBe(0);
    expect(r.porCompas.every((f) => f.ms === 0)).toBe(true);
    expect(compasesDesparejos(r)).toEqual([]);
  });
  it('detecta el compás en que se atrasa y la tendencia a apurar entre coros', () => {
    const a: Ataque[] = [];
    for (let c = 0; c < 3; c++) for (let b = 0; b < 4; b++) for (let k = 0; k < 2; k++) a.push(mk(c, b, 50 - c * 40 + (b === 2 ? 60 : 0)));
    const r = resumirDesvios(a)!;
    expect(r.tendencia!).toBeLessThan(-30);
    expect(compasesDesparejos(r)[0].clave).toBe(2);
  });
  it('textoDesvio', () => {
    expect(textoDesvio(10)).toBe('en tiempo');
    expect(textoDesvio(60)).toBe('atrás 60 ms');
    expect(textoDesvio(-60)).toBe('adelante 60 ms');
  });
});
