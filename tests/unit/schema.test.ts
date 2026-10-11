import { describe, expect, it } from 'vitest';
import { MATERIAL_KINDS, parseLevel, parseMaterialMap } from '../../src/content/schema';

/** Test-only schema specimen; this is not shipped as a chapter or playable room. */
function levelFixture() {
  return {
    version: 1,
    id: 'schema-fixture',
    titleKey: 'levels.listeningRoom',
    chapter: 'listening-room',
    map: {
      width: 3,
      height: 2,
      cellSizeMeters: 0.078125,
      materials: [0, 1, 2, 3, 4, 5],
      walkable: [true, false, true, true, true, true],
    },
    spawn: { x: 0, y: 0 },
    exit: { x: 2, y: 1 },
    checkpoints: [{ id: 'entry', position: { x: 0, y: 0 } }],
  };
}

describe('level and material schema boundary', () => {
  it('validates a complete versioned level and copies all mutable input arrays', () => {
    const fixture = levelFixture();
    const parsed = parseLevel(fixture);
    expect(parsed).toEqual(fixture);
    fixture.map.materials[0] = 6;
    fixture.map.walkable[0] = false;
    fixture.spawn.x = 2;
    expect(parsed.map.materials[0]).toBe(0);
    expect(parsed.map.walkable[0]).toBe(true);
    expect(parsed.spawn.x).toBe(0);
    expect(parseLevel({ ...levelFixture(), chapter: 9 }).chapter).toBe(9);
    expect(MATERIAL_KINDS).toHaveLength(7);
  });

  it('requires correctly sized dense maps and known material IDs', () => {
    const map = levelFixture().map;
    expect(() => parseMaterialMap({ ...map, materials: [0] })).toThrow('exactly 6');
    expect(() => parseMaterialMap({ ...map, walkable: [true] })).toThrow('exactly 6');
    expect(() => parseMaterialMap({ ...map, materials: new Array<number>(6) })).toThrow('missing array entry');
    expect(() => parseMaterialMap({ ...map, materials: [0, 1, 2, 3, 4, 7] })).toThrow('materials[5]');
    expect(() => parseMaterialMap({ ...map, walkable: [true, false, true, 1, true, true] })).toThrow('walkable[3]');
    for (const cellSizeMeters of [0, -1, NaN, Infinity]) {
      expect(() => parseMaterialMap({ ...map, cellSizeMeters })).toThrow('cellSizeMeters');
    }
    for (const width of [0, 0.5, -1, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => parseMaterialMap({ ...map, width })).toThrow('width');
    }
  });

  it('requires spawn, exits and checkpoints to be in bounds on walkable cells', () => {
    const level = levelFixture();
    for (const field of ['spawn', 'exit']) {
      expect(() => parseLevel({ ...level, [field]: { x: 3, y: 0 } })).toThrow(`${field}.x`);
      expect(() => parseLevel({ ...level, [field]: { x: 1, y: 0 } })).toThrow('walkable');
    }
    expect(() => parseLevel({ ...level, checkpoints: [{ id: 'blocked', position: { x: 1, y: 0 } }] })).toThrow('walkable');
    expect(() => parseLevel({ ...level, checkpoints: [...level.checkpoints, ...level.checkpoints] })).toThrow('duplicate');
  });

  it('rejects schema drift, unaudited text and invalid chapter metadata', () => {
    const level = levelFixture();
    for (const change of [
      { version: 2 },
      { id: '../chapter' },
      { titleKey: 'A hidden tutorial paragraph' },
      { chapter: 0 },
      { chapter: 10 },
      { text: 'not in the catalog' },
    ]) {
      expect(() => parseLevel({ ...level, ...change })).toThrow();
    }
    expect(() => parseLevel({})).toThrow('missing field');
  });
});
