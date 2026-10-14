import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { WebGpuAcoustics } from '../../src/acoustics/gpu/webgpu';
import { WebGlAcoustics } from '../../src/acoustics/gpu/webgl';
import { toneBurst } from '../../src/acoustics/sources';
import { hashJson } from '../../src/core/hash';
import { handBellFixture, HAND_BELL_NECK4_PROTOCOL as protocol } from '../gameplay/hand-bell-fixture';
import { prepareHandBellInsertion } from '../../src/game/hand-bell';
import { ACOUSTICS } from '../../src/acoustics/config';

/** Numerical qualification of the passive candidate, before live item placement. */
export async function checkHandBell(backend: 'webgpu' | 'webgl2', insert = false) {
  if (backend !== 'webgpu' && backend !== 'webgl2') throw Error('Unknown hand-bell backend.');
  const adapter = backend === 'webgpu' ? await navigator.gpu?.requestAdapter() : undefined;
  if (backend === 'webgpu' && !adapter) throw Error('WebGPU unavailable.');
  const device = await adapter?.requestDevice(), errors: string[] = [];
  device?.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const canvas = document.createElement('canvas'); document.body.append(canvas);
  const fixture = handBellFixture(2, 2, false, 4);
  let cpu = new CpuAcoustics({ width: protocol.width, height: protocol.height, halo: protocol.halo, components: 3, debug: false }, insert ? new Uint8Array(fixture.materials.length) : fixture.materials);
  let reference = new CpuAcousticBackend(cpu, fixture.sensors);
  const create = (snapshot: ReturnType<CpuAcoustics['snapshot']>) => device
    ? WebGpuAcoustics.create(device, snapshot, fixture.sensors) : new WebGlAcoustics(canvas, snapshot, fixture.sensors);
  let solver: Awaited<ReturnType<typeof create>> | undefined;
  const bursts = [toneBurst(18, 0.3, 0.12), toneBurst(9, 0.18, 0.018), toneBurst(18, 0.3, 0.03)];
  const offset = insert ? 140 : 0;
  const starts = insert ? [offset, 0, 28] : [0, 840, 1680];
  const cells = insert ? [fixture.sourceCell, 36 * protocol.width + 45, 44 * protocol.width + 50] : [fixture.sourceCell, 40 * protocol.width + 25, 31 * protocol.width + 36];
  const sourceCounts = [0, 0, 0], classPeaks = [0, 0, 0], restores: number[] = [];
  const pressure: number[] = [], attribution: number[] = [], referenceAttribution: number[] = [];
  let peak = 0, fieldError = 0, sensorError = 0, classError = 0;
  let insertion: { step: number; changedCells: number; pressureBefore: number[] } | undefined;
  let insertionBusyRejected = !insert;
  const compareFields = async () => {
    const snapshot = await solver!.snapshot();
    if (snapshot.step !== cpu.stepIndex) throw Error('Restored field clock differs.');
    for (const key of ['p', 'vx', 'vy', 'px', 'py'] as const) {
      if (snapshot.state[key].length !== cpu.state[key].length) throw Error('Field shape differs.');
      for (let i = 0; i < cpu.state[key].length; i++) {
        const value = snapshot.state[key][i]!;
        if (!Number.isFinite(value)) throw Error('Nonfinite GPU field.');
        fieldError = Math.max(fieldError, Math.abs(cpu.state[key][i]! - value));
      }
    }
    return snapshot;
  };
  try {
    solver = await create(cpu.snapshot());
    for (let tick = 0; tick < protocol.durationTicks + offset / 14; tick++) {
      if (insert && cpu.stepIndex === offset) {
        const before = await compareFields();
        const map = { width: protocol.width, height: protocol.height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...before.materials], walkable: Array<boolean>(before.materials.length).fill(true) };
        const pressureBefore = [1, 2].map((c) => before.state.p[c * fixture.materials.length + fixture.sourceCell]!);
        if (pressureBefore.some((p) => p === 0 || !Number.isFinite(p))) throw Error('Insertion did not exercise an active mixed field.');
        const a = prepareHandBellInsertion(cpu.snapshot(), map, protocol.source, [], cells.slice(1));
        const b = prepareHandBellInsertion(before, map, protocol.source, [], cells.slice(1));
        if (!a || !b) throw Error('Test bell placement was rejected.');
        cpu = CpuAcoustics.restore(a.acoustic); reference = new CpuAcousticBackend(cpu, fixture.sensors);
        const installation = solver.insertMaterials(b.acoustic.materials);
        try { await solver.snapshot(); } catch (error) { insertionBusyRejected = String(error).includes('already in flight'); }
        await installation; await compareFields();
        insertion = { step: offset, changedCells: b.cells.length, pressureBefore };
      }
      const steps = Array.from({ length: 14 }, (_, substep) => {
        const step = tick * 14 + substep;
        return bursts.flatMap((burst, component) => {
          const offset = step - starts[component]!;
          if (offset < 0 || offset >= burst.length) return [];
          sourceCounts[component]!++;
          return [{ cell: cells[component]!, component, value: burst[offset]! }];
        });
      });
      const a = await reference.advance(steps), b = await solver.advance(steps);
      if (a.firstStep !== b.firstStep || a.count !== b.count || b.sensorCount !== 4 || b.pressure.length !== 56 || b.attribution?.pressure.length !== 168) throw Error('Sensor block shape or clock differs.');
      pressure.push(...b.pressure); attribution.push(...b.attribution.pressure); referenceAttribution.push(...a.attribution.pressure);
      for (let i = 0; i < a.pressure.length; i++) sensorError = Math.max(sensorError, Math.abs(a.pressure[i]! - b.pressure[i]!));
      for (let i = 0; i < a.attribution.pressure.length; i++) {
        classError = Math.max(classError, Math.abs(a.attribution.pressure[i]! - b.attribution.pressure[i]!));
        classPeaks[i % 3] = Math.max(classPeaks[i % 3]!, Math.abs(b.attribution.pressure[i]!));
      }
      for (const value of cpu.state.p) peak = Math.max(peak, Math.abs(value));
      if ([252 + offset, 2520 + offset, 5292 + offset].includes(cpu.stepIndex)) {
        const snapshot = await compareFields();
        if (cpu.stepIndex !== 5292 + offset) {
          restores.push(snapshot.step); solver.destroy(); solver = await create(snapshot);
          await compareFields();
        }
      }
    }
    cpu.assertFinite();
    const rms = (values: number[], sensor: number, [start, end]: readonly [number, number]) => {
      let energy = 0; for (let step = start + offset; step < end + offset; step++) energy += values[(step * 4 + sensor) * 3]! ** 2;
      return Math.sqrt(energy / (end - start));
    };
    const tails = [2, 3].map((sensor) => {
      const earlyRms = rms(attribution, sensor, protocol.earlySteps), lateRms = rms(attribution, sensor, protocol.lateSteps);
      return { sensor, earlyRms, lateRms, retained: lateRms / earlyRms, referenceLateRms: rms(referenceAttribution, sensor, protocol.lateSteps) };
    });
    const relative = { field: fieldError / peak, sensors: sensorError / peak, attribution: classError / peak };
    return { backend, steps: cpu.stepIndex, samples: pressure.length, attributionSamples: attribution.length,
      sourceCounts, classPeaks, restores, tails, relative, referencePeak: peak, errors, insertion, insertionBusyRejected,
      contentHash: await hashJson({ protocol, materials: [...fixture.materials], sensors: fixture.sensors, starts, cells, bursts: bursts.map((b) => [...b]), ...(insert ? { insert } : {}) }),
      passed: errors.length === 0 && peak > 0 && classPeaks.every((v) => Number.isFinite(v) && v > 0)
        && pressure.every(Number.isFinite) && attribution.every(Number.isFinite)
        && (!insert || !!insertion) && insertionBusyRejected
        && Object.values(relative).every((v) => Number.isFinite(v) && v <= 0.001)
        && tails.every((t) => t.retained >= protocol.criteria.lateToEarlyMin && t.lateRms >= protocol.criteria.farLateRmsMin),
      scope: 'Passive candidate, mixed finite sources, full field and sensor parity, two acoustic snapshot restores; optional insertion into a nonzero field. No ordinary item controls, creature decoy, audible quality, phone or timing acceptance.' };
  } finally { solver?.destroy(); device?.destroy(); if (!device) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
}
