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
import { parseReplay } from '../../src/core/replay';
import { chapterPlayerRoom, loadChapter } from '../../src/game/campaign';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { freshHandBell } from '../../src/game/hand-bell';

/** Development trace of a chapter or draft replay: creature and player poses,
 * modes and beliefs at a fixed interval, in cell units. Read-only. */
const args = process.argv.slice(2), option = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const chapterArg = option('chapter'), draftArg = option('draft'), every = Number(option('every') ?? 15), replayPath = option('replay');
const chapter = chapterArg ? loadChapter(Number(chapterArg)) : draftArg ? loadChapterDraft(Number(draftArg)) : undefined;
if (!chapter) throw Error('Usage: trace-solution.ts --chapter=N|--draft=N [--replay=path] [--every=15]');
const replay = parseReplay(JSON.parse(await readFile(replayPath ?? `src/content/chapters/${chapter.level.id}-solution.json`, 'utf8')));
const { width, height, halo, materials, floors, map, ambient, roomData } = chapter, cs = map.cellSizeMeters;
let glass = chapter.glass.length ? new GlassMechanisms(chapter.glass, map, halo) : undefined;
let doors = chapter.doors.length ? new SoundDoors(chapter.doors, map, halo) : undefined;
const solver = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
const room = chapterPlayerRoom(chapter);
let bell = chapter.handBell ? freshHandBell() : undefined, player = new PlayerSimulation(map, roomData.spawn, floors, room);
let monster = chapter.monster ? new MonsterBody(map, chapter.monster, floors) : undefined;
const sensors = [...chapter.sensors(player.snapshot()), ...(monster?.ears() ?? []), ...(glass?.sensors ?? []), ...(doors?.sensors ?? [])];
const backend = new CpuAcousticBackend(solver, sensors), ticks = new AcousticTicks(new AmbientBackend(backend, ambient), sensors.length);
let cursor = 0, lastMode = '';
const c = (v: number) => +(v / cs).toFixed(1);
for (let tick = 0; tick < replay.durationTicks; tick++) {
  const inputs = []; while (replay.commands[cursor]?.tick === tick) inputs.push(replay.commands[cursor++]!.command);
  const result = await advanceRoomTick({ player, monster, glass, doors, bell }, ticks, backend, inputs, chapter.sensors, { floors, room, monster: chapter.monster,
    ...(chapter.handBell ? { map, config: solver.config, sourceCells: ambient.cells } : {}) });
  player = result.player; monster = result.monster; glass = result.glass; doors = result.doors; bell = result.bell;
  const p = player.snapshot(), m = monster?.snapshot(), b = m?.listener.brain, mode = m?.state.mode ?? '-';
  if (tick % every === 0 || mode !== lastMode || inputs.length || result.caught || p.completed) {
    console.log(JSON.stringify({ tick, input: inputs.map((i) => i.kind + ('phase' in i ? ':' + i.phase : '')).join(',') || undefined, player: [c(p.x), c(p.y)], stone: p.stone ? [c(p.stone.x), c(p.stone.y)] : undefined,
      groundStones: p.groundStones?.map((s) => [c(s.x), c(s.y)]),
      creature: m ? [c(m.state.pose.x), c(m.state.pose.y)] : undefined, mode, alert: b?.alert, memory: b?.memory ? [c(b.memory.x), c(b.memory.y)] : null,
      probes: b?.search ? b.search.probes.map((q) => [c(q.x), c(q.y)]) : undefined, caught: result.caught || undefined, completed: p.completed || undefined }));
  }
  lastMode = mode;
  if (result.caught || p.completed) break;
}
