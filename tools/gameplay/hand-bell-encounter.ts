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
import { freshHandBell, handBellAim, type HandBellState } from '../../src/game/hand-bell';
import { MonsterBody, CONTACT_TOLERANCE } from '../../src/world/encounter';
import { advanceRoomTick } from '../../src/world/room-tick';
import { BlindMonster } from '../../src/monster/behavior';
import { hashJson } from '../../src/core/hash';

// Exploratory ordinary-input comparison, frozen before its first execution.
// Stone flight delays its impact; these are gameplay controls, not identical
// acoustic trajectories. No hearing/physics/source parameters are overridden.
const protocol = { width: 128, height: 80, halo: 12, ticks: 480, walkTick: 60, stopTick: 360,
  spawn: { x: 4.5, y: 3.125 }, aim: { x: 3.6, y: 3.125 }, home: { x: 1.8, y: 3.125, heading: 0.45 }, seed: 3917 };
const names = ['silent', 'stone', 'bell'] as const;
type Item = typeof names[number];

async function runArm(item: Item, walking: boolean) {
  const p = protocol, config = { width: p.width, height: p.height, halo: p.halo, components: 3 as const, debug: false };
  const materials = new Uint8Array(p.width * p.height), floors = new Uint8Array(materials.length);
  const map = { width: p.width, height: p.height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials],
    walkable: Array.from(materials, (_, cell) => cell % p.width >= p.halo && cell % p.width < p.width - p.halo && Math.floor(cell / p.width) >= p.halo && Math.floor(cell / p.width) < p.height - p.halo) };
  const room = { carriedStone: item === 'stone', handBell: item !== 'stone' }, definition = { home: p.home, seed: p.seed };
  let player = new PlayerSimulation(map, p.spawn, floors, room), monster = new MonsterBody(map, definition, floors);
  let bell: HandBellState | undefined = room.handBell ? freshHandBell() : undefined;
  const cpu = new CpuAcoustics(config, materials);
  const ears = (pos: { x: number; y: number }) => [{ x: (pos.x - 0.12) / ACOUSTICS.cellSize, y: pos.y / ACOUSTICS.cellSize },
    { x: (pos.x + 0.12) / ACOUSTICS.cellSize, y: pos.y / ACOUSTICS.cellSize }, { x: pos.x / ACOUSTICS.cellSize, y: pos.y / ACOUSTICS.cellSize }];
  const backend = new CpuAcousticBackend(cpu, [...ears(p.spawn), ...monster.ears()]);
  const sources: { step: number; cell: number; component: number; value: number }[] = [];
  const recorded: TickBackend = { get stepIndex() { return backend.stepIndex; }, advance(steps, timeline) {
    steps.forEach((row, k) => row.forEach((source) => sources.push({ step: backend.stepIndex + k, ...source })));
    return backend.advance(steps, timeline);
  } };
  const ticks = new AcousticTicks(recorded, 5), audit = new BlindMonster(p.home, p.seed);
  const anchor = handBellAim(p.spawn, p.aim)!;
  const target = { x: (anchor.x + 0.5) * ACOUSTICS.cellSize, y: (anchor.y + 0.5) * ACOUSTICS.cellSize };
  const trace = [], commands = [];
  let catches = 0, huntTicks = 0, heardTicks = 0, lastHeard = 0, closestToBell = Infinity;
  for (let tick = 0; tick < p.ticks; tick++) {
    const input: PlayerCommand[] = tick === 0 ? [{ kind: 'throw', phase: 'hold', aim: p.aim },
      item === 'silent' ? { kind: 'throw', phase: 'cancel' } : { kind: 'throw', phase: 'release', aim: p.aim }]
      : walking && tick === p.walkTick ? [{ kind: 'sneak', held: true }, { kind: 'move', x: 1, y: 0 }]
      : walking && tick === p.stopTick ? [{ kind: 'move', x: 0, y: 0 }] : [];
    if (input.length) commands.push({ tick, input });
    const before = monster.snapshot();
    const result = await advanceRoomTick({ player, monster, glass: undefined, bell }, ticks, backend, input, ears, { room, floors, monster: definition, map, config, sourceCells: [] });
    player = result.player; monster = result.monster!; bell = result.bell;
    const after = monster.snapshot(), state = player.snapshot(), block = result.samples;
    const left = Float32Array.from({ length: 14 }, (_, k) => block.pressure[k * 5 + 3]!);
    const right = Float32Array.from({ length: 14 }, (_, k) => block.pressure[k * 5 + 4]!);
    const ownSound = after.state.step <= after.state.ownSoundUntil;
    const intent = audit.update({ firstStep: block.firstStep, pose: after.state.pose, left, right }, before.state.reply, ownSound);
    assert.deepEqual(audit.snapshot(), after.listener.brain);
    if (result.caught) catches++;
    if (after.state.mode === 'hunt') huntTicks++;
    if (intent.hearing.heard && !ownSound) { heardTicks++; lastHeard = after.state.step; }
    closestToBell = Math.min(closestToBell, Math.hypot(after.state.pose.x - target.x, after.state.pose.y - target.y));
    trace.push({ tick, firstStep: block.firstStep, player: { x: state.x, y: state.y }, pose: after.state.pose,
      left: [...left], right: [...right], classes: Array.from({ length: 84 }, (_, i) => block.attribution!.pressure[(Math.floor(i / 6) * 5 + 3 + Math.floor(i % 6 / 3)) * 3 + i % 3]!),
      routeReply: before.state.reply, ownSound, hearing: intent.hearing, mode: after.state.mode, caught: result.caught, brainHash: await hashJson(after.listener.brain) });
  }
  cpu.assertFinite();
  const snapshot = cpu.snapshot();
  return { item, walking, commands, target, sources, trace, bell, finalPlayer: player.snapshot(), finalMonster: monster.snapshot(),
    finalHash: await hashJson({ player: player.snapshot(), monster: monster.snapshot(), bell: bell ?? null, acoustic: { ...snapshot, materials: [...snapshot.materials],
      state: Object.fromEntries(Object.entries(snapshot.state).map(([key, values]) => [key, [...values]])) } }),
    summary: { catches, huntTicks, heardTicks, lastHeard, closestToBell, approach: Math.hypot(p.home.x - target.x, p.home.y - target.y) - closestToBell,
      playerTravel: Math.hypot(player.snapshot().x - p.spawn.x, player.snapshot().y - p.spawn.y), finalMode: monster.snapshot().state.mode } };
}

const output = process.argv[2]; if (process.argv.length !== 3 || !output) throw Error('Usage: hand-bell-encounter.ts unused-report.json');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((path) => /^(src\/|tools\/gameplay\/|package(?:-lock)?\.json$)/.test(path)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain'), fingerprint: await fingerprint() };
const prefix = { schemaVersion: 1, source, protocol, contactTolerance: CONTACT_TOLERANCE, environment: { node: process.version, backend: 'Float32 CPU, three components, fourteen substeps', hardwareAccelerated: false },
  scope: 'Exploratory ordinary bell/stone/cancellation with actual creature motion, voices and routing in open space. No campaign, sustained-decoy, hardware or release acceptance.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
await writeFile(`${output}.jsonl`, '', { flag: 'wx' });
const arms = [], started = performance.now();
try {
  for (const walking of [false, true]) for (const item of names) {
    if (await fingerprint() !== source.fingerprint || git('rev-parse', 'HEAD') !== source.commit) throw Error('Source changed during measurement');
    const arm = await runArm(item, walking); arms.push(arm); await appendFile(`${output}.jsonl`, JSON.stringify(arm) + '\n');
    console.log(JSON.stringify({ item, walking, ...arm.summary }));
  }
  if (await fingerprint() !== source.fingerprint || git('rev-parse', 'HEAD') !== source.commit) throw Error('Source changed during measurement');
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, arms }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), arms })); throw error; }
