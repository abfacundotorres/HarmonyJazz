declare module 'demucs-web' {
  export interface Canal {
    left: Float32Array;
    right: Float32Array;
  }
  export class DemucsProcessor {
    constructor(opts: { ort: unknown; sessionOptions?: Record<string, unknown>; onProgress?: (p: { progress: number }) => void; onLog?: (fase: string, msg: string) => void });
    loadModel(buf: ArrayBuffer): Promise<unknown>;
    separate(left: Float32Array, right: Float32Array): Promise<{ drums: Canal; bass: Canal; other: Canal; vocals: Canal }>;
  }
  export const CONSTANTS: { SAMPLE_RATE: number };
}
