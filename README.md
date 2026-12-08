# HarmonyJazz

Webapp para aprender jazz en trompeta: armonía aplicada, vocabulario, play-along generado y análisis de lo que tocás por micrófono. Todo escrito para trompeta en Si♭ (o en concierto).

- **Hoy:** plan diario corto, con tonalidad del día y un solo foco por sesión, sin minutos ni casilleros.
- **Play-along:** progresiones de práctica (formas y ejercicios, no temas) con estilos swing, en 2, balada y bossa: ii–V–I en las 12 tonalidades, blues, rhythm changes, forma modal, cadenas de ii–V, cambios de Coltrane… o la tuya, en cualquier tonalidad, con acorde actual, guide tones y escala.
- **Lecciones:** 12 lecciones de nivel avanzado con ejercicios generados en las 12 tonalidades y registro de tempos.
- **Grabá tu solo:** en el play-along, la app transcribe lo que tocás, lo escribe según cada acorde y lo analiza (llegadas a guide tones, tiempo fuerte, contratiempo, espacio, registro).
- **Vocabulario:** tu colección de frases, cargadas a mano (en Si♭ o concierto) y transportables por el ciclo de cuartas.
- **Transcribir:** cargá un audio, bajale la velocidad sin cambiar el tono, marcá pasajes en loop y guardalos para seguir otro día.
- **Tu toma:** al grabar tu solo se guarda también el audio; lo escuchás ahí mismo y lo podés llevar a Transcribir.
- **Mis temas:** la app no trae standards: cargá vos los tuyos, a medida que los estudiás, de a uno o en masa desde un texto, con loop de compases y transposición.
- **Modo atril:** la grilla y el acorde actual en letra grande a pantalla completa, para el celular en el atril.
- **Sin conexión:** se instala como app en Android y funciona sin señal; la pantalla se queda encendida mientras suena.
- **Copia de seguridad:** guardá y restaurá tus temas, frases, progreso y pasajes.
- **Afinador:** afinación (La = 440 o 442), medición de estabilidad en notas largas, notas de referencia, bordón (nota sostenida) y evolución día a día de las notas largas, que se guardan solas.
- **Metrónomo:** de péndulo (tipo Maelzel): la varilla va y viene con el reloj de audio, llega al tope justo en cada clic y la pesa se arrastra (o se mueve con el teclado) para cambiar el tempo, con el nombre italiano. Cuatro voces sintetizadas (madera, clic, hi-hat, cencerro), una voz grabada de un metrónomo mecánico real y "Mi sonido": ocho perillas (altura, madera, metal, ataque, siseo, duración, acento y mezcla de la grabación) con puntos de partida y botones para probar. Play/stop en el propio aparato; pulsos 1 a 12, subdivisión (corcheas, tresillos, semicorcheas), sólo contratiempos, compases en silencio y subida de tempo (en el panel plegable).

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # tests del núcleo musical, generadores y detector de altura
npm run build    # sitio estático en dist/
```

## Publicar en GitHub Pages

El workflow `.github/workflows/deploy.yml` publica `dist/` en cada push a `main`. Hay que activarlo una vez: **Settings → Pages → Source: GitHub Actions**. Para usarla en el celular, abrí la URL y elegí "Agregar a pantalla de inicio".

## Licencia

HarmonyJazz se distribuye bajo la **GNU AGPL v3** ([`LICENSE`](LICENSE)): la función «Leer notas y acordes» usa [homr](https://github.com/liebharc/homr) (Christian Liebhardt, AGPL-3.0) a través de [homr-web](https://github.com/jymen/homr-web), y esa licencia se extiende a la app. El código fuente completo es este repositorio. Detalles y otros créditos (rapidocr, PaddleOCR, OpenCV, ONNX Runtime) en [`public/licenses/homr-web-NOTICE.txt`](public/licenses/homr-web-NOTICE.txt).

## Leer una partitura (PDF o foto)

En **Mis temas → Calcar de una partitura** se elige un PDF o una foto y, con «Leer notas y acordes de esta página», la app la lee sola (reconocimiento óptico de música, en el navegador, sin enviar nada a ningún servidor): arma el tema con compases, melodía y acordes y lo deja abierto para corregirlo. En partituras impresas la melodía sale casi exacta; con letra manuscrita se equivoca más (sobre todo en las notas y en símbolos como `-`, `Δ`, `ø`). Los modelos (~180 MB) no están en el repositorio: `bash scripts/modelos-omr.sh` los baja a `public/omr/` (lo hace el deploy), y el navegador los guarda la primera vez que se usa la función (hace falta conexión esa vez).

## Créditos de audio

- Piano: [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3), Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- Contrabajo y trompeta: FluidR3 SoundFont, Frank Wen, MIT.

Detalle de cambios y licencias en [`public/samples/CREDITS.txt`](public/samples/CREDITS.txt).

El diseño completo está en [`docs/DISENO.md`](docs/DISENO.md).

El micrófono necesita HTTPS o `localhost`. Usá auriculares para que el análisis no capte el acompañamiento.
