import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chapter7Extension, extensionArms, extensionCommands, extensionTicks, type ExtensionArm } from './chapter7-extension-fixture';
import { parseChapter } from '../../src/game/campaign';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { freshHandBell } from '../../src/game/hand-bell';
import { MonsterBody } from '../../src/world/encounter';
import { SoundDoors } from '../../src/world/sound-doors';
import { GlassMechanisms } from '../../src/world/glass';
import { advanceRoomTick } from '../../src/world/room-tick';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { Rattle } from '../../src/game/rattle';
import { hashJson } from '../../src/core/hash';
import { parseReplay } from '../../src/core/replay';

const output = process.argv[2], selected = process.argv.slice(3);
if (!output || selected.some((name) => !extensionArms.includes(name as ExtensionArm))) throw Error('Usage: chapter7-extension.ts unused-output.json [bell silent clap hum bell-hum]');
const names: readonly ExtensionArm[] = selected.length ? [...new Set(selected)] as ExtensionArm[] : extensionArms;
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/gameplay\/)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() };
const data = chapter7Extension(), levelHash = await hashJson(data);
const prefix = { schemaVersion: 1, source, levelHash, content: data, protocol: { ticks: extensionTicks, arms: names },
  scope: 'Candidate continuous bell/gallery chapter; full CPU physical world. No campaign, phone, performance or release acceptance.' };
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
await writeFile(output + '.jsonl', '', { flag: 'wx' });
const arms = [], started = performance.now();
try {
  for (const name of names) {
    if (source.fingerprint !== await fingerprint()) throw Error('Source changed during run');
    const world = parseChapter(data), config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const, debug: false };
    const room = { carriedStone: false, handBell: true, exit: world.roomData.exit };
    let player = new PlayerSimulation(world.map, world.roomData.spawn, world.floors, room), monster = new MonsterBody(world.map, world.monster!, world.floors);
    const cpu = new CpuAcoustics(config, world.materials), doors = new SoundDoors(world.doors, world.map, world.halo), glass = new GlassMechanisms(world.glass, world.map, world.halo);
    const backend = new CpuAcousticBackend(cpu, [...world.sensors(player.snapshot()), ...monster.ears(), ...glass.sensors, ...doors.sensors]);
    const ticks = new AcousticTicks(backend, 7), rattle = new Rattle(); let bell = freshHandBell(), hunts = 0, catches = 0;
    const commands: { tick: number; sequence: number; command: PlayerCommand }[] = [], trace = [];
    for (let tick = 0; tick < extensionTicks; tick++) {
      const input = extensionCommands(tick, name);
      input.forEach((command, sequence) => commands.push({ tick, sequence, command }));
      const result = await advanceRoomTick({ player, monster, glass, doors, bell }, ticks, backend, input, world.sensors,
        { floors: world.floors, room, monster: world.monster!, map: world.map, config, sourceCells: world.ambient.cells });
      player = result.player; monster = result.monster!; bell = result.bell!;
      rattle.update(result.samples.pressure, 7, 2);
      const m = monster.snapshot(); if (m.state.mode === 'hunt') hunts++; if (result.caught) catches++;
      trace.push({ tick, player: player.snapshot(), monster: m, bell, caught: result.caught, door: doors.snapshot().doors[0], pane: glass.snapshot().panes[0],
        total: [...result.samples.pressure], attribution: [...result.samples.attribution!.pressure] });
      if ([119, 183, 281, 510, 511, 719, 849, 912, 999].includes(tick)) console.log(JSON.stringify({ name, tick, player: { x: player.snapshot().x, y: player.snapshot().y }, placed: !!bell.placed, hunts, catches }));
    }
    cpu.assertFinite(); const acoustic = cpu.snapshot();
    const replay = parseReplay({ version: 1, levelId: world.level.id, levelHash, seed: 1, durationTicks: extensionTicks, commands });
    const checkpoint = { version: 6, levelHash, acoustic, player: player.snapshot(), monster: monster.snapshot(), bell, glass: glass.snapshot(), doors: doors.snapshot(), rattleEnergy: rattle.energy };
    const arm = { name, replay, trace, final: { ...checkpoint, acoustic: undefined }, summary: { completed: player.snapshot().completed, hunts, catches, placed: !!bell.placed,
      openedAt: doors.snapshot().doors[0]!.openedAt, brokenAt: glass.snapshot().panes[0]!.brokenAt,
      doorPeakRms: Math.sqrt(Math.max(...trace.map((t) => t.door!.energy))), glassPeakRms: Math.sqrt(Math.max(...trace.map((t) => t.pane!.energy))) },
      finalHash: await hashJson({ ...checkpoint, acoustic: { ...acoustic, materials: [...acoustic.materials], state: Object.fromEntries(Object.entries(acoustic.state).map(([key, values]) => [key, [...values]])) } }) };
    arms.push(arm); await appendFile(output + '.jsonl', JSON.stringify(arm) + '\n'); console.log(JSON.stringify({ name, ...arm.summary }));
  }
  if (source.fingerprint !== await fingerprint() || source.commit !== git('rev-parse', 'HEAD')) throw Error('Source changed during run');
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, arms }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), arms })); throw error; }
