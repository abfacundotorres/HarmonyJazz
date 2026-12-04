export const SR = 44100;

/** Lo máximo que se separa de una vez: las pistas se guardan en 16 bits (~0,7 MB por segundo). */
export function maxSegundos(deviceMemory?: number): number {
  return deviceMemory && deviceMemory <= 4 ? 4 * 60 : 8 * 60;
}
