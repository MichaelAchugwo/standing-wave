import { ACOUSTICS } from '../../src/acoustics/config';
import { parseChapter } from '../../src/game/campaign';
import type { PlayerCommand } from '../../src/game/player';

// Freeze the first large-hall comparison before seeing its outcomes. The
// collision perimeter is identical; only its acoustic material differs.
export const CHAPEL_PROTOCOL = Object.freeze({ width: 256, height: 224, halo: 32, ticks: 600, seed: 51005,
  clapTicks: Object.freeze([0, 60]), bounds: Object.freeze({ left: 33, right: 222, top: 33, bottom: 190 }) });
export const CHAPEL_POSITIONS = { south: [128, 166], southwest: [58, 166], northeast: [198, 58] } as const;
export type ChapelPosition = keyof typeof CHAPEL_POSITIONS;
export const CHAPEL_LAYOUTS = ['moss', 'stone'] as const;
export type ChapelLayout = typeof CHAPEL_LAYOUTS[number];
export const CHAPEL_ACTIONS = ['quiet', 'claps'] as const;
export type ChapelAction = typeof CHAPEL_ACTIONS[number];

/** 14.6875 by 12.1875 metres of floor, with the production moving creature.
 * A development encounter, not a playable chapter or a demonstrated escape. */
export function chapter5Echo(layout: ChapelLayout, position: ChapelPosition) {
  const { width, height, halo, seed, bounds: b } = CHAPEL_PROTOCOL;
  const materials = new Uint8Array(width * height);
  const walkable = Array<boolean>(width * height).fill(false);
  for (let y = b.top; y <= b.bottom; y++) for (let x = b.left; x <= b.right; x++) {
    const edge = x === b.left || x === b.right || y === b.top || y === b.bottom;
    if (edge) materials[y * width + x] = layout === 'stone' ? 1 : 3;
    else walkable[y * width + x] = true;
  }
  const [x, y] = CHAPEL_POSITIONS[position];
  const content = { level: { version: 1, id: 'chapter-5-large-hall-candidate', titleKey: 'chapter5Title', chapter: 5,
    map: { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials], walkable },
    spawn: { x, y }, exit: { x: 210, y: 178 }, checkpoints: [{ id: 'entry', position: { x, y } }] },
  halo, floors: Array<number>(width * height).fill(0), carriedStone: false,
  monster: { home: { x: 128.5 * ACOUSTICS.cellSize, y: 96.5 * ACOUSTICS.cellSize, heading: 0 }, seed } };
  parseChapter(content); return content;
}

export function chapelCommands(action: ChapelAction, tick: number): PlayerCommand[] {
  return action === 'claps' && CHAPEL_PROTOCOL.clapTicks.some((t) => t === tick) ? [{ kind: 'clap' }] : [];
}
