import { describe, expect, it } from 'vitest';
import { sanitizeKey } from '../state/sanitize';
import { detectNotes } from './pitch';
import { DECAE_DB, DEFAULT_SOLISTA, opcionesSolista, SOLISTAS } from './solista';

describe('trompeta con pedales y contrapedales', () => {
  it('busca desde ~28 Hz y no cambia lo que la trompeta común busca', () => {
    expect(opcionesSolista({ inst: 'trompetaPedal', decae: false })).toEqual({ fmin: 28, fmax: 1250 });
    expect(opcionesSolista(DEFAULT_SOLISTA)).toEqual({ fmin: 155, fmax: 1250 });
    expect(sanitizeKey('solista', { inst: 'trompetaPedal' })).toEqual({ inst: 'trompetaPedal' });
  });
  const SR = 11025;
  const senal = (f: number, amps: number[]) => {
    const x = new Float32Array(Math.floor(SR * 1.2));
    for (let i = 0; i < x.length; i++) {
      let v = 0;
      amps.forEach((a, k) => (v += a * Math.sin((2 * Math.PI * f * (k + 1) * i) / SR)));
      x[i] = 0.2 * v;
    }
    return x;
  };
  it('detecta pedales y contrapedales (también con la fundamental casi ausente) y las notas normales siguen bien', () => {
    // [frecuencia, MIDI de concierto]: Si♭0, Mi1, Si♭1, Mi2, Si♭2 (pedal), Mi3, Si♭3, Fa4, Do6
    for (const [f, m] of [[29.14, 22], [41.2, 28], [58.27, 34], [82.41, 40], [116.54, 46], [164.81, 52], [233.08, 58], [349.23, 65], [1046.5, 84]] as const) {
      for (const amps of [[1, 0.9, 0.7, 0.5, 0.35, 0.2], [0.1, 1, 0.8, 0.5, 0.3, 0.2]]) {
        const n = detectNotes(senal(f, amps), SR, 0, 1.2, opcionesSolista({ inst: 'trompetaPedal', decae: false }));
        expect(n.length, `${f}`).toBeGreaterThan(0);
        expect(Math.round(n[0].midi), `${f}`).toBe(m);
      }
    }
  });
  it('con la trompeta común el pedal no se reconoce (queda en un armónico): por eso existe la opción', () => {
    const n = detectNotes(senal(58.27, [1, 0.9, 0.7, 0.5, 0.35, 0.2]), SR, 0, 1.2, opcionesSolista(DEFAULT_SOLISTA));
    expect(n.every((q) => Math.round(q.midi) !== 34)).toBe(true);
  });
});

describe('aislar solista', () => {
  it('la trompeta conserva el rango de siempre y no descarta nada por defecto', () => {
    expect(opcionesSolista(DEFAULT_SOLISTA)).toEqual({ fmin: 155, fmax: 1250 });
  });

  it('cada saxo busca en su registro de concierto, del más agudo al más grave', () => {
    expect(SOLISTAS.saxAlto.fmin).toBeGreaterThan(SOLISTAS.saxTenor.fmin);
    expect(SOLISTAS.saxTenor.fmin).toBeGreaterThan(SOLISTAS.saxBaritono.fmin);
    expect(SOLISTAS.saxAlto.fmax).toBeGreaterThan(SOLISTAS.saxTenor.fmax);
    expect(SOLISTAS.saxTenor.fmax).toBeGreaterThan(SOLISTAS.saxBaritono.fmax);
  });

  it('con «decae» pasa el umbral de caída al detector', () => {
    expect(opcionesSolista({ inst: 'saxTenor', decae: true })).toEqual({ fmin: 100, fmax: 700, decayDb: DECAE_DB });
  });

  it('el validador sólo acepta instrumentos conocidos y booleanos', () => {
    expect(sanitizeKey('solista', { inst: 'saxTenor', decae: true })).toEqual({ inst: 'saxTenor', decae: true });
    expect(sanitizeKey('solista', { inst: 'tuba', decae: 'si' })).toEqual({});
    expect(sanitizeKey('solista', 7)).toBeNull();
  });
});
