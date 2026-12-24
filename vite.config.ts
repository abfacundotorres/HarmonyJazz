import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin, type ResolvedConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Content-Security-Policy como meta tag (GitHub Pages no permite configurar cabeceras).
 * Sólo en el build: el servidor de desarrollo de Vite usa scripts inline para el HMR.
 *
 * - connect-src: sólo el propio sitio y la API de GitHub (Sincronizar); el navegador bloquea cualquier otro host.
 *   (abcjs trae URLs de soundfonts que esta app no usa; así quedan inertes por política.)
 * - blob: en script/worker: Tone.js crea AudioWorklets desde blobs.
 * - style-src 'unsafe-inline': React y abcjs aplican estilos en línea.
 * - frame-ancestors no funciona en meta; la app no depende de ello (no tiene sesión ni acciones sensibles).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' blob: 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' https://api.github.com",
  "font-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const csp = (): Plugin => ({
  name: 'harmonyjazz-csp',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) =>
      html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  },
});

/**
 * Modo sin conexión: genera `sw.js` con la lista de todo lo que la app necesita (código, estilos, el worklet
 * del transcriptor, íconos y las muestras de instrumentos, ~4 MB). El service worker las guarda al instalarse
 * y desde entonces responde primero desde el almacenamiento: la app abre y suena sin señal.
 * La versión del caché sale de un hash de los nombres y tamaños, así que cada despliegue renueva el caché.
 */
/** Lo de la IA (motores y modelos) que no entra en la instalación; ver `offline`. */
const IA_RUTAS = /^(ort|omr|models\/basic-pitch)\//;
const IA_PAQUETES = /node_modules\/(@spotify\/basic-pitch|@tensorflow|onnxruntime-web|pdfjs-dist|homr-web|@techstark\/opencv-js|delaunator)\//;

const offline = (): Plugin => {
  let cfg: ResolvedConfig;
  const walk = (dir: string, out: { rel: string; size: number }[] = []) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full, out);
      else out.push({ rel: relative(cfg.publicDir, full).split('\\').join('/'), size: st.size });
    }
    return out;
  };
  return {
    name: 'harmonyjazz-offline',
    apply: 'build',
    configResolved(c) {
      cfg = c;
    },
    generateBundle: {
      // al final: así el HTML ya está en el paquete
      order: 'post',
      handler(_o, bundle) {
      const pub = walk(cfg.publicDir);
      // lo de la IA (motor de «Separar instrumentos», TensorFlow.js de «Aislar solista», sus workers y modelos: varios MB) no entra en la
      // instalación: el service worker lo guarda la primera vez que se usa
      const ia = Object.entries(bundle)
        .filter(([k, b]) => /\.worker-|^assets\/worker-|ort-wasm|pdf\.worker/.test(k) || (b.type === 'chunk' && !b.isEntry && b.moduleIds.some((m) => IA_PAQUETES.test(m))))
        .map(([k]) => k);
      const esIA = (f: string) => ia.includes(f) || IA_RUTAS.test(f);
      const files = [...new Set(['./', 'index.html', ...Object.keys(bundle), ...pub.map((f) => f.rel)])].filter((f) => f !== 'sw.js' && !esIA(f)).sort();
      const version = createHash('sha1')
        .update(files.join('|') + pub.map((f) => f.size).join(','))
        .update(Object.values(bundle).map((b) => ('code' in b ? b.code.length : 0)).join(','))
        .digest('hex')
        .slice(0, 10);
      // la hora de compilación (10 cifras) hace que ordenar los nombres sea ordenar por antigüedad
      const stamp = String(Math.floor(Date.now() / 1000));
      const entry = Object.values(bundle).find((b) => b.type === 'chunk' && b.isEntry)?.fileName ?? '';
      const source = `/* generado por vite.config.ts: no editar */
const CACHE = 'harmonyjazz-${stamp}-${version}';
const FILES = ${JSON.stringify(files)};
const ENTRY = ${JSON.stringify(entry)};
const IA_ARCHIVOS = ${JSON.stringify(ia)};
const IA_RUTAS = ${IA_RUTAS.toString()};
const CACHE_IA = 'hj-ia-1';
self.addEventListener('install', (e) => {
  // 'reload' salta el caché HTTP del navegador (GitHub Pages guarda los archivos 10 minutos): si no, entre dos
  // publicaciones seguidas el service worker podía guardar un index.html viejo junto a código nuevo, o al revés, y la
  // app quedaba en blanco hasta la publicación siguiente.
  e.waitUntil(
    caches
      .open(CACHE)
      .then(async (c) => {
        await Promise.all(
          FILES.map(async (f) => {
            const u = new URL(f, self.location).href;
            const r = await fetch(u, { cache: 'reload' });
            if (!r.ok) throw new Error('No se pudo bajar ' + f);
            await c.put(u, r);
          }),
        );
        // la pantalla principal guardada tiene que apuntar al código de esta versión; si no, no se instala
        for (const f of ['./', 'index.html']) {
          const m = await c.match(new URL(f, self.location).href);
          if (!m || !(await m.text()).includes(ENTRY)) throw new Error('index.html no es de esta versión');
        }
      })
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  // se conserva la versión anterior: una pestaña abierta antes de la actualización todavía puede pedir sus archivos
  // (por ejemplo el motor de audio de Transcribir); las anteriores a esa se borran
  e.waitUntil(
    caches.keys().then((ks) => {
      const mine = ks.filter((k) => k.startsWith('harmonyjazz-')).sort();
      const keep = new Set([CACHE, ...mine.filter((k) => k !== CACHE).slice(-1)]);
      return Promise.all(mine.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
    }).then(() => self.clients.claim()),
  );
});
// primero el caché de esta versión; si falta, el de la anterior; y por último la red
// Aislamiento de origen cruzado: GitHub Pages no deja poner estos encabezados, así que los agrega este service worker a
// lo que sirve. Con ellos el navegador habilita SharedArrayBuffer y el motor de IA puede usar varios hilos. La primera
// visita (todavía sin service worker) corre igual, con un solo hilo.
const aislar = (res) => {
  if (!res || res.status === 0 || res.type === 'opaque' || res.type === 'opaqueredirect') return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
};
const fromCache = async (req, opts) => {
  const cur = await caches.open(CACHE);
  return (await cur.match(req, opts)) || (await caches.match(req, opts));
};
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  // Cada pedido se responde con lo suyo: la raíz de la app ("./" o index.html) con la pantalla principal, y cualquier
  // otro archivo (por ejemplo samples/CREDITS.txt abierto en una pestaña) con ese archivo. Responder a TODA navegación
  // con index.html dejaba una pantalla en blanco al abrir un archivo suelto.
  // lo de la IA no se baja en la instalación; se guarda la primera vez que se usa (así después anda sin conexión)
  const rel = new URL(r.url).pathname.slice(new URL('./', self.location).pathname.length);
  if (IA_ARCHIVOS.includes(rel) || IA_RUTAS.test(rel)) {
    e.respondWith(
      caches.open(CACHE_IA).then(async (c) => {
        const hit = await c.match(r);
        if (hit) return aislar(hit);
        const res = await fetch(r);
        if (res.ok) void c.put(r, res.clone());
        return aislar(res);
      }),
    );
    return;
  }
  e.respondWith(fromCache(r, { ignoreSearch: true, ignoreVary: true }).then((m) => (m ? aislar(m) : fetch(r).then(aislar))));
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
};

/**
 * Motor de IA para «Separar instrumentos» (ONNX Runtime Web): sus archivos (~30 MB) se copian a `ort/` DESPUÉS de armar la lista del
 * modo sin conexión, así que NO se bajan en la instalación: sólo los pide quien usa la función.
 */
const motorIA = (): Plugin => {
  let cfg: ResolvedConfig;
  return {
    name: 'harmonyjazz-motor-ia',
    apply: 'build',
    configResolved(c) {
      cfg = c;
    },
    // la biblioteca también deja su .wasm entre los assets; no se usa (la ruta se fija a `ort/`) y no debe entrar en la lista de archivos
    generateBundle: {
      order: 'pre',
      handler(_o, bundle) {
        for (const k of Object.keys(bundle)) if (/ort-wasm/.test(k)) delete bundle[k];
      },
    },
    closeBundle() {
      const from = join(cfg.root, 'node_modules/onnxruntime-web/dist');
      const to = join(resolve(cfg.root, cfg.build.outDir), 'ort');
      mkdirSync(to, { recursive: true });
      for (const f of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) copyFileSync(join(from, f), join(to, f));
      // «Leer partitura» (homr-web) trae su propia copia de onnxruntime-web (otra versión): sus archivos van a `omr/ort/`
      const desde2 = join(cfg.root, 'node_modules/homr-web/node_modules/onnxruntime-web/dist');
      const a2 = join(resolve(cfg.root, cfg.build.outDir), 'omr/ort');
      mkdirSync(a2, { recursive: true });
      for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) copyFileSync(join(desde2, f), join(a2, f));
      // el .wasm que la biblioteca deja en assets/ (lo emite el worker) no se usa: la ruta se fija a `ort/`
      const assets = join(resolve(cfg.root, cfg.build.outDir), 'assets');
      for (const f of readdirSync(assets)) if (/^ort-wasm/.test(f)) rmSync(join(assets, f));
    },
  };
};

// base relativo para que funcione en GitHub Pages o en cualquier subcarpeta
export default defineConfig({
  base: './',
  plugins: [react(), csp(), offline(), motorIA()],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as any);
