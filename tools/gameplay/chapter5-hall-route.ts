import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chapter5Echo, type ChapelLayout } from './chapter5-hall-fixture';
import { parseChapter } from '../../src/game/campaign';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';
import { BlindMonster } from '../../src/monster/behavior';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { hashJson } from '../../src/core/hash';
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
const paths = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter(p => /^(src\/|tools\/gameplay\/|package(?:-lock)?\.json$)/.test(p)).sort();
const fingerprint = async () => { const h = createHash('sha256'); for (const p of paths) h.update(p).update('\0').update(await readFile(p)).update('\0'); return h.digest('hex'); };
const source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint(), runnerSha256: createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex') };
const output = process.argv[2];
if (!output || process.argv.length !== 3) throw Error('Usage: chapter5-hall-route.ts unused-output.json');
const actions = ['claps', 'no-claps'] as const;
const commands = (action: typeof actions[number], tick: number): PlayerCommand[] => {
  if (action === 'claps' && (tick === 0 || tick === 60)) return [{ kind: 'clap' }];
  if (tick === 90) return [{ kind: 'move', x: Math.SQRT1_2, y: -Math.SQRT1_2 }];
  if (tick === 201) return [{ kind: 'move', x: 0, y: -1 }];
  if (tick === 451) return [{ kind: 'move', x: 0, y: 0 }, { kind: 'interact' }];
  return [];
};
const prefix = { schemaVersion: 1, protocol: { ticks: 480, position: 'southwest', exit: { x: 88, y: 40 }, clapTicks: [0, 60], diagonalTick: 90, northTick: 201, interactTick: 451 }, source, scope: 'Exploratory ordinary walking route selected after southwest stationary comparison; same commands and collision map. Exit marker moved without changing materials. Not chapter qualification.' };
const results = [];
await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
try {
  for (const action of actions) for (const layout of ['moss', 'stone'] as ChapelLayout[]) {
    assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit);
    const content = chapter5Echo(layout, 'southwest'); content.level.exit = { x: 88, y: 40 };
    const world = parseChapter(content), levelHash = await hashJson(content);
    const player = new PlayerSimulation(world.map, world.roomData.spawn, world.floors, { exit: world.roomData.exit });
    const monster = new MonsterBody(world.map, world.monster!, world.floors), brain = new BlindMonster(world.monster!.home, world.monster!.seed);
    const cpu = new CpuAcoustics({ width: world.width, height: world.height, halo: world.halo, components: 3, debug: false }, world.materials);
    const backend = new CpuAcousticBackend(cpu, [...world.sensors(player.snapshot()), ...monster.ears()]);
    const ticks = new AcousticTicks(backend, 5), trace = [], replay = [];
    let hunts = 0, catches = 0, minimumSeparation = Infinity, firstHunt: number | null = null;
    for (let tick = 0; tick < 480; tick++) {
      const input = commands(action, tick); replay.push(...input.map((command, sequence) => ({ tick, sequence, command })));
      const before = monster.snapshot(); const result = await advanceEncounter(player, monster, ticks, input, world.sensors), after = monster.snapshot(), p = player.snapshot();
      const left = Float32Array.from({ length: 14 }, (_, k) => result.samples.pressure[k * 5 + 3]!);
      const right = Float32Array.from({ length: 14 }, (_, k) => result.samples.pressure[k * 5 + 4]!);
      const ownSound = after.state.step <= after.state.ownSoundUntil;
      const intent = brain.update({ firstStep: result.samples.firstStep, pose: after.state.pose, left, right }, before.state.reply, ownSound);
      assert.deepEqual(brain.snapshot(), after.listener.brain);
      if (intent.mode === 'hunt') { hunts++; firstHunt ??= tick; } if (result.caught) catches++;
      minimumSeparation = Math.min(minimumSeparation, Math.hypot(after.state.pose.x - p.x, after.state.pose.y - p.y));
      trace.push({ tick, player: p, monster: after.state, left: [...left], right: [...right], attribution: [...result.samples.attribution!.pressure], hearing: intent.hearing, ownSound,
        routeReply: before.state.reply, brainHash: await hashJson(brain.snapshot()), caught: result.caught });
    }
    cpu.assertFinite(); const final = { player: player.snapshot(), monster: monster.snapshot() }, acoustic = cpu.snapshot();
    const summary = { completed: final.player.completed, hunts, firstHunt, catches, minimumSeparation, player: { x: final.player.x, y: final.player.y }, monster: final.monster.state.pose };
    results.push({ action, layout, content, levelHash, replay, trace, final, summary, finalHash: await hashJson({ ...final, acoustic: { ...acoustic, materials: [...acoustic.materials], state: Object.fromEntries(Object.entries(acoustic.state).map(([k, v]) => [k, [...v]])) } }) });
    assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit);
    await writeFile(output, JSON.stringify({ ...prefix, status: 'running', results })); console.log(JSON.stringify({ action, layout, ...summary }));
  }
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', results }));
} catch(error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), results })); throw error; }
