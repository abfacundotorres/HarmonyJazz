export interface Grabadora {
  /** Empieza a guardar el audio. No hace nada si ya estaba grabando. */
  empezar: () => void;
  /** Termina y devuelve lo grabado (null si no se estaba grabando o no hubo nada). Se puede volver a empezar enseguida. */
  terminar: () => Promise<Blob | null>;
}

/** Graba el audio de un micrófono ya abierto. Cada grabación junta lo suyo: cortar una y empezar otra no las mezcla. */
export function crearGrabadora(stream: MediaStream): Grabadora {
  let actual: { rec: MediaRecorder; partes: Blob[] } | null = null;
  return {
    empezar: () => {
      if (actual || typeof MediaRecorder === 'undefined') return;
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported?.(t));
      try {
        const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        const partes: Blob[] = [];
        rec.ondataavailable = (e) => e.data.size > 0 && partes.push(e.data);
        rec.start(1000);
        actual = { rec, partes };
      } catch {
        actual = null;
      }
    },
    terminar: () =>
      new Promise((res) => {
        const a = actual;
        actual = null;
        if (!a) return res(null);
        const listo = () => res(a.partes.length ? new Blob(a.partes, { type: a.rec.mimeType }) : null);
        if (a.rec.state === 'inactive') return listo();
        a.rec.onstop = listo;
        a.rec.stop();
      }),
  };
}

export interface MicGrabadora extends Grabadora {
  /** Suelta el micrófono. */
  cerrar: () => void;
}

/** Abre el micrófono sólo para grabar (sin detectar notas, que en un concierto largo gasta batería de más). */
export async function abrirMicParaGrabar(): Promise<MicGrabadora> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  return { ...crearGrabadora(stream), cerrar: () => stream.getTracks().forEach((t) => t.stop()) };
}
