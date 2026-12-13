import { crearAlmacen } from '../state/blobStore';

/** El modelo de separación (.onnx, ~170 MB) lo elige el usuario y queda guardado sólo en este navegador. */
export const almacenSeparador = crearAlmacen('harmonyjazz-separador', 'modelo');

/** HTDemucs ft: un archivo por pista (batería, bajo, otros, voz), cada uno en su propio lugar. */
export const almacenEspecialista = (pista: string) => crearAlmacen(`harmonyjazz-separador-ft-${pista}`, 'modelo');

/** Un modelo de separación de verdad pesa decenas de MB; algo más chico es otro archivo (una página de error, un texto…). */
export const MIN_MODELO_BYTES = 5 * 1024 * 1024;

export function revisarArchivoModelo(f: { name: string; size: number }): string | null {
  if (!/\.onnx$/i.test(f.name)) return 'El archivo del modelo tiene que ser un .onnx.';
  if (f.size < MIN_MODELO_BYTES) return 'Ese archivo pesa muy poco para ser el modelo (debería pesar más de 100 MB). ¿Se bajó completo?';
  return null;
}
