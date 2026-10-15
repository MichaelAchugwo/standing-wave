import original from './fixtures/chapter7-first-chamber.json';
import { ACOUSTICS } from '../../src/acoustics/config';
import { parseChapter } from '../../src/game/campaign';
import type { PlayerCommand } from '../../src/game/player';

/** Measured gallery candidate, built from the preserved first-chamber fixture.
 * The playable draft generator assigns its own ID and selectable replay pitch. */
export function chapter7Extension() {
  const width = 144, height = 96, halo = original.halo;
  const materials = Array<number>(width * height).fill(0);
  const walkable = Array<boolean>(width * height).fill(false);
  const floors = Array<number>(width * height).fill(0);
  for (let y = halo; y < height - halo; y++) for (let x = halo; x < width - halo; x++) materials[y * width + x] = 1;
  const old = original.level.map;
  for (let y = halo; y < old.height - halo; y++) for (let x = halo; x < old.width - halo; x++) {
    const from = y * old.width + x, to = y * width + x;
    materials[to] = old.materials[from]!; walkable[to] = old.walkable[from]!; floors[to] = original.floors[from]!;
  }
  const carve = (left: number, top: number, right: number, bottom: number) => {
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      const i = y * width + x; materials[i] = 0; walkable[i] = true; floors[i] = 0;
    }
  };
  carve(10, 55, 22, 75); carve(10, 64, 119, 78); carve(112, 48, 134, 86);
  const cells = Array.from({ length: 15 }, (_, y) => (64 + y) * width + 104);
  for (const cell of cells) { materials[cell] = 6; walkable[cell] = false; }
  const remap = (cell: number) => Math.floor(cell / old.width) * width + cell % old.width;
  const data = { ...original, level: { ...original.level, id: 'chapter-7-extension-candidate',
    map: { ...old, width, height, materials, walkable }, exit: { x: 126, y: 71 } }, floors,
    doors: original.doors.map((door) => ({ ...door, cells: door.cells.map(remap), sensorCell: remap(door.sensorCell) })),
    glass: [{ id: 'bell-gallery-pane', cells, sensorCell: 71 * width + 104, thresholdRms: 0.00215, averagingSteps: 84, requiredSteps: 84 }] };
  parseChapter(data); return data;
}

export const extensionArms = ['bell', 'silent', 'clap', 'hum', 'bell-hum'] as const;
export type ExtensionArm = typeof extensionArms[number];
export const extensionTicks = 1000;
export function extensionCommands(tick: number, arm: ExtensionArm): PlayerCommand[] {
  if (tick === 0) return [{ kind: 'hum', held: true, pitch: 0.04 }];
  if (tick === 120) return [{ kind: 'hum', held: false, pitch: 0.04 }, { kind: 'move', x: 0, y: 1 }];
  if (tick === 129) return [{ kind: 'move', x: -1, y: 0 }];
  if (tick === 184) return [{ kind: 'move', x: 0, y: 1 }];
  if (tick === 282) return [{ kind: 'move', x: 1, y: 0 }];
  if (tick === 511) {
    const aim = { x: 102.5 * ACOUSTICS.cellSize, y: 67.5 * ACOUSTICS.cellSize };
    return [{ kind: 'move', x: 0, y: 0 }, ...(arm === 'bell' || arm === 'bell-hum' ? [
      { kind: 'throw' as const, phase: 'hold' as const, aim }, { kind: 'throw' as const, phase: 'release' as const, aim },
    ] : arm === 'clap' ? [{ kind: 'clap' as const }] : []),
    ...(arm === 'hum' || arm === 'bell-hum' ? [{ kind: 'hum' as const, held: true, pitch: (12.3 - 6) / 26 }] : [])];
  }
  if (tick === 720) return [{ kind: 'hum', held: false, pitch: (12.3 - 6) / 26 }];
  if (tick === 850) return [{ kind: 'move', x: 1, y: 0 }];
  if (tick === 913) return [{ kind: 'move', x: 0, y: 0 }, { kind: 'interact' }];
  return [];
}
