/** Instrumentos de acompañamiento que se pueden elegir en Ajustes (livianos: no cargan el motor de audio). */

/** Contrabajo: 'fluid' = el de siempre (FluidR3); 'vsco' y 'vscoc' = pizzicato de VSCO 2 CE (CC0); 'dedos' y 'pua' = bajo eléctrico (FluidR3). */
export type BassKit = 'fluid' | 'vsco' | 'vscoc' | 'dedos' | 'pua' | 'rubner';
export const BASS_KITS: readonly { id: BassKit; dir: string; label: string }[] = [
  { id: 'fluid', dir: 'bass', label: 'A · Actual (FluidR3)' },
  { id: 'vsco', dir: 'bass-vsco', label: 'B · Pizzicato de contrabajo (VSCO)' },
  { id: 'vscoc', dir: 'bass-vscoc', label: 'C · Pizzicato de cuerdas graves (VSCO)' },
  { id: 'dedos', dir: 'bass-dedos', label: 'D · Bajo eléctrico, dedos' },
  { id: 'pua', dir: 'bass-pua', label: 'E · Bajo eléctrico, púa' },
  { id: 'rubner', dir: 'bass-rubner', label: 'F · Contrabajo real, pizzicato (Rubner 1958)' },
];

/** Piano: 'salamander' = el de siempre (piano de cola de tres capas); el resto, una sola capa de FluidR3. */
export type PianoKit = 'salamander' | 'rhodes' | 'dx' | 'egrand' | 'bright' | 'jrhodes' | 'cola6';
export const PIANO_KITS: readonly { id: PianoKit; dir: string; label: string }[] = [
  { id: 'salamander', dir: 'piano', label: 'A · Piano de cola (el de siempre)' },
  { id: 'rhodes', dir: 'piano-rhodes', label: 'B · Piano eléctrico (tipo Rhodes)' },
  { id: 'dx', dir: 'piano-dx', label: 'C · Piano eléctrico FM (tipo DX)' },
  { id: 'egrand', dir: 'piano-egrand', label: 'D · Piano de cola eléctrico' },
  { id: 'bright', dir: 'piano-bright', label: 'E · Piano brillante (de estudio)' },
  { id: 'cola6', dir: 'piano', label: 'G · Piano de cola, 6 capas de intensidad (más matices)' },
  { id: 'jrhodes', dir: 'piano-jrhodes', label: 'F · Rhodes real de 1977 (jRhodes3, 3 capas)' },
];

/** Batería: el mismo kit de muestras con otro carácter, o escobillas sintetizadas. */
export type DrumKitId = 'natural' | 'seco' | 'calido' | 'escobillas' | 'virtuosity';
export const DRUM_KITS: readonly { id: DrumKitId; label: string }[] = [
  { id: 'natural', label: 'A · Natural (el de siempre)' },
  { id: 'seco', label: 'B · Seco y agudo (jazz moderno)' },
  { id: 'calido', label: 'C · Cálido y oscuro (vintage)' },
  { id: 'escobillas', label: 'D · Escobillas (barrido suave)' },
  { id: 'virtuosity', label: 'E · Kit de jazz real (Virtuosity Drums, 3 micrófonos)' },
];
