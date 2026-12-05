import type { TrackMeta } from './audioStore';

const DIA = 86_400_000;

export interface FichaProgreso {
  id: string;
  name: string;
  /** Pasajes guardados. */
  pasajes: number;
  acordes: boolean;
  apuntes: boolean;
  /** Días desde que se abrió por última vez. */
  dias: number;
}

export interface ResumenTranscribir {
  audios: number;
  pasajes: number;
  conAcordes: number;
  conApuntes: number;
  /** Audios abiertos en los últimos 7 días. */
  estaSemana: number;
  /** Lo más reciente primero. */
  lista: FichaProgreso[];
  /** Audios con trabajo hecho (pasajes, acordes o apuntes) que hace 7 días o más que no se abren. */
  retomar: FichaProgreso[];
}

/** Lo trabajado en Transcribir, a partir de las fichas guardadas. */
export function resumenTranscribir(tracks: TrackMeta[], ahora: number): ResumenTranscribir {
  const lista = [...tracks]
    .sort((a, b) => b.opened - a.opened)
    .map<FichaProgreso>((t) => ({
      id: t.id,
      name: t.name,
      pasajes: t.loops.length,
      acordes: !!t.acordes && t.acordes.filas.length > 0,
      apuntes: t.text.trim().length > 0,
      dias: Math.max(0, Math.floor((ahora - t.opened) / DIA)),
    }));
  return {
    audios: lista.length,
    pasajes: lista.reduce((a, f) => a + f.pasajes, 0),
    conAcordes: lista.filter((f) => f.acordes).length,
    conApuntes: lista.filter((f) => f.apuntes).length,
    estaSemana: lista.filter((f) => f.dias < 7).length,
    lista,
    retomar: lista.filter((f) => f.dias >= 7 && (f.pasajes > 0 || f.acordes || f.apuntes)).sort((a, b) => b.dias - a.dias),
  };
}

export const hace = (dias: number) => (dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`);
