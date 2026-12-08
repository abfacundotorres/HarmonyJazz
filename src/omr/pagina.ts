/**
 * Lectura de una página de partitura (escaneo, foto o PDF dibujado) con visión clásica, sin modelos: encuentra los pentagramas
 * y los compases para poder mostrar cada compás de la imagen junto a la grilla editable («calco asistido»). No reconoce notas ni
 * acordes. Todo son funciones puras sobre una imagen en grises (Uint8Array, 0 = negro, 255 = blanco).
 */

export interface Gris {
  w: number;
  h: number;
  data: Uint8Array;
}
/** Tinta = 1, papel = 0. */
export interface Bin {
  w: number;
  h: number;
  data: Uint8Array;
}

export interface Pentagrama {
  /** Las cinco líneas (posición y del centro de cada una). */
  lineas: [number, number, number, number, number];
  /** Separación entre líneas. */
  sp: number;
  x0: number;
  x1: number;
}
export interface Compas {
  /** Número de pentagrama (0 = el de arriba) y de compás dentro de la página, en orden de lectura. */
  sistema: number;
  x0: number;
  x1: number;
  /** Banda a recortar: incluye la zona de los cifrados, arriba del pentagrama. */
  y0: number;
  y1: number;
}
export interface Pagina {
  /** Ángulo que se corrigió (grados; positivo = la hoja estaba girada en sentido horario). */
  angulo: number;
  pentagramas: Pentagrama[];
  compases: Compas[];
  /** La imagen ya enderezada (para recortar los compases de ella). */
  bin: Bin;
}

/** Pasa RGBA (de un canvas) a grises. */
export function aGrises(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Gris {
  const data = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { w, h, data };
}

/**
 * Binariza con un umbral local (media de una ventana, por imagen integral): aguanta fotos con sombras o luz despareja.
 * Un píxel es tinta si es bastante más oscuro que su entorno (y no es casi blanco).
 */
export function binarizar(g: Gris, ventana = Math.max(15, Math.round(Math.min(g.w, g.h) / 12)), k = 0.82): Bin {
  const { w, h, data } = g;
  const W = w + 1;
  const integral = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let fila = 0;
    for (let x = 0; x < w; x++) {
      fila += data[y * w + x];
      integral[(y + 1) * W + x + 1] = integral[y * W + x + 1] + fila;
    }
  }
  const r = ventana >> 1;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const n = (y1 - y0) * (x1 - x0);
      const suma = integral[y1 * W + x1] - integral[y0 * W + x1] - integral[y1 * W + x0] + integral[y0 * W + x0];
      const v = data[y * w + x];
      out[y * w + x] = v < (suma / n) * k && v < 200 ? 1 : 0;
    }
  }
  return { w, h, data: out };
}

/** Achica una imagen en grises hasta que su lado mayor mida `max` (promedio por bloques). */
export function achicar(g: Gris, max: number): Gris {
  const f = Math.max(g.w, g.h) / max;
  if (f <= 1) return g;
  const w = Math.round(g.w / f), h = Math.round(g.h / f);
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy0 = Math.floor(y * f), sy1 = Math.min(g.h, Math.max(sy0 + 1, Math.floor((y + 1) * f)));
    for (let x = 0; x < w; x++) {
      const sx0 = Math.floor(x * f), sx1 = Math.min(g.w, Math.max(sx0 + 1, Math.floor((x + 1) * f)));
      let s = 0;
      for (let yy = sy0; yy < sy1; yy++) for (let xx = sx0; xx < sx1; xx++) s += g.data[yy * g.w + xx];
      data[y * w + x] = s / ((sy1 - sy0) * (sx1 - sx0));
    }
  }
  return { w, h, data };
}

/** Mejor ángulo de giro (−6…6°) según cuán «afilado» queda el perfil de filas: con las líneas horizontales es máximo. */
export function anguloDeGiro(b: Bin): number {
  // se mira una muestra de la tinta para que sea barato también con fotos grandes
  const paso = Math.max(1, Math.round(Math.sqrt((b.w * b.h) / 300_000)));
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < b.h; y += paso) for (let x = 0; x < b.w; x += paso) if (b.data[y * b.w + x]) { xs.push(x); ys.push(y); }
  if (xs.length < 100) return 0;
  const score = (a: number) => {
    const t = Math.tan((a * Math.PI) / 180);
    const hist = new Float64Array(b.h + Math.ceil(b.w * Math.abs(t)) + 2);
    const off = t < 0 ? Math.ceil(b.w * -t) : 0;
    for (let i = 0; i < xs.length; i++) hist[Math.round(ys[i] - xs[i] * t) + off]++;
    let s = 0;
    for (let i = 0; i < hist.length; i++) s += hist[i] * hist[i];
    return s;
  };
  let mejor = 0, mejorS = score(0);
  for (let a = -6; a <= 6.001; a += 0.25) {
    const s = score(a);
    if (s > mejorS * 1.0005) { mejor = a; mejorS = s; }
  }
  // afinado alrededor del mejor
  for (let a = mejor - 0.25; a <= mejor + 0.2501; a += 0.05) {
    const s = score(a);
    if (s > mejorS) { mejor = a; mejorS = s; }
  }
  return Math.round(mejor * 100) / 100;
}

/** Endereza la imagen con un corte vertical por columna (basta para ángulos chicos: no cambia el tamaño). */
export function girar(b: Bin, angulo: number): Bin {
  if (Math.abs(angulo) < 0.05) return b;
  const t = Math.tan((angulo * Math.PI) / 180);
  const out = new Uint8Array(b.w * b.h);
  for (let x = 0; x < b.w; x++) {
    const dy = Math.round(x * t);
    for (let y = 0; y < b.h; y++) {
      const yy = y + dy;
      if (yy >= 0 && yy < b.h) out[y * b.w + x] = b.data[yy * b.w + x];
    }
  }
  return { w: b.w, h: b.h, data: out };
}

/** Agrupa números consecutivos (≤ `salto` de distancia) y devuelve el centro de cada grupo. */
function centros(idx: number[], salto = 1): number[] {
  const out: number[] = [];
  let ini = -1, ult = -1;
  for (const i of idx) {
    if (ini < 0) ini = ult = i;
    else if (i - ult <= salto) ult = i;
    else { out.push((ini + ult) / 2); ini = ult = i; }
  }
  if (ini >= 0) out.push((ini + ult) / 2);
  return out;
}

/** Cantidad de tinta de una fila en el tramo [x0, x1). */
function tintaFila(b: Bin, y: number, x0: number, x1: number): number {
  let n = 0;
  const base = y * b.w;
  for (let x = x0; x < x1; x++) n += b.data[base + x];
  return n;
}

/** Los pentagramas de la página: filas con una línea larga de tinta, agrupadas de a cinco con separación pareja. */
export function hallarPentagramas(b: Bin): Pentagrama[] {
  const { w, h } = b;
  const cuenta = new Int32Array(h);
  for (let y = 0; y < h; y++) cuenta[y] = tintaFila(b, y, 0, w);
  // una fila de línea de pentagrama tiene tinta en una buena parte del ancho
  const maximo = Math.max(...cuenta);
  if (maximo < w * 0.2) return [];
  const umbral = Math.max(w * 0.25, maximo * 0.45);
  const filas: number[] = [];
  for (let y = 0; y < h; y++) if (cuenta[y] >= umbral) filas.push(y);
  const lineas = centros(filas, 2);
  const out: Pentagrama[] = [];
  for (let i = 0; i + 4 < lineas.length; ) {
    const cinco = lineas.slice(i, i + 5);
    const sp = (cinco[4] - cinco[0]) / 4;
    const parejo = sp >= 4 && cinco.every((y, k) => k === 0 || Math.abs(y - cinco[k - 1] - sp) <= sp * 0.3);
    if (!parejo) { i++; continue; }
    const banda0 = Math.round(cinco[0]), banda1 = Math.round(cinco[4]);
    // extensión horizontal: columnas con tinta en al menos 3 de las 5 líneas
    const colOk = (x: number) => {
      let n = 0;
      for (const y of cinco) {
        const yy = Math.round(y);
        if (b.data[yy * w + x] || b.data[(yy - 1) * w + x] || b.data[(yy + 1) * w + x]) n++;
      }
      return n >= 3;
    };
    let x0 = 0;
    while (x0 < w && !colOk(x0)) x0++;
    let x1 = w - 1;
    while (x1 > x0 && !colOk(x1)) x1--;
    if (x1 - x0 > w * 0.2 && banda1 > banda0) out.push({ lineas: cinco as Pentagrama['lineas'], sp, x0, x1 });
    i += 5;
  }
  return out;
}

/**
 * Posiciones x de las barras de compás de un pentagrama: columnas finas de tinta que cruzan las cinco líneas y no tienen una cabeza
 * de nota pegada (las plicas sí). Las barras dobles y las de repetición se juntan en una. Incluye el borde izquierdo y el derecho.
 */
export function hallarBarras(b: Bin, p: Pentagrama): number[] {
  const { w } = b;
  const top = Math.round(p.lineas[0]);
  const bot = Math.round(p.lineas[4]);
  const alto = bot - top + 1;
  const sp = p.sp;
  const cruza = (x: number) => {
    // tolera trazos a mano y hojas apenas inclinadas: vale la tinta en la columna o en la vecina
    let n = 0;
    for (let y = top; y <= bot; y++) {
      const i = y * w + x;
      if (b.data[i] || (x > 0 && b.data[i - 1]) || (x + 1 < w && b.data[i + 1])) n++;
    }
    return n >= alto * 0.98;
  };
  const cand: number[] = [];
  for (let x = Math.max(0, Math.floor(p.x0 - 2)); x <= Math.min(w - 1, Math.ceil(p.x1 + 2)); x++) if (cruza(x)) cand.push(x);
  // cada grupo de columnas contiguas es una barra (o una barra gruesa): se mide su ancho
  const grupos: { x0: number; x1: number }[] = [];
  for (const x of cand) {
    const g = grupos[grupos.length - 1];
    if (g && x - g.x1 <= 1) g.x1 = x;
    else grupos.push({ x0: x, x1: x });
  }
  const ok: { x0: number; x1: number }[] = [];
  for (const g of grupos) {
    const ancho = g.x1 - g.x0 + 1;
    if (ancho > sp * 0.9) continue; // demasiado gruesa: una cabeza de nota o un trazo, no una barra
    // en los espacios (entre líneas) no puede haber tinta pegada a los lados: las plicas tienen la cabeza de nota
    const lado = Math.max(2, Math.round(sp * 0.75));
    let tinta = 0, total = 0;
    for (let k = 0; k < 4; k++) {
      const y = Math.round((p.lineas[k] + p.lineas[k + 1]) / 2);
      for (const [a, c] of [[g.x0 - lado, g.x0 - 1], [g.x1 + 1, g.x1 + lado]]) {
        for (let x = Math.max(0, a); x <= Math.min(w - 1, c); x++) { tinta += b.data[y * w + x]; total++; }
      }
    }
    if (total && tinta / total > 0.12) continue;
    ok.push(g);
  }
  // juntar barras muy cercanas (dobles, de repetición)
  const xs: number[] = [];
  let ult: { x0: number; x1: number } | null = null;
  for (const g of ok) {
    if (ult && g.x0 - ult.x1 < sp * 1.6) { ult = { x0: ult.x0, x1: g.x1 }; xs[xs.length - 1] = (ult.x0 + ult.x1) / 2; }
    else { ult = g; xs.push((g.x0 + g.x1) / 2); }
  }
  // los bordes del pentagrama también delimitan compases
  if (!xs.length || xs[0] - p.x0 > sp * 2) xs.unshift(p.x0);
  if (p.x1 - xs[xs.length - 1] > sp * 2) xs.push(p.x1);
  return xs;
}

/** Un corchete de casilla (1.ª, 2.ª): `x0`–`x1` es lo que cubre el trazo horizontal y `y` su altura. */
export interface Casilla {
  x0: number;
  x1: number;
  y: number;
}

/**
 * Los corchetes de «1.» y «2.» que van sobre un pentagrama: un trazo horizontal largo, a unos 3–9 espacios arriba de la primera línea, con una
 * marca que baja en el extremo izquierdo. Se ignoran las zonas de las líneas de los otros pentagramas y los trazos curvos (ligaduras).
 */
export function hallarCasillas(b: Bin, p: Pentagrama, otros: Pentagrama[] = []): Casilla[] {
  const { w } = b;
  const sp = p.sp;
  const top = p.lineas[0];
  const y0 = Math.max(0, Math.round(top - 9 * sp));
  const y1 = Math.max(y0, Math.round(top - 3.2 * sp));
  const ocupada = (y: number) => otros.some((o) => o !== p && y >= o.lineas[0] - sp && y <= o.lineas[4] + sp);
  const minimo = Math.round(4.5 * sp);
  const hueco = Math.max(2, Math.round(sp * 0.3));
  const filas: { y: number; x0: number; x1: number }[] = [];
  for (let y = y0; y <= y1; y++) {
    if (ocupada(y)) continue;
    let mejor: { x0: number; x1: number } | null = null;
    let ini = -1, ult = -1;
    for (let x = Math.max(0, Math.floor(p.x0)); x <= Math.min(w - 1, Math.ceil(p.x1)) + 1; x++) {
      const tinta = x <= p.x1 + 1 && b.data[y * w + x] === 1;
      if (tinta) {
        if (ini < 0) ini = x;
        ult = x;
      } else if (ini >= 0 && x - ult > hueco) {
        if (ult - ini >= minimo && (!mejor || ult - ini > mejor.x1 - mejor.x0)) mejor = { x0: ini, x1: ult };
        ini = -1;
      }
    }
    if (ini >= 0 && ult - ini >= minimo && (!mejor || ult - ini > mejor.x1 - mejor.x0)) mejor = { x0: ini, x1: ult };
    if (mejor) filas.push({ y, ...mejor });
  }
  // las filas pegadas que se solapan son un mismo trazo
  const trazos: { y: number; x0: number; x1: number; n: number }[] = [];
  for (const f of filas) {
    const t = trazos[trazos.length - 1];
    if (t && f.y - t.y <= 3 && f.x0 <= t.x1 && f.x1 >= t.x0) {
      t.x0 = Math.min(t.x0, f.x0);
      t.x1 = Math.max(t.x1, f.x1);
      t.y = f.y;
      t.n++;
    } else trazos.push({ y: f.y, x0: f.x0, x1: f.x1, n: 1 });
  }
  const out: Casilla[] = [];
  const marca = (x: number, y: number) => {
    let n = 0;
    for (let k = y + 1; k <= y + Math.round(3 * sp); k++) if (b.data[k * w + x] === 1 || b.data[k * w + Math.max(0, x - 1)] === 1) n++;
    return n >= sp * 1.6;
  };
  for (const t of trazos) {
    if (t.n > Math.max(6, sp * 0.8)) continue; // demasiado grueso para ser un trazo
    // dos corchetes pegados (uno con su marca derecha y el otro con su marca izquierda) forman un solo trazo: se parten en las marcas interiores
    const cortes: number[] = [];
    let ultima = -1e9;
    for (let x = Math.round(t.x0 + 2 * sp); x <= Math.round(t.x1 - 2 * sp); x++) {
      if (!marca(x, t.y)) continue;
      if (x - ultima > 3 * sp && cortes.length === 0 || x - ultima > 3 * sp) cortes.push(x);
      else cortes[cortes.length - 1] = Math.round((cortes[cortes.length - 1] + x) / 2);
      ultima = x;
    }
    const lim = [t.x0, ...cortes, t.x1];
    for (let i = 0; i + 1 < lim.length; i++) {
      const x0 = lim[i], x1 = lim[i + 1];
      if (x1 - x0 < minimo) continue;
      // la marca que baja en el extremo izquierdo (a mano sale inclinada): filas, bajo el trazo, con tinta cerca de ese extremo
      let filasConTinta = 0;
      const xa = Math.max(0, Math.round(x0 - 1.8 * sp)), xb = Math.min(w - 1, Math.round(x0 + 0.6 * sp));
      for (let y = t.y + 1; y <= t.y + Math.round(3 * sp); y++) {
        let hay = false;
        for (let x = xa; x <= xb && !hay; x++) hay = b.data[y * w + x] === 1;
        if (hay) filasConTinta++;
      }
      if (filasConTinta < sp * 2) continue;
      out.push({ x0, x1, y: t.y });
    }
  }
  return out.sort((a, c) => a.x0 - c.x0);
}

/** Un tramo angosto del comienzo del pentagrama que no tiene tinta entre las líneas después de la clave: no es un compás. */
function sinNotas(b: Bin, p: Pentagrama, x0: number, x1: number): boolean {
  if (x1 - x0 > p.sp * 10) return false;
  const a = Math.round(x0 + p.sp * 7), z = Math.round(x1 - p.sp * 0.7);
  if (z <= a) return true;
  for (let x = a; x <= z; x++) {
    for (let k = 0; k < 4; k++) {
      const y = Math.round((p.lineas[k] + p.lineas[k + 1]) / 2);
      if (b.data[y * b.w + x]) return false;
    }
  }
  return true;
}

/** Analiza una página: endereza, halla los pentagramas y corta los compases. */
export function analizarPagina(g: Gris, opciones: { max?: number; enderezar?: boolean } = {}): Pagina {
  const chica = achicar(g, opciones.max ?? 2400);
  let bin = binarizar(chica);
  const angulo = opciones.enderezar === false ? 0 : anguloDeGiro(bin);
  bin = girar(bin, angulo);
  const pentagramas = hallarPentagramas(bin);
  const compases: Compas[] = [];
  pentagramas.forEach((p, s) => {
    const arriba = s === 0 ? 0 : (pentagramas[s - 1].lineas[4] + p.lineas[0]) / 2;
    const abajo = s === pentagramas.length - 1 ? bin.h : (p.lineas[4] + pentagramas[s + 1].lineas[0]) / 2;
    const y0 = Math.max(arriba, p.lineas[0] - p.sp * 6);
    const y1 = Math.min(abajo, p.lineas[4] + p.sp * 3);
    const xs = hallarBarras(bin, p);
    for (let i = 0; i + 1 < xs.length; i++) {
      if (xs[i + 1] - xs[i] < p.sp * 3) continue; // demasiado angosto para ser un compás
      if (i === 0 && sinNotas(bin, p, xs[0], xs[1])) continue; // sólo la clave y el compás, antes de la primera barra (por ejemplo un «|:»)
      compases.push({ sistema: s, x0: Math.round(xs[i]), x1: Math.round(xs[i + 1]), y0: Math.round(y0), y1: Math.round(y1) });
    }
  });
  return { angulo, pentagramas, compases, bin };
}
