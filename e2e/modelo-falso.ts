// Modelo de juguete con la misma forma de entradas y salidas que HTDemucs (cuatro pistas = la entrada por 0,1 / 0,2 / 0,3 / 0,4):
// prueba todo el camino (guardar el modelo, motor ONNX en wasm, tandas, mezcla, WAV, motor de reproducción), no la calidad de la separación.
const BASE64 = 'CAg6jQMKHgoId2F2ZWZvcm0KA2F4MRICd3UiCVVuc3F1ZWV6ZQoSCgJ3dQoBdxIEdGltZSIDTXVsChUKBHNwZWMKBHplcm8SAnN6IgNNdWwKGQoCc3oKA2F4MRIDc3p1IglVbnNxdWVlemUKGAoDc3p1CgNzaHASBGZyZXEiBkV4cGFuZBIEZmFrZSofCAEIBAgBCAEQAUIBd0oQzczMPc3MTD6amZk+zczMPioTCAEQB0IDYXgxSggBAAAAAAAAACoOEAFCBHplcm9KBAAAAAAqMwgFEAdCA3NocEooAQAAAAAAAAAEAAAAAAAAAAQAAAAAAAAAAAgAAAAAAABQAQAAAAAAAFogCgh3YXZlZm9ybRIUChIIARIOCgIIAQoCCAIKBAis/xRaIAoEc3BlYxIYChYIARISCgIIAQoCCAQKAwiAEAoDCNACYiAKBHRpbWUSGAoWCAESEgoCCAEKAggECgIIAgoECKz/FGIkCgRmcmVxEhwKGggBEhYKAggBCgIIBAoCCAQKAwiAEAoDCNACQgQKABAR';
export function modeloFalso(): Buffer {
  const base = Buffer.from(BASE64, 'base64');
  // ModelProto.doc_string (campo 6): relleno válido para pasar de los 5 MB que exige la pantalla
  const relleno = Buffer.alloc(6 * 1024 * 1024, 32);
  const len: number[] = [];
  let n = relleno.length;
  while (n > 127) {
    len.push((n & 127) | 128);
    n >>>= 7;
  }
  len.push(n);
  return Buffer.concat([base, Buffer.from([0x32, ...len]), relleno]);
}

