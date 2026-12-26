/** «¿Qué querés hacer?»: encuentra una función por lo que uno diría, no por cómo se llama la pantalla. Se carga al abrir el menú. */
export interface Entrada {
  titulo: string;
  href: string;
  /** Otras palabras con que se la buscaría. */
  claves: string;
}
export const FUNCIONES: Entrada[] = [
  { titulo: 'La sesión de hoy', href: '#/hoy', claves: 'empezar practicar meta temas qué hago rutina sesion guiada' },
  { titulo: 'Eco: contestar frases con la trompeta', href: '#/entrenar?que=eco', claves: 'llamada respuesta repetir oido imitar frase escuchar tocar' },
  { titulo: 'Reflejos: la nota del acorde sin pensar', href: '#/entrenar?que=reflejos', claves: 'guide tones tercera septima tensiones rapido acordes velocidad novena' },
  { titulo: 'Leer a primera vista', href: '#/entrenar?que=lectura', claves: 'lectura partitura leer ritmo pentagrama' },
  { titulo: 'Sostener el tempo sin metrónomo', href: '#/entrenar?que=pulso', claves: 'pulso ritmo swing corcheas me apuro atraso tiempo' },
  { titulo: 'Reconstruir la forma de un tema', href: '#/entrenar?que=forma', claves: 'memorizar memoria acordes grilla me pierdo olvido sin trompeta' },
  { titulo: 'Chequeo mensual', href: '#/entrenar?que=chequeo', claves: 'avance progreso medir evaluacion prueba mejorar' },
  { titulo: 'Tocar con la banda', href: '#/playalong', claves: 'play along acompañamiento base pista backing piano bajo bateria improvisar tocar tema' },
  { titulo: 'Repetir un tramo en loop', href: '#/playalong', claves: 'loop compases vuelta parte puente dificil flojos' },
  { titulo: 'Cambiar de tonalidad', href: '#/playalong', claves: 'transponer transportar tono doce tonalidades' },
  { titulo: 'Cuatros con la app', href: '#/playalong?estudio=1', claves: 'fours alternados intercambio batería dialogo solo' },
  { titulo: 'Retos de solo', href: '#/playalong?estudio=1', claves: 'improvisar ideas solo desafio respiro motivo' },
  { titulo: 'Seguí la forma con la banda en silencio', href: '#/playalong?estudio=1&silencios=1', claves: 'perderse jam silencios forma me pierdo' },
  { titulo: 'Grabar una toma y evaluarla', href: '#/playalong?toma=1', claves: 'grabar grabarme microfono solo escuchar analisis errores' },
  { titulo: 'Mis temas', href: '#/repertorio', claves: 'repertorio standards lista memoria pasos avance' },
  { titulo: 'Cargar un tema nuevo', href: '#/repertorio?cargar=1', claves: 'agregar cifrado acordes importar coleccion foto calco editor' },
  { titulo: 'Fichas para la jam', href: '#/concierto?fichas=1', claves: 'jam tono pedir pido temas forma comienzo final tarjeta imprimir decir banda' },
  { titulo: 'Modo concierto', href: '#/concierto', claves: 'show tocar en vivo seguido set lista publico recital' },
  { titulo: 'Simulacro de jam', href: '#/concierto', claves: 'jam sorpresa sorteo pedir tema' },
  { titulo: 'Metrónomo', href: '#/metronomo', claves: 'clic pulso tempo click dos y cuatro' },
  { titulo: 'Afinador', href: '#/escucha', claves: 'afinar cents desafinado aguja 440 442' },
  { titulo: 'Notas largas', href: '#/escucha', claves: 'sonido estabilidad calentar bordon' },
  { titulo: 'Mapa de afinación', href: '#/escucha?mapa=1', claves: 'afinacion nota alta baja bomba desafinado tendencia' },
  { titulo: 'Calentar', href: '#/tecnica', claves: 'calentamiento rutina labios embocadura tecnica' },
  { titulo: 'Flexibilidad', href: '#/tecnica', claves: 'armonicos ligaduras labio lip slurs pistones' },
  { titulo: 'Pedales y contrapedales', href: '#/tecnica', claves: 'graves pedal notas graves' },
  { titulo: 'Registro agudo y grave', href: '#/tecnica', claves: 'agudos alto rango nota mas aguda' },
  { titulo: 'Escalas', href: '#/escalas', claves: 'mayor menor dorica mixolidia alterada bebop patrones modos digitacion' },
  { titulo: 'Lecciones de armonía', href: '#/lecciones', claves: 'teoria aprender ii v i guide tones armonia bebop' },
  { titulo: 'Camino de líneas', href: '#/lineas', claves: 'bebop corcheas construir lineas frases' },
  { titulo: 'Frases y vocabulario', href: '#/vocabulario', claves: 'licks lick frase doce tonalidades solos reales arban patrones' },
  { titulo: 'Transcribir un solo', href: '#/transcribir', claves: 'sacar oido grabacion bajar velocidad lento loop audio espectrograma' },
  { titulo: 'Separar los instrumentos de un audio', href: '#/transcribir', claves: 'separacion pistas voces bajo bateria aislar stems' },
  { titulo: 'Entrenar el oído', href: '#/oido', claves: 'intervalos acordes progresiones dictado reconocer sin trompeta' },
  { titulo: 'Plan del día', href: '#/plan', claves: 'ejercicios de hoy tonalidad del dia' },
  { titulo: 'Plan del mes', href: '#/mes', claves: 'mes foco organizar semana' },
  { titulo: 'Currícula', href: '#/curricula', claves: 'programa curso orden niveles estudiar' },
  { titulo: 'Progreso y repaso', href: '#/progreso', claves: 'avance estadisticas repasar tonalidades balance' },
  { titulo: 'Pasar los datos al otro equipo', href: '#/mas', claves: 'sincronizar compu celular github nube traer enviar' },
  { titulo: 'Copia de seguridad', href: '#/mas', claves: 'backup guardar exportar restaurar datos perder' },
  { titulo: 'Ver las notas para Si♭ o en concierto', href: '#/mas', claves: 'lectura transporte trompeta bb do sib concierto' },
  { titulo: 'Sonido e instrumentos', href: '#/mas', claves: 'volumen mezcla parlante auriculares piano bajo bateria no se escucha' },
  { titulo: 'Colores y apariencia', href: '#/mas', claves: 'tema oscuro claro modo color' },
  { titulo: 'Buscar una actualización', href: '#/mas', claves: 'version nueva actualizar instalar' },
];

const limpio = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/♭/g, 'b').replace(/♯/g, '#').replace(/[^a-z0-9#ñ ]/g, ' ');
const VACIAS = new Set('a al como con cual de del el en es hacer la las lo los me mi mis para por que quiero se sin su un una y yo puedo'.split(' '));
const raiz = (p: string) => (p.length > 4 ? p.replace(/(es|s)$/, '') : p);

/** Los mejores resultados: el título pesa más que las otras palabras; todas las palabras escritas suman. */
export function buscarFuncion(texto: string, temas: readonly { id: string; name: string }[] = [], max = 7): Entrada[] {
  const todas = limpio(texto).split(/\s+/).filter(Boolean);
  const utiles = todas.filter((p) => !VACIAS.has(p));
  const palabras = (utiles.length ? utiles : todas).map(raiz);
  if (!palabras.length) return [];
  const propias = temas.map((t): Entrada => ({ titulo: `Tocar ${t.name}`, href: `#/playalong?p=${encodeURIComponent(t.id)}`, claves: '' }));
  const puntaje = (e: Entrada) => {
    const [t, c] = [limpio(e.titulo).split(/\s+/), limpio(e.claves).split(/\s+/)];
    let n = 0;
    let suma = 0;
    for (const p of palabras) {
      const v = Math.max(...t.map((x) => (x === p || raiz(x) === p ? 4 : x.startsWith(p) ? 3 : 0)), ...c.map((x) => (x === p || raiz(x) === p ? 2 : x.startsWith(p) ? 1.5 : 0)));
      if (v) n++;
      suma += v;
    }
    // con varias palabras, la mitad tiene que aparecer
    return n >= palabras.length / 2 ? suma + 2 * (n / palabras.length) : 0;
  };
  return [...FUNCIONES, ...propias].map((e) => ({ e, p: puntaje(e) })).filter((x) => x.p > 0).sort((a, b) => b.p - a.p).slice(0, max).map((x) => x.e);
}
