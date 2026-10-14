import chapter1 from '../content/chapters/chapter-1.json';
import chapter2 from '../content/chapters/chapter-2.json';
import chapter3 from '../content/chapters/chapter-3.json';
import { parseLevel } from '../content/schema';
import { arrayAt, booleanAt, integerAt, objectAt, UINT32_MAX } from '../core/validation';
import { ACOUSTICS } from '../acoustics/config';
import { parsePose } from '../monster/contracts';
import { circleFits } from '../world/collision';
import { MONSTER_BODY, type MonsterDefinition } from '../world/encounter';
import { PLAYER } from './player';
import { AmbientSources } from '../world/ambient';
export { campaignChapters } from './campaign-index';

const authored = [chapter1, chapter2, chapter3];

/** Campaign and replay share the same explicit cell maps and validated actors. */
export function parseChapter(value: unknown) {
  const hasAmbient = value !== null && typeof value === 'object' && Object.hasOwn(value, 'worldSources');
  const data = objectAt(value, 'chapter', ['level', 'halo', 'floors', 'carriedStone', 'monster', ...(hasAmbient ? ['worldSources'] : [])]);
  const level = parseLevel(data.level), { width, height } = level.map;
  if (typeof level.chapter !== 'number' || level.map.cellSizeMeters !== ACOUSTICS.cellSize || width > 704 || height > 576) throw new Error('Invalid campaign grid.');
  const halo = integerAt(data.halo, 'chapter.halo', 1, Math.floor(Math.min(width, height) / 2) - 1);
  const floors = Uint8Array.from(arrayAt(data.floors, 'chapter.floors').map((id) => integerAt(id, 'floor', 0, 6)));
  if (floors.length !== width * height) throw new Error('Chapter floor map size differs.');
  const materials = Uint8Array.from(level.map.materials), map = level.map;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if ((x < halo || x >= width - halo || y < halo || y >= height - halo) && (materials[y * width + x] !== 0 || map.walkable[y * width + x])) throw new Error('Chapter halo must be inaccessible air.');
  }
  const center = (p: { x: number; y: number }) => ({ x: (p.x + 0.5) * ACOUSTICS.cellSize, y: (p.y + 0.5) * ACOUSTICS.cellSize });
  const spawn = center(level.spawn), exit = { ...center(level.exit), radius: 0.45 };
  if (![spawn, exit, ...level.checkpoints.map((p) => center(p.position))].every((p) => circleFits(map, p.x, p.y, PLAYER.radius))) throw new Error('Chapter player location lacks clearance.');
  let monster: MonsterDefinition | undefined;
  if (data.monster !== null) {
    const m = objectAt(data.monster, 'chapter.monster', ['home', 'seed']);
    monster = { home: parsePose(m.home), seed: integerAt(m.seed, 'monster.seed', 0, UINT32_MAX) };
    if (!circleFits(map, monster.home.x, monster.home.y, MONSTER_BODY.radius)) throw new Error('Chapter monster lacks clearance.');
    if (Math.hypot(spawn.x - monster.home.x, spawn.y - monster.home.y) < PLAYER.radius + MONSTER_BODY.radius) throw new Error('Chapter actors overlap.');
  }
  if ((level.chapter === 1) === !!monster) throw new Error('Only chapter one is monster-free.');
  const carriedStone = booleanAt(data.carriedStone, 'chapter.carriedStone');
  const roomData = { id: level.id, spawn, exit, rattle: { x: level.exit.x, y: level.exit.y } };
  const sensors = (p: { x: number; y: number }) => [
    { x: (p.x - 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize },
    { x: (p.x + 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, roomData.rattle,
  ];
  const ambient = new AmbientSources(hasAmbient ? data.worldSources : [], { width, height, halo, materials });
  return { content: value, level, roomData, width, height, halo, materials, floors, map, monster, carriedStone, sensors, ambient };
}

export function loadChapter(number: number) {
  const content = authored[number - 1];
  if (!content || !Number.isInteger(number)) throw new Error('This chapter is not available yet.');
  return parseChapter(content);
}
