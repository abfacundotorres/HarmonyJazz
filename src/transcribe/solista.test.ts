import { describe, expect, it } from 'vitest';
import { sanitizeKey } from '../state/sanitize';
import { DECAE_DB, DEFAULT_SOLISTA, opcionesSolista, SOLISTAS } from './solista';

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
