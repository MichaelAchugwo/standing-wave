import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { hashJson } from '../../src/core/hash';
import { sourceProvenance, hashBytes } from '../perf-preflight/provenance';
import { bellFixture } from './bell-fixture';
import { AmbientBackend } from '../../src/world/ambient';

const output = process.argv[2], humming = process.argv[3] !== 'silent', pitch = humming ? Number(process.argv[3] ?? '0.02') : 0.04, interior = process.argv[4] ?? 'metal';
const environment = process.argv[5] ?? 'isolated';
if (!output || process.argv.length > 6 || !Number.isFinite(pitch) || pitch < 0 || pitch > 1 || !['metal', 'air', 'empty'].includes(interior) || !['isolated', 'room', 'chamber'].includes(environment)) throw new Error('Pass a new output path, optional pitch [0,1] or silent, metal/air/empty and isolated/room/chamber.');
const source = await sourceProvenance(process.cwd(), 'room-prototype');
const runnerFiles = ['tools/gameplay/bell-fixture.ts', 'tools/gameplay/bell-measure.ts'];
const fingerprints = async () => Promise.all(runnerFiles.map(async (path) => ({ path, sha256: hashBytes(await readFile(path)) })));
const runner = await fingerprints();
const f = bellFixture(interior as 'metal' | 'air' | 'empty', environment as 'isolated' | 'room' | 'chamber');
const cpu = new CpuAcoustics({ width: f.width, height: f.height, halo: f.halo, components: 3, debug: false }, f.materials);
const player = new PlayerSimulation(f.map, f.spawn, f.floors), points = f.sensors(player.snapshot());
const backend = new CpuAcousticBackend(cpu, points), ticks = new AcousticTicks(f.ambient ? new AmbientBackend(backend, f.ambient) : backend, points.length);
const inputs: { tick: number; commands: PlayerCommand[] }[] = [], pressure: number[] = [];
const driveTicks = 360, durationTicks = 600;
const started = performance.now();
for (let tick = 0; tick < durationTicks; tick++) {
  const commands: PlayerCommand[] = tick === 0 ? [{ kind: 'hum', held: humming, pitch }] : tick === driveTicks ? [{ kind: 'hum', held: false, pitch }] : [];
  if (commands.length) inputs.push({ tick, commands });
  const block = await player.advance(ticks, commands, f.sensors);
  pressure.push(...block.pressure);
}
cpu.assertFinite();
const rms = (sensor: number, from: number, to: number) => {
  let energy = 0;
  for (let step = from * 840; step < to * 840; step++) energy += pressure[step * points.length + sensor]! ** 2;
  return Math.sqrt(energy / ((to - from) * 840));
};
const measurements = points.map((point, sensor) => ({ point, firstSecond: rms(sensor, 0, 1), driven: rms(sensor, 5, 6),
  ringEarly: rms(sensor, 7, 8), ringLate: rms(sensor, 9, 10) }));
const after = await sourceProvenance(process.cwd(), 'room-prototype');
const unchanged = after.commit === source.commit && after.fingerprint === source.fingerprint && JSON.stringify(runner) === JSON.stringify(await fingerprints());
if (!unchanged) throw new Error('Bell experiment inputs changed during execution.');
const report = { source, runner, unchanged, fixtureHash: await hashJson({ map: f.map, spawn: f.spawn, points }), interior, environment, pitch, humming,
  inputs, driveTicks, durationTicks, sampleRate: 840, sensorCount: points.length, pressure, measurements, finalPlayer: player.snapshot(),
  durationMs: performance.now() - started,
  criteriaForFuturePairedQualification: 'Cavity driven RMS >2x its first-second RMS and >3x an equally driven detuned control; late free ring RMS >0.1x driven RMS; positive radiation and no remaining player source. Compare an empty-geometry control. This single run cannot qualify the pair.',
  scope: 'Unshipped cavity authoring measurement with the ordinary player hum, complete three-component CPU field and absorbing halo. No bell source, note trigger, door, GPU or phone qualification.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify(report, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, interior, pitch, unchanged, measurements, durationMs: report.durationMs }));
