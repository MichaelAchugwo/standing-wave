import { CpuAcoustics, type AcousticSnapshot } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { ACOUSTICS } from '../../src/acoustics/config';
import { toneBurst } from '../../src/acoustics/sources';
import type { SensorPoint } from '../../src/acoustics/sensors';
import type { TickBackend } from '../../src/acoustics/tick';
import { ListeningMonster } from '../../src/world/listening-monster';

/** Actual GPU corner readback drives the same world adapter and blind listener
 * as the independent CPU field. This is not a locomotion/campaign fixture. */
export async function monsterComparison(create: (snapshot: AcousticSnapshot, sensors: SensorPoint[]) => Promise<TickBackend & { destroy(): void }>) {
  const cpu = new CpuAcoustics({ width: 64, height: 64, halo: 12, components: 3, debug: false });
  const center = 32 * ACOUSTICS.cellSize, ownPose = { x: center, y: center, heading: 0 };
  const earsAt = (heading: number) => {
    const dx = -Math.sin(heading) * 0.375 / ACOUSTICS.cellSize, dy = Math.cos(heading) * 0.375 / ACOUSTICS.cellSize;
    return [{ x: 32 + dx, y: 32 + dy }, { x: 32 - dx, y: 32 - dy }];
  };
  const cpuBackend = new CpuAcousticBackend(cpu, earsAt(0)), gpu = await create(cpu.snapshot(), earsAt(0));
  const reference = new ListeningMonster(ownPose, 23, 0, 1), actual = new ListeningMonster(ownPose, 23, 0, 1);
  const pulse = toneBurst(24, 0.14, 0.15);
  let restored: ListeningMonster | undefined, sensorMaxError = 0, attributionMaxError = 0, heardTicks = 0, peak = 0;
  let decisionsAgree = true, restoredAgree = true, samples = 0, captureTicks = 0;
  const detections: { tick: number; heard: boolean; mode: string; attack: boolean; receipt: number | null }[] = [];
  try {
    for (let tick = 0; tick < 96; tick++) {
      const heading = tick < 18 ? 0 : tick < 32 ? (tick - 18) / 14 * 0.65 : 0.65;
      const pose = { ...ownPose, heading }, positions = Array.from({ length: 14 }, () => earsAt(heading));
      const start = cpu.stepIndex, steps = Array.from({ length: 14 }, (_, k) => {
        const t = start + k, value = pulse[t % 336 - 14] ?? 0;
        return [
          ...(value ? [{ cell: 32 * 64 + 44, component: 0, value }] : []),
          { cell: 20 * 64 + 20, component: 2, value: Math.fround(0.0002 * Math.sin(t * 0.08)) },
          ...(t >= 500 && t < 500 + pulse.length ? [{ cell: 40 * 64 + 32, component: 1, value: Math.fround(pulse[t - 500]! * 0.2) }] : []),
        ];
      });
      const expected = await cpuBackend.advance(steps, positions), block = await gpu.advance(steps, positions);
      if (block.firstStep !== expected.firstStep || block.attribution?.components !== 3 || block.attribution.pressure.length !== expected.attribution.pressure.length) throw new Error('Missing monster attribution interval.');
      for (let i = 0; i < expected.pressure.length; i++) { sensorMaxError = Math.max(sensorMaxError, Math.abs(expected.pressure[i]! - block.pressure[i]!)); peak = Math.max(peak, Math.abs(expected.pressure[i]!)); samples++; }
      for (let i = 0; i < expected.attribution.pressure.length; i++) attributionMaxError = Math.max(attributionMaxError, Math.abs(expected.attribution.pressure[i]! - block.attribution.pressure[i]!));
      const a = reference.react(expected, pose), b = actual.react(block, pose);
      decisionsAgree &&= a.mode === b.mode && a.attack === b.attack && a.hearing.heard === b.hearing.heard && a.hearing.ambiguous === b.hearing.ambiguous
        && reference.canCapture(true) === actual.canCapture(true);
      if (actual.canCapture(false)) throw new Error('Capture authorized without contact.');
      if (actual.canCapture(true)) captureTicks++;
      if (a.hearing.heard) heardTicks++;
      detections.push({ tick, heard: b.hearing.heard, mode: b.mode, attack: b.attack, receipt: actual.snapshot().capture.lastAudiblePlayer });
      if (restored) { restoredAgree &&= JSON.stringify(restored.react(block, pose)) === JSON.stringify(b) && JSON.stringify(restored.snapshot()) === JSON.stringify(actual.snapshot()); }
      if (tick === 17) restored = ListeningMonster.restore(structuredClone(actual.snapshot()));
    }
    return { ticks: 96, steps: cpu.stepIndex, samples, attributionSamples: samples * 3, movingEars: true, heardTicks, captureTicks, peak, sensorMaxError, attributionMaxError,
      decisionsAgree, restoredAgree, detections, passed: peak > 0 && heardTicks > 0 && captureTicks > 0 && sensorMaxError / peak <= 0.001 && attributionMaxError / peak <= 0.001 && decisionsAgree && restoredAgree,
      scope: 'Full solver to world attribution/total-ear brain and listener checkpoint; no body movement, self-noise policy, gameplay contact or perception-gate qualification.' };
  } finally { gpu.destroy(); }
}
