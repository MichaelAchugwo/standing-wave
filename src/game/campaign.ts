import chapter1 from '../content/chapters/chapter-1.json';
import chapter2 from '../content/chapters/chapter-2.json';
import chapter3 from '../content/chapters/chapter-3.json';
import { parseLevel } from '../content/schema';
import { arrayAt, booleanAt, integerAt, objectAt, stringAt, CONTENT_ID, UINT32_MAX } from '../core/validation';
import { ACOUSTICS } from '../acoustics/config';
import { parsePose } from '../monster/contracts';
import { circleFits } from '../world/collision';
import { MONSTER_BODY, type MonsterDefinition } from '../world/encounter';
import { PLAYER } from './player';
import { AmbientSources } from '../world/ambient';
import { GlassMechanisms } from '../world/glass';
import { SoundDoors } from '../world/sound-doors';
export { campaignChapters } from './campaign-index';

const authored = [chapter1, chapter2, chapter3];

/** Campaign and replay share the same explicit cell maps and validated actors. */
export function parseChapter(value: unknown) {
  const optional = ['worldSources', 'glass', 'doors', 'doorFeedback', 'rattle', 'handBell', 'groundStones'].filter((key) => value !== null && typeof value === 'object' && Object.hasOwn(value, key));
  const data = objectAt(value, 'chapter', ['level', 'halo', 'floors', 'carriedStone', 'monster', ...optional]);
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
  const handBell = optional.includes('handBell') ? booleanAt(data.handBell, 'chapter.handBell') : false;
  if (handBell && carriedStone) throw Error('A chapter cannot start with two carried throw items.');
  // Loose stones lie on open floor where the player can stand; the ordinary
  // interact picks one up when empty-handed. They are authored content.
  const stoneCells = new Set<number>();
  const groundStones = optional.includes('groundStones') ? arrayAt(data.groundStones, 'chapter.groundStones').map((entry, index) => {
    const point = objectAt(entry, `chapter.groundStones[${index}]`, ['x', 'y']);
    const x = integerAt(point.x, 'groundStone.x', halo, width - halo - 1), y = integerAt(point.y, 'groundStone.y', halo, height - halo - 1), at = center({ x, y });
    if (stoneCells.has(y * width + x) || !map.walkable[y * width + x] || materials[y * width + x] === 1 || !circleFits(map, at.x, at.y, PLAYER.radius)) throw Error('Ground stones need distinct open floor cells with player clearance.');
    stoneCells.add(y * width + x);
    return at;
  }) : [];
  if (optional.includes('groundStones') && (!groundStones.length || groundStones.length > 4 || handBell)) throw Error('A chapter may place one to four ground stones, and none beside a hand bell.');
  const glass = new GlassMechanisms(optional.includes('glass') ? data.glass : [], map, halo).snapshot().definitions;
  const doors = new SoundDoors(optional.includes('doors') ? data.doors : [], map, halo).snapshot().definitions;
  if (3 + (monster ? 2 : 0) + glass.length + doors.length > 16) throw Error('Chapter exceeds the sensor budget.');
  const ids = [...glass, ...doors].map((mechanism) => mechanism.id);
  if (new Set(ids).size !== ids.length) throw Error('Chapter mechanism ids must be distinct.');
  const feedbackIds = new Set<string>();
  const doorFeedback = arrayAt(optional.includes('doorFeedback') ? data.doorFeedback : [], 'chapter.doorFeedback').map((entry) => {
    const hint = objectAt(entry, 'doorFeedback', ['id', 'x', 'y']), id = stringAt(hint.id, 'doorFeedback.id', CONTENT_ID);
    if (!doors.some((door) => door.id === id) || feedbackIds.has(id)) throw Error('Door feedback must identify a distinct authored door.');
    feedbackIds.add(id);
    const x = integerAt(hint.x, 'doorFeedback.x', halo, width - halo - 1), y = integerAt(hint.y, 'doorFeedback.y', halo, height - halo - 1);
    if (materials[y * width + x] === 1) throw Error('Door feedback point must be on a nonrigid cell.');
    return { id, x, y };
  });
  let rattle = { x: level.exit.x, y: level.exit.y };
  if (optional.includes('rattle')) {
    const point = objectAt(data.rattle, 'chapter.rattle', ['x', 'y']);
    rattle = { x: integerAt(point.x, 'chapter.rattle.x', halo, width - halo - 1), y: integerAt(point.y, 'chapter.rattle.y', halo, height - halo - 1) };
    if (materials[rattle.y * width + rattle.x] === 1) throw Error('Chapter rattle sensor cannot be inside stone.');
  }
  const roomData = { id: level.id, spawn, exit, rattle };
  const sensors = (p: { x: number; y: number }) => [
    { x: (p.x - 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize },
    { x: (p.x + 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, roomData.rattle,
  ];
  const ambient = new AmbientSources(optional.includes('worldSources') ? data.worldSources : [], { width, height, halo, materials });
  return { content: value, level, roomData, width, height, halo, materials, floors, map, monster, carriedStone, handBell, groundStones, glass, doors, doorFeedback, sensors, ambient };
}

/** The player's item room for a parsed chapter, shared by the page and every CPU runner. */
export function chapterPlayerRoom(chapter: ReturnType<typeof parseChapter>) {
  return { carriedStone: chapter.carriedStone, exit: chapter.roomData.exit, ...(chapter.handBell ? { handBell: true } : {}), ...(chapter.groundStones.length ? { groundStones: chapter.groundStones } : {}) };
}

export function loadChapter(number: number) {
  const content = authored[number - 1];
  if (!content || !Number.isInteger(number)) throw new Error('This chapter is not available yet.');
  return parseChapter(content);
}
