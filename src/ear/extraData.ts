/** Datos de la audioperceptiva ampliada (sin dependencias: lo usa también el resumen de aciertos de core.ts). */
const ids = <T extends { id: string }>(l: readonly T[]) => l.map((x) => x.id);
export const MODOS: { id: string; label: string; semis: number[] }[] = [
  { id: 'ionian', label: 'Jónico (mayor)', semis: [0, 2, 4, 5, 7, 9, 11, 12] },
  { id: 'dorian', label: 'Dórico', semis: [0, 2, 3, 5, 7, 9, 10, 12] },
  { id: 'phrygian', label: 'Frigio', semis: [0, 1, 3, 5, 7, 8, 10, 12] },
  { id: 'lydian', label: 'Lidio', semis: [0, 2, 4, 6, 7, 9, 11, 12] },
  { id: 'mixolydian', label: 'Mixolidio', semis: [0, 2, 4, 5, 7, 9, 10, 12] },
  { id: 'aeolian', label: 'Eólico (menor natural)', semis: [0, 2, 3, 5, 7, 8, 10, 12] },
];
export const MODO_IDS = ids(MODOS);
export const modoId = (k: string) => `mo:${k}`;

export const RESOLUCIONES: { id: string; label: string; off: number; q: string; suffix: string }[] = [
  { id: 'I', label: 'I mayor (resolución)', off: 0, q: 'maj7', suffix: 'maj7' },
  { id: 'i', label: 'i menor', off: 0, q: 'm7', suffix: 'm7' },
  { id: 'vi', label: 'vi menor (cadencia rota)', off: 9, q: 'm7', suffix: 'm7' },
  { id: 'bVI', label: '♭VI mayor (cadencia rota)', off: 8, q: 'maj7', suffix: 'maj7' },
];
export const SIG_PREFIJOS = [
  { id: 'M', label: 'ii–V mayor', ii: { q: 'm7', suffix: 'm7' } },
  { id: 'm', label: 'ii–V menor', ii: { q: 'm7b5', suffix: 'm7b5' } },
];
export const SIG_IDS = SIG_PREFIJOS.flatMap((p) => RESOLUCIONES.map((r) => `${p.id}:${r.id}`));
export const sigId = (k: string) => `si:${k}`;

/** Patrones de ocho corcheas (un compás de 4/4): X ataque, · silencio. */
export const RITMOS_OIDO: { id: string; label: string; slots: string }[] = [
  { id: 'negras', label: 'Negras', slots: 'X·X·X·X·' },
  { id: 'corcheas', label: 'Corcheas seguidas', slots: 'XXXXXXXX' },
  { id: 'contra', label: 'Contratiempos', slots: '·X·X·X·X' },
  { id: 'tresTres', label: 'De a tres corcheas (3+3+2)', slots: 'X··X··X·' },
  { id: 'puntillo', label: 'Negra con puntillo y corchea', slots: 'X··XX··X' },
  { id: 'sincopa', label: 'Síncopa (anticipo del tiempo 3)', slots: 'X··X··XX' },
];
export const RITMO_IDS = ids(RITMOS_OIDO);
export const ritId = (k: string) => `ri:${k}`;

export const GRADOS_SEP: { id: string; label: string; semis: number }[] = [
  { id: 'b7', label: '♭7 (7ª menor)', semis: 10 },
  { id: '7', label: '7ª mayor', semis: 11 },
  { id: '6', label: '6ª', semis: 9 },
  { id: '9', label: '9ª', semis: 14 },
  { id: '11', label: '11ª', semis: 17 },
  { id: '#11', label: '♯11', semis: 18 },
];
export const SEP_IDS = ids(GRADOS_SEP);
export const sepId = (k: string) => `se:${k}`;

export const INVERSIONES: { id: string; label: string }[] = [
  { id: '0', label: 'Fundamental en el bajo' },
  { id: '1', label: '3ª en el bajo (1ª inversión)' },
  { id: '2', label: '5ª en el bajo (2ª inversión)' },
  { id: '3', label: '7ª en el bajo (3ª inversión)' },
];
export const INV_IDS = ids(INVERSIONES);
export const invId = (k: string) => `in:${k}`;
export const CALIDADES_INV = ['maj7', 'm7', 'dom7'];

export const BAJOS: { id: string; label: string }[] = [
  { id: 'raices', label: 'Fundamentales y quintas (1-5-1-5)' },
  { id: 'arp', label: 'Arpegio (1-3-5-3)' },
  { id: 'esc', label: 'Escala (1-2-3-4)' },
  { id: 'crom', label: 'Arpegio y aproximación cromática (1-3-5 + semitono)' },
];
export const BAJO_IDS = ids(BAJOS);
export const bajoId = (k: string) => `ba:${k}`;

/** Ítems con su rótulo, para el resumen de aciertos. */
export const EXTRA_ITEMS: { id: string; group: string; label: string }[] = [
  ...MODOS.map((m) => ({ id: modoId(m.id), group: 'Modos', label: m.label })),
  ...SIG_PREFIJOS.flatMap((p) => RESOLUCIONES.map((r) => ({ id: sigId(`${p.id}:${r.id}`), group: 'Cómo resuelve', label: `${p.label} → ${r.label}` }))),
  ...RITMOS_OIDO.map((r) => ({ id: ritId(r.id), group: 'Dictado rítmico', label: r.label })),
  ...GRADOS_SEP.map((g) => ({ id: sepId(g.id), group: '7ª y tensiones', label: g.label })),
  ...INVERSIONES.map((i) => ({ id: invId(i.id), group: 'Inversiones', label: i.label })),
  ...BAJOS.map((b) => ({ id: bajoId(b.id), group: 'Líneas de bajo', label: b.label })),
];

export const fmtSlots = (s: string) => s.split('').join(' ');

export type ExtraKind = 'mod' | 'sig' | 'rit' | 'sep' | 'inv' | 'baj';

export interface ExtraDef {
  kind: ExtraKind;
  label: string;
  /** Texto explicativo de la pantalla. */
  help: string;
}
export const EXTRA_DEFS: ExtraDef[] = [
  { kind: 'mod', label: 'Modos', help: 'El piano sostiene la tónica y la trompeta toca una escala de ocho notas. Elegí el modo: cada uno tiene una nota que lo delata (♭3 y 6 natural en dórico, 4ª aumentada en lidio, ♭7 en mixolidio, ♭2 en frigio).' },
  { kind: 'sig', label: 'Cómo resuelve', help: 'Suena un ii–V y después un acorde más. Elegí a dónde va: la resolución esperada o una cadencia rota. Fijate si el ii es menor (m7) o semidisminuido (m7♭5): anuncia mayor o menor.' },
  { kind: 'rit', label: 'Dictado rítmico', help: 'La trompeta toca un compás de corcheas sobre el pulso del piano (dos veces seguidas). Elegí el patrón: X es un ataque y · es silencio, cada símbolo es una corchea.' },
  { kind: 'sep', label: '7ª y tensiones', help: 'El piano toca una tríada y la trompeta una nota sobre ella. Elegí qué grado es: ♭7, 7 mayor, 6, 9, 11 o ♯11. Las notas de color se reconocen por cómo chocan o se funden con el acorde.' },
  { kind: 'inv', label: 'Inversiones', help: 'Un acorde de cuatro notas en bloque. Elegí qué nota está en el bajo: la fundamental, la 3ª, la 5ª o la 7ª. Escuchá el movimiento de la nota más grave.' },
  { kind: 'baj', label: 'Líneas de bajo', help: 'Un bajo caminante sobre un ii–V–I mayor, un compás por acorde. Elegí cómo camina: sólo fundamentales y quintas, arpegio, escala o arpegio con aproximación cromática.' },
];


export const EXTRA_IDS: Record<ExtraKind, string[]> = {
  mod: MODO_IDS,
  sig: SIG_IDS,
  rit: RITMO_IDS,
  sep: SEP_IDS,
  inv: INV_IDS,
  baj: BAJO_IDS,
};
const ITEM_ID: Record<ExtraKind, (k: string) => string> = { mod: modoId, sig: sigId, rit: ritId, sep: sepId, inv: invId, baj: bajoId };
/** Id de ítem (el que se guarda en las estadísticas) de una clave de `EXTRA_IDS`. */
export const extraItemId = (kind: ExtraKind, key: string) => ITEM_ID[kind](key);
/** Clave de `EXTRA_IDS` a partir del id de ítem. */
export const extraKey = (itemId: string) => itemId.slice(3);

