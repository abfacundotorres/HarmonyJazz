/**
 * Estudios del método de Arban (J. B. Arban, «Grande méthode complète de cornet à pistons et de saxhorn», París, L. Escudier, 1864;
 * dominio público: el autor murió en 1889). Cada estudio está transcripto de la edición original (escaneo IMSLP 863916) y escrito en do
 * para que la app lo lleve a las 12 tonalidades, como pide el propio método (cada ejercicio se repite por todas las tonalidades).
 * Sólo se incluye lo que se pudo leer con certeza en la fuente; el resto del método se agrega a medida que se verifica.
 */
import type { Lick } from './licks';

const compases = (bars: string[]) => bars.join(' ');

/** Estudio n.º 48 (p. 142, «De l'accord parfait majeur et mineur»): tríada de do en 6/8, subiendo y bajando por inversiones. */
const ARBAN_48: Lick = {
  id: 'arb-48',
  name: 'Arban n.º 48 · tríada en 6/8',
  key: 'C',
  mode: 'major',
  level: 'Esencial',
  tempo: 60,
  chart: '@6/8 C | C | C | C | C | C | C',
  line: compases([
    'C4 E4 G4 G4 E4 C4',
    'E4 G4 C5 C5 G4 E4',
    'G4 C5 E5 E5 C5 G4',
    'C5 E5 G5 G5 E5 C5',
    'G4 C5 E5 E5 C5 G4',
    'E4 G4 C5 C5 G4 E4',
    'C4 E4 G4 G4 E4 C4',
  ]),
  idea:
    'Del método de Arban (1864), p. 142, n.º 48. Siete compases de 6/8 sobre la tríada mayor: se sube por inversiones (do-mi-sol, mi-sol-do, sol-do-mi, do-mi-sol) y se baja del mismo modo. ' +
    'En el método el ejercicio recorre todas las tonalidades por cuartas (do, fa, si♭, mi♭, la♭, re♭, fa♯, si, mi, la, re, sol, do); la app lo lleva a las que elijas. ' +
    'Cada grupo de tres corcheas se toca ligado de a dos o de a tres: empezá ligado y después probalo picado. Dos pulsos por compás, el tempo marca la negra con puntillo. ' +
    'El método cierra cada tonalidad con una nota larga; acá la última es la fundamental y podés sostenerla.',
};

export const FRASES_ARBAN: Lick[] = [ARBAN_48];

export const fraseArbanById = (id: string): Lick | undefined => FRASES_ARBAN.find((l) => l.id === id);
export const esFraseArban = (id: string) => id.startsWith('arb-');
