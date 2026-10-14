import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { SoundDoors } from '../../src/world/sound-doors';
import { advanceRoomTick } from '../../src/world/room-tick';
import { restoreRoomCheckpoint } from '../../src/game/checkpoint';
import { bellRoom, bellRoomData, bellRoomSensors } from '../../src/game/bell-room';
import { Rattle } from '../../src/game/rattle';
import { hashJson } from '../../src/core/hash';
import { sourceProvenance, hashBytes } from '../perf-preflight/provenance';

const output = process.argv[2];
if (!output || process.argv.length !== 3) throw new Error('Pass a new report path.');
const source = await sourceProvenance(process.cwd(), 'room-prototype'), runnerHash = hashBytes(await readFile(new URL(import.meta.url)));
const contentHash = await hashJson(bellRoomData), results = [];
for (const mode of ['silent', 'detuned', 'hum', 'restored'] as const) {
  const f = bellRoom(), config = { width: f.width, height: f.height, halo: f.halo, components: 3 as const };
  const room = { carriedStone: true, exit: bellRoomData.exit }, level = { ...f, config, room, hash: contentHash };
  let cpu = new CpuAcoustics(config, f.materials), player = new PlayerSimulation(f.map, bellRoomData.spawn, f.floors, room);
  let doors = new SoundDoors(f.doors, f.map, f.halo), rattle = new Rattle();
  const sensors = () => [...bellRoomSensors(player.snapshot()), ...doors.sensors];
  let backend = new CpuAcousticBackend(cpu, sensors()), ticks = new AcousticTicks(backend, 4);
  const pitch = mode === 'detuned' ? 0.1 : 0.04, inputs = [], observations = [], openings = [], pressure: number[] = [], attribution: number[] = [];
  for (let tick = 0; tick < 480; tick++) {
    const commands: PlayerCommand[] = tick === 0 ? [{ kind: 'hum', held: mode !== 'silent', pitch }]
      : tick === 360 ? [{ kind: 'hum', held: false, pitch }, { kind: 'move', x: -1, y: 0 }]
      : tick === 410 ? [{ kind: 'move', x: 0, y: 0 }, { kind: 'interact' }] : [];
    inputs.push(...commands.map((command, sequence) => ({ tick, sequence, command })));
    const result = await advanceRoomTick({ player, monster: undefined, glass: undefined, doors }, ticks, backend, commands, bellRoomSensors, { floors: f.floors, room });
    player = result.player; doors = result.doors!; openings.push(...result.doorOpenings);
    rattle.update(result.samples.pressure, 4, 2); pressure.push(...result.samples.pressure); attribution.push(...result.samples.attribution!.pressure);
    observations.push({ step: cpu.stepIndex, x: player.snapshot().x, ...doors.snapshot().doors[0]! });
    if (mode === 'restored' && (tick === 119 || tick === 419)) {
      const restored = restoreRoomCheckpoint({ version: 4, levelHash: contentHash, acoustic: cpu.snapshot(), player: player.snapshot(), doors: doors.snapshot(), rattleEnergy: rattle.energy }, level);
      cpu = CpuAcoustics.restore(restored.acoustic); player = restored.player; doors = restored.doors!; rattle = restored.rattle;
      backend = new CpuAcousticBackend(cpu, sensors()); ticks = new AcousticTicks(backend, 4);
    }
  }
  cpu.assertFinite();
  const snapshot = cpu.snapshot();
  const final = { player: player.snapshot(), doors: doors.snapshot(), rattleEnergy: rattle.energy };
  results.push({ mode, inputs, openings, observations, pressure, attribution, final,
    fieldHash: await hashJson(Object.fromEntries(Object.entries(snapshot.state).map(([key, values]) => [key, [...values]]))) });
}
const after = await sourceProvenance(process.cwd(), 'room-prototype');
const unchanged = after.commit === source.commit && after.fingerprint === source.fingerprint && runnerHash === hashBytes(await readFile(new URL(import.meta.url)));
const [silent, detuned, hum, restored] = results;
const identicalRestore = await hashJson({ ...hum, mode: '' }) === await hashJson({ ...restored, mode: '' });
const passed = unchanged && !silent!.final.player.completed && !silent!.openings.length && !detuned!.final.player.completed && !detuned!.openings.length
  && hum!.final.player.completed && hum!.openings.length === 1 && identicalRestore;
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ source, runnerHash, contentHash, unchanged, passed, identicalRestore, stepsPerWorld: 6720, results,
  scope: 'Shared production room tick and version-4 checkpoint; actual CPU hum/door/collision with silent and detuned controls. No campaign, browser, phone or timing acceptance.' }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, passed, identicalRestore, results: results.map((r) => ({ mode: r.mode, completed: r.final.player.completed, x: r.final.player.x, openings: r.openings, fieldHash: r.fieldHash })) }));
if (!passed) process.exitCode = 1;
