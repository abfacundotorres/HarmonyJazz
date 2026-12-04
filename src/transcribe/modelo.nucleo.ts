import type { NotaPoli } from './melodia';

type BasicPitchModulo = typeof import('@spotify/basic-pitch');
export type Cargado = { bp: BasicPitchModulo; modelo: InstanceType<BasicPitchModulo['BasicPitch']> };

/** Prepara el modelo (baja los pesos). Falla acá si no se pueden bajar. */
export async function prepararModelo(bp: BasicPitchModulo, url: string): Promise<Cargado> {
  const modelo = new bp.BasicPitch(url);
  await modelo.model;
  return { bp, modelo };
}

/** Todas las notas del tramo (tiempos relativos al comienzo de `x`; sumales `desde` para el audio completo). */
export async function calcularNotas({ bp, modelo }: Cargado, x: Float32Array, desde: number, progreso?: (p: number) => void): Promise<NotaPoli[]> {
  const frames: number[][] = [];
  const onsets: number[][] = [];
  const contours: number[][] = [];
  await modelo.evaluateModel(
    x,
    (f, o, c) => {
      for (const v of f) frames.push(v);
      for (const v of o) onsets.push(v);
      for (const v of c) contours.push(v);
    },
    (p) => progreso?.(p),
  );
  const notas = bp.noteFramesToTime(bp.addPitchBendsToNoteEvents(contours, bp.outputToNotesPoly(frames, onsets, 0.25, 0.25, 5)));
  return notas.map((n) => ({ start: desde + n.startTimeSeconds, end: desde + n.startTimeSeconds + n.durationSeconds, midi: n.pitchMidi, amp: n.amplitude }));
}
