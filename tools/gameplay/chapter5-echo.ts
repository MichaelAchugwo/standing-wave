import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CHAPEL_ACTIONS, CHAPEL_LAYOUTS, CHAPEL_POSITIONS, CHAPEL_PROTOCOL, chapter5Echo, chapelCommands, type ChapelPosition } from './chapter5-echo-fixture';
import { parseChapter } from '../../src/game/campaign';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';
import { BlindMonster } from '../../src/monster/behavior';
import { wrapAngle } from '../../src/monster/contracts';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks, type TickBackend } from '../../src/acoustics/tick';
import { hashJson } from '../../src/core/hash';
import { parseReplay } from '../../src/core/replay';

const [output, ...positions] = process.argv.slice(2);
if (!output || positions.some((p) => !Object.hasOwn(CHAPEL_POSITIONS, p))) throw Error('Usage: chapter5-echo.ts unused-output.json [south southeast southwest east north northeast northwest]');
const selected = (positions.length ? [...new Set(positions)] : Object.keys(CHAPEL_POSITIONS)) as ChapelPosition[];
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/gameplay\/|package(?:-lock)?\.json$)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain'), fingerprint: await fingerprint() };
const prefix = { schemaVersion: 1, protocol: CHAPEL_PROTOCOL, positions: selected, source, qualified: false,
  scope: 'Ordinary stationary claps/hum, production freely moving creature and full three-class CPU fields. No scripted head turn, gameplay escape, chapter, phone or performance acceptance.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
await writeFile(`${output}.jsonl`, '', { flag: 'wx' });
const results = [], comparisons = [], began = performance.now();
try {
  for (const position of selected) for (const action of CHAPEL_ACTIONS) {
    const pair = [];
    for (const layout of CHAPEL_LAYOUTS) {
      assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit);
      const content = chapter5Echo(layout, position), world = parseChapter(content), levelHash = await hashJson(content);
      const player = new PlayerSimulation(world.map, world.roomData.spawn, world.floors), monster = new MonsterBody(world.map, world.monster!, world.floors);
      const cpu = new CpuAcoustics({ width: world.width, height: world.height, halo: world.halo, components: 3, debug: false }, world.materials);
      const backend = new CpuAcousticBackend(cpu, [...world.sensors(player.snapshot()), ...monster.ears()]);
      const sources: { step: number; cell: number; value: number }[] = [];
      const recorded: TickBackend = { get stepIndex() { return backend.stepIndex; }, advance(steps, timeline) {
        steps.forEach((row, k) => row.forEach((s) => { if (s.component === 0) sources.push({ step: backend.stepIndex + k, cell: s.cell, value: s.value }); }));
        return backend.advance(steps, timeline);
      } };
      const ticks = new AcousticTicks(recorded, 5), audit = new BlindMonster(world.monster!.home, world.monster!.seed);
      const trace = [], errors = [], commands: { tick: number; sequence: number; command: PlayerCommand }[] = [];
      let firstListen: number | null = null, hunts = 0, catches = 0, maxDisplacement = 0, minPlayerDistance = Infinity, eligibleTicks = 0;
      for (let tick = 0; tick < CHAPEL_PROTOCOL.ticks; tick++) {
        const input = chapelCommands(action, tick); input.forEach((command, sequence) => commands.push({ tick, sequence, command }));
        const before = monster.snapshot(), result = await advanceEncounter(player, monster, ticks, input, world.sensors), after = monster.snapshot(), p = player.snapshot();
        const left = Float32Array.from({ length: 14 }, (_, k) => result.samples.pressure[k * 5 + 3]!);
        const right = Float32Array.from({ length: 14 }, (_, k) => result.samples.pressure[k * 5 + 4]!);
        const ownSound = after.state.step <= after.state.ownSoundUntil;
        const intent = audit.update({ firstStep: result.samples.firstStep, pose: after.state.pose, left, right }, before.state.reply, ownSound);
        assert.deepEqual(audit.snapshot(), after.listener.brain);
        const eligible = intent.hearing.heard && !ownSound;
        const errorDegrees = eligible && intent.hearing.bearing !== null && !intent.hearing.ambiguous
          ? Math.abs(wrapAngle(intent.hearing.bearing - Math.atan2(p.y - after.state.pose.y, p.x - after.state.pose.x))) * 180 / Math.PI : null;
        if (errorDegrees !== null) errors.push(errorDegrees);
        if (eligible) eligibleTicks++; if (after.state.mode === 'hunt') hunts++; if (result.caught) catches++;
        if (firstListen === null && after.state.mode === 'listen') firstListen = tick;
        maxDisplacement = Math.max(maxDisplacement, Math.hypot(after.state.pose.x - world.monster!.home.x, after.state.pose.y - world.monster!.home.y));
        minPlayerDistance = Math.min(minPlayerDistance, Math.hypot(after.state.pose.x - p.x, after.state.pose.y - p.y));
        trace.push({ tick, player: { x: p.x, y: p.y }, pose: after.state.pose, firstStep: result.samples.firstStep,
          left: [...left], right: [...right], pressure: [...result.samples.pressure], attribution: [...result.samples.attribution!.pressure],
          routeReply: before.state.reply, ownSound, hearing: intent.hearing, mode: after.state.mode, memory: after.listener.brain.memory,
          alert: after.listener.brain.alert, errorDegrees, caught: result.caught, brainHash: await hashJson(after.listener.brain) });
      }
      cpu.assertFinite(); const acoustic = cpu.snapshot(), final = { player: player.snapshot(), monster: monster.snapshot() };
      const everyFieldZero = Object.values(acoustic.state).every((v) => v.every((n: number) => n === 0));
      const worldClassZero = Object.values(acoustic.state).every((v) => v.subarray(world.width * world.height * 2).every((n: number) => n === 0));
      assert.ok(worldClassZero);
      if (action === 'quiet') assert.ok(everyFieldZero && sources.length === 0 && firstListen === null && hunts === 0 && catches === 0 && maxDisplacement === 0);
      errors.sort((a, b) => a - b);
      const summary = { firstListen, hunts, catches, eligibleTicks, resolvedEligibleTicks: errors.length,
        medianBearingError: errors.length ? (errors[Math.floor((errors.length - 1) / 2)]! + errors[Math.floor(errors.length / 2)]!) / 2 : null,
        maxDisplacement, minPlayerDistance, finalMode: final.monster.state.mode, everyFieldZero, worldClassZero };
      const replay = parseReplay({ version: 1, levelId: world.level.id, levelHash, seed: 1, durationTicks: CHAPEL_PROTOCOL.ticks, commands });
      const arm = { position, action, layout, content, levelHash, replay, sources, trace, final, summary,
        finalHash: await hashJson({ ...final, acoustic: { ...acoustic, materials: [...acoustic.materials], state: Object.fromEntries(Object.entries(acoustic.state).map(([k, v]) => [k, [...v]])) } }) };
      results.push(arm); pair.push(arm); await appendFile(`${output}.jsonl`, JSON.stringify(arm) + '\n');
      assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit);
      await writeFile(output, JSON.stringify({ ...prefix, status: 'running', results, comparisons })); console.log(JSON.stringify({ position, action, layout, ...summary }));
    }
    const [moss, slot] = pair; assert(moss && slot); assert.deepEqual(moss.sources, slot.sources);
    assert.deepEqual(moss.trace.map((r) => r.player), slot.trace.map((r) => r.player));
    comparisons.push({ position, action, identicalPlayerSources: true, identicalPlayerMotion: true, identicalCollisionMap: true });
    assert.deepEqual(moss.content.level.map.walkable, slot.content.level.map.walkable);
  }
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - began, results, comparisons }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), results, comparisons })); throw error; }
