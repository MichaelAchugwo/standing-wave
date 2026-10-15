import { readFile } from 'node:fs/promises';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { PlayerSimulation } from '../../src/game/player';
import { MonsterBody } from '../../src/world/encounter';
import { GlassMechanisms } from '../../src/world/glass';
import { SoundDoors } from '../../src/world/sound-doors';
import { advanceRoomTick } from '../../src/world/room-tick';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { loadChapter } from '../../src/game/campaign';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { freshHandBell } from '../../src/game/hand-bell';
import { CheckpointProgress, checkpointSites } from '../../src/game/checkpoints';

/** Development diagnostic: replay an authored chapter/draft solution and report
 * where its mid-level checkpoints are entered, why they stay pending and when
 * they would activate under the runtime rule. With --wait, the route stops
 * issuing commands once the player is first pending inside a zone; --hold=T
 * stops it at tick T instead. The player then stands still (ordinary released
 * controls) for at most --limit further ticks. Read-only; no capture. */
const args = process.argv.slice(2), option = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const chapterArg = option('chapter'), draftArg = option('draft'), hold = option('hold') === undefined ? undefined : Number(option('hold'));
const wait = args.includes('--wait') || hold !== undefined, limit = Number(option('limit') ?? 900);
const chapter = chapterArg ? loadChapter(Number(chapterArg)) : draftArg ? loadChapterDraft(Number(draftArg)) : undefined;
if (!chapter || !Number.isInteger(limit) || limit < 1 || (hold !== undefined && (!Number.isInteger(hold) || hold < 0))) throw Error('Usage: checkpoint-route.ts --chapter=N|--draft=N [--wait | --hold=TICK] [--limit=900]');
const replay = parseReplay(JSON.parse(await readFile(`src/content/chapters/${chapter.level.id}-solution.json`, 'utf8')));
assertReplayMatchesLevel(replay, chapter.level.id, await hashJson(chapter.content));
const { width, height, halo, materials, floors, map, ambient, roomData } = chapter, cs = map.cellSizeMeters;
let glass = chapter.glass.length ? new GlassMechanisms(chapter.glass, map, halo) : undefined;
let doors = chapter.doors.length ? new SoundDoors(chapter.doors, map, halo) : undefined;
const solver = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
const room = { carriedStone: chapter.carriedStone, exit: roomData.exit, ...(chapter.handBell ? { handBell: true } : {}) };
let bell = chapter.handBell ? freshHandBell() : undefined, player = new PlayerSimulation(map, roomData.spawn, floors, room);
let monster = chapter.monster ? new MonsterBody(map, chapter.monster, floors) : undefined;
const sensors = [...chapter.sensors(player.snapshot()), ...(monster?.ears() ?? []), ...(glass?.sensors ?? []), ...(doors?.sensors ?? [])];
const backend = new CpuAcousticBackend(solver, sensors), ticks = new AcousticTicks(new AmbientBackend(backend, ambient), sensors.length);
const progress = new CheckpointProgress<null>(checkpointSites(chapter.level));
const sites = progress.sites.map((s) => ({ id: s.id, cell: [s.x / cs - 0.5, s.y / cs - 0.5] }));
const events: unknown[] = [];
let cursor = 0, waitingFrom: number | undefined = hold, hunts = 0, catches = 0, wasHunting = false, lastPending = '';
const end = wait ? (hold ?? replay.durationTicks) + limit : replay.durationTicks;
for (let tick = 0; tick < end; tick++) {
  const inputs = [];
  if (waitingFrom === undefined || tick < waitingFrom) while (replay.commands[cursor]?.tick === tick) inputs.push(replay.commands[cursor++]!.command);
  if (waitingFrom !== undefined && tick === waitingFrom) inputs.push({ kind: 'move' as const, x: 0, y: 0 }, { kind: 'run' as const, held: false }, { kind: 'sneak' as const, held: false }, { kind: 'hum' as const, held: false, pitch: 0 });
  const result = await advanceRoomTick({ player, monster, glass, doors, bell }, ticks, backend, inputs, chapter.sensors, { floors, room, monster: chapter.monster,
    ...(chapter.handBell ? { map, config: solver.config, sourceCells: ambient.cells } : {}) });
  player = result.player; monster = result.monster; glass = result.glass; doors = result.doors; bell = result.bell;
  if (result.caught) catches++;
  const mode = monster?.snapshot().state.mode, hunting = mode === 'hunt'; if (hunting && !wasHunting) hunts++; wasHunting = hunting;
  const p = player.snapshot(), at = [+(p.x / cs).toFixed(1), +(p.y / cs).toFixed(1)];
  const decision = progress.decide({ player: p, tickInFlight: ticks.inFlight || player.inFlight, creatureMode: mode });
  if (decision.kind === 'pending') {
    const key = `${decision.site.id}:${decision.blocked.join(',')}:${mode}`;
    if (key !== lastPending) events.push({ tick, event: 'pending', id: decision.site.id, blocked: decision.blocked, mode, player: at });
    lastPending = key;
    if (wait && waitingFrom === undefined) { waitingFrom = tick + 1; events.push({ tick, event: 'wait', player: at }); }
  } else lastPending = '';
  if (decision.kind === 'activate') {
    progress.activate(decision.site, p.step, null);
    events.push({ tick, event: 'activate', id: decision.site.id, mode, player: at, seconds: +(tick / 60).toFixed(2) });
    if (wait) break;
  }
  if (result.caught || p.completed) { events.push({ tick, event: result.caught ? 'caught' : 'completed', player: at, mode }); break; }
}
console.log(JSON.stringify({ level: chapter.level.id, levelHash: replay.levelHash, wait, hold: hold ?? null, limit, sites, activated: progress.active?.site.id ?? null,
  activationStep: progress.active?.step ?? null, hunts, catches, events,
  scope: 'CPU replay of the authored route with the runtime checkpoint rule; diagnostic only, no browser, GPU or human timing.' }));
