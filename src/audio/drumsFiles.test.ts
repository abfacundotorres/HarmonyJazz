import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRUM_GROUPS, DRUM_GROUPS_VIRT } from './engine';

describe('archivos de los kits de batería', () => {
  it('están todos los golpes que el motor va a pedir', () => {
    for (const [dir, groups] of [['drums', DRUM_GROUPS], ['drums-virt', DRUM_GROUPS_VIRT]] as const) {
      for (const [g, n] of Object.entries(groups)) {
        for (let i = 1; i <= n; i++) expect(existsSync(`public/samples/${dir}/${g}_${i}.mp3`), `${dir}/${g}_${i}.mp3`).toBe(true);
      }
    }
  });
});
