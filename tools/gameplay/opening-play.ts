import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { ACOUSTICS } from '../../src/acoustics/config';
import { AmbientBackend } from '../../src/world/ambient';
import { PlayerSimulation, PLAYER, type PlayerCommand, type PlayerState } from '../../src/game/player';
import { MonsterBody, type MonsterBodySnapshot } from '../../src/world/encounter';
import { advanceRoomTick } from '../../src/world/room-tick';
import { chapterPlayerRoom, parseChapter } from '../../src/game/campaign';
import { parseReplay, type ReplayEntry } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { HEARING } from '../../src/monster/perception';

/** Ordinary-input scenarios for the opening chapters, played on the complete
 * CPU world (field, player, blind creature, items). Positions are in cell
 * units, as in tools/gameplay/opening-layout.ts. The recorder may look at the
 * creature to decide when to go, the way a player watches its glow; the
 * resulting command log is fixed and replays without that knowledge. */
export type Gait = 'walk' | 'sneak' | 'run';
export interface World { tick: number; player: PlayerState; monster: MonsterBodySnapshot | undefined }
export type Step =
  | { kind: 'hold'; name: string; dir: readonly [number, number]; gait?: Gait; until: 'blocked' | { axis: 'x' | 'y'; past: number } | { ticks: number } }
  | { kind: 'wait'; name: string; ticks?: number; until?: (world: World) => boolean; limit?: number }
  | { kind: 'clap'; name: string }
  | { kind: 'throw'; name: string; aim: readonly [number, number] }
  | { kind: 'interact'; name: string };

const cell = ACOUSTICS.cellSize, metres = (value: number) => (value + 0.5) * cell, cells = (value: number) => value / cell - 0.5;
export const toCells = (p: { x: number; y: number }) => ({ x: +cells(p.x).toFixed(2), y: +cells(p.y).toFixed(2) });

export interface TickRecord {
  tick: number; player: { x: number; y: number }; gait: Gait; mode: string | undefined; creature: { x: number; y: number } | undefined; alert: number | undefined;
  /** Root-mean-square pressure over the tick at the creature's two ears, total and player-attributed. */
  earRms: number; playerEarRms: number; heardThreshold: number; caught: boolean; inputs: string;
}

/** Play `steps` from the chapter's spawn (or `start`, in cells) and return the
 * fixed command log, a per-tick record and outcome counters. */
export async function playScenario(content: unknown, steps: readonly Step[], options: { start?: { x: number; y: number }; maxTicks?: number; monster?: boolean; stop?: (world: World) => boolean; lenient?: boolean } = {}) {
  const c = parseChapter(content), { width, height, halo, materials, floors, map, ambient, roomData } = c;
  const solver = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
  const room = chapterPlayerRoom(c), spawn = options.start ? { x: metres(options.start.x), y: metres(options.start.y) } : roomData.spawn;
  const definition = options.monster === false ? undefined : c.monster;
  let player = new PlayerSimulation(map, spawn, floors, room);
  let monster = definition ? new MonsterBody(map, definition, floors) : undefined;
  const sensors = [...c.sensors(player.snapshot()), ...(monster?.ears() ?? [])], backend = new CpuAcousticBackend(solver, sensors);
  const ticks = new AcousticTicks(new AmbientBackend(backend, ambient), sensors.length);
  const commands: ReplayEntry[] = [], records: TickRecord[] = [], legs: { name: string; tick: number }[] = [];
  let tick = 0, gait: Gait = 'walk', huntEntries = 0, catches = 0, wasHunting = false, minSeparation = Infinity, stopped = false, failed: string | undefined;
  const world = (): World => ({ tick, player: player.snapshot(), monster: monster?.snapshot() });
  const advance = async (inputs: PlayerCommand[]) => {
    if (tick >= (options.maxTicks ?? 3600)) throw Error('Scenario exceeded its tick limit.');
    inputs.forEach((command, sequence) => commands.push({ tick, sequence, command }));
    const before = player.snapshot();
    // The hearing threshold for this tick uses the noise floor measured before it.
    const noise = monster ? Math.sqrt(monster.snapshot().listener.brain.hearing.noisePower) : 0;
    const result = await advanceRoomTick({ player, monster, glass: undefined }, ticks, backend, inputs, c.sensors, { floors, room, monster: definition });
    player = result.player; monster = result.monster;
    const p = player.snapshot(), m = monster?.snapshot(), s = result.samples;
    let total = 0, own = 0;
    if (m) for (let k = 0; k < ACOUSTICS.substeps; k++) for (const ear of [3, 4]) {
      total += s.pressure[k * s.sensorCount + ear]! ** 2 / 28; own += s.attribution!.pressure[(k * s.sensorCount + ear) * 3]! ** 2 / 28;
    }
    const hunting = m?.state.mode === 'hunt'; if (hunting && !wasHunting) huntEntries++; wasHunting = hunting;
    if (result.caught) catches++;
    if (m) minSeparation = Math.min(minSeparation, Math.hypot(p.x - m.state.pose.x, p.y - m.state.pose.y));
    records.push({ tick, player: toCells(p), gait, mode: m?.state.mode, creature: m ? toCells(m.state.pose) : undefined, alert: m?.listener.brain.alert,
      earRms: Math.sqrt(total), playerEarRms: Math.sqrt(own), heardThreshold: Math.max(HEARING.absoluteRms, noise * Math.sqrt(HEARING.contrastPower)), caught: result.caught,
      inputs: inputs.map((i) => i.kind + ('phase' in i ? ':' + i.phase : '')).join(',') });
    tick++;
    if (options.stop?.(world())) stopped = true;
    return { before, after: p };
  };
  for (const step of steps) {
    if (stopped) break;
    legs.push({ name: step.name, tick });
    if (step.kind === 'clap' || step.kind === 'interact') await advance([{ kind: 'move', x: 0, y: 0 }, { kind: step.kind }]);
    else if (step.kind === 'throw') {
      const aim = { x: metres(step.aim[0]), y: metres(step.aim[1]) };
      await advance([{ kind: 'move', x: 0, y: 0 }, { kind: 'throw', phase: 'hold', aim }, { kind: 'throw', phase: 'release', aim }]);
    } else if (step.kind === 'wait') {
      let first = true;
      for (let held = 0; ; held++) {
        if (held > (step.limit ?? 1800)) throw Error(`Wait "${step.name}" did not finish.`);
        if (stopped || (step.ticks !== undefined ? held >= step.ticks : step.until!(world()))) break;
        await advance(first ? [{ kind: 'move', x: 0, y: 0 }] : []); first = false;
      }
    } else {
      const inputs: PlayerCommand[] = [];
      const next: Gait = step.gait ?? gait;
      if (next !== gait || legs.length === 1) { inputs.push({ kind: 'sneak', held: next === 'sneak' }, { kind: 'run', held: next === 'run' }); gait = next; }
      const length = Math.hypot(step.dir[0], step.dir[1]);
      inputs.push({ kind: 'move', x: step.dir[0] / length, y: step.dir[1] / length });
      for (let held = 0; ; held++) {
        if (held > 1800) { if (options.lenient) { failed = step.name; stopped = true; break; } throw Error(`Leg "${step.name}" did not finish.`); }
        const { before, after } = await advance(held === 0 ? inputs : []);
        const until = step.until;
        if (stopped || (until === 'blocked' ? before.x === after.x && before.y === after.y
          : 'ticks' in until ? held + 1 >= until.ticks
          : Math.sign(step.dir[until.axis === 'x' ? 0 : 1]) * (cells(after[until.axis]) - until.past) >= 0)) break;
      }
    }
  }
  const replay = parseReplay({ version: 1, levelId: roomData.id, levelHash: await hashJson(content), seed: 1, durationTicks: tick, commands });
  return { failed, replay, legs, records, huntEntries, catches, minSeparation, completed: player.snapshot().completed, player: player.snapshot(), monster: monster?.snapshot(), seconds: tick / 60 };
}

/** Compact summary of a record list: when the creature first stirred and the
 * loudest player-attributed tick at its ears relative to the hearing threshold. */
export function audibility(records: readonly TickRecord[]) {
  const woke = records.find((r) => r.mode !== undefined && r.mode !== 'sleep');
  let loudest = records[0]!;
  for (const r of records) if (r.playerEarRms / r.heardThreshold > loudest.playerEarRms / loudest.heardThreshold) loudest = r;
  return { woke: woke ? { tick: woke.tick, player: woke.player, mode: woke.mode } : null, loudestRatio: +(loudest.playerEarRms / loudest.heardThreshold).toFixed(3), loudestAt: loudest.player, loudestTick: loudest.tick };
}
export { PLAYER };
