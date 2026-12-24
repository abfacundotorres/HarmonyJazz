# HarmonyJazz: documento de diseño

Webapp para aprender jazz en trompeta (nivel avanzado): armonía aplicada, vocabulario, play-along y escucha por micrófono, organizado en un plan diario.

## Principios

1. **Todo en lectura de trompeta en Si♭.** Notación, cifrados, guide tones y afinador se muestran escritos (2ª mayor arriba) y con un clic pasan a concierto. Internamente todo está en concierto.
2. **Ortografía correcta.** Las notas se modelan como letra + alteración, no como números MIDI: G7alt se escribe G A♭ A♯ B C♯ E♭ F. Las transposiciones son por intervalo (letras + semitonos).
3. **Las 12 tonalidades como unidad de progreso.** Cada ejercicio registra en qué tonalidades salió limpio y a qué tempo.
4. **Generar, no almacenar.** Los ejercicios se generan sobre cualquier progresión y tonalidad, así el material nunca se agota.
5. **Sin backend.** Web estática con el progreso en `localStorage`. Se puede desplegar en GitHub Pages y funciona en el celular.

## Arquitectura

```
src/
  theory/      núcleo musical puro (sin dependencias, con tests)
    notes.ts     notas, intervalos, grados, transposición, colocación en registro
    scales.ts    21 escalas (modos, menor melódica y sus modos, disminuidas, bebop…)
    chords.ts    parser de cifrados, calidades, escala-acorde, análisis de notas
    chart.ts     progresiones "Dm7 G7 | Cmaj7 | %" → acordes ubicados en corcheas
    voicings.ts  voicings rootless A/B con conducción de voces
  exercises/
    generators.ts  11 generadores de líneas (guide tones, arpegios, enclosures, bebop,
                   1-2-3-5, pares de tríadas, pentatónicas, side-slipping, desplazamiento)
    abc.ts         línea + carta → notación ABC (armadura, alteraciones por compás, ligaduras)
  content/     progresiones, repertorio (sólo armonía), lecciones, frases del usuario y plan diario
  transcribe/  audios guardados (IndexedDB), selecciones, loop y picos de la onda
  auth/        contraseña de acceso (traba en el navegador)
  audio/engine.ts  play-along con Tone.js: bajo walking, comping rootless, batería con swing,
                   melodía guía, cuenta, metrónomo en 2 y 4
  pitch/       detector YIN + segmentador de notas + captura del micrófono
  state/       persistencia (ajustes, historial, tonalidades dominadas)
  ui/          React: Hoy, Play-along, Lecciones, Vocabulario, Transcribir, Afinador
```

### Flujo de un ejercicio

`progresión (concierto) → transponer a la tonalidad elegida → generador → MelNote[] (concierto)`, y después:
- `toAbc(..., transpose: Si♭)` → partitura escrita (abcjs);
- `engine.play({ chart, melody })` → acompañamiento y, opcionalmente, la línea sonando.

### Play-along

- Se agenda un chorus por vez (`Transport.scheduleRepeat`), así cada vuelta es distinta (comping y walking aleatorizados).
- El swing se aplica posicionando el contratiempo en `beat + swing` (0,5 = recto, 0,67 = tresillo).
- El bajo camina con fundamental, notas del acorde o de la escala, y una aproximación cromática o por 5ª a la siguiente fundamental.
- El piano usa la forma A o B del voicing rootless, la que menos se mueve respecto del anterior, con ritmos tipo Charleston y anticipaciones.
- **Instrumentos reales:** piano (Salamander Grand Piano V3), contrabajo y trompeta (FluidR3), unas 34 muestras (~3 MB) servidas desde el propio sitio. Se piden al abrir la pantalla; `Tone.Sampler` interpola las notas intermedias. Si no cargan (por ejemplo, sin conexión) se usan los sintetizadores de respaldo y la interfaz lo avisa. La **batería usa muestras reales** (Salamander Drumkit, CC BY-SA 3.0: ride, hi-hat, bombo, caja y notas fantasma); sólo el respaldo sin conexión es sintético. Créditos y licencias en `public/samples/CREDITS.txt` y en el pie de la app (el piano es CC BY 3.0 y exige atribución).
- **Mezcla y volumen:** cada instrumento pasa por un bus; la salida va a un compresor, un limitador y un recortador suave que garantiza un techo de ~0,91 (sin saturar). Los niveles se ajustaron **midiendo la salida real** (rms por instrumento y del conjunto), no a oído. El control de volumen va **después** del compresor (si no, éste aplasta lo que se sube) y va de −14 a +2 dB respecto de una base de +2 dB; el conjunto queda en ≈ −9,7 dBFS de rms (la versión original estaba en −16,8) y, al máximo, ~3 % de las muestras roza el techo.
- **Humanización:** microvariaciones de tiempo por instrumento (piano apenas atrás, bajo apenas adelante; melodía y clic exactos), variación de intensidad y una dinámica que crece en los primeros coros.
- **Robustez:** los avisos visuales llevan un número de generación y se descartan si el motor se detuvo o reinició (Tone no puede cancelar uno que ya pasó a `requestAnimationFrame`); `play()` se cancela solo si hubo un stop durante la preparación; en móviles pide la sesión de audio `playback` y mantiene un `<audio>` silencioso.
- **Estilos:** swing (walking), swing en 2, balada (escobillas, bajo en 2, piano sostenido) y bossa nova (corcheas rectas, clave 3-2 en rim, bajo fundamental–quinta). Cada progresión trae un estilo por defecto que se puede cambiar.
- `engine.locate(performance.now())` convierte un instante en (chorus, corchea cuantizada con swing) usando `AudioContext.getOutputTimestamp()`: es el reloj que usa la transcripción.

### Escucha

- YIN sobre bloques de 2048 muestras (~60 fps) con la cancelación de eco, la supresión de ruido y el AGC desactivados.
- `NoteTracker` emite una nota cuando la altura se mantiene unos 60 ms.
- Cada nota se clasifica contra el acorde que suena: del acorde / tensión / de la escala / cromática.
- **Reto de guide tones:** con cada cambio de acorde se abre una ventana de un tiempo; acierta si la primera nota relevante es la 3ª o la 7ª.
- **Notas largas:** se mide la dispersión (desvío estándar en cents) para trabajar la estabilidad del sonido.
- Se recomienda usar auriculares: el micrófono no separa la trompeta del acompañamiento.

### Transcripción del solo

En el play-along, con el micrófono activo, **● Grabar solo** captura cada inicio y fin de nota y, al terminar:
1. ubica cada evento en la forma con `engine.locate`, compensando ~85 ms del retardo propio de la detección;
2. arma notas que duran hasta la siguiente o hasta su fin, y las corta en el final del chorus (`pitch/transcribe.ts`);
3. escribe cada altura con la ortografía del acorde que suena (sobre G7alt, A♭ es ♭9 y A♯ es ♯9);
4. muestra la partitura por chorus, permite escucharla sobre el acompañamiento y analiza: llegadas a guide tones en los cambios, notas del acorde en tiempo fuerte, ataques en contratiempo, espacio, cromatismo y registro, con comentarios concretos.

Es una aproximación: no capta notas fantasma, glissandos ni notas más rápidas que ~60 ms.

### Plan diario

Tres bloques, sin minutos ni temporizador ni casilleros (poco, pero a fondo): calentamiento y sonido, un solo foco del día y el tema de la semana. Con mes elegido el foco alterna técnica y lenguaje; sin mes rota entre técnica en la tonalidad del día, escala del día, armonía aplicada (lección foco) y vocabulario (frase). La tonalidad del día recorre el ciclo de cuartas y el tema rota cada semana. No hay racha ni historial de minutos.

### Vocabulario: tus frases, cargadas a mano

La app **no trae frases propias**: el Vocabulario es una colección que carga el usuario (`content/phrases.ts`, guardada en `localStorage`). Cada frase se carga con notas, cifrado, tonalidad, modo, nivel y tempo, escritas como estén en la partitura del usuario: **en Si♭ o en concierto** (se convierte a concierto al guardar). Hay un teclado de entrada (alteración, octava, duración) y una vista previa en partitura. Una vez guardada, la frase se estudia con la misma tarjeta de ejercicio de las lecciones: partitura, play-along sobre su armonía, tempo y las 12 tonalidades con registro de dominio.

Las frases de prueba del analizador (`exercises/fixtures.ts`) sólo se usan en los tests y no forman parte de la app.

**Fuentes libres:** se evaluó el libro abierto *A Guide to Exploring Jazz Improvisation* (open.maricopa.edu, CC BY 4.0); desde este entorno el sitio devolvió 403 y no se pudo leer. No se incorporó contenido de él.

### Sin repertorio propio

La app **no trae standards**: ni melodías, ni letras, ni cifrados de temas de terceros. Las progresiones incluidas son **formas y ejercicios** (ii–V–I en las 12 tonalidades, blues de jazz, rhythm changes, forma modal, una cadena de ii–V mayores y menores y una progresión menor con ii–V a la relativa, sustituciones, cambios de Coltrane) y no se presentan como temas. Los temas que el usuario estudia los carga él en "Mis temas" (con la grilla o pegando texto), y quedan en su navegador. Se había armado un Repertorio de 28 temas con sólo la armonía, escrito de memoria; el usuario decidió quitarlo para evitar el riesgo de que pareciera contenido de terceros.

**Decisión sobre iReal Pro:** no se importa su formato. Aunque hay lectores abiertos hechos por la comunidad y las grillas sólo traen acordes, no se pudieron verificar sus términos de uso y el repositorio es público.

### Transcribir

Pestaña para sacar música de oído a partir de audios propios (`ui/pages/Transcribe.tsx`, `ui/components/transcribe/`, `transcribe/`). Los archivos se guardan en **IndexedDB**, sólo en el dispositivo; nada se sube. Cada audio guarda su posición, velocidad, afinación, filtros, selección, pasajes, marcadores, grilla, entrenador y apuntes, para seguir otro día.

**Motor de audio.** Hay dos, y la app elige sola:
- **Motor preciso** (`stretch.ts`, `pv.ts`, `engine.worklet.ts`, `engine.ts`): se decodifica el audio entero, se pasa a 16 bits y lo reproduce un `AudioWorklet` con un núcleo propio (`PlayerCore`). Estira el tiempo con un **vocoder de fase con bloqueo de fase y ataques intactos** (`pv.ts`): cuadros de 4096 muestras con 75 % de solape; cada parcial conserva su fase aunque el cuadro salga de otro lugar del original (la rotación se mide en el propio audio, comparando con un cuadro tomado un salto antes), las frecuencias vecinas a cada pico giran con él, y el giro se calcula sobre la suma de los canales y se aplica igual a los dos (la imagen estéreo no cambia). Los ataques se detectan un poco más adelante en el audio (salto de energía en bloques de 3 ms); alrededor de cada uno los cuadros pasan tal cual y a velocidad normal, y el paso se atrasa antes y se adelanta después para que el golpe caiga en su lugar exacto. El cuadro se calcula en cinco etapas, una por bloque de audio, y un limitador evita que los discos masterizados al tope recorten. Afina por remuestreo de Hermite y trata el loop como una señal circular: los últimos 12 ms se mezclan con el audio anterior al inicio, así que el loop dura exactamente lo marcado y **no tiene cortes ni clics**. Los saltos (buscar, pausar, cambiar de modo) llevan fundidos de 2 ms. El método anterior (**WSOLA**) queda como "estiramiento liviano" para aparatos lentos (casilla al pie del reproductor): cuesta la cuarta parte.
- **Reproductor simple** (`MediaEngine`): el `<audio>` del navegador. Sirve para cualquier duración, pero el loop se corta un instante y no hay afinación, filtros ni espectrograma. Se usa si el audio decodificado superaría ~260 MB (unos 12–15 min en estéreo), si el navegador no admite worklets, si falla la decodificación o si el usuario lo pide.

**Calidad del estiramiento, medida** (`scripts/medir-estiramiento.ts`, `stretchBench.ts`, `pv.test.ts`): una banda sintética (bajo, piano, trompeta con vibrato, platillo y hi-hat) se genera a tempo normal y también directamente a la velocidad lenta, que sirve de referencia exacta. Al 50 %, vocoder contra WSOLA: distancia espectral de lo sostenido 2,2 contra 3,4 dB; de los ataques 3,0 contra 3,4 dB; parecido de la curva de ataques 0,73 contra 0,55; imagen estéreo 3,3 contra 3,9 dB; y, golpe por golpe, cada platillo cae a ±1 ms de su lugar (WSOLA los adelanta 34 ms, con ±9 ms de variación). Gana en todas las velocidades y combinaciones de instrumentos probadas. Con un trío de muestras reales (el play-along de la app) no hay muestras no finitas ni recortes; los agudos por encima de 8 kHz bajan unos 2 dB al 50 % (el ruido de los platillos pierde algo de energía al recombinar cuadros). Costo: ~25× tiempo real en esta máquina (WSOLA ~100×) y ningún cuadro calculado "de golpe". **No se pudo escuchar**: los números dicen que es más fiel a la referencia, no que guste más.

**Medido** (`stretch.test.ts`, núcleo puro y determinista): a 50/75/150/200 % el tono de un seno de 440 Hz se mantiene entre 438 y 442 Hz y la posición avanza al ritmo pedido (±0,12 s en 4 s); +100 centésimas da 466,16 ± 1 Hz sin cambiar la velocidad; un tono estable no pulsa (±8 % de amplitud); un acorde conserva sus tres frecuencias; en loop, la posición nunca sale del tramo, el salto máximo entre muestras en el empalme no supera 1,6× el de la señal original (a 50, 100 y 150 %) y diez vueltas de 0,6 s duran 6,0 s; la pausa entre repeticiones deja un silencio de 0,45–0,6 s. Costo de CPU: ~100× tiempo real en promedio y, en régimen, el peor bloque de 128 muestras tarda 0,7 ms de los 2,7 ms disponibles (en un celular puede ser varias veces más lento).

**Análisis** (`fft.ts`, `spectro.ts`, `pitch.ts`):
- **Espectrograma** con eje de altura logarítmico (E2–C7, 3 filas por semitono), líneas en cada Do (o en cada "Do" escrito si se lee en Si♭) y las notas detectadas encima.
- **Nota que suena** junto al cursor: suma de armónicos sobre el espectro, con estimación de desafinación en centésimas.
- **Detección de notas de una selección**: suma de armónicos por cuadro + seguimiento de Viterbi + segmentación. **Es una estimación**: en señales sintéticas (trompeta con vibrato, 5 audios de 20 notas) encontró 99–100 % de las notas, con precisión de 100 % (sola), 92 % (bajo suave), 79 % (bajo tan fuerte como el solo) y 66 % (bajo al doble o timbre apagado); las notas sobrantes son armónicos del bajo. Con grabaciones reales va a rendir peor. El "corte de graves" del reproductor también se aplica a la detección. Se puede escuchar lo detectado con la trompeta de la app, ocultar las notas débiles y pasar la selección a Vocabulario (cuantizada a corcheas con el tempo de la grilla; el borrador viaja por `localStorage` y se abre en el editor).

**Click de metrónomo alineado** (`PlayerCore.setClick`): se genera dentro del worklet a partir de la posición de origen y de la grilla, así que cae con la música a cualquier velocidad y también tras la vuelta del loop; sirve para comprobar de oído que la grilla (tempo y "el 1") coincide con el disco. Medido: cada click cae a ±15 ms de su lugar a 50, 100 y 150 %, el acento (tiempo 1) es más agudo y el filtro "quitar el centro" no lo anula.

**Estimación de afinación** (`estimateTuning`): mide la desafinación de ~240 instantes del audio y promedia en un círculo de 100 centésimas. En señales sintéticas dio el desvío correcto (0, +12, +27, +30, −35, +44 centésimas, error ≤ 8) y devolvió "sin resultado" con ruido y con silencio. En la interfaz propone corregirlo con el ajuste fino.

**Otras herramientas:** velocidad 25–200 %, afinación ±12 semitonos y ±100 centésimas, filtro de graves y agudos (dos biquad en cascada, 24 dB/oct), "quitar el centro" / "sólo el centro", preajuste "Aislar trompeta"; grilla de compases (tempo por toques, "el 1 está aquí", loops de 1/2/4/8 compases, ajuste de la selección a compases y a tiempos); marcadores con nombre; **entrenador de loops** (sube la velocidad cada N repeticiones hasta la meta, con pausa entre repeticiones); pasajes guardados con su velocidad; apuntes. Gestos: tocar = ir ahí, arrastrar = seleccionar, arrastrar un borde = ajustarlo, pellizco o rueda = zoom, franja general para moverse.

**Lo que no pude verificar:** cómo suena. La calidad del estiramiento a velocidades bajas en música real (transitorios de la batería, piano), la latencia y los cortes en un Android real y el consumo de memoria con audios largos en un celular sólo se pueden juzgar escuchando y probando en el aparato.

### Calidad: pruebas, linter y datos dañados

- **Tests unitarios** (`vitest`, 343): teoría musical, patrones del acompañamiento, núcleo de audio (frecuencia, velocidad, afinación, loop, click: medidos), detección de notas con señales sintéticas, copia de seguridad, validación de datos, plantillas de grilla.
- **Pruebas de navegador** (`e2e/`, Playwright, 43 + 1 que requiere la contraseña real): todas las pantallas (título principal, sin desbordes), **accesibilidad con axe-core en claro y oscuro** (0 violaciones), controles táctiles de ≥ 44 px, contraseña, **datos guardados dañados** (30 combinaciones: ninguna rompe la app), recuadro de recuperación ante un error de dibujado, aviso de almacenamiento lleno, **sin conexión** (service worker), manifiesto instalable, atril, copia de seguridad, editor de grilla y Transcribir de punta a punta (velocidad, loop, entrenador, compases, detección, afinación, reproductor simple, borrar un audio abierto, toma de audio con micrófono simulado). Corren contra el sitio compilado, con la misma política de seguridad que en producción. Para la prueba de la contraseña real: `HJ_PASSWORD=... npm run e2e`.
- **Linter** (`oxlint`, `.oxlintrc.json`; no se usa ESLint porque `typescript-eslint` no es compatible con TypeScript 7): reglas de correctitud, hooks de React y accesibilidad (`jsx-a11y`), con avisos tratados como errores. Se desactivaron las reglas puramente estilísticas (por ejemplo preferir `<output>` a `role="status"`) y las que asumen React Compiler (`refs`, `set-state-in-effect`, `purity`), porque la app usa el patrón de "última referencia" a propósito.
- **CI** (`.github/workflows/ci.yml`): lint + tests + build, y un trabajo aparte con las pruebas de navegador (informe como artefacto si algo falla). El despliegue también corre el lint.
- **Datos dañados:** todo lo que se lee de `localStorage` pasa por `state/sanitize.ts` (se descarta campo por campo lo inválido y se usan los valores por defecto), también al restaurar una copia (que informa qué se descartó). Si igual una pantalla falla, `ErrorBoundary` muestra un recuadro con "Reintentar", "Ir al inicio", "Bajar una copia de mis datos" y "Borrar los datos de la app". Antes de esto, 19 de 432 combinaciones de datos dañados dejaban la pantalla en blanco.
- **Actualizaciones:** el service worker conserva la versión anterior del caché y busca primero en la actual, para que una pestaña abierta antes de publicar siga funcionando (antes perdía el motor preciso de Transcribir hasta recargar); la app avisa "Hay una versión nueva".

### Práctica en el celular: sin conexión, atril, copia de seguridad

- **Sin conexión** (`vite.config.ts`, plugin `offline`, `main.tsx`): el build genera `sw.js` con todo lo que la app necesita (código, estilos, el worklet, íconos y las muestras de instrumentos, ~4 MB). El service worker lo guarda al instalarse y responde primero desde el almacenamiento; la versión del caché sale de un hash de nombres y tamaños, así que cada despliegue lo renueva y la app avisa (\"Hay una versión nueva… Recargar\"). El manifiesto trae íconos PNG de 192 y 512 px (y uno *maskable*) para poder instalarla en Android. **Verificado:** con el servidor apagado, la app recarga, el play-along se dibuja y las muestras salen del caché. (La simulación de "sin conexión" de Playwright no sirve para esto: se probó apagando el servidor.)
- **Pantalla encendida** (`ui/wakeLock.ts`): mientras suena el play-along o un audio de Transcribir y mientras está abierto el atril. Si el navegador no admite la API, no hace nada. No se pudo verificar en un celular real.
- **Modo atril** (`ui/components/Atril.tsx`): pantalla completa con el acorde actual enorme, el siguiente, los cuatro tiempos, la grilla en letra grande (ajustable con A−/A+, se recuerda), el compás que suena resaltado y siempre a la vista, el loop marcado, y los controles de ▶/■ y tempo. Usa pantalla completa si el navegador la permite.
- **Copia de seguridad** (`state/backup.ts`, `ui/components/BackupCard.tsx`, en Hoy): un JSON con los temas, frases, progreso, ajustes y las fichas de los audios (pasajes, marcadores, grilla). **No** incluye la contraseña, los borradores ni los audios (pesan decenas de MB). Restaurar reemplaza los datos tras confirmar y valida el archivo (rechaza lo que no es una copia, claves raras y datos desmesurados). Avisa si hace 14 días o más que no se hace una copia.

### Tu toma de audio

Al usar "Grabar solo" en el play-along, además de las notas se graba el audio del micrófono con `MediaRecorder` (`pitch/mic.ts`). La toma se escucha en una tarjeta (`ui/components/TakeAudio.tsx`) y se puede guardar en Transcribir, que la abre sola. **Se convierte a WAV** (`pitch/wav.ts`): el audio crudo de una grabación dice que dura "Infinity", lo que rompe la barra de avance y el reproductor simple; se verificó con un micrófono simulado de Chromium (toma de 3,5 s → vista previa con duración finita → Transcribir con el motor preciso). Con auriculares se oye sólo la trompeta; sin ellos también se cuela el acompañamiento.

### Pantallas táctiles

En dispositivos con puntero "grueso" (`@media (pointer: coarse)`) los botones, selectores y resúmenes miden al menos 44 px, los deslizadores tienen un pulgar de 28 px y las casillas 24 px. Se detectó con un barrido de todas las pantallas a 360 px de ancho (antes: botones de 31 px, deslizadores de 16 px y casillas de 13 px); el mismo barrido no encontró desbordes horizontales, errores en consola ni controles sin nombre.

### Editor de grilla: atajos

`content/chartTemplates.ts` y el panel "Atajos" de `ChartEditor`: los siete acordes de la tonalidad elegida (mayor o menor) para ponerlos en el casillero con un toque; plantillas (ii–V–I, ii–V corto, ii–V–i menor, turnaround, backdoor, sustitución tritonal, blues de 12 compases, rhythm changes A, cadena de ii–V por cuartas) que se agregan después del compás elegido; y transposición de toda la grilla (±½ tono, ±cuarta) con ortografía de jazz (bemoles). Las plantillas se verifican en las 12 tonalidades y el blues y los rhythm changes coinciden con las progresiones de la app.

### Lecciones: paso a paso y desglose de cada línea

Cada una de las 12 lecciones tiene, además del texto, un **paso a paso** (5–6 pasos de práctica progresiva), **por qué funciona** (3 puntos) y 4–6 ejercicios. Para cada línea generada se muestra **cómo está armada**: la fórmula exacta del generador (`recipe`) y, nota por nota, sus primeros cuatro compases, con el analizador `analyzeLick`. Las fórmulas se verifican con tests que ejecutan cada generador y comparan los grados que produce con lo que la receta dice. Los textos se traducen a la lectura elegida (Si♭ o concierto); sin transposición se dejan intactos para conservar la ortografía intencional (por ejemplo C♭ en la escala alterada de G).

### Loops, transposición y biblioteca propia

- **Loop:** en el play-along se toca un compás para marcar el inicio y otro para el final. `sliceChart` recorta la forma y el motor la repite, así que el bajo, el piano y la grabación del solo trabajan sobre el tramo.
- **Transposición:** los temas con tonalidad usan el selector de las 12 tonalidades; los demás (y las progresiones propias sin tonalidad) se transponen de a medio tono con ortografía de jazz (`semitoneInterval`: el tritono es una 5ª disminuida, C → G♭).
- **Mis temas:** cifrados cargados por el usuario, guardados en `localStorage` (hasta 500). Se limpian secciones (`[A]`, `*A`), repeticiones y saltos de línea (`normalizeChartText`) y se validan al guardar, al importar y al leer, por si el almacenamiento tiene datos dañados. Se exportan e importan como `.json`.
- **Editor de grilla (estilo iReal Pro):** `ChartEditor` + `content/chartDoc.ts`. El tema se arma por compases (1–4 acordes, `%`), con paleta de raíz y calidad, secciones (Intro/A/B/C/D/Coda), inicio/fin de repetición y finales 1.º/2.º, con deshacer/rehacer. `compileDoc` despliega las repeticiones a un cifrado plano (lo que toca el play-along); el `doc` se guarda junto al tema (`UserTune.doc`) para seguir editándolo, y `chart` es siempre su versión desplegada. También se puede pegar texto (modo "Texto").
- **Sonido:** `audio/patterns.ts` genera (con semilla, sin audio y con tests) el bajo caminante, el comping de piano y la batería; `audio/engine.ts` los toca con piano/bajo/trompeta/batería reales. El swing depende del tempo. El ajuste "Salida" (automática/celular/normal) activa en el celular un filtro pasaaltos, realce de presencia y armónicos del bajo, porque un altavoz de celular casi no reproduce graves. La salida tiene un techo duro (~−0,8 dBFS) sin sobremuestreo, que rebasaba el techo en los transitorios de la batería.
- **Carga masiva:** un texto o archivo `.txt` con varios temas (cada uno empieza con `# Nombre`; `tonalidad:`, `tempo:`, `estilo:` y `compositor:` son opcionales; los saltos de línea separan compases). `parseBulk` devuelve un resultado por tema con su línea, avisos y error, así que un tema roto no frena a los demás. La tonalidad se deduce del último acorde sólo cuando éste es una tónica clara; si no, el tema queda sin tonalidad fija (se transpone de a medio tono). Hay vista previa antes de importar, detección de repetidos (mismo nombre y cifrado) y un tope de 500 temas. Los finales 1ª/2ª no se expanden solos: el cifrado se escribe completo.
- **Sin el Real Book:** la app no trae contenido con derechos de autor (melodías ni cifrados de libros comerciales). El usuario carga los suyos.
- **Diagnóstico de audio:** el reproductor muestra un medidor del sonido que genera la app y avisa si el audio del navegador está pausado o si todo está apagado; en móviles pide la sesión de audio "playback" y mantiene un `<audio>` silencioso.

### Editor: comodidad en el celular

La grilla del editor también muestra 4 compases por fila. El **teclado** (casillero del acorde, ◂ ▸, raíz y calidad en filas con desplazamiento horizontal) queda fijo abajo (`position: sticky`) mientras se recorre la grilla. Con "Avanzar solo" (se recuerda), al elegir la calidad pasa al casillero o compás siguiente. Tocar un acorde de un compás partido elige ese casillero. **Rango:** "Elegir rango" fija el inicio y el siguiente toque marca el final; Copiar, Cortar, Pegar (después del rango), Repetir y Borrar actúan sobre el rango (`content/barOps.ts`). Copiar y Repetir no arrastran secciones, repeticiones ni finales; Cortar sí, para poder mover un bloque.

### Estudio guiado de escalas

La pantalla **Escalas** (`ui/pages/Scales.tsx`, contenido y generación en `content/scaleStudy.ts`) cubre las 21 escalas del motor en cuatro grupos (mayor y modos, menor melódica, simétricas y bebop, pentatónicas y blues). Cada una trae qué es, sobre qué acordes se usa, qué escuchar y un consejo propio. El **camino de estudio** son seis patrones, de lo lento a lo ágil: una octava, dos octavas, terceras, 1-2-3-5 sobre cada grado, arpegios dentro de la escala y grupos de cuatro notas. El pentagrama se genera en la tonalidad elegida (Si♭ o concierto) dentro del registro F♯3–G♯5 escrito, y la escala suena con la trompeta de la app (`engine.playExercise`: metrónomo en 2 y 4, cuenta previa, repetición, tempo que sube solo y aviso de la nota que suena, que el pentagrama resalta). El progreso se guarda en `mastery` con la clave `scale:<escala>:<patrón>` y el mejor tempo por tonalidad; "¿Qué estudio hoy?" elige la combinación (escala, patrón) con menos tonalidades marcadas y, dentro de ella, la primera sin marcar siguiendo el ciclo de cuartas desde la del día. Los tests recorren las 21 escalas × 6 patrones × 12 tonalidades (registro, compases completos, ABC sin advertencias). La alterada se escribe por funciones sobre el dominante (♭9, ♯9, 3, ♯11, ♭13, ♭7), como en el resto de la app.

### Ejercicios de práctica con explicación completa

`content/practice.ts` define cada ejercicio de **calentamiento** (15, en 5 series de 3 que rotan por día) y de **técnica** (8, uno por día) con: línea corta, para qué sirve, metrónomo y duración, pasos numerados, consejos de trompeta y un pentagrama opcional. En **Hoy** cada uno es una línea que se despliega. Los pentagramas fijos están en ABC en altura escrita (Si♭) y pasan a concierto con `visualTranspose` si se elige esa vista. Los de técnica **se generan en la tonalidad del día** (`content/techniqueAbc.ts`: escalas, patrones y arpegios dentro del registro F♯3–C6 escrito, con la armadura escrita); los tests recorren las 12 tonalidades (registro, compases completos, ABC sin advertencias). En **Lecciones**, cada ejercicio trae "Cómo practicar este ejercicio" (`content/exerciseGuides.ts`): foco, pasos propios del tipo de línea, un método común de cinco pasos con un tempo de partida (la mitad del sugerido), qué escuchar y consejos de trompeta. Los textos son míos y están pendientes de revisión pedagógica del usuario.

### Salida de celular: medición y corrección del bajo

`scripts/medir-audio.mjs` graba la salida real (lo que llega al altavoz) con Chromium y `scripts/medir-audio.py` informa pico, rms, % de muestras sobre 0,89 y reparto por bandas. Con eso se vio que el excitador de armónicos del bajo (salida "celular") metía una distorsión fuerte (`Distortion` 0,8 con +14 dB de entrada y +4 dB de salida) **antes** del control de volumen: sonaba a fuzz y saturaba aunque el volumen estuviera bajo, y en algunas corridas (≈1 de 6 en bajo solo) la salida quedaba 7 dB más alta con ~12 % de las muestras contra el techo. Ahora es una saturación suave asimétrica (`tanh`, 2.º y 3.er armónico) a −10 dB; el corte de graves baja de 120 a 90 Hz (sube el cuerpo del bajo) y, para no ganar margen de más, el bajo baja 4 dB sólo en la salida celular. Además cada nota del bajo dura entre 84 y 98 % de su valor (antes todas ~98 %). La muestra de contrabajo (FluidR3) casi no tiene energía por encima de 250 Hz: es opaca y corta de ataque; mejorar eso de fondo requiere otra fuente de muestras con licencia verificable.

### Tocar mientras se edita

El botón ▶ del teclado del editor toca la grilla que se está armando (en concierto, con el tempo y el estilo del tema) y resalta el compás que suena. Cada chorus agenda el siguiente (`runChorus` en `engine.play`), así que `engine.queueChart(chart)` hace entrar la grilla editada **en la vuelta siguiente**, sin reiniciar y aunque cambie la cantidad de compases. Si la grilla queda incompleta (acordes vacíos o inválidos) se sigue tocando la última versión válida. Cambiar el tempo o el estilo sí reinicia.

### Grilla de reproducción (estilo iReal Pro)

`ChordBoard` dibuja 4 compases por fila (también en el celular; la letra se adapta al ancho con unidades de contenedor). Si el tema tiene su grilla escrita (`doc`), `docLayout` indica de qué compás escrito sale cada compás que se toca (`unrollOrder`), y el tablero muestra la forma escrita con rótulos de sección, barras de repetición y casillas 1.º/2.º; el compás que suena se resalta en cualquiera de sus pasadas y el siguiente se tiñe suave. Un tema pegado como texto se muestra plano. Los loops siguen usando índices de la carta desplegada. El cifrado se dibuja al estilo iReal (`theory/chordFormat.ts`: Δ7, -7, ø7, °7, alteraciones en superíndice); el ajuste "Estilo de cifrado" (en "Más") vuelve a maj7/m7/m7♭5.

## Seguridad y privacidad

- **Sin red:** la app no hace peticiones a terceros, salvo `api.github.com` si el usuario conecta «Sincronizar». Una CSP (meta tag, sólo en el build) lo impone: `connect-src 'self' https://api.github.com`, sin scripts inline, `object-src 'none'`. `abcjs` trae URLs de soundfonts que no se usan; la CSP las deja inertes.
- **Audio local:** el micrófono se analiza en el dispositivo; no se graba ni se envía. Se libera al apagarlo.
- **Datos en el dispositivo:** configuración, registro de práctica, tempos dominados y temas propios, en `localStorage`. Sin cuentas propias, cookies ni rastreo. Con «Sincronizar», además en un repositorio privado del usuario; la clave queda en `localStorage` (`hj:sync-clave`), fuera de las copias.
- **Entrada de usuario:** la progresión propia pasa por un parser estricto; el código propio no usa `innerHTML` ni `eval`.
- **CI/CD:** permisos mínimos (`contents: read`); `pages: write` e `id-token: write` sólo en el job de deploy.
- **Pendiente:** las acciones de GitHub están fijadas por etiqueta (`@v4`), no por SHA de commit; `frame-ancestors` no se puede fijar desde un meta tag en GitHub Pages.

## Roadmap

**Hecho en la iteración 3:** instrumentos reales (piano, contrabajo, trompeta), mezcla medida, más volumen sin saturar, humanización, control de volumen, y corrección de dos carreras del motor (stop).

**Hecho en la iteración 2:** estilos (balada, bossa, swing en 2), balada en E♭ (los temas con nombre propio se quitaron después), transcripción y análisis del solo, despliegue en GitHub Pages y manifest para instalarla.

**Corto plazo**
- Elegir y comparar otros bancos de piano y contrabajo; más capas de velocidad.
- Guardar las tomas transcriptas para seguir el progreso en el tiempo.
- Resaltar la nota actual en la partitura durante la reproducción.
- Estilos: latin, double-time.

**Mediano plazo**
- Transcripción asistida: grabar un solo y obtener la notación con el análisis contra los cambios.
- Ejercicios de oído: dictado de cualidades, guide tones y progresiones.
- Repetición espaciada por tonalidad y ejercicio, según las marcas de tempo.
- Funcionamiento offline (service worker).

**Opcional (requiere backend)**
- Sincronización entre dispositivos.
- Tutor con IA que genere frases nuevas y comente las grabaciones.

## Limitaciones conocidas

- Piano, contrabajo y trompeta son muestras reales, pero el **acompañamiento sigue siendo generado**, no un trío grabado, y la batería, aunque son muestras reales, toca patrones generados. La calidad musical (fraseo del bajo, comping) no se puede evaluar sin escucharla: los números del documento miden niveles y tiempos, no gusto.
- Si se cambia el tempo durante la reproducción, el chorus vuelve a empezar.
- La detección de altura es monofónica y necesita auriculares para no confundirse con el acompañamiento.

## Estética vintage y créditos
- **Identidad:** retrato ilustrado en azules y crema, dado por el usuario (original reducido en `docs/logo/logo-1024.jpg`). Los íconos (`public/logo-192.png`, `logo-512.png`, `logo-apple-180.png` y `logo-maskable-512.png`, éste con la figura más chica para que ningún recorte del lanzador corte la cabeza) salen de esa imagen a 256 colores. Misma marca en la cabecera. `background_color` = `#1b5582` (el azul del fondo) y `theme_color` = `#ecdfc0`. Al cambiar el logo, cambiar también el nombre de los archivos: así Chrome nota el ícono nuevo en la app instalada.
- **Tipografía:** DM Serif Display (OFL 1.1, paquete `@fontsource`, se sirve desde el propio sitio y el service worker la guarda) para títulos, marca y cifras grandes; el resto sigue en sans del sistema.
- **Paleta:** claro = papel beige y tinta marrón (acento `#7d4f0c`, contraste verificado con axe); oscuro = "club de noche" marrón cálido con latón. Textura de papel con ruido SVG en data-URI (permitido por la CSP). Tarjetas con doble filete; cabecera con filete doble.
- **Créditos:** pantalla propia `#/creditos` (enlace en el pie) con licencias de sonido, tipografía y programas. Antes abría un archivo suelto y daba pantalla blanca porque el service worker respondía **toda** navegación con `index.html`; ahora cada pedido recibe su propio archivo (test e2e de regresión en `e2e/creditos.spec.ts`).

## Temas (skins)
Once opciones en Más → Apariencia (las cuatro últimas son Negro puro, Estudio verde, Noche azul y Alto contraste): **Automático** (Vintage de día y Club de noche cuando el celular está en modo oscuro), **Vintage**, **Club de noche**, **Papel de partitura** (blanco liso, tinta negra y lápiz rojo; Libre Baskerville), y tres **Blue Note** (azul, naranja y rojo; Barlow Condensed en mayúsculas, esquinas rectas, sombra dura y trama de puntos). Cada tema redefine las variables CSS en un bloque `:root[data-theme='…']` (`styles.css`); sin atributo es el automático. `ui/themes.ts` guarda el nombre, la descripción y la paleta de cada uno (para las muestras del selector) y un test comprueba que coincidan con el CSS y que todo texto, texto tenue y acento cumpla 4,5:1 sobre el fondo y las tarjetas; `e2e/temas.spec.ts` pasa axe en los cuatro temas nuevos. El tema se guarda en los ajustes (`settings.theme`, entra en la copia de seguridad) y se aplica en `main.tsx` antes de dibujar, para que no parpadee el de por defecto; también actualiza el color de la barra del navegador. Para agregar uno: sumarlo a `THEMES`, escribir su bloque en el CSS y correr los tests. Las partituras siguen sobre papel claro en todos los temas. Las tipografías se sirven desde el propio sitio (OFL) y entran en el caché sin conexión.

## Progreso y repaso espaciado
`state/progress.ts` (puro, con tests) calcula todo a partir de `mastery` (mejor tempo por ejercicio y tonalidad), `log` (minutos por día) y `seen` (día de la última marca y cuántos días distintos se marcó, por ejercicio y tonalidad). Los identificadores de `mastery` son `lección:n`, `scale:escala:patrón` y `lick:id`; `ui/progressItems.ts` los traduce a nombre y enlace (y descarta los de frases borradas). El calendario de repasos es 2, 4, 9, 18 y 35 días; marcar dos veces el mismo día cuenta una. Es una regla simple a propósito: sirve para que ninguna tonalidad quede abandonada, no para optimizar la memoria. Los gráficos son columnas de CSS en la tinta del tema, con su tabla equivalente ("Ver como tabla"); las matrices se desplazan hacia los costados con la primera columna fija y son enfocables con el teclado.

## Compases de 3/4 y 6/8
Una progresión puede declarar su compás al comienzo del texto (`@3/4 Dm7 | G7 …`, `@6/8 …`; sin indicación es 4/4). `parseChart` lo guarda en `Chart.meter` y todo lo demás lee el largo del compás con `barLen` (8 corcheas en 4/4, 6 en 3/4 y 6/8), el pulso con `pulseLen` (2 corcheas; 3 en 6/8) y los pulsos con `beatsPerBar` (4, 3 o 2), en lugar de suponer 8 corcheas. En 3/4 entran hasta 3 acordes por compás (2+1 pulsos con dos) y en 6/8 hasta 2. El tempo es siempre el del pulso: la negra en 4/4 y 3/4, la negra con puntillo en 6/8. En 3/4 se aplica el swing como en 4/4; en 6/8 las tres corcheas del pulso van iguales. Los patrones (`audio/patterns.ts`) tienen una rama propia para estos compases y el código de 4/4 quedó intacto; otros estilos (bossa, latin, en 2) se tocan como swing. El motor cuenta `beatsPerBar` clics de entrada y pone el metrónomo en los contratiempos (2 y 4; 2 y 3; segundo pulso). `locate` (la transcripción del solo) cuantiza por pulso. Las partituras salen con `M:3/4` o `M:6/8` y, en 6/8, las notas no cruzan el pulso. Lo que no usa compases (generadores de líneas, frases, lecciones) sigue en 4/4 y las frases rechazan una indicación de compás. En el editor, el selector "Tipo de compás" quita los acordes que no entran y avisa (se puede deshacer). Como siempre en el audio, se midió la estructura (posiciones, registro, intensidades) pero no cómo suena.

## El mes con focos
Alternativa al plan rotativo para quien quiere profundizar en pocas cosas. `Focus` = título + resumen + 4 `FocusWeek` (título, meta y 3 `FocusTask`). Una `FocusTask` es un `PracticeExercise` (explicación y pentagrama opcional) con un enlace opcional con marcadores `{k}` (tonalidad del día) y `{rep}` (tema elegido). Los focos de técnica reutilizan ejercicios de `practice.ts` y le anteponen lo que se busca esa semana; los de lenguaje llevan a ejercicios de Lecciones (`?ex=N`) o al play-along; el repertorio es un recorrido genérico (forma y armonía, melodía, improvisar con una idea, grabar y evaluar) que nombra el tema elegido. `buildMonthPlan` arma el día: sesión N → semana `⌊(N−1)/6⌋` (máximo la cuarta), tarea `(N−1) mod 6 mod 3` y "segunda vez" si `(N−1) mod 6 ≥ 3` (se agrega el aviso de exigirse un poco más). `MonthPlan` (`state: month`) guarda el mes, los focos, el tema y el día de comienzo; es vigente sólo ese mes y mientras existan los focos y el tema. El repertorio apunta a un tema propio de "Mis temas" porque la app no trae temas de terceros: para trabajar un standard se carga su cifrado ahí. Las tarjetas de Hoy y el selector de Mi mes viven en el grupo Hoy. La tabla de tríadas del foco de tríadas mayores se verifica con un test contra la teoría (`triadDegrees`).
