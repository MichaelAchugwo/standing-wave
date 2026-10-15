import { ACOUSTICS } from '../../src/acoustics/config';
import { parseChapter } from '../../src/game/campaign';
import type { PlayerCommand } from '../../src/game/player';

export const CHAPEL_POSITIONS = { south: [64, 86], southeast: [82, 80], southwest: [46, 80], east: [86, 64],
  north: [64, 42], northeast: [82, 46], northwest: [46, 46] } as const;
export type ChapelPosition = keyof typeof CHAPEL_POSITIONS;
export const CHAPEL_LAYOUTS = ['moss', 'slot'] as const;
export type ChapelLayout = typeof CHAPEL_LAYOUTS[number];
export const CHAPEL_ACTIONS = ['quiet', 'claps', 'hum'] as const;
export type ChapelAction = typeof CHAPEL_ACTIONS[number];
export const CHAPEL_PROTOCOL = { width: 128, height: 128, halo: 32, ticks: 360, seed: 51005,
  clapTicks: [0, 60], humStopTick: 60, humPitch: 18 / 26 } as const;

/** First full-world transfer of the qualified reflector, with shared collision
 * geometry. This small encounter is a development fixture, not the chapel. */
export function chapter5Echo(layout: ChapelLayout, position: ChapelPosition) {
  const { width, height, halo, seed } = CHAPEL_PROTOCOL, materials = new Uint8Array(width * height);
  for (let y = 33; y <= 94; y++) for (let x = 33; x <= 94; x++) {
    if (x !== 33 && x !== 94 && y !== 33 && y !== 94) continue;
    materials[y * width + x] = layout === 'slot' && y === 33 && Math.abs(x - 63.5) > 2 ? 1 : 3;
  }
  const [x, y] = CHAPEL_POSITIONS[position];
  const walkable = Array.from(materials, (_, i) => i % width > 33 && i % width < 94 && Math.floor(i / width) > 33 && Math.floor(i / width) < 94);
  const content = { level: { version: 1, id: 'chapter-5-echo-candidate', titleKey: 'chapter5Title', chapter: 5,
    map: { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials], walkable },
    spawn: { x, y }, exit: { x: 88, y: 88 }, checkpoints: [{ id: 'entry', position: { x, y } }] },
  halo, floors: Array<number>(width * height).fill(0), carriedStone: false,
  monster: { home: { x: 64.5 * ACOUSTICS.cellSize, y: 64.5 * ACOUSTICS.cellSize, heading: 0 }, seed } };
  parseChapter(content); return content;
}

export function chapelCommands(action: ChapelAction, tick: number): PlayerCommand[] {
  if (action === 'claps' && CHAPEL_PROTOCOL.clapTicks.some((t) => t === tick)) return [{ kind: 'clap' }];
  if (action === 'hum' && (tick === 0 || tick === CHAPEL_PROTOCOL.humStopTick)) return [{ kind: 'hum', held: tick === 0, pitch: CHAPEL_PROTOCOL.humPitch }];
  return [];
}
