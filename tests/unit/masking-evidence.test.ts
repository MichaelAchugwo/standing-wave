import { expect, it } from 'vitest';
import { MASKING, assessMasking, maskingCorpus, type MaskingArm, type MaskingArmName } from '../../tools/perception/masking-fixture';
import { Hearing } from '../../src/monster/perception';

// Synthetic samples test the evidence assessor only. Physical claims come from
// the separate full-solver, ordinary-player four-arm experiment.
function syntheticArm(name: MaskingArmName): MaskingArm {
  const footstep = name === 'footstep' || name === 'mixed', machine = name === 'machine' || name === 'mixed';
  const hearing = new Hearing(), observations: MaskingArm['observations'] = [], total: number[] = [], attribution: number[] = [];
  for (let tick = 0; tick < MASKING.ticks; tick++) {
    const p = footstep && tick === 381 ? 0.001 : 0, w = machine ? 0.01 : 0;
    const ears = new Float32Array(14).fill(p + w);
    observations.push(hearing.consume({ firstStep: tick * 14 + 1, pose: { ...MASKING.listener }, left: ears, right: ears }));
    for (let i = 0; i < 28; i++) { total.push(Math.fround(p + w)); attribution.push(p, 0, w); }
  }
  return { name, steps: MASKING.ticks * 14, footstepEvents: Number(footstep),
    commands: footstep ? [{ tick: MASKING.movementTick, inputs: [{ kind: 'move', x: 0, y: 1 }] }, { tick: MASKING.stopTick, inputs: [{ kind: 'move', x: 0, y: 0 }] }] : [],
    sources: footstep ? [{ step: 5320, sources: [{ cell: 3000, component: 0, value: 0.001 }] }] : [],
    sourceHash: footstep ? 'identical-footstep' : 'empty', playerHash: footstep ? 'identical-player' : 'still', finalHash: 'synthetic-control', observations, total, attribution };
}

it('freezes a distinct eight-phase corpus independently of diagnostic prefix length', () => {
  const corpus = maskingCorpus();
  expect(corpus).toHaveLength(8); expect(new Set(corpus.map((trial) => trial.machineSeed)).size).toBe(8);
  expect(corpus).toEqual(maskingCorpus()); expect(corpus[0]!.machineSeed).toBe(396680436);
});

it('requires a positive footstep control, clean machine baseline, identical physical contributions and complete intervals', () => {
  const arms = (['silence', 'footstep', 'machine', 'mixed'] as const).map(syntheticArm);
  expect(assessMasking(arms).passed).toBe(true);
  const mutations: ((arms: MaskingArm[]) => void)[] = [
    (a) => { a[1]!.observations.forEach((o) => { o.heard = false; }); },
    (a) => { a[2]!.observations[381]!.heard = true; },
    (a) => { a[3]!.observations[381]!.heard = true; },
    (a) => { a[3]!.sources[0]!.sources[0]!.value *= 0.5; },
    (a) => { a[3]!.commands[0]!.inputs = [{ kind: 'clap' }]; },
    (a) => { a[3]!.attribution[381 * 28 * 3] = 0; },
    (a) => { a[3]!.attribution[2] = 0; },
    (a) => { a[0]!.total[0] = 1; },
    (a) => { a[1]!.total[0] = NaN; },
    (a) => { a[1]!.observations[0]!.step++; },
    (a) => { a[1]!.observations[0]!.noiseRms = -1; },
    (a) => { a[3]!.steps -= 14; },
  ];
  for (const mutate of mutations) {
    const candidate = structuredClone(arms); mutate(candidate);
    expect(assessMasking(candidate).passed).toBe(false);
  }
  expect(() => assessMasking(arms.slice(1))).toThrow(/four/);
});
