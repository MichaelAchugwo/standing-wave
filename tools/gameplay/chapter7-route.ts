import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import data from './fixtures/chapter7-first-chamber.json';
import { parseChapter } from '../../src/game/campaign';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { freshHandBell } from '../../src/game/hand-bell';
import { MonsterBody } from '../../src/world/encounter';
import { SoundDoors } from '../../src/world/sound-doors';
import { advanceRoomTick } from '../../src/world/room-tick';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { Rattle } from '../../src/game/rattle';
import { hashJson } from '../../src/core/hash';
import { parseReplay } from '../../src/core/replay';

const output = process.argv[2]; if (process.argv.length !== 3 || !output) throw Error('Usage: chapter7-route.ts unused-output.json');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/gameplay\/)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() }, levelHash = await hashJson(data);
const prefix = { schemaVersion: 1, source, levelHash, protocol: { ticks: 480, stopHumTick: 150, turnTick: 159, stopMoveTick: 209, pitch: 0.04, detunedPitch: 0.35 },
  scope: 'Enclosed chapter-seven first chamber draft, full CPU field and moving creature; no release/chapter acceptance.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
await writeFile(output + '.jsonl', '', { flag: 'wx' }); const arms = [], started = performance.now();
try {
  for (const name of ['hum', 'detuned', 'silent']) {
    if (source.fingerprint !== await fingerprint()) throw Error('Source changed during run');
    const world = parseChapter(data), config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const, debug: false };
    const room = { carriedStone: false, handBell: true, exit: world.roomData.exit };
    let player = new PlayerSimulation(world.map, world.roomData.spawn, world.floors, room), monster = new MonsterBody(world.map, world.monster!, world.floors);
    const cpu = new CpuAcoustics(config, world.materials), doors = new SoundDoors(world.doors, world.map, world.halo);
    const backend = new CpuAcousticBackend(cpu, [...world.sensors(player.snapshot()), ...monster.ears(), ...doors.sensors]);
    const ticks = new AcousticTicks(backend, 6), rattle = new Rattle(); let bell = freshHandBell(), hunts = 0, catches = 0;
    const commands: { tick: number; sequence: number; command: PlayerCommand }[] = [];
    const trace = [], pitch = name === 'detuned' ? 0.35 : 0.04, aim = { x: world.roomData.spawn.x, y: world.roomData.spawn.y - 0.9 };
    for (let tick = 0; tick < 480; tick++) {
      const input: PlayerCommand[] = tick === 0 && name !== 'silent' ? [{ kind: 'hum', held: true, pitch }] : tick === 150 ? [
        { kind: 'hum', held: false, pitch }, { kind: 'throw', phase: 'hold', aim }, { kind: 'throw', phase: 'release', aim }, { kind: 'move', x: 0, y: 1 }]
        : tick === 159 ? [{ kind: 'move', x: -1, y: 0 }]
        : tick === 209 ? [{ kind: 'move', x: 0, y: 0 }, { kind: 'interact' }] : [];
      input.forEach((command, sequence) => commands.push({ tick, sequence, command }));
      const result = await advanceRoomTick({ player, monster, glass: undefined, doors, bell }, ticks, backend, input, world.sensors,
        { floors: world.floors, room, monster: world.monster!, map: world.map, config, sourceCells: [] });
      player = result.player; monster = result.monster!; bell = result.bell!;
      rattle.update(result.samples.pressure, 6, 2);
      const m = monster.snapshot(); if (m.state.mode === 'hunt') hunts++; if (result.caught) catches++;
      trace.push({ tick, player: { x: player.snapshot().x, y: player.snapshot().y }, pose: m.state.pose, mode: m.state.mode, lastHeard: m.listener.brain.lastHeard,
        caught: result.caught, door: doors.snapshot().doors[0], total: [...result.samples.pressure], attribution: [...result.samples.attribution!.pressure] });
    }
    cpu.assertFinite(); const acoustic = cpu.snapshot();
    const replay = parseReplay({ version: 1, levelId: world.level.id, levelHash, seed: 1, durationTicks: 480, commands });
    const checkpoint = { version: 6, levelHash, acoustic, player: player.snapshot(), monster: monster.snapshot(), bell, doors: doors.snapshot(), rattleEnergy: rattle.energy };
    const arm = { name, replay, trace, final: { player: player.snapshot(), monster: monster.snapshot(), bell, doors: doors.snapshot(), rattleEnergy: rattle.energy }, summary: { completed: player.snapshot().completed, hunts, catches, placed: !!bell.placed, openedAt: doors.snapshot().doors[0]!.openedAt,
      doorPeakRms: Math.sqrt(Math.max(...trace.map((t) => t.door!.energy))), mode: monster.snapshot().state.mode },
      finalHash: await hashJson({ ...checkpoint, acoustic: { ...acoustic, materials: [...acoustic.materials], state: Object.fromEntries(Object.entries(acoustic.state).map(([key, values]) => [key, [...values]])) } }) };
    arms.push(arm); await appendFile(output + '.jsonl', JSON.stringify(arm) + '\n'); console.log(JSON.stringify({ name, ...arm.summary }));
  }
  if (source.fingerprint !== await fingerprint() || source.commit !== git('rev-parse', 'HEAD')) throw Error('Source changed during run');
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, arms }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), arms })); throw error; }
