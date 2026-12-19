import { describe, expect, it } from 'vitest';
import { detectPitch, detectPitchAmplio, MUESTRAS_AMPLIO, NoteTracker } from './yin';
import { freqToMidi } from '../theory/notes';

const SR = 48000;

/** Señal tipo metal: fundamental + armónicos fuertes (la trompeta tiene armónicos 2-4 muy presentes). */
function brassy(freq: number, n = 2048, noise = 0) {
  const b = new Float32Array(n);
  const amps = [1, 0.9, 0.7, 0.5, 0.35, 0.2];
  for (let i = 0; i < n; i++) {
    let v = 0;
    amps.forEach((a, k) => (v += a * Math.sin((2 * Math.PI * freq * (k + 1) * i) / SR)));
    b[i] = 0.2 * v + noise * (Math.random() * 2 - 1);
  }
  return b;
}

describe('YIN', () => {
  for (const f of [164.81, 233.08, 349.23, 466.16, 698.46, 1046.5]) {
    it(`detecta ${f} Hz con armónicos y ruido`, () => {
      const r = detectPitch(brassy(f, 2048, 0.02), SR)!;
      expect(r).not.toBeNull();
      expect(Math.abs(freqToMidi(r.freq) - freqToMidi(f))).toBeLessThan(0.1); // < 10 cents
    });
  }

  it('devuelve null con silencio', () => {
    expect(detectPitch(new Float32Array(2048), SR)).toBeNull();
  });

  it('devuelve null con ruido blanco', () => {
    const b = new Float32Array(2048).map(() => (Math.random() * 2 - 1) * 0.3);
    expect(detectPitch(b, SR)).toBeNull();
  });
});

describe('NoteTracker', () => {
  it('emite una nota cuando se estabiliza', () => {
    const t = new NoteTracker(50, 80);
    expect(t.push(62.1, 0)).toEqual({});
    expect(t.push(61.9, 30)).toEqual({});
    expect(t.push(62.0, 60)).toEqual({ on: 62 });
    expect(t.push(62.0, 90)).toEqual({});
    expect(t.push(null, 100)).toEqual({});
    expect(t.push(null, 200)).toEqual({ off: true });
  });
});

/** Señal con los armónicos que se pidan (la amplitud del primero puede ser casi nula: los pedales de la trompeta suenan así). */
function conArmonicos(freq: number, amps: number[], n: number, sr = SR) {
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    amps.forEach((a, k) => (v += a * Math.sin((2 * Math.PI * freq * (k + 1) * i) / sr)));
    b[i] = 0.15 * v + 0.01 * (Math.random() * 2 - 1);
  }
  return b;
}

describe('pedales y contrapedales', () => {
  // concierto: pedal de Si♭2 (116,5) a Mi2 (82,4); contrapedales Si♭1 (58,3), Mi1 (41,2) y Si♭0 (29,1)
  const graves = [116.54, 98, 82.41, 58.27, 49, 41.2, 29.14];
  for (const f of graves) {
    for (const [nombre, amps] of [['completo', [1, 0.9, 0.7, 0.5, 0.35, 0.2]], ['con el 2.º armónico más fuerte', [0.4, 1, 0.8, 0.5, 0.3, 0.2]], ['casi sin fundamental', [0.05, 1, 0.9, 0.6, 0.4, 0.25]]] as const) {
      for (const sr of [44100, 48000]) {
        it(`detecta ${f} Hz (${nombre}, ${sr} Hz de muestreo)`, () => {
          const r = detectPitchAmplio(conArmonicos(f, [...amps], MUESTRAS_AMPLIO, sr), sr)!;
          expect(r, `${f}`).not.toBeNull();
          expect(Math.abs(freqToMidi(r.freq) - freqToMidi(f)), `${f} detectó ${r.freq}`).toBeLessThan(0.25); // < 25 cents
        });
      }
    }
  }

  it('las notas normales siguen igual: nada de octavas falsas hacia abajo', () => {
    for (const f of [164.81, 196, 233.08, 293.66, 349.23, 466.16, 587.33, 698.46, 880, 1046.5]) {
      for (const amps of [[1, 0.9, 0.7, 0.5, 0.35, 0.2], [0.4, 1, 0.8, 0.5, 0.3, 0.2], [1, 0.1, 0.05]]) {
        const r = detectPitchAmplio(conArmonicos(f, amps, MUESTRAS_AMPLIO), SR)!;
        expect(r, `${f}`).not.toBeNull();
        expect(Math.abs(freqToMidi(r.freq) - freqToMidi(f)), `${f} detectó ${r.freq}`).toBeLessThan(0.1);
      }
    }
  });

  it('con silencio o ruido no detecta nada', () => {
    expect(detectPitchAmplio(new Float32Array(MUESTRAS_AMPLIO), SR)).toBeNull();
    expect(detectPitchAmplio(new Float32Array(MUESTRAS_AMPLIO).map(() => (Math.random() * 2 - 1) * 0.3), SR)).toBeNull();
  });
});
