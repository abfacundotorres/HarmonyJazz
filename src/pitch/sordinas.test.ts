import { describe, expect, it } from 'vitest';
import { freqToMidi } from '../theory/notes';
import { AJUSTE_SORDINA, minRmsDe } from './sordina';
import { SORDINAS, sintetizar } from './timbres';
import { detectPitchAmplio, MUESTRAS_AMPLIO } from './yin';

const SR = 48000;
// de Mi3 a Re6 en concierto, pasando por las notas que más se tocan
const NOTAS = [164.81, 220, 293.66, 392, 523.25, 698.46, 880, 1174.66];

const detectar = (f: number, s: (typeof SORDINAS)[number], opc: { nivel?: number; semilla?: number } = {}) => {
  const r = detectPitchAmplio(sintetizar(f, SR, MUESTRAS_AMPLIO, s, opc), SR, { minRms: minRmsDe(s) });
  return r && r.clarity > 0.85 ? r : null;
};

describe('detección con sordinas (timbres sintetizados, no grabaciones)', () => {
  for (const s of SORDINAS) {
    it(`${s}: reconoce todas las notas del registro de la trompeta`, () => {
      for (const f of NOTAS) {
        const r = detectar(f, s);
        expect(r, `${s} ${f}`).not.toBeNull();
        expect(Math.abs(freqToMidi(r!.freq) - freqToMidi(f)), `${s} ${f} → ${r!.freq}`).toBeLessThan(0.3);
      }
    });
  }

  it('sigue reconociendo con otra semilla de ruido y a mitad de volumen (cup, harmon)', () => {
    for (const s of ['cup', 'harmon'] as const) {
      for (const semilla of [2, 3, 4]) {
        for (const f of NOTAS) {
          const r = detectar(f, s, { semilla, nivel: 0.6 });
          expect(r, `${s} ${f}`).not.toBeNull();
          expect(Math.abs(freqToMidi(r!.freq) - freqToMidi(f))).toBeLessThan(0.3);
        }
      }
    }
  });

  it('el harmon no se lee una octava abajo (el wah modula la amplitud)', () => {
    for (const f of [196, 207.65, 220, 233.08, 246.94, 261.63]) {
      const r = detectar(f, 'harmon')!;
      expect(Math.abs(freqToMidi(r.freq) - freqToMidi(f)), `${f} → ${r.freq}`).toBeLessThan(0.3);
    }
  });

  it('la sordina de práctica sólo se oye si se le baja el umbral', () => {
    const b = sintetizar(392, SR, MUESTRAS_AMPLIO, 'practica');
    expect(detectPitchAmplio(b, SR)).toBeNull();
    expect(detectPitchAmplio(b, SR, { minRms: AJUSTE_SORDINA.practica.minRms })).not.toBeNull();
  });

  it('con el umbral más bajo, el ruido de fondo y el zumbido de la red no pasan por notas', () => {
    const minRms = AJUSTE_SORDINA.practica.minRms;
    let sem = 12345;
    const azar = () => ((sem = (Math.imul(sem, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
    const ruido = new Float32Array(MUESTRAS_AMPLIO).map(() => 0.004 * azar());
    const zumbido = new Float32Array(MUESTRAS_AMPLIO).map((_, i) => 0.006 * (Math.sin((2 * Math.PI * 50 * i) / SR) + 0.5 * Math.sin((2 * Math.PI * 100 * i) / SR) + 0.3 * Math.sin((2 * Math.PI * 150 * i) / SR)));
    const sala = new Float32Array(MUESTRAS_AMPLIO).map(() => azar() * 0.01);
    for (const b of [ruido, zumbido, sala]) {
      const r = detectPitchAmplio(b, SR, { minRms });
      expect(r === null || r.clarity <= 0.85, `${r?.freq} ${r?.clarity}`).toBe(true);
    }
  });

  it('los ajustes son coherentes: cuanto más apagada la sordina, menor el umbral', () => {
    expect(minRmsDe(undefined)).toBe(AJUSTE_SORDINA.ninguna.minRms);
    expect(minRmsDe('practica')).toBeLessThan(minRmsDe('harmon'));
    expect(minRmsDe('harmon')).toBeLessThan(minRmsDe('ninguna'));
  });
});
