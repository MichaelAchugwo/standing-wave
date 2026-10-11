import { ACOUSTICS, COURANT, validateConfig } from './config';
import type { AcousticConfig } from './config';

/** IDs match content/schema.ts. Effective acoustic parameters; measured response is in the physics report. */
export const ACOUSTIC_MATERIALS = Object.freeze([
  { name: 'air', density: 1, bulk: 1, loss: 0, rigid: false },
  { name: 'stone', density: 1, bulk: 1, loss: 0, rigid: true },
  { name: 'metal', density: 16, bulk: 16, loss: 0.15, rigid: false },
  { name: 'moss', density: 1, bulk: 1, loss: 60, rigid: false },
  { name: 'curtain', density: 1, bulk: 1, loss: 24, rigid: false },
  { name: 'water', density: 2, bulk: 2, loss: 2, rigid: false },
  { name: 'glass', density: 6, bulk: 6, loss: 0.5, rigid: false },
] as const);
export function coefficients(config: AcousticConfig, ids: Uint8Array) {
  validateConfig(config);
  const { width: w, height: h, halo = 0, haloLoss = 120 } = config;
  const n = w * h;
  if (ids.length !== n || ids.some((id) => id >= ACOUSTIC_MATERIALS.length)) throw new Error('Invalid acoustic material map.');
  const floats = () => new Float32Array(n);
  const ax = floats(), bx = floats(), ay = floats(), by = floats(), ap = floats(), bp = floats();
  const apx = floats(), bpx = floats(), apy = floats(), bpy = floats();
  const rhoX = floats(), rhoY = floats(), bulk = floats();
  const right = new Int32Array(n), down = new Int32Array(n), left = new Int32Array(n), up = new Int32Array(n);
  const split = new Uint8Array(n), solid = new Uint8Array(n);
  const periodic = config.boundary === 'periodic';
  const damping = (position: number, size: number) => halo === 0 ? 0
    : haloLoss * (Math.max(0, halo - position, position - (size - halo)) / halo) ** 3;
  const pair = (loss: number, scale: number): [number, number] => {
    const half = loss / (2 * ACOUSTICS.sampleRate);
    return [Math.fround((1 - half) / (1 + half)), Math.fround(COURANT * scale / (1 + half))];
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; const m = ACOUSTIC_MATERIALS[ids[i]!]!;
    const r = x + 1 < w ? i + 1 : periodic ? y * w : -1;
    const d = y + 1 < h ? i + w : periodic ? x : -1;
    right[i] = r; down[i] = d;
    left[i] = x > 0 ? i - 1 : periodic ? i + w - 1 : -1;
    up[i] = y > 0 ? i - w : periodic ? i + (h - 1) * w : -1;
    bulk[i] = m.bulk; solid[i] = Number(m.rigid);
    const sx = damping(x + 0.5, w), sy = damping(y + 0.5, h);
    split[i] = Number(sx > 0 || sy > 0);
    [ap[i], bp[i]] = pair(m.loss, m.bulk);
    [apx[i], bpx[i]] = pair(m.loss + sx, m.bulk);
    [apy[i], bpy[i]] = pair(m.loss + sy, m.bulk);
    if (r >= 0 && !m.rigid && !ACOUSTIC_MATERIALS[ids[r]!]!.rigid) {
      const neighbor = ACOUSTIC_MATERIALS[ids[r]!]!;
      rhoX[i] = (m.density + neighbor.density) / 2;
      [ax[i], bx[i]] = pair((m.loss + neighbor.loss) / 2 + damping(x + 1, w), 1 / rhoX[i]!);
    }
    if (d >= 0 && !m.rigid && !ACOUSTIC_MATERIALS[ids[d]!]!.rigid) {
      const neighbor = ACOUSTIC_MATERIALS[ids[d]!]!;
      rhoY[i] = (m.density + neighbor.density) / 2;
      [ay[i], by[i]] = pair((m.loss + neighbor.loss) / 2 + damping(y + 1, h), 1 / rhoY[i]!);
    }
  }
  return { ax, bx, ay, by, ap, bp, apx, bpx, apy, bpy, rhoX, rhoY, bulk, right, down, left, up, split, solid };
}
