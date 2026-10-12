import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import type { AcousticSnapshot, SourceIncrement } from '../../src/acoustics/cpu/solver';
import type { SensorPoint, SensorTimeline } from '../../src/acoustics/sensors';
import { AcousticTicks } from '../../src/acoustics/tick';
import type { TickBackend } from '../../src/acoustics/tick';
import { PlayerSimulation } from '../../src/game/player';
import type { PlayerCommand } from '../../src/game/player';
import { ACOUSTICS } from '../../src/acoustics/config';
import { normalizeMovement } from '../../src/core/commands';

interface PlayerBackend extends TickBackend { snapshot(): Promise<AcousticSnapshot>; destroy(): void }
/** Same normalized commands drive both ordinary player/solver pipelines. No
 * prerecorded pressure or alternate source generator substitutes for gameplay. */
export async function playerComparison(create: (snapshot: AcousticSnapshot, sensors: SensorPoint[]) => Promise<PlayerBackend>) {
  const width = 40, height = 32, cells = width * height;
  const materials = new Uint8Array(cells), floors = new Uint8Array(cells);
  const walkable = Array.from({ length: cells }, (_, i) => i % width >= 4 && i % width < width - 4 && i >= width * 4 && i < width * (height - 4));
  for (let y = 8; y < 25; y++) { materials[y * width + 28] = 1; walkable[y * width + 28] = false; }
  for (let i = 0; i < cells; i++) floors[i] = i % width < 16 ? 2 : 5;
  const map = { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: Array.from(materials), walkable };
  const cpu = new CpuAcoustics({ width, height, components: 3, halo: 4 }, materials);
  const sensors = [{ x: 12.25, y: 12.5 }, { x: 20.25, y: 14.5 }, { x: 27.25, y: 7.5 }];
  const gpu = await create(cpu.snapshot(), sensors);
  const referenceBackend = { get stepIndex() { return cpu.stepIndex; }, async advance(steps: readonly (readonly SourceIncrement[])[], positions?: SensorTimeline) {
    const firstStep = cpu.stepIndex + 1, pressure = new Float32Array(steps.length * sensors.length);
    steps.forEach((sources, k) => { cpu.advance(sources); (positions?.[k] ?? sensors).forEach((sensor, i) => { pressure[k * sensors.length + i] = cpu.sample(sensor.x, sensor.y); }); });
    return { firstStep, count: steps.length, sensorCount: sensors.length, pressure };
  } };
  const expected = new PlayerSimulation(map, { x: 0.75, y: 0.75 }, floors), actual = new PlayerSimulation(map, { x: 0.75, y: 0.75 }, floors);
  const cpuTicks = new AcousticTicks(referenceBackend, sensors.length), gpuTicks = new AcousticTicks(gpu, sensors.length);
  let sensorMaxError = 0, stateMaxError = 0, cpuPeak = 0, samples = 0;
  try {
    for (let tick = 0; tick < 56; tick++) {
      const commands: PlayerCommand[] = tick === 0 ? [normalizeMovement(1, 0), { kind: 'run', held: true }, { kind: 'clap' }, { kind: 'hum', held: true, pitch: 0.1 }]
        : tick === 12 ? [{ kind: 'sneak', held: true }, { kind: 'hum', held: true, pitch: 0.8 }]
          : tick === 24 ? [normalizeMovement(0, 1), { kind: 'clap' }]
            : tick === 36 ? [normalizeMovement(0, 0), { kind: 'hum', held: false, pitch: 0.8 }, { kind: 'sneak', held: false }, { kind: 'run', held: false }] : [];
      const moving = (p: { x: number; y: number }) => [{ x: (p.x - 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, { x: (p.x + 0.12) / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, sensors[2]!];
      const reference = await expected.advance(cpuTicks, commands, moving), block = await actual.advance(gpuTicks, commands, moving);
      if (block.count !== 14 || block.firstStep !== reference.firstStep || block.pressure.length !== reference.pressure.length) throw new Error('Player sensor interval mismatch.');
      for (let i = 0; i < block.pressure.length; i++) { sensorMaxError = Math.max(sensorMaxError, Math.abs(block.pressure[i]! - reference.pressure[i]!)); samples++; }
      if (JSON.stringify(expected.snapshot()) !== JSON.stringify(actual.snapshot())) throw new Error('Player states disagree.');
      // Fixed corpus-wide CPU peak, never a decaying per-sample denominator.
      for (const value of cpu.state.p) cpuPeak = Math.max(cpuPeak, Math.abs(value));
    }
    const snapshot = await gpu.snapshot();
    for (const name of ['p', 'vx', 'vy', 'px', 'py'] as const) for (let i = 0; i < cpu.state[name].length; i++) stateMaxError = Math.max(stateMaxError, Math.abs(snapshot.state[name][i]! - cpu.state[name][i]!));
    const stateMaxRelativeError = stateMaxError / cpuPeak, sensorMaxRelativeError = sensorMaxError / cpuPeak;
    return { ticks: 56, steps: cpu.stepIndex, samples, movingSensors: true, cpuPeak, stateMaxRelativeError, sensorMaxRelativeError,
      passed: cpuPeak > 0 && Number.isFinite(stateMaxRelativeError) && Number.isFinite(sensorMaxRelativeError) && stateMaxRelativeError <= 0.001 && sensorMaxRelativeError <= 0.001,
      scope: 'Normalized command/player/full acoustic integration; no input UI, audio or complete gameplay acceptance.' };
  } finally { gpu.destroy(); }
}
