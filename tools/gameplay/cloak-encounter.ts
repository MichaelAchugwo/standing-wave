import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks, type TickBackend } from '../../src/acoustics/tick';
import { ACOUSTICS } from '../../src/acoustics/config';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';
import { BlindMonster } from '../../src/monster/behavior';
import { hashJson } from '../../src/core/hash';

// Frozen exploratory corpus: no runtime hearing/source/physics tuning.
export const CLOAK_ENCOUNTER = { width: 160, height: 80, halo: 12, ticks: 300, useTick: 90, walkTick: 120, stopTick: 141,
  spawn: { x: 2, y: 3.125 }, distances: [1.5, 2.5, 3.5, 4.5], seed: 61873 } as const;
const names = ['still', 'still-cloak', 'walk', 'walk-cloak'] as const;

async function runArm(distance: number, name: typeof names[number]) {
  const p = CLOAK_ENCOUNTER, walking = name.startsWith('walk'), wrapped = name.endsWith('cloak');
  const materials = new Uint8Array(p.width * p.height), floors = new Uint8Array(materials.length);
  const map = { width: p.width, height: p.height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials],
    walkable: Array.from(materials, (_, cell) => cell % p.width >= p.halo && cell % p.width < p.width - p.halo && Math.floor(cell / p.width) >= p.halo && Math.floor(cell / p.width) < p.height - p.halo) };
  const definition = { home: { x: p.spawn.x + distance, y: p.spawn.y, heading: Math.PI }, seed: p.seed };
  // All arms have the same available item. Only the ordinary use input differs.
  const player = new PlayerSimulation(map, p.spawn, floors, { cloak: p.spawn }), monster = new MonsterBody(map, definition, floors);
  const cpu = new CpuAcoustics({ width: p.width, height: p.height, halo: p.halo, components: 3, debug: false }, materials);
  const ears = (pos: { x: number; y: number }) => [{ x: (pos.x - 0.12) / ACOUSTICS.cellSize, y: pos.y / ACOUSTICS.cellSize },
    { x: (pos.x + 0.12) / ACOUSTICS.cellSize, y: pos.y / ACOUSTICS.cellSize }, { x: pos.x / ACOUSTICS.cellSize, y: pos.y / ACOUSTICS.cellSize }];
  const backend = new CpuAcousticBackend(cpu, [...ears(p.spawn), ...monster.ears()]);
  const sources: { step: number; cell: number; value: number }[] = [];
  const recorded: TickBackend = { get stepIndex() { return backend.stepIndex; }, advance(steps, timeline) {
    steps.forEach((row, k) => row.forEach((s) => { if (s.component === 0) sources.push({ step: backend.stepIndex + k, cell: s.cell, value: s.value }); }));
    return backend.advance(steps, timeline);
  } };
  const ticks = new AcousticTicks(recorded, 5), audit = new BlindMonster(definition.home, definition.seed);
  const trace = [], commands = []; let catches = 0, heardTicks = 0, huntTicks = 0, footEvents = 0, peakAlert = 0, playerEarEnergy = 0;
  for (let tick = 0; tick < p.ticks; tick++) {
    const input: PlayerCommand[] = tick === p.useTick && wrapped ? [{ kind: 'interact' }]
      : walking && tick === p.walkTick ? [{ kind: 'move', x: 0, y: 1 }]
      : walking && tick === p.stopTick ? [{ kind: 'move', x: 0, y: 0 }] : [];
    if (input.length) commands.push({ tick, input });
    const before = monster.snapshot(), result = await advanceEncounter(player, monster, ticks, input, ears), after = monster.snapshot(), state = player.snapshot();
    const left = Float32Array.from({ length: 14 }, (_, k) => result.samples.pressure[k * 5 + 3]!);
    const right = Float32Array.from({ length: 14 }, (_, k) => result.samples.pressure[k * 5 + 4]!);
    const ownSound = after.state.step <= after.state.ownSoundUntil;
    const frame = { firstStep: result.samples.firstStep, pose: after.state.pose, left, right };
    const intent = audit.update(frame, before.state.reply, ownSound);
    // Recompute every blind decision using only the permitted inputs, without
    // the production listener's player attribution or world/capture state.
    assert.deepEqual(audit.snapshot(), after.listener.brain);
    if (result.caught) catches++;
    if (state.pulses.some((pulse) => pulse.kind === 'foot' && pulse.index <= 14)) footEvents++;
    if (tick >= p.walkTick) {
      if (intent.hearing.heard && !ownSound) heardTicks++;
      if (after.state.mode === 'hunt') huntTicks++;
      peakAlert = Math.max(peakAlert, after.listener.brain.alert);
    }
    const playerEars = Array.from({ length: 28 }, (_, k) => result.samples.attribution!.pressure[(Math.floor(k / 2) * 5 + 3 + k % 2) * 3]!);
    playerEarEnergy += playerEars.reduce((sum, value) => sum + value * value, 0);
    trace.push({ tick, player: { x: state.x, y: state.y, cloak: state.cloak }, pose: frame.pose, firstStep: frame.firstStep,
      left: [...left], right: [...right], playerEars, routeReply: before.state.reply, ownSound, hearing: intent.hearing,
      mode: after.state.mode, alert: after.listener.brain.alert, caught: result.caught, brainHash: await hashJson(after.listener.brain) });
  }
  cpu.assertFinite();
  const snapshot = cpu.snapshot(), finalHash = await hashJson({ player: player.snapshot(), monster: monster.snapshot(),
    acoustic: { ...snapshot, materials: [...snapshot.materials], state: Object.fromEntries(Object.entries(snapshot.state).map(([key, values]) => [key, [...values]])) } });
  return { name, distance, definition, commands, sources, trace, finalHash, summary: { catches, heardTicks, huntTicks, footEvents, peakAlert, playerEarEnergy, finalMode: monster.snapshot().state.mode } };
}

const args = process.argv.slice(2), output = args.find((a) => a.startsWith('--out='))?.slice(6);
if (args.length !== 1 || !output) throw Error('Usage: cloak-encounter.ts --out=unused-report.json');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((path) => /^(src\/|tools\/gameplay\/|package(?:-lock)?\.json$)/.test(path)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain'), fingerprint: await fingerprint() };
const prefix = { schemaVersion: 1, protocol: CLOAK_ENCOUNTER, source, environment: { node: process.version, backend: 'Float32 CPU, all three components', hardwareAccelerated: false },
  scope: 'Exploratory ordinary cloak/footstep comparison with full monster motion, voices, routing and contact. No machine, campaign, GPU, real-phone or acceptance-gate claim.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
await writeFile(`${output}.jsonl`, '', { flag: 'wx' });
const trials = [], started = performance.now();
try {
  for (const distance of CLOAK_ENCOUNTER.distances) {
    const arms = [];
    for (const name of names) {
      if (source.fingerprint !== await fingerprint() || source.commit !== git('rev-parse', 'HEAD')) throw Error('Source changed during measurement');
      const arm = await runArm(distance, name); arms.push(arm); await appendFile(`${output}.jsonl`, JSON.stringify(arm) + '\n');
      console.log(JSON.stringify({ distance, name, ...arm.summary }));
    }
    const [still, silentCloak, walk, wrapped] = arms;
    assert(still && silentCloak && walk && wrapped);
    const matchedMovement = walk.trace.every((a, i) => a.player.x === wrapped.trace[i]!.player.x && a.player.y === wrapped.trace[i]!.player.y);
    const quarterSources = walk.sources.length > 0 && walk.sources.length === wrapped.sources.length && walk.sources.every((s, i) => {
      const other = wrapped.sources[i]!; return s.step === other.step && s.cell === other.cell && Math.fround(s.value * 0.25) === other.value;
    });
    const silentControls = [still, silentCloak].every((a) => a.sources.length === 0 && a.summary.playerEarEnergy === 0 && a.summary.catches === 0 && a.summary.heardTicks === 0);
    trials.push({ distance, matchedMovement, quarterSources, silentControls, arms });
  }
  if (source.fingerprint !== await fingerprint() || source.commit !== git('rev-parse', 'HEAD')) throw Error('Source changed during measurement');
  assert(trials.every((trial) => trial.matchedMovement && trial.quarterSources && trial.silentControls), 'Matched-control invariant failed');
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, trials }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), trials })); throw error; }
