import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { chapter4Filter, filterRoute } from './chapter4-filter-fixture';
import { parseChapter } from '../../src/game/campaign';
import { PlayerSimulation, PLAYER, type PlayerCommand } from '../../src/game/player';
import { MonsterBody } from '../../src/world/encounter';
import { advanceRoomTick } from '../../src/world/room-tick';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { ACOUSTICS } from '../../src/acoustics/config';
import { hashJson } from '../../src/core/hash';
import { parseReplay } from '../../src/core/replay';

const names = ['control-quiet', 'control-deep', 'control-clap', 'filter-quiet', 'filter-deep', 'filter-clap', 'route-deep', 'route-quiet'] as const;
type Arm = typeof names[number];
const [output, ...selected] = process.argv.slice(2);
if (!output || selected.some((s) => !names.includes(s as Arm))) throw Error('Usage: chapter4-filter.ts unused-output.json [control-quiet control-deep control-clap filter-quiet filter-deep filter-clap route-deep route-quiet]');
const arms = selected.length ? [...new Set(selected)] as Arm[] : [...names];
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/gameplay\/|package(?:-lock)?\.json$)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path));
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() }, results = [];
const prefix = { schemaVersion: 1, source, qualified: false, arms,
  scope: 'Full CPU world, ordinary sources and actual moving creature. Fixed source comparison and authored route; not discovery, complete chapter, GPU, phone, listening or performance acceptance.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
const began = performance.now();
try {
  for (const arm of arms) {
    const content = chapter4Filter(!arm.startsWith('control')), world = parseChapter(content), levelHash = await hashJson(content);
    const route = arm.startsWith('route'), deep = arm.endsWith('deep'), clap = arm.endsWith('clap'), durationTicks = route ? 1600 : 480;
    const room = { carriedStone: false, exit: world.roomData.exit }, config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const, debug: false };
    let player = new PlayerSimulation(world.map, world.roomData.spawn, world.floors, room), monster = new MonsterBody(world.map, world.monster!, world.floors);
    const cpu = new CpuAcoustics(config, world.materials), backend = new CpuAcousticBackend(cpu, [...world.sensors(player.snapshot()), ...monster.ears()]), ticks = new AcousticTicks(backend, 5);
    const commands: { tick: number; sequence: number; command: PlayerCommand }[] = [], trace = [];
    let waypoint = 0, hunts = 0, catches = 0, firstListen: number | null = null, maxDisplacement = 0;
    for (let tick = 0; tick < durationTicks; tick++) {
      const input: PlayerCommand[] = [];
      if (tick === 0 && (deep || clap)) input.push(deep ? { kind: 'hum', held: true, pitch: 0 } : { kind: 'clap' });
      if (tick === 120 && deep) input.push({ kind: 'hum', held: false, pitch: 0 });
      if (route && tick >= 120) {
        if (tick === 120) input.push({ kind: 'sneak', held: true });
        const p = player.snapshot(), target = filterRoute[waypoint];
        if (p.completed || Math.hypot(p.x - world.roomData.exit.x, p.y - world.roomData.exit.y) < world.roomData.exit.radius) {
          input.push({ kind: 'move', x: 0, y: 0 }, { kind: 'interact' });
        } else if (target) {
          const dx = target[0] * ACOUSTICS.cellSize - p.x, dy = target[1] * ACOUSTICS.cellSize - p.y, distance = Math.hypot(dx, dy);
          if (distance < 1e-6) { waypoint++; input.push({ kind: 'move', x: 0, y: 0 }); }
          else { const scale = Math.max(PLAYER.sneak / 60, distance); input.push({ kind: 'move', x: dx / scale, y: dy / scale }); }
        } else input.push({ kind: 'move', x: 0, y: 0 }, { kind: 'interact' });
      }
      input.forEach((command, sequence) => commands.push({ tick, sequence, command }));
      const result = await advanceRoomTick({ player, monster, glass: undefined }, ticks, backend, input, world.sensors, { floors: world.floors, room, monster: world.monster! });
      player = result.player; monster = result.monster!;
      const m = monster.snapshot(), p = player.snapshot();
      if (m.state.mode === 'hunt') hunts++; if (result.caught) catches++;
      if (firstListen === null && m.state.mode === 'listen') firstListen = tick;
      maxDisplacement = Math.max(maxDisplacement, Math.hypot(m.state.pose.x - world.monster!.home.x, m.state.pose.y - world.monster!.home.y));
      trace.push({ tick, player: p, monster: { pose: m.state.pose, mode: m.state.mode, ownSoundUntil: m.state.ownSoundUntil, lastHeard: m.listener.brain.lastHeard }, caught: result.caught,
        pressure: [...result.samples.pressure], attribution: [...result.samples.attribution!.pressure] });
    }
    cpu.assertFinite(); const acoustic = cpu.snapshot(), final = { player: player.snapshot(), monster: monster.snapshot() };
    const replay = parseReplay({ version: 1, levelId: world.level.id, levelHash, seed: 1, durationTicks, commands });
    const summary = { completed: final.player.completed, hunts, catches, firstListen, maxDisplacement, finalMode: final.monster.state.mode, waypointsReached: waypoint };
    results.push({ arm, content, levelHash, replay, trace, final, summary, finalHash: await hashJson({ ...final, acoustic: { ...acoustic,
      materials: [...acoustic.materials], state: Object.fromEntries(Object.entries(acoustic.state).map(([key, values]) => [key, [...values]])) } }) });
    assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit);
    await writeFile(output, JSON.stringify({ ...prefix, status: 'running', results })); console.log(JSON.stringify({ arm, ...summary }));
  }
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - began, results }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), results })); throw error; }
