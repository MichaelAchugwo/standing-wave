import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import chapter1 from '../../src/content/chapters/chapter-1.json';
import chapter2 from '../../src/content/chapters/chapter-2.json';
import chapter3 from '../../src/content/chapters/chapter-3.json';
import { formatChapterJson, LayoutGrid, MATERIAL, openingChapter, rect } from '../../tools/gameplay/opening-layout';
import { hashJson } from '../../src/core/hash';
import { loadChapter } from '../../src/game/campaign';

const committed = { 1: chapter1, 2: chapter2, 3: chapter3 } as const;

describe('opening chapter layout generator', () => {
  for (const number of [1, 2, 3] as const) it(`reproduces the committed chapter ${number} map, actors and canonical hash`, async () => {
    const generated = openingChapter(number);
    expect(generated).toEqual(committed[number]);
    expect(await hashJson(generated)).toBe(await hashJson(committed[number]));
    expect(await hashJson(generated)).toBe(await hashJson(loadChapter(number).content));
    // The committed text keeps one map row per line; regenerate it byte for byte.
    expect(formatChapterJson(generated)).toBe(readFileSync(`src/content/chapters/chapter-${number}.json`, 'utf8'));
  });

  it('keeps walkability derived from the stone shell and rejects rectangles outside it', () => {
    const grid = new LayoutGrid(32, 24, 4);
    grid.room(grid.shell, 1, { lining: 3, open: 2 }).paint(rect(10, 5, 11, 18), { material: MATERIAL.stone });
    const walkable = grid.walkable(), at = (x: number, y: number) => y * 32 + x;
    expect(walkable[at(3, 3)]).toBe(false); expect(walkable[at(4, 10)]).toBe(false);
    expect(walkable[at(5, 10)]).toBe(true); expect(grid.materials[at(5, 10)]).toBe(MATERIAL.moss);
    expect(walkable[at(10, 10)]).toBe(false); expect(grid.floors[at(10, 10)]).toBe(2);
    expect(() => grid.paint(rect(2, 2, 6, 6), { material: MATERIAL.air })).toThrow(/shell/);
    expect(() => rect(5, 5, 4, 5)).toThrow(/Invalid/);
  });
});
