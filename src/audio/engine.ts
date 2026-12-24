import * as Tone from 'tone';
import { BASS_KITS, DRUM_KITS, PIANO_KITS, type BassKit, type DrumKitId, type PianoKit } from './kits';
import { barLen, beatsPerBar, Chart, pulseLen } from '../theory/chart';
import { midi, midiToFreq, mod, pc } from '../theory/notes';
import type { Chord } from '../theory/chords';
import type { MelNote } from '../exercises/generators';
import { registerStop } from './stopAll';
import { registerAcciones, setSonando } from './sonando';
import { defaultMixer, STRIPS, type Mixer, type StripId } from './mixer';
import { armarFinal, segundosAcorde, segundosFrenando, type Silencio, tramoIntro } from './arreglo';
import { buildVoicing } from '../theory/voicings';
import { Ramp, rampTempo } from './ramp';
import { barPlan, type MetroOpts } from './metronomePlan';
import { type HitKind, hasRealBase, renderHit, setRealBase, type SoundParams, splitReal, type VoiceId } from './metroVoices';
import type { SwingBeat } from './pendulum';
import { bassLine, compLine, CompState, DrumVoice, drumLine, effectiveSwing, feelOf, meterStyle, octavasParaBajo, mulberry32, newCompState, Rng, Style, usaEscobillas } from './patterns';

export interface Mix {
  piano: boolean;
  bass: boolean;
  drums: boolean;
  melody: boolean;
  /** Sólo el pedal de hi-hat en 2 y 4 (metrónomo de jazz). Ignora piano/bajo/batería. */
  metronome: boolean;
}

/** swing = walking en 4; two = bajo en 2; ballad = ride suave y piano sostenido; bossa = corcheas rectas; latin = tumbao, montuno y clave. */
export type { Style };

/** "phone" compensa la falta de graves de un altavoz chico; "normal" es la respuesta completa (auriculares, parlantes). */
export type OutputMode = 'phone' | 'normal';
export type { BassKit, PianoKit, DrumKitId };
export { BASS_KITS, PIANO_KITS, DRUM_KITS };

export const STYLE_LABEL: Record<Style, string> = {
  swing: 'Swing (walking)',
  two: 'Swing en 2',
  slow: 'Swing lento (blues)',
  bebop: 'Swing rápido (bebop)',
  shuffle: 'Shuffle (blues en tresillo)',
  funk: 'Jazz-funk (corcheas rectas)',
  ballad: 'Balada',
  balladRide: 'Balada con ride',
  balladBrush: 'Balada con escobillas',
  bossa: 'Bossa nova',
  samba: 'Samba',
  latin: 'Latin (clave y montuno)',
  basie: 'Swing Basie (guitarra en negras)',
  charleston: 'Swing en 2 con Charleston',
  swingBrush: 'Swing con escobillas',
  stoptime: 'Stop-time (sólo el 1)',
  balladRoll: 'Balada con piano repicado y escobillas',
  balladWalk: 'Balada con bajo caminando',
  bebopBombs: 'Bebop con bombas',
};

export interface PlayOptions {
  chart: Chart;
  tempo: number;
  /** Cantidad de swing que pide el usuario (0,5 = recto … 0,72); la relación real depende además del tempo. */
  swing: number;
  style: Style;
  countIn: boolean;
  /** Melodía de guía en concierto (se toca en cada chorus). */
  melody?: MelNote[];
  /** Una melodía distinta para cada vuelta (al terminar la lista, vuelve a empezar). Si está, suena en lugar de `melody`. */
  melodias?: MelNote[][];
  mix: Mix;
  /** Quién inició la reproducción (para que la UI resalte sólo ese reproductor). */
  owner?: string;
  /** Subir el tempo solo: `step` bpm cada `every` vueltas, hasta `max`. */
  ramp?: Ramp;
  /** Si está, suena esta cantidad de coros y se detiene solo al terminar el último (una toma completa). */
  choruses?: number;
  /** Se llama cuando se detiene solo al terminar los `choruses`. */
  onEnd?: () => void;
  /** Antes de la primera vuelta, los últimos cuatro compases de la forma. */
  intro?: boolean;
  /** Al terminar los `choruses` (o cuando se pide con `pedirFinal`), un final: la última frase repetida y el acorde de reposo. */
  final?: boolean;
  /** Tonalidad del tema en concierto, para saber dónde termina. */
  tono?: { key: string; menor: boolean };
  /** Compases en que la banda se calla. */
  silencio?: Silencio;
  /** Si está, el play-along sigue sonando al cambiar de pantalla y la barra flotante lo muestra con este nombre. */
  label?: string;
  /** Dirección para volver al tema desde la barra flotante. */
  href?: string;
}

export interface Position {
  owner?: string;
  chorus: number;
  bar: number;
  chordIndex: number;
  /** tiempo dentro del compás, 0..3; -1 durante la cuenta. */
  beat: number;
  countIn: boolean;
  /** Tempo de esta vuelta (cambia si se pidió subirlo solo). */
  tempo?: number;
  /** Nota de la melodía guía que acaba de empezar (índice entre las que suenan); sólo en los avisos de nota. */
  note?: number;
  /** Fuera de la forma: en la intro (que se avisa como cuenta previa) o en el final (con la última vuelta y compás −1). */
  parte?: 'intro' | 'final';
}

type Listener = (p: Position) => void;

/** Lo que el motor necesita de un instrumento: tanto los sintetizadores como los Sampler lo cumplen. */
/** Un banco de sonidos que se puede enchufar a un bus y soltar. */
interface Bank {
  connect(n: Tone.ToneAudioNode): unknown;
  disconnect(): unknown;
}

interface Voice {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  triggerAttackRelease(notes: any, duration: any, time?: number, velocity?: number): unknown;
  releaseAll?(time?: number): unknown;
}

/** Nivel base de la salida (dB) y niveles de cada instrumento; se ajustaron midiendo la salida real. */
const MASTER_DB = 15;
/** Base del volumen del usuario (después del compresor). El control actúa respecto de este valor. */
const BASE_TRIM_DB = 2;
/** Nivel de cada bus con instrumentos reales y con los sintetizadores de respaldo. */
const BUS_DB = {
  real: { piano: 2, bass: 1.5, horn: 7, drums: -4 },
  synth: { piano: -9, bass: -18, horn: -14, drums: 8 },
};
/** Procesamiento de la salida "phone": corte de graves inaudibles, presencia y armónicos del bajo. */
/** bassTrimDb: con el corte de graves más abajo (90 Hz) el bajo ocupa más margen; se baja para no recortar. */
const PHONE = { highpass: 90, presenceDb: 3, exciterDb: -10, drive: 2, bias: 0.3, bassTrimDb: -4 };

const SAMPLE_BASE = () => new URL('samples/', location.href.split('#')[0]).href;
/** Nota de Tone → archivo (los sostenidos del piano se renombraron: D#3 → Ds3). */
const PIANO_SAMPLES: Record<string, string> = Object.fromEntries(
  ['A2', 'C3', 'D#3', 'F#3', 'A3', 'C4', 'D#4', 'F#4', 'A4', 'C5', 'D#5', 'F#5', 'A5'].map((n) => [n, n.replace('#', 's') + '.mp3']),
);
/** Pianos de FluidR3: mismas notas que el de cola, con los nombres de bemol de las muestras (Eb3, Gb3…). */
const PIANO_FLAT_SAMPLES: Record<string, string> = Object.fromEntries(
  ['A2', 'C3', 'Eb3', 'Gb3', 'A3', 'C4', 'Eb4', 'Gb4', 'A4', 'C5', 'Eb5', 'Gb5', 'A5'].map((n) => [n, n + '.mp3']),
);
/** Ajuste de nivel (dB) de cada piano respecto del de cola, para que cambiar de piano no cambie el volumen. */
const PIANO_TRIM_DB: Record<PianoKit, number> = { salamander: 0, rhodes: -1, dx: -3, egrand: 0, bright: -1, jrhodes: -2, cola6: 0 };
/** Contrabajo real (Rubner 1958, pizzicato): tres intensidades × dos tomas; los nombres de archivo son «<capa><toma>_<nota>». */
const RUBNER_NOTAS = ['C1', 'Eb1', 'G1', 'Bb1', 'D2', 'F2', 'A2', 'C3', 'E3', 'G3', 'A3'];
const rubner = (capa: string, toma: number) => ({ dir: 'bass-rubner', release: 0.35, urls: Object.fromEntries(RUBNER_NOTAS.map((n) => [n, `${capa}${toma}_${n}.mp3`])) });
const RUBNER_DEFS = [
  { hasta: 0.74, tomas: [rubner('p', 1), rubner('p', 2)] },
  { hasta: 0.86, tomas: [rubner('m', 1), rubner('m', 2)] },
  { hasta: 1, tomas: [rubner('f', 1), rubner('f', 2)] },
];
/** Rhodes real (jRhodes3, 1977): tres capas de intensidad (suave, media y fuerte con «ladrido»). */
const RHODES_NOTAS = ['F1', 'B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'D4', 'F4', 'B4', 'E5'];
const rhodes = (capa: number) => ({ dir: 'piano-jrhodes', release: 0.5, urls: Object.fromEntries(RHODES_NOTAS.map((n) => [n, `${capa}_${n}.mp3`])) });
const RHODES_DEFS = [
  { hasta: 0.42, tomas: [rhodes(2)] },
  { hasta: 0.58, tomas: [rhodes(4)] },
  { hasta: 1, tomas: [rhodes(5)] },
];
/**
 * Piano de cola con seis capas de intensidad (Salamander: velocidades 2, 4, 6, 8, 10 y 12 del original). Cada capa se sube o se baja
 * para igualar su volumen medio al de la media (8): lo que cambia con la fuerza es el timbre; el nivel lo da la intensidad del golpe.
 */
const COLA_CAPA = (dir: string, db: number) => ({ dir, release: 1.2, db, urls: PIANO_SAMPLES });
const COLA6_DEFS = [
  { hasta: 0.28, tomas: [COLA_CAPA('piano-v2', 7.5)] },
  { hasta: 0.38, tomas: [COLA_CAPA('piano-soft', 3.3)] },
  { hasta: 0.48, tomas: [COLA_CAPA('piano-v6', 1.5)] },
  { hasta: 0.62, tomas: [COLA_CAPA('piano', 0)] },
  { hasta: 0.8, tomas: [COLA_CAPA('piano-v10', -1.6)] },
  { hasta: 1, tomas: [COLA_CAPA('piano-hard', -3.2)] },
];
const BASS_SAMPLES: Record<string, string> = Object.fromEntries(
  ['E1', 'G1', 'Bb1', 'Db2', 'E2', 'G2', 'Bb2', 'Db3', 'E3', 'G3'].map((n) => [n, n + '.mp3']),
);
const HORN_SAMPLES: Record<string, string> = Object.fromEntries(
  ['G3', 'Bb3', 'Db4', 'E4', 'G4', 'Bb4', 'Db5', 'E5', 'G5', 'Bb5', 'Db6'].map((n) => [n, n + '.mp3']),
);

/** Cantidad de variantes de cada golpe (carpeta samples/drums/). */
export const DRUM_GROUPS: Record<'ridepp' | 'ridemp' | 'rideff' | 'chick' | 'hatc' | 'kick' | 'ghost' | 'snare' | 'stick', number> = { ridepp: 2, ridemp: 5, rideff: 3, chick: 6, hatc: 6, kick: 5, ghost: 6, snare: 4, stick: 4 };
/** Variantes de cada golpe del kit de jazz real (carpeta samples/drums-virt/). */
export const DRUM_GROUPS_VIRT: typeof DRUM_GROUPS = { ridepp: 4, ridemp: 4, rideff: 4, chick: 6, hatc: 6, kick: 5, ghost: 6, snare: 4, stick: 4 };
type DrumGroup = keyof typeof DRUM_GROUPS;
/** Ganancia (dB) de cada grupo respecto de la muestra original; se ajustó midiendo cada golpe. */
const DRUM_DB: Record<DrumGroup, number> = { ridepp: 0, ridemp: 0, rideff: -2, chick: 0, hatc: -3, kick: 0, ghost: 0, snare: -2, stick: -1 };

/**
 * Kit de batería con muestras reales (Salamander Drumkit). Cada golpe tiene varias variantes que se
 * alternan para no sonar a "ametralladora" y la intensidad elige el grupo (ride suave / medio / fuerte,
 * golpe fantasma o acento de caja).
 */
class DrumKit {
  private buffers: Partial<Record<DrumGroup, Tone.ToneAudioBuffer[]>> = {};
  private lastIdx: Partial<Record<DrumGroup, number>> = {};
  loaded = false;
  /** Carácter del kit: afinación (velocidad de reproducción) y un filtro que apaga los agudos. */
  private rate = 1;
  private tone: Tone.Filter;
  private level = 1;
  constructor(out: Tone.ToneAudioNode, private dir = 'drums', private extraDb: Partial<Record<DrumGroup, number>> = {}, private groups: Record<DrumGroup, number> = DRUM_GROUPS) {
    this.tone = new Tone.Filter({ type: 'lowpass', frequency: 20000, rolloff: -12 }).connect(out);
  }

  setCharacter(kit: DrumKitId) {
    const c = { natural: { rate: 1, lp: 20000, db: 0 }, seco: { rate: 1.1, lp: 20000, db: -1 }, calido: { rate: 0.92, lp: 4800, db: 1.5 }, escobillas: { rate: 1, lp: 9000, db: 0 }, virtuosity: { rate: 1, lp: 20000, db: 0 } }[kit];
    this.rate = c.rate;
    this.tone.frequency.value = c.lp;
    this.level = Tone.dbToGain(c.db);
  }

  async load(baseUrl: string): Promise<void> {
    const jobs: Promise<void>[] = [];
    for (const [g, n] of Object.entries(this.groups) as [DrumGroup, number][]) {
      for (let i = 1; i <= n; i++) {
        jobs.push(Tone.ToneAudioBuffer.fromUrl(`${baseUrl}${this.dir}/${g}_${i}.mp3`).then((b) => void (this.buffers[g] = [...(this.buffers[g] ?? []), b])));
      }
    }
    await Promise.all(jobs);
    this.loaded = true;
  }

  private groupOf(voice: DrumVoice, vel: number): DrumGroup {
    if (voice === 'ride') return vel < 0.45 ? 'ridepp' : vel < 0.72 ? 'ridemp' : 'rideff';
    return voice;
  }

  /** Devuelve false si el kit no está cargado (el motor usa entonces los sintetizadores). */
  hit(voice: DrumVoice, time: number, vel: number): boolean {
    if (!this.loaded) return false;
    const group = this.groupOf(voice, vel);
    const list = this.buffers[group];
    if (!list || list.length === 0) return false;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === this.lastIdx[group]) i = (i + 1) % list.length;
    this.lastIdx[group] = i;
    const src = new Tone.ToneBufferSource({ url: list[i] });
    src.playbackRate.value = this.rate * (1 + (Math.random() - 0.5) * 0.03); // cada golpe un poco distinto, como una mano real
    const gain = new Tone.Gain(Tone.dbToGain(DRUM_DB[group] + (this.extraDb[group] ?? 0)) * this.level * Math.pow(Math.max(0.05, vel), 1.1)).connect(this.tone);
    src.connect(gain);
    src.onended = () => {
      src.dispose();
      gain.dispose();
    };
    src.start(time);
    return true;
  }
}

/**
 * Piano de tres capas de velocidad (Salamander: 4 = suave, 8 = media, 12 = fuerte). Un acorde tocado flojo suena
 * apagado y uno fuerte suena brillante, en vez de ser siempre la misma muestra más o menos fuerte. Cada capa se
 * iguala en volumen a la media (la suave se sube, la fuerte se baja) para que cambie el timbre y no el nivel.
 * Las capas suave y fuerte cargan en segundo plano; mientras tanto (o si fallan) todo suena con la media.
 */
const LAYER_SOFT_BELOW = 0.5;
const LAYER_HARD_FROM = 0.8;
const LAYER_GAIN = { soft: 1.5, hard: 0.7 };
/**
 * Un instrumento con varias capas de intensidad y varias tomas por nota (round-robin): según la fuerza del golpe se elige la capa y
 * las tomas se alternan, para que dos golpes seguidos de la misma nota no suenen idénticos.
 */
interface CapaMulti { hasta: number; samplers: Tone.Sampler[] }
class MultiSampler implements Voice {
  private rr = 0;
  constructor(private capas: CapaMulti[]) {}
  triggerAttackRelease(notes: unknown, duration: unknown, time?: number, velocity = 0.8) {
    const capa = this.capas.find((c) => velocity <= c.hasta) ?? this.capas[this.capas.length - 1];
    const s = capa.samplers[this.rr++ % capa.samplers.length];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return s.triggerAttackRelease(notes as any, duration as any, time, velocity);
  }
  releaseAll(time?: number) {
    for (const c of this.capas) for (const s of c.samplers) s.releaseAll(time);
  }
  connect(n: Tone.ToneAudioNode) {
    for (const c of this.capas) for (const s of c.samplers) s.connect(n);
  }
  disconnect() {
    for (const c of this.capas) for (const s of c.samplers) s.disconnect();
  }
  /** Baja todas las muestras; si alguna falla (o tarda demasiado), rechaza y libera lo que se había creado. */
  static async cargar(defs: { hasta: number; tomas: { dir: string; urls: Record<string, string>; release: number; db?: number }[] }[], base: string, volumeDb = 0): Promise<MultiSampler> {
    const creados: Tone.Sampler[] = [];
    const capas = defs.map((d) =>
      d.tomas.map((t) => new Promise<Tone.Sampler>((res, rej) => {
        const s: Tone.Sampler = new Tone.Sampler({ urls: t.urls, baseUrl: base + t.dir + '/', release: t.release, onload: () => res(s), onerror: rej });
        s.volume.value = volumeDb + (t.db ?? 0);
        creados.push(s);
      })),
    );
    try {
      const listo = await Promise.race([
        Promise.all(capas.map((c) => Promise.all(c))),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('muestras sin cargar')), 20000)),
      ]);
      return new MultiSampler(listo.map((samplers, i) => ({ hasta: defs[i].hasta, samplers })));
    } catch (e) {
      creados.forEach((s) => s.dispose());
      throw e;
    }
  }
}
class LayeredPiano implements Voice {
  private soft: Tone.Sampler | null = null;
  private hard: Tone.Sampler | null = null;
  constructor(private mid: Tone.Sampler, private out: Tone.ToneAudioNode) {}

  /** Carga las capas extra sin bloquear: si una falla, se queda sin ella. */
  loadLayers(baseUrl: string): void {
    const make = (dir: string, set: (s: Tone.Sampler) => void) => {
      const s = new Tone.Sampler({
        urls: PIANO_SAMPLES,
        baseUrl: baseUrl + dir + '/',
        release: 1.2,
        onload: () => {
          s.connect(this.out);
          set(s);
        },
        onerror: () => s.dispose(),
      });
    };
    make('piano-soft', (s) => (this.soft = s));
    make('piano-hard', (s) => (this.hard = s));
  }

  triggerAttackRelease(notes: unknown, duration: unknown, time?: number, velocity = 0.8) {
    let layer: Tone.Sampler = this.mid;
    let v = velocity;
    if (velocity < LAYER_SOFT_BELOW && this.soft) {
      layer = this.soft;
      v = Math.min(1, velocity * LAYER_GAIN.soft);
    } else if (velocity >= LAYER_HARD_FROM && this.hard) {
      layer = this.hard;
      v = velocity * LAYER_GAIN.hard;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return layer.triggerAttackRelease(notes as any, duration as any, time, v);
  }

  releaseAll(time?: number) {
    this.mid.releaseAll(time);
    this.soft?.releaseAll(time);
    this.hard?.releaseAll(time);
  }
}

class Instruments {
  /** Los tres instrumentos que pasan a ser reales cuando cargan las muestras. */
  piano: Voice;
  bass: Voice;
  horn: Voice;
  ride: Tone.MetalSynth;
  hat: Tone.MetalSynth;
  kick: Tone.MembraneSynth;
  snare: Tone.NoiseSynth;
  drums: DrumKit;
  /** Kit de jazz real (Virtuosity Drums): se baja la primera vez que se elige. */
  drumsVirt: DrumKit;
  private virtCarga: Promise<void> | null = null;
  private brush: Tone.NoiseSynth;
  private sweep: Tone.NoiseSynth;
  private drumKitId: DrumKitId = 'natural';
  /** Sintetizador para las notas de referencia del afinador (sostenido y estable). */
  lead: Tone.MonoSynth;
  click: Tone.Synth;
  reverb: Tone.Reverb;
  /** Ganancia fija antes del compresor. */
  master: Tone.Volume;
  /** Volumen del usuario, después del compresor: así sube el nivel de verdad en lugar de ser aplastado. */
  trim: Tone.Volume;
  /** Ecualizador y volumen del usuario de cada instrumento (y de la mezcla general), después de su bus. */
  private strips = {} as Record<StripId, { eq: Tone.EQ3; vol: Tone.Volume }>;
  private pianoBus: Tone.Volume;
  private bassBus: Tone.Volume;
  private hornBus: Tone.Volume;
  private drumBus: Tone.Volume;
  private hp: Tone.Filter;
  private presence: Tone.Filter;
  private exciter: Tone.Volume;
  private bassBase = 0;
  private pianoKits: Partial<Record<PianoKit, Voice>> = {};
  private pianoKit: PianoKit = 'salamander';
  private pianoWanted: PianoKit = 'salamander';
  private pianoLoading: Partial<Record<PianoKit, Promise<Voice>>> = {};
  private bassKits: Partial<Record<BassKit, Voice & Bank>> = {};
  private bassKit: BassKit = 'fluid';
  /** El último que se pidió: si el banco anterior termina de bajar después, no pisa al más nuevo. */
  private bassWanted: BassKit = 'fluid';
  private phoneOut = false;
  private synths: { piano: Tone.PolySynth; bass: Tone.MonoSynth; horn: Tone.MonoSynth };

  constructor() {
    this.master = new Tone.Volume(MASTER_DB);
    this.trim = new Tone.Volume(0);
    this.hp = new Tone.Filter({ type: 'highpass', frequency: 20, rolloff: -24 });
    this.presence = new Tone.Filter({ type: 'peaking', frequency: 2200, Q: 0.7, gain: 0 });
    // compresión para subir el nivel medio sin que los transitorios (piano, bombo) saturen,
    // limitador y un recortador suave final: la salida nunca supera ~0,91 (−0,8 dBFS).
    // Calibración de oído (celular): con más empuje (+18 dB, ratio 8, recorte desde 0,7) se oía saturar
    // por momentos; ahora entra menos señal al recortador y el compresor bombea menos.
    const shaper = new Tone.WaveShaper((x: number) => {
      const t = 0.8;
      const a = Math.abs(x);
      return a < t ? x : Math.sign(x) * (t + (0.95 - t) * Math.tanh((a - t) / (0.95 - t)));
    }, 4096);
    shaper.oversample = 'none'; // con sobremuestreo el filtro de salida rebasa el techo en los transitorios (batería)
    this.strips.master = { eq: new Tone.EQ3({ low: 0, mid: 0, high: 0 }), vol: new Tone.Volume(0) };
    this.master.chain(
      this.hp,
      this.presence,
      this.strips.master.eq,
      this.strips.master.vol,
      new Tone.Compressor({ threshold: -24, ratio: 4, attack: 0.003, release: 0.15 }),
      this.trim,
      new Tone.Limiter(-3),
      shaper,
      Tone.getDestination(),
    );
    this.reverb = new Tone.Reverb({ decay: 2.2, wet: 0.18 }).connect(this.master);
    const comp = new Tone.Compressor(-18, 3).connect(this.reverb);

    // buses: cada instrumento (real o sintético) entra por el suyo, con su nivel
    // cada bus pasa por su ecualizador y su volumen antes de llegar a donde iba
    const strip = (id: StripId, target: Tone.InputNode) => {
      const vol = new Tone.Volume(0).connect(target);
      const eq = new Tone.EQ3({ low: 0, mid: 0, high: 0 }).connect(vol);
      this.strips[id] = { eq, vol };
      return eq;
    };
    this.pianoBus = new Tone.Volume(BUS_DB.synth.piano).connect(strip('piano', comp));
    this.bassBus = new Tone.Volume(BUS_DB.synth.bass).connect(strip('bass', comp));
    this.bassBase = BUS_DB.synth.bass;
    this.hornBus = new Tone.Volume(BUS_DB.synth.horn).connect(strip('horn', this.reverb));
    this.drumBus = new Tone.Volume(BUS_DB.synth.drums).connect(strip('drums', this.reverb));

    // excitador de armónicos del bajo: un altavoz de celular casi no reproduce por debajo de ~300 Hz, pero
    // si se agregan armónicos (240–900 Hz) el oído reconstruye la nota grave. Sólo suena en la salida "phone".
    this.exciter = new Tone.Volume(PHONE.exciterDb);
    this.exciter.mute = true;
    // Saturación suave y asimétrica (genera 2.º y 3.er armónico). Antes era una distorsión fuerte con +14 dB de
    // entrada: sonaba a fuzz en cada nota, a cualquier volumen (el control de volumen va después), y comía el margen.
    const harmonics = new Tone.WaveShaper((x: number) => Math.tanh(PHONE.drive * x + PHONE.bias) - Math.tanh(PHONE.bias), 2048);
    this.bassBus.chain(
      new Tone.Filter({ type: 'lowpass', frequency: 160, rolloff: -24 }),
      harmonics,
      new Tone.Filter({ type: 'highpass', frequency: 140, rolloff: -24 }),
      new Tone.Filter({ type: 'lowpass', frequency: 900, rolloff: -12 }),
      this.exciter,
      this.strips.bass.eq, // los armónicos del altavoz también pasan por el volumen y el ecualizador del bajo
    );

    this.piano = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 3,
      modulationIndex: 1.6,
      oscillator: { type: 'sine' },
      modulation: { type: 'sine' },
      envelope: { attack: 0.005, decay: 1.4, sustain: 0.12, release: 0.9 },
      modulationEnvelope: { attack: 0.002, decay: 0.4, sustain: 0.1, release: 0.5 },
    }).connect(this.pianoBus);
    (this.piano as Tone.PolySynth).maxPolyphony = 24;

    this.bass = new Tone.MonoSynth({
      oscillator: { type: 'triangle' },
      filter: { Q: 1, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.004, decay: 0.5, sustain: 0.35, release: 0.12 },
      filterEnvelope: { attack: 0.002, decay: 0.25, sustain: 0.25, release: 0.2, baseFrequency: 180, octaves: 2.6 },
    }).connect(this.bassBus);

    // batería sintética de respaldo (si el kit real no carga)
    this.ride = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 1.1, release: 0.4 },
      harmonicity: 5.1,
      modulationIndex: 24,
      resonance: 5200,
      octaves: 1.2,
    }).connect(new Tone.Volume(-24).connect(this.drumBus));
    this.ride.frequency.value = 340;
    this.hat = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.06, release: 0.02 },
      harmonicity: 5.1,
      modulationIndex: 40,
      resonance: 7000,
      octaves: 1,
    }).connect(new Tone.Volume(-22).connect(this.drumBus));
    this.hat.frequency.value = 420;
    this.kick = new Tone.MembraneSynth({ pitchDecay: 0.03, octaves: 4, envelope: { attack: 0.001, decay: 0.3, sustain: 0 } }).connect(
      new Tone.Volume(-16).connect(this.drumBus),
    );
    this.snare = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.001, decay: 0.12, sustain: 0 } }).connect(
      new Tone.Filter(2500, 'bandpass').connect(new Tone.Volume(-20).connect(this.drumBus)),
    );
    this.drums = new DrumKit(this.drumBus);
    // el kit de jazz real suena con menos pico que el Salamander en bombo, pedal y cross-stick: se compensa
    this.drumsVirt = new DrumKit(this.drumBus, 'drums-virt', { kick: 5, chick: 3, stick: 3, snare: 2, hatc: -2 }, DRUM_GROUPS_VIRT);
    // escobillas sintetizadas: un barrido corto (ride) y uno largo (caja)
    this.brush = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.012, decay: 0.16, sustain: 0, release: 0.04 } }).connect(
      new Tone.Filter(6200, 'bandpass', -12).connect(new Tone.Volume(-17).connect(this.drumBus)),
    );
    this.sweep = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.06, decay: 0.34, sustain: 0, release: 0.08 } }).connect(
      new Tone.Filter(3800, 'bandpass', -12).connect(new Tone.Volume(-15).connect(this.drumBus)),
    );

    this.lead = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { Q: 2, type: 'lowpass' },
      envelope: { attack: 0.03, decay: 0.2, sustain: 0.8, release: 0.08 },
      filterEnvelope: { attack: 0.03, decay: 0.3, sustain: 0.6, release: 0.2, baseFrequency: 700, octaves: 2.2 },
    }).connect(new Tone.Volume(-14).connect(this.reverb));
    // hasta que carguen las muestras (o si no cargan) la línea guía suena con el sintetizador
    this.horn = this.lead;

    this.click = new Tone.Synth({ oscillator: { type: 'square' }, envelope: { attack: 0.001, decay: 0.05, sustain: 0 } }).connect(
      new Tone.Volume(-8).connect(this.master),
    );

    this.synths = { piano: this.piano as Tone.PolySynth, bass: this.bass as Tone.MonoSynth, horn: this.lead };
  }

  /** Activa o desactiva el procesamiento para altavoz de celular. */
  setOutput(mode: OutputMode) {
    const phone = mode === 'phone';
    this.hp.frequency.value = phone ? PHONE.highpass : 20;
    this.presence.gain.value = phone ? PHONE.presenceDb : 0;
    this.exciter.mute = !phone;
    this.phoneOut = phone;
    this.applyBassLevel();
  }

  /** Aplica el volumen y el ecualizador de cada instrumento: se oye al instante, sin reiniciar nada. */
  setMixer(m: Mixer) {
    for (const id of STRIPS) {
      const st = this.strips[id];
      const v = m[id];
      st.vol.volume.value = v.vol;
      st.eq.low.value = v.low;
      st.eq.mid.value = v.mid;
      st.eq.high.value = v.high;
    }
  }

  private applyBassLevel() {
    this.bassBus.volume.value = this.bassBase + (this.phoneOut ? PHONE.bassTrimDb : 0);
  }

  /**
   * Carga piano, contrabajo y trompeta reales y reemplaza a los sintetizadores; después la batería.
   * Si fallan los instrumentos se conservan los sintetizadores y la promesa rechaza; si falla sólo la
   * batería, el resto queda real y la batería sigue siendo sintética.
   */
  async loadSamples(): Promise<void> {
    const baseUrl = SAMPLE_BASE();
    const piano = new Tone.Sampler({ urls: PIANO_SAMPLES, baseUrl: baseUrl + 'piano/', release: 1.2 });
    const bass = new Tone.Sampler({ urls: BASS_SAMPLES, baseUrl: baseUrl + 'bass/', release: 0.3 });
    const horn = new Tone.Sampler({ urls: HORN_SAMPLES, baseUrl: baseUrl + 'trumpet/', release: 0.15 });
    const nodes = [piano, bass, horn];
    try {
      await Tone.loaded();
      await Promise.all(nodes.map((n) => (n.loaded ? Promise.resolve() : new Promise<void>((res, rej) => setTimeout(() => (n.loaded ? res() : rej(new Error('muestras sin cargar'))), 4000)))));
    } catch (e) {
      nodes.forEach((n) => n.dispose());
      throw e;
    }
    piano.connect(this.pianoBus);
    bass.connect(this.bassBus);
    horn.connect(this.hornBus);
    this.pianoBus.volume.value = BUS_DB.real.piano;
    this.bassBase = BUS_DB.real.bass;
    this.applyBassLevel();
    this.hornBus.volume.value = BUS_DB.real.horn;
    const layered = new LayeredPiano(piano, this.pianoBus);
    this.piano = layered;
    this.pianoKits.salamander = layered;
    layered.loadLayers(baseUrl);
    this.bass = bass;
    this.bassKits.fluid = bass;
    this.horn = horn;
    this.synths.piano.dispose();
    this.synths.bass.dispose();
    try {
      await this.drums.load(baseUrl);
      this.drumBus.volume.value = BUS_DB.real.drums;
    } catch (e) {
      console.warn('No se pudo cargar la batería real; la batería sigue siendo sintética.', e);
    }
  }

  /** Baja las muestras de un banco de contrabajo (una sola carga a la vez por banco). */
  private bassLoading: Partial<Record<BassKit, Promise<Voice & Bank>>> = {};
  private loadBass(kit: BassKit): Promise<Voice & Bank> {
    const dir = BASS_KITS.find((k) => k.id === kit)?.dir ?? 'bass';
    const baseUrl = SAMPLE_BASE() + dir + '/';
    if (kit === 'rubner') {
      return (this.bassLoading[kit] ??= MultiSampler.cargar(RUBNER_DEFS, SAMPLE_BASE()).then(
        (m) => (this.bassKits[kit] = m),
        (e) => {
          delete this.bassLoading[kit];
          throw e;
        },
      ));
    }
    return (this.bassLoading[kit] ??= new Promise<Voice & Bank>((res, rej) => {
      const sm: Tone.Sampler = new Tone.Sampler({
        urls: BASS_SAMPLES,
        baseUrl,
        release: 0.3,
        onload: () => res(sm),
        onerror: (e) => {
          sm.dispose();
          rej(e);
        },
      });
      setTimeout(() => rej(new Error('contrabajo sin cargar')), 15000);
    }).then(
      (sm) => (this.bassKits[kit] = sm),
      (e) => {
        delete this.bassLoading[kit]; // se puede volver a intentar
        throw e;
      },
    ));
  }

  /**
   * Cambia el contrabajo. El banco nuevo se baja la primera vez que se elige; el anterior queda cargado (volver es
   * instantáneo). Sin muestras reales (suenan los sintetizadores) no hace nada. Si el banco no carga, queda el actual.
   */
  async useBass(kit: BassKit): Promise<void> {
    if (!this.bassKits.fluid) return;
    this.bassWanted = kit;
    if (kit === this.bassKit) return;
    const next = this.bassKits[kit] ?? (await this.loadBass(kit));
    if (this.bassWanted !== kit || kit === this.bassKit) return; // llegó otro pedido mientras se bajaba
    const old = this.bass as Voice & Partial<Bank>;
    old.releaseAll?.();
    old.disconnect?.();
    next.connect(this.bassBus);
    this.bass = next;
    this.bassKit = kit;
  }

  /** Baja un piano alternativo (una sola capa de velocidad). */
  private loadPiano(kit: PianoKit): Promise<Voice> {
    if (kit === 'jrhodes' || kit === 'cola6') {
      return (this.pianoLoading[kit] ??= MultiSampler.cargar(kit === 'cola6' ? COLA6_DEFS : RHODES_DEFS, SAMPLE_BASE(), PIANO_TRIM_DB[kit]).then(
        (m) => {
          m.connect(this.pianoBus);
          return (this.pianoKits[kit] = m);
        },
        (e) => {
          delete this.pianoLoading[kit];
          throw e;
        },
      ));
    }
    const dir = PIANO_KITS.find((k) => k.id === kit)?.dir ?? 'piano';
    return (this.pianoLoading[kit] ??= new Promise<Voice>((res, rej) => {
      const sm: Tone.Sampler = new Tone.Sampler({
        urls: PIANO_FLAT_SAMPLES,
        baseUrl: SAMPLE_BASE() + dir + '/',
        release: 1.2,
        onload: () => res(sm),
        onerror: (e) => {
          sm.dispose();
          rej(e);
        },
      });
      setTimeout(() => rej(new Error('piano sin cargar')), 15000);
    }).then(
      (sm) => {
        (sm as Tone.Sampler).volume.value = PIANO_TRIM_DB[kit];
        (sm as Tone.Sampler).connect(this.pianoBus);
        return (this.pianoKits[kit] = sm as Voice);
      },
      (e) => {
        delete this.pianoLoading[kit];
        throw e;
      },
    ));
  }

  soltarPianoAlto() {
    this.pianoKits.cola6?.releaseAll?.();
  }

  /** El piano de cola de seis capas (Salamander) para la audioperceptiva: no cambia el piano del play-along. */
  async pianoAlto(): Promise<Voice> {
    return this.pianoKits.cola6 ?? (await this.loadPiano('cola6'));
  }

  /** Cambia el piano (baja el banco la primera vez; volver al anterior es instantáneo). Sin muestras reales no hace nada. */
  async usePiano(kit: PianoKit): Promise<void> {
    if (!this.pianoKits.salamander) return;
    this.pianoWanted = kit;
    if (kit === this.pianoKit) return;
    const next = this.pianoKits[kit] ?? (await this.loadPiano(kit));
    if (this.pianoWanted !== kit || kit === this.pianoKit) return;
    this.piano.releaseAll?.();
    this.piano = next;
    this.pianoKit = kit;
  }

  /** Carácter de la batería. «Escobillas» cambia ride y caja por barridos sintetizados. */
  setDrumKit(kit: DrumKitId) {
    this.drumKitId = kit;
    this.drums.setCharacter(kit);
    this.drumsVirt.setCharacter(kit);
    if (kit === 'virtuosity') void this.cargarVirtuosity();
  }

  /** Baja el kit de jazz real una sola vez; si falla suena el kit de siempre. */
  cargarVirtuosity(): Promise<void> {
    if (!this.virtCarga) {
      this.virtCarga = this.drumsVirt.load(SAMPLE_BASE()).catch((e) => {
        console.warn('No se pudo cargar el kit de jazz real; suena el kit de siempre.', e);
        this.virtCarga = null;
      });
    }
    return this.virtCarga;
  }

  /** Un golpe de batería: con el kit real si cargó y, si no, con los sintetizadores. */
  drumHit(voice: DrumVoice, time: number, vel: number) {
    if (this.drumKitId === 'escobillas') {
      if (voice === 'ride') return void this.brush.triggerAttackRelease(0.14, time, Math.min(1, vel * 1.15));
      if (voice === 'snare' || voice === 'ghost') return void this.sweep.triggerAttackRelease(0.34, time, Math.min(1, vel * 1.2));
      if (voice === 'kick') vel *= 0.6;
    }
    if (this.drumKitId === 'virtuosity' && this.drumsVirt.hit(voice, time, vel)) return;
    if (this.drums.hit(voice, time, vel)) return;
    if (voice === 'ride') this.ride.triggerAttackRelease('16n', time, vel);
    else if (voice === 'chick' || voice === 'hatc') this.hat.triggerAttackRelease('32n', time, Math.min(1, vel * 1.4));
    else if (voice === 'kick') this.kick.triggerAttackRelease('C1', '16n', time, vel);
    else this.snare.triggerAttackRelease('32n', time, vel);
  }
}

/** WAV mono de 8 kHz con 1 s de silencio, como blob: (permitido por la CSP: media-src blob:). */
function silentWavUrl(): string {
  const n = 8000;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128); // 8 bits sin signo: 128 = silencio
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

/** Estado que se conserva entre los coros de una misma reproducción. */
interface RunState {
  bassPrev: number;
  comp: CompState;
  rng: Rng;
}

export class JazzEngine {
  private inst: Instruments | null = null;
  private listeners = new Set<Listener>();
  private repeatId: number | null = null;
  private lastOpts: PlayOptions | null = null;
  /** Momento (tiempo de AudioContext) en que empieza cada chorus. */
  /** Grilla que entra en el próximo chorus (la edición en vivo no corta lo que suena). */
  private pendingChart: Chart | null = null;
  private chorusStarts: { chorus: number; time: number; tempo: number }[] = [];
  /** Se pidió terminar con un final cuando cierre la vuelta que suena. */
  private finalPedido = false;
  /** Momento (AudioContext) en que empezó el final: lo que se toca desde ahí ya no es de la forma. */
  private finalDesde: number | null = null;
  playing = false;
  /** En pausa: el reloj está quieto y se retoma donde quedó. */
  paused = false;
  /** Suena un play-along con nombre: sigue de fondo al cambiar de pantalla. */
  private bg = false;
  get enFondo() {
    return this.playing && this.bg;
  }
  /** Corta lo que suena, salvo el play-along de fondo: lo usan las pantallas que cortan «lo suyo» al abrirse o cerrarse. */
  stopLocal() {
    if (!this.enFondo) this.stop();
  }
  private keepAlive: HTMLAudioElement | null = null;
  /**
   * Número de reproducción. Tone no puede cancelar un aviso visual que ya pasó a requestAnimationFrame,
   * así que cada aviso recuerda su generación y se descarta si el motor se detuvo o reinició.
   */
  private gen = 0;
  private meter: Tone.Meter | null = null;

  /**
   * En iPhone el audio web puede quedar mudo (modo silencio / sesión "ambient"). Pedir la sesión
   * "playback" y mantener un <audio> silencioso sonando lo evita. Debe llamarse dentro del gesto del usuario.
   */
  private unlockMobileAudio() {
    try {
      const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
    } catch {
      /* no disponible */
    }
    try {
      if (!this.keepAlive) {
        const a = new Audio(silentWavUrl());
        a.loop = true;
        a.setAttribute('playsinline', '');
        this.keepAlive = a;
      }
      void this.keepAlive.play().catch(() => {});
    } catch {
      /* sin soporte: el resto sigue funcionando */
    }
  }

  /** Estado de las muestras: idle (sin pedir), loading, ready (instrumentos reales) o synth (se usan sintetizadores). */
  samples: 'idle' | 'loading' | 'ready' | 'synth' = 'idle';
  private loading: Promise<void> | null = null;
  private volumeDb = -4;
  private outputMode: OutputMode = 'normal';
  private mixer: Mixer = defaultMixer();
  private bassKit: BassKit = 'fluid';
  private pianoKit: PianoKit = 'salamander';
  private drumKit: DrumKitId = 'natural';

  /** Crea los instrumentos y empieza a bajar las muestras. No necesita un gesto del usuario. */
  private ensure(): Instruments {
    if (!this.inst) {
      const inst = new Instruments();
      this.inst = inst;
      inst.trim.volume.value = BASE_TRIM_DB + this.volumeDb;
      inst.setOutput(this.outputMode);
      inst.setMixer(this.mixer);
      inst.setDrumKit(this.drumKit);
      this.meter = new Tone.Meter({ smoothing: 0.7 });
      Tone.getDestination().connect(this.meter);
      this.samples = 'loading';
      this.loading = inst
        .loadSamples()
        .then(async () => {
          this.samples = 'ready';
          // el contrabajo elegido en Ajustes (si no es el de siempre); si no carga, queda el de siempre
          await inst.useBass(this.bassKit).catch((e) => console.warn('No se pudo cargar el contrabajo elegido.', e));
          await inst.usePiano(this.pianoKit).catch((e) => console.warn('No se pudo cargar el piano elegido.', e));
        })
        .catch((e) => {
          console.warn('No se pudieron cargar las muestras; se usan sintetizadores.', e);
          this.samples = 'synth';
        });
    }
    return this.inst;
  }

  /** Empieza a cargar los instrumentos antes de que el usuario toque ▶, para que no haya espera. */
  preload() {
    try {
      this.ensure();
    } catch (e) {
      console.warn('preload falló', e);
    }
  }

  /** Volumen general en dB respecto del nivel base (−14…0; con 0 el pico llega a −0,6 dBFS y en el altavoz de un celular los acordes saturan). */
  setVolume(db: number) {
    this.volumeDb = Math.max(-14, Math.min(0, Number.isFinite(db) ? db : -4));
    if (this.inst) this.inst.trim.volume.value = BASE_TRIM_DB + this.volumeDb;
  }

  /** Volumen y ecualizador de cada instrumento y de la mezcla general; se oye al instante. */
  setMixer(m: Mixer) {
    this.mixer = m;
    this.inst?.setMixer(m);
  }

  /** Contrabajo elegido (se aplica cuando las muestras reales están cargadas). */
  setBassKit(kit: BassKit) {
    this.bassKit = kit;
    if (this.inst && this.samples === 'ready') void this.inst.useBass(kit).catch((e) => console.warn('No se pudo cargar el contrabajo elegido.', e));
  }

  /** Piano elegido (se aplica cuando las muestras reales están cargadas). */
  setPianoKit(kit: PianoKit) {
    this.pianoKit = kit;
    if (this.inst && this.samples === 'ready') void this.inst.usePiano(kit).catch((e) => console.warn('No se pudo cargar el piano elegido.', e));
  }

  /** Carácter de la batería elegido. */
  setDrumKit(kit: DrumKitId) {
    this.drumKit = kit;
    this.inst?.setDrumKit(kit);
  }

  /** Toca tres acordes con el piano elegido, para compararlos sin ir al play-along. */
  async previewPiano(onEnd?: () => void) {
    this.stopLine();
    await this.init();
    const inst = this.inst!;
    await inst.usePiano(this.pianoKit).catch(() => {});
    const chords = [[50, 53, 57, 60], [43, 47, 50, 53], [48, 52, 55, 59], [48, 52, 55, 59]];
    chords.forEach((c, i) => {
      this.lineTimers.push(window.setTimeout(() => inst.piano.triggerAttackRelease(c.map(midiToFreq), i === 3 ? 1.8 : 0.9, undefined, 0.62), 60 + i * 950));
    });
    this.lineTimers.push(window.setTimeout(() => onEnd?.(), chords.length * 950 + 1200));
  }

  /** Dos compases de batería con el kit elegido (ride, pedal, bombo y caja fantasma). */
  async previewDrums(onEnd?: () => void) {
    this.stopLine();
    await this.init();
    const inst = this.inst!;
    inst.setDrumKit(this.drumKit);
    if (this.drumKit === 'virtuosity') await inst.cargarVirtuosity();
    const beat = 0.5;
    const t0 = Tone.now() + 0.12;
    for (let b = 0; b < 2; b++) {
      for (let k = 0; k < 4; k++) {
        const t = t0 + (b * 4 + k) * beat;
        inst.drumHit('ride', t, k % 2 ? 0.7 : 0.55);
        inst.drumHit('ride', t + beat * 0.66, 0.42);
        if (k % 2) inst.drumHit('chick', t, 0.6);
        if (k % 2 === 0) inst.drumHit('kick', t, 0.2);
      }
    }
    inst.drumHit('ghost', t0 + 3.5 * beat, 0.3);
    inst.drumHit('snare', t0 + 7.5 * beat, 0.55);
    this.lineTimers.push(window.setTimeout(() => onEnd?.(), 8 * beat * 1000 + 800));
  }

  /** Toca ocho notas de bajo caminante con el contrabajo elegido, para compararlos sin ir al play-along. */
  async previewBass(onEnd?: () => void) {
    this.stopLine();
    await this.init();
    const inst = this.inst!;
    await inst.useBass(this.bassKit).catch(() => {});
    const line = [38, 41, 45, 48, 43, 47, 50, 41];
    line.forEach((m, i) => {
      this.lineTimers.push(window.setTimeout(() => inst.bass.triggerAttackRelease(midiToFreq(m), 0.45, undefined, i % 4 === 0 ? 0.95 : 0.85), 60 + i * 520));
    });
    this.lineTimers.push(window.setTimeout(() => onEnd?.(), line.length * 520 + 700));
  }

  /** Salida: "phone" para altavoz de celular (más presencia y armónicos del bajo) o "normal". */
  setOutputMode(mode: OutputMode) {
    this.outputMode = mode;
    this.inst?.setOutput(mode);
  }

  async init() {
    this.unlockMobileAudio(); // antes de cualquier await, para seguir dentro del gesto
    await Tone.start();
    const ctx = Tone.getContext();
    if (ctx.state !== 'running') await ctx.resume();
    const inst = this.ensure();
    await inst.reverb.ready;
    // esperar los instrumentos reales (como máximo 20 s; si no llegan, suenan los sintetizadores)
    if (this.samples === 'loading') {
      await Promise.race([this.loading, new Promise((r) => setTimeout(r, 20000))]);
    }
  }

  /** Nivel de salida 0..1 (de −60 dB a 0 dB), para el medidor de la interfaz. */
  level(): number {
    if (!this.meter) return 0;
    const v = this.meter.getValue();
    const db = Array.isArray(v) ? Math.max(...v) : v;
    return Number.isFinite(db) ? Math.max(0, Math.min(1, (db + 60) / 60)) : 0;
  }

  /** Estado del contexto de audio: running, suspended, interrupted… */
  get audioState(): string {
    return Tone.getContext().state;
  }

  onPosition(l: Listener) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /** Registro de depuración: no hace nada salvo que la página defina window.__hjLog (lo usan las pruebas). */
  private dbg(msg: string) {
    (globalThis as unknown as { __hjLog?: string[] }).__hjLog?.push(`${Math.round(performance.now())} ${msg}`);
  }

  private emit(p: Position) {
    this.dbg(`emit chord=${p.chordIndex} bar=${p.bar} count=${p.countIn} playing=${this.playing}`);
    const withOwner = { ...p, owner: this.lastOpts?.owner };
    this.listeners.forEach((l) => l(withOwner));
  }

  /** Devuelve false si se canceló (hubo un stop mientras se preparaba el audio). */
  async play(opts: PlayOptions): Promise<boolean> {
    this.dbg(`play() inicia (playing=${this.playing})`);
    const entry = this.gen;
    await this.init();
    if (entry !== this.gen) {
      this.dbg('play() cancelado: hubo un stop durante la preparación');
      return false;
    }
    this.dbg('play() tras init');
    this.stop();
    const gen = this.gen;
    this.lastOpts = opts;
    this.bg = !!opts.label;
    this.chorusStarts = [];
    const t = Tone.getTransport();
    t.bpm.value = opts.tempo;
    const beat = 60 / opts.tempo;
    const bpb = beatsPerBar(opts.chart);
    const barSec = bpb * beat;
    const tempoOf = (k: number) => rampTempo(opts.tempo, opts.ramp, k);
    const inst = this.inst!;
    const draw = Tone.getDraw();

    let offset = 0;
    if (opts.countIn) {
      for (let i = 0; i < bpb; i++) {
        t.schedule((time) => {
          inst.click.triggerAttackRelease(i === 0 ? 'C6' : 'G5', 0.05, time);
          draw.schedule(() => {
            if (gen === this.gen) this.emit({ chorus: -1, bar: -1, chordIndex: -1, beat: i, countIn: true });
          }, time);
        }, i * beat);
      }
      offset = barSec;
    }

    const intro = opts.intro ? tramoIntro(opts.chart) : null;
    const introEn = offset;
    if (intro) offset += intro.bars * barSec;

    let chorus = 0;
    const state: RunState = { bassPrev: 40, comp: newCompState(), rng: mulberry32((Math.random() * 0xffffffff) >>> 0) };
    this.pendingChart = null;
    // Cada chorus agenda el siguiente: así una grilla nueva (queueChart) entra recién en la próxima vuelta,
    // aunque tenga otra cantidad de compases.
    let cur = opts;
    const seco = (o: PlayOptions): PlayOptions => ({ ...o, melody: undefined, melodias: undefined, silencio: undefined });
    /** Se detiene solo en `cuando` (posición del Transport) y avisa. */
    const cerrar = (cuando: number) => {
      this.repeatId = t.scheduleOnce((tm) => draw.schedule(() => {
        if (gen !== this.gen) return;
        this.stop();
        cur.onEnd?.();
        this.stateListeners.forEach((l) => l());
      }, tm), cuando);
    };
    /** El final, desde `at`: las pasadas de la última frase y el acorde sostenido. */
    const runFinal = (time: number, at: number, tempo: number) => {
      this.finalDesde = time;
      const f = armarFinal(cur.chart, cur.style, cur.tono?.key, cur.tono?.menor);
      const pulso = 60 / tempo;
      const bpbF = beatsPerBar(cur.chart);
      const pasada = (tm: number, donde: number, k: number) => {
        if (gen !== this.gen) return;
        const p = f.pasadas[k];
        if (!p) {
          const dura = segundosAcorde(bpbF, pulso);
          this.acordeFinal(f.acorde, tm, dura, cur, state);
          cerrar(donde + dura + 0.3);
          return;
        }
        const pulsos = p.hasta * bpbF;
        const frena = f.frena && k === f.pasadas.length - 1;
        this.scheduleChorus({ ...seco(cur), chart: p.chart, tempo }, tm, chorus - 1, state, { parte: 'final', hasta: p.hasta, frena });
        const sigue = donde + (frena ? segundosFrenando(pulsos, pulsos, pulso) : pulsos * pulso);
        this.repeatId = t.scheduleOnce((x) => pasada(x, sigue, k + 1), sigue);
      };
      pasada(time, at, 0);
    };
    const runChorus = (time: number, at: number) => {
      if (gen !== this.gen) return;
      if (this.pendingChart) {
        cur = { ...cur, chart: this.pendingChart };
        this.lastOpts = cur;
        this.pendingChart = null;
      }
      // cada vuelta usa su tempo; el reloj del Transport no cambia (sigue marcando segundos reales), así que no se desfasa nada
      if (this.finalPedido && chorus > 0) return runFinal(time, at, tempoOf(chorus - 1));
      const tc = tempoOf(chorus);
      this.chorusStarts.push({ chorus, time, tempo: tc });
      if (this.chorusStarts.length > 64) this.chorusStarts.shift();
      this.scheduleChorus({ ...cur, tempo: tc }, time, chorus, state);
      chorus++;
      const next = at + cur.chart.bars * beatsPerBar(cur.chart) * (60 / tc);
      if (cur.choruses && chorus >= cur.choruses) {
        // el último coro termina en `next`: un instante después (para que no se corte la última nota) se detiene solo
        if (cur.final || this.finalPedido) this.repeatId = t.scheduleOnce((tm) => gen === this.gen && runFinal(tm, next, tc), next);
        else cerrar(next + 0.3);
        return;
      }
      this.repeatId = t.scheduleOnce((tm) => runChorus(tm, next), next);
    };
    if (intro) t.scheduleOnce((tm) => gen === this.gen && this.scheduleChorus({ ...seco(opts), chart: intro }, tm, 0, state, { parte: 'intro' }), introEn);
    this.repeatId = t.scheduleOnce((tm) => runChorus(tm, offset), offset);
    t.start('+0.05');
    this.playing = true;
    this.avisarSonando();
    return true;
  }

  /** Publica (o quita) el estado para la barra flotante: sólo lo que se inició con nombre. */
  private avisarSonando() {
    const o = this.lastOpts;
    setSonando(this.playing && this.bg && o?.label ? { label: o.label, href: o.href, paused: this.paused, final: this.finalPedido || this.finalDesde !== null } : null);
  }

  /** Pide (o cancela) terminar con un final al cerrar la vuelta que suena. */
  pedirFinal() {
    if (!this.playing || this.finalDesde !== null) return;
    this.finalPedido = !this.finalPedido;
    this.avisarSonando();
  }

  /** El acorde de reposo: bajo, piano y platillo, sostenidos. */
  private acordeFinal(c: Chord, time: number, dura: number, o: PlayOptions, st: RunState) {
    const inst = this.inst!;
    if (o.mix.metronome) return inst.drumHit('chick', time, 0.9);
    if (o.mix.bass) inst.bass.triggerAttackRelease(midiToFreq(33 + mod(pc(c.root) - 9, 12)), dura * 0.95, time, 0.75);
    if (o.mix.piano) inst.piano.triggerAttackRelease(buildVoicing(c, st.comp.voicing, 52, 64).map(midiToFreq), dura * 0.95, time + 0.01, 0.55);
    if (o.mix.drums) {
      inst.drumHit('ride', time, 0.8);
      inst.drumHit('kick', time, 0.4);
    }
  }

  /** Pone en pausa: se quedan quietos el reloj y las notas; `resume` sigue donde estaba. */
  pause() {
    if (!this.playing || this.paused) return;
    Tone.getTransport().pause();
    this.inst?.piano.releaseAll?.();
    this.inst?.bass.releaseAll?.();
    this.inst?.horn.releaseAll?.();
    this.inst?.lead.triggerRelease();
    this.paused = true;
    this.avisarSonando();
    this.stateListeners.forEach((l) => l());
  }

  async resume() {
    if (!this.paused) return;
    const ctx = Tone.getContext().rawContext as AudioContext;
    if (ctx.state !== 'running') await ctx.resume();
    if (!this.paused) return;
    Tone.getTransport().start();
    this.paused = false;
    this.avisarSonando();
    this.stateListeners.forEach((l) => l());
  }

  /** Avisos de pausa/seguir/stop pedidos desde fuera del reproductor (la barra flotante). */
  private stateListeners = new Set<() => void>();
  onState(l: () => void) {
    this.stateListeners.add(l);
    return () => void this.stateListeners.delete(l);
  }

  /** Corte pedido por el usuario desde fuera del reproductor: además de parar, avisa para que se marque detenido. */
  halt() {
    this.stop();
    this.stateListeners.forEach((l) => l());
  }

  /** Cambia la grilla a partir del próximo chorus, sin reiniciar. Si no suena, sólo se recuerda para la próxima vez. */
  queueChart(chart: Chart) {
    if (this.playing) this.pendingChart = chart;
    else if (this.lastOpts) this.lastOpts = { ...this.lastOpts, chart };
  }

  /** Vuelve a arrancar con nuevas opciones (p. ej. tempo) si está sonando. */
  async update(opts: PlayOptions) {
    this.dbg(`update() playing=${this.playing}`);
    if (this.playing) {
      const pedido = this.finalPedido;
      await this.play({ ...opts, countIn: false, intro: false });
      if (pedido && this.playing) this.pedirFinal();
    }
    else this.lastOpts = opts;
  }

  stop() {
    this.gen++;
    this.dbg(`stop() playing=${this.playing}`);
    const t = Tone.getTransport();
    t.stop();
    t.cancel();
    Tone.getDraw().cancel();
    if (this.repeatId !== null) t.clear(this.repeatId);
    this.repeatId = null;
    this.inst?.piano.releaseAll?.();
    this.inst?.bass.releaseAll?.();
    this.inst?.horn.releaseAll?.();
    this.inst?.lead.triggerRelease();
    this.droneOn = false;
    this.keepAlive?.pause();
    if (this.playing) this.listeners.forEach((l) => l({ owner: this.lastOpts?.owner, chorus: -1, bar: -1, chordIndex: -1, beat: -1, countIn: false }));
    this.playing = false;
    this.paused = false;
    this.finalPedido = false;
    this.finalDesde = null;
    this.bg = false;
    this.avisarSonando();
  }

  /** Relación de la corchea larga: depende del estilo, del tempo y del ajuste del usuario. */
  swingOf(opts: PlayOptions) {
    return effectiveSwing(opts.tempo, opts.swing, meterStyle(opts.style, opts.chart.meter));
  }

  /**
   * Ubica un instante (performance.now()) en la forma: chorus y corchea cuantizada,
   * teniendo en cuenta el swing. Sirve para transcribir lo que se toca por micrófono.
   */
  locate(perfMs: number): { chorus: number; eighth: number; desvioMs: number } | null {
    const opts = this.lastOpts;
    if (!opts || !this.playing || this.chorusStarts.length === 0) return null;
    const raw = Tone.getContext().rawContext as AudioContext;
    const ts = raw.getOutputTimestamp?.();
    const ctxTime =
      ts && ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0
        ? ts.contextTime + (perfMs - ts.performanceTime) / 1000
        : raw.currentTime - (performance.now() - perfMs) / 1000;
    if (this.finalDesde !== null && ctxTime >= this.finalDesde - 0.05) return null;
    const start = [...this.chorusStarts].reverse().find((c) => c.time <= ctxTime + 0.05);
    if (!start) return null;
    const tempo = start.tempo;
    const beat = 60 / tempo;
    const pos = (ctxTime - start.time) / beat;
    const b = Math.floor(pos);
    const frac = pos - b;
    const sw = this.swingOf({ ...opts, tempo });
    // posiciones posibles dentro del tiempo: 0 (tiempo), sw (contratiempo), 1 (siguiente tiempo)
    const pulse = pulseLen(opts.chart);
    let eighth: number;
    let desvioMs = 0;
    if (pulse === 3) {
      // 6/8: tres corcheas iguales por pulso, sin swing
      eighth = Math.round(pos * 3);
      desvioMs = ((pos * 3 - eighth) * beat * 1000) / 3;
    } else {
      const cands: [number, number][] = [[0, 0], [sw, 1], [1, 2]];
      const best = cands.reduce((a, c) => (Math.abs(c[0] - frac) < Math.abs(a[0] - frac) ? c : a));
      eighth = b * 2 + best[1];
      desvioMs = (frac - best[0]) * beat * 1000;
    }
    let chorus = start.chorus;
    const total = opts.chart.bars * barLen(opts.chart);
    if (eighth >= total) {
      eighth -= total;
      chorus++;
    }
    return { chorus, eighth: Math.max(0, eighth), desvioMs };
  }

  /**
   * Toca una frase corta (notas en concierto, `start` y `dur` en tiempos, es decir negras) con la trompeta, con
   * metrónomo en 2 y 4 y cuenta previa opcionales, y la repite si se pide. Con `ramp`, cada `every` pasadas el tempo
   * sube `step` bpm hasta `max`. Todo se agenda sobre el reloj de audio (no con temporizadores), así que el pulso y
   * las notas no se desfasan. Devuelve false si se canceló durante la preparación.
   */
  async playExercise(
    notes: { midi: number; start: number; dur: number }[],
    opts: {
      tempo: number;
      click: boolean;
      countIn: boolean;
      repeat: boolean;
      ramp?: { step: number; every: number; max: number };
      /** Empieza una pasada (índice desde 0) al tempo dado. */
      onPass?: (tempo: number, pass: number) => void;
      /** Suena la nota de índice `i` (−1 = ninguna). */
      onNote?: (i: number) => void;
      onEnd?: () => void;
    },
  ): Promise<boolean> {
    const entry = this.gen;
    await this.init();
    if (entry !== this.gen) return false;
    this.stop();
    const gen = this.gen;
    const inst = this.inst!;
    const t = Tone.getTransport();
    t.bpm.value = opts.tempo;
    const draw = Tone.getDraw();
    const ui = (fn: () => void, time: number) => draw.schedule(() => gen === this.gen && fn(), time);
    const totalBeats = notes.reduce((m, n) => Math.max(m, n.start + n.dur), 0);
    // la pasada dura compases enteros para que el pulso siga alineado al repetir
    const bars = Math.max(1, Math.ceil(totalBeats / 4 - 1e-6));
    const tempoOf = (k: number) => rampTempo(opts.tempo, opts.ramp, k);
    const offset = opts.countIn ? (4 * 60) / opts.tempo : 0;

    if (opts.countIn) {
      for (let i = 0; i < 4; i++) t.scheduleOnce((time) => inst.click.triggerAttackRelease(i === 0 ? 'C6' : 'G5', 0.05, time), (i * 60) / opts.tempo);
    }
    /** `at`: posición de la pasada en el Transport (segundos); `time`: el mismo instante en el reloj de audio. */
    const pass = (time: number, at: number, k: number) => {
      if (gen !== this.gen) return;
      const tempo = tempoOf(k);
      const beat = 60 / tempo;
      ui(() => opts.onPass?.(tempo, k), time);
      if (opts.click) {
        for (let b = 0; b < bars; b++) for (const j of [1, 3]) t.scheduleOnce((when) => inst.drumHit('chick', when, 0.9), at + (b * 4 + j) * beat);
      }
      notes.forEach((n, i) => {
        const play = (when: number) => {
          inst.horn.triggerAttackRelease(midiToFreq(n.midi), Math.max(0.05, n.dur * beat * 0.92), when, 0.55);
          if (opts.onNote) ui(() => opts.onNote!(i), when);
        };
        // lo que cae al inicio de la pasada ya está dentro de la ventana de anticipación: se dispara directo
        if (n.start * beat < 0.03) play(time + n.start * beat);
        else t.scheduleOnce(play, at + n.start * beat);
      });
      const next = at + bars * 4 * beat;
      if (opts.repeat) this.repeatId = t.scheduleOnce((tm) => pass(tm, next, k + 1), next);
      else t.scheduleOnce((tm) => ui(() => (this.stop(), opts.onNote?.(-1), opts.onEnd?.()), tm), next + 0.1);
    };
    this.repeatId = t.scheduleOnce((time) => pass(time, offset, 0), offset);
    t.start('+0.05');
    this.playing = true;
    return true;
  }

  /** Reproduce una sola nota (concierto) de referencia. */
  async playNote(m: number, dur = 0.8, a4 = 440) {
    await this.init();
    this.inst!.lead.triggerAttackRelease(a4 * Math.pow(2, (m - 69) / 12), dur);
  }

  /**
   * Metrónomo independiente. Agenda de a un compás (así se puede cambiar el tempo o apagar un compás sin cortar nada)
   * y avisa con `onBeat` en cada pulso, también en los compases en silencio. `getOpts` se lee en cada compás.
   */
  private metroBuffers = new Map<string, Tone.ToneAudioBuffer[]>();
  private metroBus: Tone.Volume | null = null;
  private metroN = 0;
  /** Variantes de un golpe del metrónomo, generadas una sola vez por voz, golpe y frecuencia de muestreo. */
  private metroHit(voice: VoiceId, kind: HitKind, custom?: SoundParams): Tone.ToneAudioBuffer[] {
    const sr = Tone.getContext().sampleRate;
    const key = `${voice}:${kind}:${sr}:${hasRealBase()}${voice === 'custom' ? JSON.stringify(custom) : ''}`;
    let b = this.metroBuffers.get(key);
    if (!b) {
      if (this.metroBuffers.size > 60) this.metroBuffers.clear(); // al mover las perillas se generan muchos
      b = renderHit(voice, kind, sr, custom).map((x) => Tone.ToneAudioBuffer.fromArray(x));
      this.metroBuffers.set(key, b);
    }
    return b;
  }
  private metroBasePromise: Promise<void> | null = null;
  /** Carga (una vez) los golpes grabados de un metrónomo mecánico. Si no se puede, el metrónomo sigue con las voces sintetizadas. */
  private loadMetroBase(): Promise<void> {
    this.metroBasePromise ??= (async () => {
      try {
        const res = await fetch(new URL('metronome/ticks.wav', SAMPLE_BASE()).href);
        if (!res.ok) throw new Error(String(res.status));
        const buf = await Tone.getContext().rawContext.decodeAudioData(await res.arrayBuffer());
        setRealBase({ ticks: splitReal(buf.getChannelData(0), buf.sampleRate), sr: buf.sampleRate });
      } catch {
        this.metroBasePromise = null; // se vuelve a intentar la próxima vez
      }
    })();
    return this.metroBasePromise;
  }
  /** Un solo golpe de prueba (para oír la voz o "Mi sonido" mientras se ajusta). */
  async previewMetroHit(voice: VoiceId, kind: HitKind, custom?: SoundParams) {
    await this.init();
    await this.loadMetroBase();
    this.playMetroHit(voice, kind, Tone.now() + 0.02, custom);
  }
  private playMetroHit(voice: VoiceId, kind: HitKind, time: number, custom?: SoundParams) {
    const inst = this.inst!;
    if (!this.metroBus) this.metroBus = new Tone.Volume(-4).connect(inst.master);
    const variants = this.metroHit(voice, kind, custom);
    // rotación de variantes: nunca dos golpes seguidos idénticos
    const src = new Tone.ToneBufferSource(variants[this.metroN++ % variants.length]).connect(this.metroBus);
    src.onended = () => src.dispose();
    src.start(time);
  }
  /** Hora actual del reloj de audio menos la latencia de salida, es decir, lo que se está oyendo ahora (para animar). */
  audibleNow(): number {
    const raw = Tone.getContext().rawContext as AudioContext;
    return Tone.now() - (raw.outputLatency || raw.baseLatency || 0);
  }

  /**
   * Metrónomo independiente. Agenda de a un compás (así se puede cambiar el tempo o apagar un compás sin cortar nada)
   * y avisa con `onBeat` en cada pulso, también en los compases en silencio. `onSwing` recibe cada pulso con su
   * instante en el reloj de audio para animar el péndulo. `getOpts` se lee en cada compás.
   */
  async playMetronome(
    getOpts: () => MetroOpts & { sound: VoiceId; custom?: SoundParams },
    onBeat: (b: { bar: number; beat: number; tempo: number; muted: boolean }) => void,
    onSwing?: (b: SwingBeat) => void,
  ): Promise<boolean> {
    const entry = this.gen;
    await this.init();
    await this.loadMetroBase();
    if (entry !== this.gen) return false;
    this.stop();
    const gen = this.gen;
    const t = Tone.getTransport();
    const draw = Tone.getDraw();
    let beatIndex = 0;
    const bar = (n: number, at: number) => {
      if (gen !== this.gen) return;
      const o = getOpts();
      const p = barPlan(o, n);
      const beats = Math.max(1, Math.round(o.beats));
      const beatSec = p.dur / beats;
      for (let b = 0; b < beats; b++) {
        const index = beatIndex++;
        t.scheduleOnce((time) => {
          if (gen !== this.gen) return;
          onSwing?.({ time, dur: beatSec, index });
          draw.schedule(() => gen === this.gen && onBeat({ bar: n, beat: b, tempo: p.tempo, muted: p.muted }), time);
        }, at + b * beatSec);
      }
      for (const kind of new Set(p.ticks.map((k) => k.kind))) this.metroHit(o.sound, kind, o.custom); // se generan antes de que suenen
      for (const k of p.ticks) {
        t.scheduleOnce((time) => this.playMetroHit(o.sound, k.kind, time, o.custom), at + k.t);
      }
      const next = at + p.dur;
      this.repeatId = t.scheduleOnce(() => bar(n + 1, next), Math.max(at, next - 0.5 * beatSec));
    };
    t.bpm.value = 60;
    bar(0, 0);
    t.start('+0.05');
    this.playing = true;
    return true;
  }

  private droneOn = false;
  /** Nota sostenida de referencia (concierto, en semitonos; `a4` es la afinación del La). Si ya suena, cambia de nota. */
  async startDrone(m: number, a4 = 440) {
    await this.init();
    const f = a4 * Math.pow(2, (m - 69) / 12);
    const lead = this.inst!.lead;
    if (this.droneOn) lead.setNote(f);
    else lead.triggerAttack(f);
    this.droneOn = true;
  }
  stopDrone() {
    if (!this.droneOn) return;
    this.droneOn = false;
    this.inst?.lead.triggerRelease();
  }
  get droning() {
    return this.droneOn;
  }

  private lineTimers: number[] = [];
  /** Toca una línea de notas (concierto; `start` y `dur` en segundos desde ahora) con la trompeta. Se corta con stopLine(). */
  async playLine(notes: { midi: number; start: number; dur: number }[], onEnd?: () => void) {
    this.stopLine();
    await this.init();
    const horn = this.inst!.horn;
    for (const n of notes) {
      this.lineTimers.push(window.setTimeout(() => horn.triggerAttackRelease(midiToFreq(n.midi), Math.max(0.06, n.dur * 0.92), undefined, 0.8), n.start * 1000));
    }
    const end = notes.reduce((m, n) => Math.max(m, n.start + n.dur), 0);
    this.lineTimers.push(window.setTimeout(() => onEnd?.(), end * 1000 + 300));
  }
  /** Toca notas del entrenamiento del oído (concierto): la trompeta o el piano de la app, según `voice`. Se corta con stopLine(). */
  async playEar(notes: { midi: number; start: number; dur: number; voice: 'horn' | 'piano' }[], onEnd?: () => void, onNote?: (i: number) => void, voz: 'piano' | 'trompeta' | 'contrabajo' = 'trompeta') {
    this.stopLine();
    await this.init();
    const inst = this.inst!;
    // el piano de la audioperceptiva es siempre el de cola de seis capas; si no baja, suena el que está elegido
    let piano: Voice = inst.piano;
    if (this.samples === 'ready') {
      try {
        piano = await inst.pianoAlto();
      } catch {
        piano = inst.piano;
      }
    }
    // las notas que arrancan juntas (un acorde) se abren unos milisegundos, como una mano real, y cada una lleva su fuerza
    // el contrabajo suena en su registro: las notas de la melodía se bajan de octava en bloque (así no cambian los intervalos)
    let bajar = 0;
    if (voz === 'contrabajo') {
      bajar = octavasParaBajo(notes.filter((n) => n.voice === 'horn').map((n) => n.midi));
    }
    const rolls = new Map<number, number>();
    notes.forEach((n, i) => {
      const clave = Math.round(n.start * 100);
      const k = rolls.get(clave) ?? 0;
      rolls.set(clave, k + 1);
      const solista = voz === 'piano' && n.voice === 'horn';
      const conBajo = voz === 'contrabajo' && n.voice === 'horn';
      const vel = solista ? 0.78 : n.voice === 'piano' ? 0.5 + 0.1 * Math.random() : 0.8;
      this.lineTimers.push(
        window.setTimeout(() => {
          const f = midiToFreq(n.midi);
          if (conBajo) inst.bass.triggerAttackRelease(midiToFreq(n.midi - 12 * bajar), Math.max(0.15, n.dur * 0.95), undefined, 0.9);
          else if (n.voice === 'horn' && !solista) inst.horn.triggerAttackRelease(f, Math.max(0.06, n.dur * 0.92), undefined, 0.8);
          else piano.triggerAttackRelease(f, solista ? n.dur * 1.1 : n.dur * 1.2, undefined, vel);
          onNote?.(i);
        }, 60 + n.start * 1000 + k * 7),
      );
    });
    const end = notes.reduce((m, n) => Math.max(m, n.start + n.dur), 0);
    this.lineTimers.push(window.setTimeout(() => onEnd?.(), end * 1000 + 300));
  }
  stopLine() {
    this.lineTimers.forEach((t) => window.clearTimeout(t));
    this.lineTimers = [];
    this.inst?.horn.releaseAll?.();
    this.inst?.piano.releaseAll?.();
    this.inst?.soltarPianoAlto();
    this.inst?.bass.releaseAll?.();
  }

  /**
   * Agenda un chorus. Los golpes salen de patterns.ts (datos puros); acá se les aplica el swing, una
   * humanización mínima de tiempo y se pasan al Transport en orden (se cancelan con stop()).
   */
  private scheduleChorus(opts: PlayOptions, time: number, chorus: number, st: RunState, x: { parte?: 'intro' | 'final'; /** Compases que suenan. */ hasta?: number; frena?: boolean } = {}) {
    const queue: { time: number; call: (t: number) => void }[] = [];
    const defer = (at: number, call: (t: number) => void) => queue.push({ time: at, call });
    /** ¿La banda suena en esta corchea? (se calla en los silencios y después de `hasta`). */
    const suena = (e: number) => {
      const b = Math.max(0, Math.floor(e / barLen(opts.chart)));
      return (x.hasta === undefined || b < x.hasta) && !opts.silencio?.(chorus, b);
    };
    /** Corcheas que puede durar lo que empieza en `e` sin meterse en un compás callado. */
    const dura = (e: number, d: number) => {
      const largo = barLen(opts.chart);
      for (let b = Math.floor(e / largo) + 1; b * largo < e + d; b++) if (!suena(b * largo)) return b * largo - e;
      return d;
    };
    const avisar = (p: Position) =>
      this.emit(x.parte === 'intro' ? { ...p, chorus: -1, bar: -1, chordIndex: -1, countIn: true, parte: 'intro' } : x.parte ? { ...p, bar: -1, chordIndex: -1, parte: x.parte } : p);
    const inst = this.inst!;
    const gen = this.gen;
    const beat = 60 / opts.tempo;
    const bl = barLen(opts.chart);
    const pulse = pulseLen(opts.chart);
    const bpb = bl / pulse;
    const total = opts.chart.bars * bl;
    const swing = this.swingOf(opts);
    /** corchea (posición absoluta en el chorus) → segundos: con swing en 4/4 y 3/4; en 6/8 las tres corcheas del pulso van iguales */
    const enPulsos = (e: number) => (pulse === 3 ? e / 3 : Math.floor(e / 2) + (mod(e, 2) === 1 ? swing : 0));
    const pulsosFinal = (x.hasta ?? opts.chart.bars) * bpb;
    const at = (e: number) => time + (x.frena ? segundosFrenando(enPulsos(e), pulsosFinal, beat) : enPulsos(e) * beat);
    const r = st.rng;
    const jit = (a: number, b: number) => a + r() * (b - a);
    const feel = feelOf(opts.style, opts.tempo);
    const { mix } = opts;
    const chords = opts.chart.chords;

    // posición para la UI
    const ui = (fn: () => void, t: number) => Tone.getDraw().schedule(() => gen === this.gen && fn(), t);
    chords.forEach((cc, i) => {
      if (x.hasta === undefined || cc.bar < x.hasta) defer(at(cc.start), (t) => ui(() => avisar({ chorus, bar: cc.bar, chordIndex: i, beat: (cc.start % bl) / pulse, countIn: false, tempo: opts.tempo }), t));
    });
    for (let b = 0; b < (x.hasta ?? opts.chart.bars); b++) {
      for (let k = 1; k < bpb; k++) {
        const e = b * bl + k * pulse;
        defer(at(e), (t) =>
          ui(() => {
            const ci = chords.findIndex((c) => e >= c.start && e < c.start + c.dur);
            avisar({ chorus, bar: b, chordIndex: ci, beat: k, countIn: false, tempo: opts.tempo });
          }, t),
        );
      }
    }

    if (mix.metronome) {
      // el pedal en los contratiempos: 2 y 4 en 4/4, 2 y 3 en 3/4 y el segundo pulso en 6/8
      const clicks = bpb === 4 ? [1, 3] : bpb === 3 ? [1, 2] : [1];
      for (let b = 0; b < opts.chart.bars; b++) for (const k of clicks) if (suena(b * bl)) defer(at(b * bl + k * pulse), (t) => inst.drumHit('chick', t, 0.9));
    } else {
      inst.setDrumKit(usaEscobillas(opts.style) ? 'escobillas' : this.drumKit); // la balada con escobillas fuerza el kit de escobillas
      if (mix.drums) {
        // pequeñas variaciones de tiempo según el instrumento (la caja un poco atrás, el ride justo)
        const lag: Record<DrumVoice, [number, number]> = {
          ride: [-0.004, 0.004], chick: [-0.003, 0.005], hatc: [-0.003, 0.005], kick: [-0.003, 0.003], ghost: [0, 0.01], snare: [0, 0.01], stick: [0, 0.006],
        };
        for (const h of drumLine(opts.chart, opts.style, r, chorus)) {
          if (!suena(h.e)) continue;
          const [a, b] = lag[h.voice];
          defer(at(h.e) + feel.drums + jit(a, b) * feel.k, (t) => inst.drumHit(h.voice, t, h.vel));
        }
      }
      if (mix.bass) {
        const { hits, last } = bassLine(opts.chart, opts.style, r, st.bassPrev);
        st.bassPrev = last;
        for (const h of hits) {
          if (!suena(h.e)) continue;
          const t0 = at(h.e);
          const dur = Math.max(0.06, (at(h.e + dura(h.e, h.dur)) - t0) * jit(0.84, 0.98)); // notas de largo desigual, no todas pegadas
          defer(t0 + feel.bass + jit(-0.006, 0.004) * feel.k, (t) => inst.bass.triggerAttackRelease(midiToFreq(h.midi), dur, t, h.vel));
        }
      }
      if (mix.piano) {
        for (const h of compLine(opts.chart, opts.style, r, chorus, st.comp)) {
          if (!suena(h.e)) continue;
          const t0 = at(h.e);
          const dur = Math.max(0.12, (at(h.e + dura(h.e, h.dur)) - t0) * 0.98);
          const freqs = h.midis.map(midiToFreq);
          defer(t0 + feel.piano + jit(-0.008, 0.012) * feel.k, (t) => inst.piano.triggerAttackRelease(freqs, dur, t, h.vel));
        }
      }
    }

    const melodia = opts.melodias?.length ? opts.melodias[chorus % opts.melodias.length] : opts.melody;
    if (mix.melody && melodia) {
      let idx = 0;
      for (const n of melodia) {
        if (!n.pitch) continue;
        const noteIdx = idx++;
        if (n.start >= total || !suena(n.start)) continue;
        const start = at(n.start);
        const end = at(n.start + n.dur);
        defer(start, (t) => {
          inst.horn.triggerAttackRelease(midiToFreq(midi(n.pitch!)), Math.max(0.05, (end - start) * 0.92), t, 0.8);
          // aviso de nota: la partitura resalta la que suena
          const bar = Math.floor(n.start / bl);
          const ci = chords.findIndex((c) => n.start >= c.start && n.start < c.start + c.dur);
          ui(() => this.emit({ chorus, bar, chordIndex: ci, beat: (n.start % bl) / pulse, countIn: false, tempo: opts.tempo, note: noteIdx }), t);
        });
      }
    }

    // pasar todo al Transport (en orden temporal): se cancela con stop()
    const tr = Tone.getTransport();
    const t0 = tr.getSecondsAtTime(time);
    queue.sort((a, b) => a.time - b.time);
    for (const q of queue) {
      // lo que cae al inicio del chorus ya está dentro de la ventana de anticipación: se dispara directo
      if (q.time - time < 0.03) q.call(q.time);
      else tr.scheduleOnce((when) => q.call(when), t0 + (q.time - time));
    }
  }

  get options() {
    return this.lastOpts;
  }
}

export const engine = new JazzEngine();
registerAcciones({ final: () => engine.pedirFinal(), pause: () => engine.pause(), resume: () => void engine.resume(), stop: () => engine.halt() });
// al cambiar de pantalla se corta todo, salvo un play-along con nombre (suena de fondo y se maneja desde la barra flotante)
registerStop(() => {
  engine.stopLocal();
});
