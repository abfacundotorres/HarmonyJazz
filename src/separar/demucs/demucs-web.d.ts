// Sólo para la prueba que compara con la librería original (dependencia de desarrollo).
declare module 'demucs-web' {
  export class DemucsProcessor {
    constructor(opts: { ort: unknown });
    separate(left: Float32Array, right: Float32Array): Promise<Record<'drums' | 'bass' | 'other' | 'vocals', { left: Float32Array; right: Float32Array }>>;
  }
}
