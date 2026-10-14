import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { GlassMechanisms } from '../../src/world/glass';
import { advanceRoomTick } from '../../src/world/room-tick';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { listeningRoom, roomData, roomSensors } from '../../src/game/listening-room';
import { hashJson } from '../../src/core/hash';
import { sourceProvenance, hashBytes } from '../perf-preflight/provenance';

const output = process.argv[2];
const humPitch = process.argv[3] === undefined ? 0.6 : Number(process.argv[3]);
const quiet = process.argv[4] === 'quiet';
if (!output || process.argv.length > 5 || (process.argv[4] !== undefined && !quiet) || !Number.isFinite(humPitch) || humPitch < 0 || humPitch > 1) throw new Error('Pass a new report path, optional hum pitch from zero to one, and optional quiet approach.');
const turnTick = quiet ? 100 : 36, humTick = quiet ? 340 : 120, durationTicks = quiet ? 480 : 260;
const results = [];
const source = await sourceProvenance(process.cwd(), 'room-prototype'), runnerHash = hashBytes(await readFile(new URL(import.meta.url)));
for (const humming of [false, true]) {
  const world = listeningRoom(), { width, height, halo, materials, map, floors } = world;
  const room = { carriedStone: true, exit: roomData.exit };
  const cpu = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
  let player = new PlayerSimulation(map, roomData.spawn, floors, room);
  const glass = new GlassMechanisms(world.glass, map, halo), sensors = [...roomSensors(player.snapshot()), ...glass.sensors];
  const backend = new CpuAcousticBackend(cpu, sensors), ticks = new AcousticTicks(new AmbientBackend(backend, world.ambient), sensors.length);
  const observations = [], openings = [], inputs = [];
  for (let tick = 0; tick < durationTicks; tick++) {
    const commands: PlayerCommand[] = tick === 0 ? [{ kind: 'move', x: 0, y: -1 }, ...(quiet ? [{ kind: 'sneak' as const, held: true }] : [])]
      : tick === turnTick ? [{ kind: 'move', x: 1, y: 0 }]
      : tick === humTick ? [{ kind: 'hum', held: humming, pitch: humPitch }] : [];
    inputs.push(...commands.map((command, sequence) => ({ tick, sequence, command })));
    const result = await advanceRoomTick({ player, monster: undefined, glass }, ticks, backend, commands, roomSensors, { floors, room });
    player = result.player; openings.push(...result.openings);
    const p = player.snapshot(), state = glass.snapshot().panes[0]!;
    let peak = 0; for (let i = 3; i < result.samples.pressure.length; i += sensors.length) peak = Math.max(peak, Math.abs(result.samples.pressure[i]!));
    observations.push({ step: p.step, x: p.x, y: p.y, energy: state.energy, aboveSteps: state.aboveSteps, brokenAt: state.brokenAt, peak });
  }
  cpu.assertFinite(); const snapshot = cpu.snapshot();
  results.push({ humming, steps: cpu.stepIndex, final: player.snapshot(), glass: glass.snapshot(), openings, inputs, observations,
    fieldHash: await hashJson(Object.fromEntries(Object.entries(snapshot.state).map(([k, v]) => [k, [...v]]))) });
}
const after = await sourceProvenance(process.cwd(), 'room-prototype');
const unchanged = after.commit === source.commit && after.fingerprint === source.fingerprint && runnerHash === hashBytes(await readFile(new URL(import.meta.url)));
const passed = unchanged && results[0]!.openings.length === 0 && results[0]!.final.x < 53 * 0.078125
  && results[1]!.openings.length === 1 && results[1]!.openings[0]!.triggerStep > humTick * 14 && results[1]!.final.x > 56 * 0.078125;
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ source, runnerHash, unchanged, contentHash: await hashJson(roomData), humPitch, quiet, turnTick, humTick, durationTicks, results, passed,
  scope: 'Authored quiet-room ordinary movement/hum versus same movement without hum, all world sources and full three-class CPU field. Not browser, monster fairness or phone acceptance.' }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, passed, results: results.map((r) => ({ humming: r.humming, openings: r.openings, x: r.final.x, y: r.final.y, peakRms: Math.sqrt(Math.max(...r.observations.map((o) => o.energy))) })) }));
if (!passed) process.exitCode = 1;
