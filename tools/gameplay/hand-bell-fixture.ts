import { ACOUSTICS } from '../../src/acoustics/config';

export const HAND_BELL_PROTOCOL = {
  width: 96, height: 80, halo: 12, components: 3 as const, strikeHz: 18, strikeSeconds: 0.3, strikeAmplitude: 0.12,
  durationTicks: 378, source: { x: 48, y: 40 },
  candidates: [[6, 6], [8, 8], [10, 8], [12, 8], [12, 12], [16, 12]],
  earlySteps: [252, 1092], lateSteps: [4452, 5292],
  criteria: { lateToEarlyMin: 0.1, lateToEmptyMin: 10, farLateRmsMin: 0.00002, maxPeakHz: 38.4 },
} as const;
export const HAND_BELL_COMPACT_PROTOCOL = { ...HAND_BELL_PROTOCOL, candidates: [[2, 2], [3, 3], [4, 4], [5, 5]] } as const;
export const HAND_BELL_NECK_PROTOCOL = { ...HAND_BELL_COMPACT_PROTOCOL, neckLength: 3 } as const;
export const HAND_BELL_NECK4_PROTOCOL = { ...HAND_BELL_NECK_PROTOCOL, candidates: [[2, 2]], neckLength: 4 } as const;

/** Unshipped geometry study: finite pressure strike inside passive metal, with
 * a one-cell open neck. The same source/probes run without the cavity. */
export function handBellFixture(innerWidth: number, innerHeight: number, empty = false, neckLength = 1) {
  if (![1, 3, 4].includes(neckLength)) throw Error('Unknown neck length');
  if (![...HAND_BELL_PROTOCOL.candidates, ...HAND_BELL_COMPACT_PROTOCOL.candidates].some(([w, h]) => w === innerWidth && h === innerHeight)) throw Error('Unknown hand-bell candidate');
  const { width, height, source } = HAND_BELL_PROTOCOL;
  const left = source.x - Math.floor(innerWidth / 2) - 1, right = left + innerWidth + 1;
  const top = source.y - Math.floor(innerHeight / 2) - 1, bottom = top + innerHeight + 1;
  const materials = new Uint8Array(width * height);
  const mouth = left - neckLength + 1;
  if (!empty) {
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) materials[y * width + x] = x === left || x === right || y === top || y === bottom ? 1 : 2;
    materials[source.y * width + left] = 2;
    for (let x = mouth; x < left; x++) {
      materials[source.y * width + x] = 2;
      materials[(source.y - 1) * width + x] = 1; materials[(source.y + 1) * width + x] = 1;
    }
  }
  const sensors = [source, { x: mouth - 3, y: source.y }, { x: mouth - 16, y: source.y - 0.375 / ACOUSTICS.cellSize }, { x: mouth - 16, y: source.y + 0.375 / ACOUSTICS.cellSize }];
  return { materials, sensors, sourceCell: source.y * width + source.x,
    bounds: { left: mouth, right, top, bottom }, footprintMeters: { width: (innerWidth + 1 + neckLength) * ACOUSTICS.cellSize, height: (innerHeight + 2) * ACOUSTICS.cellSize } };
}
