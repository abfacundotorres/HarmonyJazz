/**
 * Prueba de auriculares: con el acompañamiento sonando y sin tocar nada, el micrófono no debería detectar notas. Si detecta, está captando
 * el piano y el bajo por el parlante: lo que «toques» se mezcla con eso y los retos pierden valor.
 */
export const PRUEBA_MS = 6000;
/** Notas detectadas en silencio a partir de las cuales se da por captado el acompañamiento (alguna suelta puede ser ruido). */
export const NOTAS_BLEED = 3;

export interface ResultadoPrueba {
  estado: 'limpio' | 'capta' | 'sin-acompañamiento';
  mensaje: string;
}

export function veredictoPrueba(notasDetectadas: number, sonoElAcompanamiento: boolean): ResultadoPrueba {
  if (!sonoElAcompanamiento) return { estado: 'sin-acompañamiento', mensaje: 'No sonó el acompañamiento durante la prueba: dale play y probá de nuevo.' };
  if (notasDetectadas >= NOTAS_BLEED) {
    return {
      estado: 'capta',
      mensaje: `El micrófono detectó ${notasDetectadas} notas sin que toques: está captando el acompañamiento. Usá auriculares o bajá el volumen; mientras tanto no marco pasos solo.`,
    };
  }
  return { estado: 'limpio', mensaje: 'Micrófono limpio: no capta el acompañamiento.' };
}
