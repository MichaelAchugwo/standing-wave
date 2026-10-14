import { describe, expect, it } from 'vitest';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { coefficients } from '../../src/acoustics/materials';
import { insertAcousticMaterials } from '../../src/acoustics/insertion';
import { handBellAim, handBellCells, planHandBellPlacement, prepareHandBellInsertion } from '../../src/game/hand-bell';
import { handBellFixture } from '../../tools/gameplay/hand-bell-fixture';
import { ACOUSTICS } from '../../src/acoustics/config';

const config = { width: 96, height: 80, halo: 12, components: 3 as const };
const anchor = { x: 48, y: 40 };
const map = () => ({ width: 96, height: 80, cellSizeMeters: ACOUSTICS.cellSize, materials: Array<number>(7680).fill(0), walkable: Array<boolean>(7680).fill(true) });
const body = { x: 3, y: 3, radius: 0.18 };

describe('stationary hand-bell insertion', () => {
  it('uses the measured cavity exactly and rejects obstructed or unsafe placement', () => {
    const plan = planHandBellPlacement(map(), config, anchor, [body])!;
    expect(plan.map.materials).toEqual([...handBellFixture(2, 2, false, 4).materials]);
    expect(plan.cells).toHaveLength(25); expect(new Set(plan.cells).size).toBe(25);
    for (const cell of plan.cells) expect(plan.map.walkable[cell]).toBe(false);
    expect(planHandBellPlacement(map(), config, { x: 16, y: 40 }, [body])).toBeUndefined();
    expect(planHandBellPlacement(map(), config, anchor, [{ x: 48.5 * ACOUSTICS.cellSize, y: 40.5 * ACOUSTICS.cellSize, radius: 0.18 }])).toBeUndefined();
    expect(planHandBellPlacement(map(), config, anchor, [body], [3888])).toBeUndefined();
    const blocked = map(); blocked.walkable[3888] = false;
    expect(planHandBellPlacement(blocked, config, anchor, [body])).toBeUndefined();
    blocked.walkable[3888] = true; blocked.materials[3888] = 3;
    expect(planHandBellPlacement(blocked, config, anchor, [body])).toBeUndefined();
    expect(() => planHandBellPlacement(map(), config, anchor, [{ ...body, x: NaN }])).toThrow();
  });

  it('projects moving air identically in all classes without adding instantaneous quadratic field energy', () => {
    const cpu = new CpuAcoustics(config), original = cpu.snapshot(); original.step = 14;
    for (const [k, name] of (['p', 'vx', 'vy', 'px', 'py'] as const).entries()) for (let i = 0; i < original.state[name].length; i++) original.state[name][i] = Math.fround(Math.sin(i * 0.31 + k) * 0.01);
    const retained = structuredClone(original), plan = prepareHandBellInsertion(original, map(), anchor, [body])!;
    expect(original).toEqual(retained); expect(plan.acoustic.step).toBe(14);
    const a = coefficients(config, original.materials), b = coefficients(config, plan.acoustic.materials);
    let before = 0, after = 0;
    for (let c = 0; c < 3; c++) for (let cell = 0; cell < 7680; cell++) {
      const j = c * 7680 + cell;
      before += original.state.p[j]! ** 2 / a.bulk[cell]! + a.rhoX[cell]! * original.state.vx[j]! ** 2 + a.rhoY[cell]! * original.state.vy[j]! ** 2;
      after += plan.acoustic.state.p[j]! ** 2 / b.bulk[cell]! + b.rhoX[cell]! * plan.acoustic.state.vx[j]! ** 2 + b.rhoY[cell]! * plan.acoustic.state.vy[j]! ** 2;
      for (const [field, density] of [['vx', 'rhoX'], ['vy', 'rhoY']] as const) {
        const expected = b[density][cell]! > 0 ? Math.fround(original.state[field][j]! * a[density][cell]! / b[density][cell]!) : 0;
        if (a[density][cell] !== b[density][cell] || b[density][cell] === 0) expect(plan.acoustic.state[field][j]).toBe(expected);
        else expect(plan.acoustic.state[field][j]).toBe(original.state[field][j]);
      }
      for (const field of ['p', 'px', 'py'] as const) expect(plan.acoustic.state[field][j]).toBe(b.solid[cell] ? 0 : original.state[field][j]);
    }
    expect(after).toBeLessThan(before);
    // This quadratic measure is an insertion bound, not the staggered solver's
    // conserved energy invariant (which is inapplicable to metal loss/PML).
    expect(CpuAcoustics.restore(plan.acoustic).snapshot()).toEqual(plan.acoustic);
  });

  it('rejects removal, halo edits, malformed snapshots and off-boundary insertion without mutating input', () => {
    const snapshot = new CpuAcoustics(config).snapshot(), retained = structuredClone(snapshot);
    const materials = snapshot.materials.slice(); materials[0] = 2;
    expect(() => insertAcousticMaterials(snapshot, materials)).toThrow(/halo/);
    materials[0] = 0; materials[3888] = 3;
    expect(() => insertAcousticMaterials(snapshot, materials)).toThrow(/air/);
    const placed = prepareHandBellInsertion(snapshot, map(), anchor, [body])!;
    expect(() => insertAcousticMaterials(placed.acoustic, snapshot.materials)).toThrow(/air/);
    expect(() => insertAcousticMaterials({ ...snapshot, step: 1 }, placed.acoustic.materials)).toThrow(/tick/);
    expect(() => prepareHandBellInsertion(placed.acoustic, map(), anchor, [body])).toThrow(/disagree/);
    expect(() => insertAcousticMaterials(snapshot, new Uint8Array(2))).toThrow();
    expect(snapshot).toEqual(retained);
  });

  it('clamps distant touch and pointer aim identically, while zero-distance placement has no target', () => {
    expect(handBellAim({ x: 3, y: 3 }, { x: 30, y: 3 })).toEqual(handBellAim({ x: 3, y: 3 }, { x: 5, y: 3 }));
    expect(handBellAim({ x: 3, y: 3 }, { x: 3, y: 3 })).toBeUndefined();
    expect(() => handBellAim({ x: 3, y: 3 }, { x: Infinity, y: 3 })).toThrow();
    expect(() => handBellAim({ x: -1e308, y: 3 }, { x: 1e308, y: 3 })).toThrow();
    expect(() => planHandBellPlacement(map(), { ...config, halo: -1 }, anchor, [body])).toThrow();
    expect(handBellCells(96, anchor).find((c) => c.cell === 3888)?.material).toBe(2);
  });
});
