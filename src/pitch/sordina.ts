import type { Sordina } from './timbres';

/**
 * Con qué sordina se toca. Cambia lo que el detector considera «hay sonido»: con la sordina de práctica («shh») o con la cup el volumen que llega al
 * micrófono es mucho menor, y con el umbral de siempre la app creía que no tocabas. Sin sordina todo queda como estaba.
 */
export const AJUSTE_SORDINA: Record<Sordina, { nombre: string; minRms: number; ayuda: string }> = {
  ninguna: { nombre: 'Sin sordina', minRms: 0.01, ayuda: 'El detector de siempre.' },
  straight: { nombre: 'Straight', minRms: 0.008, ayuda: 'Timbre más brillante y algo más bajo de volumen.' },
  cup: { nombre: 'Cup', minRms: 0.005, ayuda: 'Apaga los agudos y baja el volumen.' },
  harmon: { nombre: 'Harmon', minRms: 0.004, ayuda: 'Casi sin fundamental y con un timbre nasal; admite el «wah».' },
  practica: { nombre: 'Práctica («shh»)', minRms: 0.0015, ayuda: 'Volumen muy bajo: acercá el celular a la campana y evitá el ruido de fondo.' },
};

export const SORDINA_IDS = Object.keys(AJUSTE_SORDINA) as Sordina[];
export const esSordina = (v: unknown): v is Sordina => typeof v === 'string' && v in AJUSTE_SORDINA;
export const minRmsDe = (s: Sordina | undefined) => AJUSTE_SORDINA[s ?? 'ninguna'].minRms;
