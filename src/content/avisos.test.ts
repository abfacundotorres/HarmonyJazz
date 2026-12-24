import { describe, expect, it } from 'vitest';
import { archivoIcs, type Aviso, enlaceGoogle, primeraVez, regla } from './avisos';

const a: Aviso = { dias: [1, 4], hora: '19:30', minutos: 20, url: 'https://x.test/#/hoy' };
const jueves = new Date(2026, 11, 24, 10, 0);

describe('avisos en el calendario', () => {
  it('arranca hoy si la hora no pasó, y si no el próximo día elegido', () => {
    expect(primeraVez(a, jueves).desde).toEqual(new Date(2026, 11, 24, 19, 30));
    expect(primeraVez(a, new Date(2026, 11, 24, 20, 0)).desde).toEqual(new Date(2026, 11, 28, 19, 30));
    expect(primeraVez({ ...a, dias: [4] }, new Date(2026, 11, 24, 20, 0)).desde).toEqual(new Date(2026, 11, 31, 19, 30));
    expect(() => primeraVez({ ...a, dias: [] }, jueves)).toThrow();
  });
  it('arma la repetición, con o sin fin', () => {
    expect(regla(a)).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,TH');
    expect(regla({ ...a, hasta: 20819 })).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,TH;UNTIL=20270101T235959');
  });
  it('el enlace y el archivo llevan la hora local y la dirección', () => {
    const q = new URL(enlaceGoogle(a, jueves)).searchParams;
    expect(q.get('dates')).toBe('20261224T193000/20261224T195000');
    expect(q.get('details')).toBe('https://x.test/#/hoy');
    const ics = archivoIcs(a, jueves);
    expect(ics).toContain('DTSTART:20261224T193000\r\n');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
  });
});
