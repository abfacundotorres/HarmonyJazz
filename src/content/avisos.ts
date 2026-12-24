/** Avisos para practicar en el calendario del celular: un evento semanal repetido, con alarma y el enlace a Hoy. Horas locales (sin zona). */
export const DIAS = [
  { n: 1, corto: 'Lun', nombre: 'Lunes', ics: 'MO' }, { n: 2, corto: 'Mar', nombre: 'Martes', ics: 'TU' }, { n: 3, corto: 'Mié', nombre: 'Miércoles', ics: 'WE' },
  { n: 4, corto: 'Jue', nombre: 'Jueves', ics: 'TH' }, { n: 5, corto: 'Vie', nombre: 'Viernes', ics: 'FR' }, { n: 6, corto: 'Sáb', nombre: 'Sábado', ics: 'SA' },
  { n: 0, corto: 'Dom', nombre: 'Domingo', ics: 'SU' },
] as const;

export interface Aviso {
  /** Días de la semana (0 = domingo). */
  dias: number[];
  /** «HH:MM». */
  hora: string;
  minutos: number;
  /** Último día (número de día desde 1970) o nada para que siga siempre. */
  hasta?: number;
  url: string;
}
const TITULO = 'Trompeta: abrir HarmonyJazz';
const p2 = (n: number) => String(n).padStart(2, '0');
const local = (d: Date) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}00`;

/** La primera vez que toca, desde ahora (hoy si la hora no pasó), y cuándo termina. */
export function primeraVez(a: Aviso, ahora: Date): { desde: Date; hasta: Date } {
  const [h, m] = a.hora.split(':').map(Number);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i, h, m);
    if (a.dias.includes(d.getDay()) && d > ahora) return { desde: d, hasta: new Date(d.getTime() + a.minutos * 60000) };
  }
  throw new Error('Elegí al menos un día');
}

export function regla(a: Aviso): string {
  const dias = DIAS.filter((d) => a.dias.includes(d.n)).map((d) => d.ics).join(',');
  const fin = a.hasta === undefined ? '' : `;UNTIL=${new Date(a.hasta * 86400000).toISOString().slice(0, 10).replaceAll('-', '')}T235959`;
  return `RRULE:FREQ=WEEKLY;BYDAY=${dias}${fin}`;
}

/** Enlace que abre Google Calendar con el evento cargado; lo confirma la persona. */
export function enlaceGoogle(a: Aviso, ahora: Date): string {
  const { desde, hasta } = primeraVez(a, ahora);
  // Google pide el «hasta» de la repetición en UTC
  const q = new URLSearchParams({ action: 'TEMPLATE', text: TITULO, dates: `${local(desde)}/${local(hasta)}`, details: a.url, recur: regla(a).replace('T235959', 'T235959Z') });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** Archivo .ics para cualquier otro calendario, con una alarma a la hora. */
export function archivoIcs(a: Aviso, ahora: Date): string {
  const { desde, hasta } = primeraVez(a, ahora);
  const sello = ahora.toISOString().replace(/[-:]|\.\d+/g, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HarmonyJazz//Avisos//ES', 'BEGIN:VEVENT', `UID:practica-${ahora.getTime()}@harmonyjazz`, `DTSTAMP:${sello}`,
    `DTSTART:${local(desde)}`, `DTEND:${local(hasta)}`, regla(a), `SUMMARY:${TITULO}`, `DESCRIPTION:${a.url}`, `URL:${a.url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${TITULO}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
