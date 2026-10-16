import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { PlayerSimulation } from '../../src/game/player';
import { Rattle } from '../../src/game/rattle';
import { listeningRoom, roomData as quietData, roomSensors as quietEars } from '../../src/game/listening-room';
import quietSolution from '../../src/content/listening-room-solution.json';
import encounterSolution from '../../src/content/encounter-room-solution.json';
import encounterData from '../../src/content/encounter-room.json';
import { encounterRoom } from '../../src/game/encounter-room';
import { MonsterBody } from '../../src/world/encounter';
import { GlassMechanisms } from '../../src/world/glass';
import { SoundDoors } from '../../src/world/sound-doors';
import { bellRoom, bellRoomData, bellRoomSensors } from '../../src/game/bell-room';
import bellSolution from '../../src/content/bell-room-solution.json';
import { cloakRoomData } from '../../src/game/cloak-room';
import cloakSolution from '../../src/content/cloak-room-solution.json';
import { machineRoom, machineRoomData, machineRoomSensors } from '../../src/game/machine-room';
import { handBellRoomData } from '../../src/game/hand-bell-room';
import { freshHandBell, type HandBellState } from '../../src/game/hand-bell';
import handBellSolution from '../../src/content/hand-bell-room-solution.json';
import machineSolution from '../../src/content/machine-room-solution.json';
import { advanceRoomTick } from '../../src/world/room-tick';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { loadChapter } from '../../src/game/campaign';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { readFile } from 'node:fs/promises';

const args = process.argv.slice(2), encounter = args.includes('--encounter');
const bell = args.includes('--bell');
const cloak = args.includes('--cloak');
const machine = args.includes('--machine');
const chapterArg = args.find((arg) => /^--chapter=\d+$/.test(arg));
const draftArg = args.find((arg) => /^--draft=\d+$/.test(arg));
const replayArgs = args.filter((arg) => arg.startsWith('--replay='));
const replayPath = replayArgs[0]?.slice('--replay='.length);
if (replayArgs.length > 1 || (replayArgs.length && !replayPath) || args.length - replayArgs.length > 1
  || args.some((arg) => arg !== '--encounter' && arg !== '--bell' && arg !== '--cloak' && arg !== '--machine' && arg !== '--handbell' && arg !== chapterArg && arg !== draftArg && arg !== replayArgs[0])) throw new Error('Unknown room replay option.');
const chapter = chapterArg ? loadChapter(Number(chapterArg.slice(10))) : draftArg ? loadChapterDraft(Number(draftArg.slice(8))) : undefined;
const handBell = chapter?.handBell ?? args.includes('--handbell');
const roomData = chapter?.roomData ?? (handBell ? handBellRoomData : machine ? machineRoomData : cloak ? cloakRoomData : bell ? bellRoomData : encounter ? { ...quietData, ...encounterData } : quietData);
const content = chapter?.content ?? roomData, ears = chapter?.sensors ?? (machine ? machineRoomSensors : bell ? bellRoomSensors : quietEars);
const solution = replayPath ? JSON.parse(await readFile(replayPath, 'utf8')) as unknown
  : chapter ? JSON.parse(await readFile(`src/content/chapters/${chapter.level.id}-solution.json`, 'utf8')) as unknown : handBell ? handBellSolution : machine ? machineSolution : cloak ? cloakSolution : bell ? bellSolution : encounter ? encounterSolution : quietSolution;
const replay = parseReplay(solution);
assertReplayMatchesLevel(replay, roomData.id, await hashJson(content));
const world = chapter ?? (machine ? machineRoom() : bell ? bellRoom() : encounter ? encounterRoom() : listeningRoom());
const { width, height, halo, materials, floors, map, ambient } = world;
const glassDefinitions = 'glass' in world ? world.glass : [];
let glass = glassDefinitions.length ? new GlassMechanisms(glassDefinitions, map, halo) : undefined;
const doorDefinitions = 'doors' in world ? world.doors : [];
let doors = doorDefinitions.length ? new SoundDoors(doorDefinitions, map, halo) : undefined;
const solver = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
const room = { carriedStone: chapter?.carriedStone ?? (!machine && !handBell), exit: roomData.exit, ...(handBell ? { handBell: true } : {}), ...(machine ? { cloak: machineRoomData.cloak } : cloak ? { cloak: cloakRoomData.cloak } : {}),
  ...(chapter?.groundStones.length ? { groundStones: chapter.groundStones } : {}) };
let handBellState: HandBellState | undefined = handBell ? freshHandBell() : undefined;
let player = new PlayerSimulation(map, roomData.spawn, floors, room);
const definition = chapter?.monster ?? (machine ? machineRoomData.monster : encounter ? encounterData.monster : undefined);
let monster = definition ? new MonsterBody(map, definition, floors) : undefined;
const sensors = [...ears(player.snapshot()), ...(monster?.ears() ?? []), ...(glass?.sensors ?? []), ...(doors?.sensors ?? [])], backend = new CpuAcousticBackend(solver, sensors);
const ticks = new AcousticTicks(new AmbientBackend(backend, ambient), sensors.length), rattle = new Rattle();
let commandCursor = 0, samples = 0, sensorPeak = 0, huntEntries = 0, catches = 0, wasHunting = false;
for (let tick = 0; tick < replay.durationTicks; tick++) {
  const inputs = [];
  while (replay.commands[commandCursor]?.tick === tick) inputs.push(replay.commands[commandCursor++]!.command);
  const result = await advanceRoomTick({ player, monster, glass, doors, bell: handBellState }, ticks, backend, inputs, ears, { floors, room, monster: definition,
    ...(handBell ? { map, config: solver.config, sourceCells: ambient.cells } : {}) });
  player = result.player; monster = result.monster; glass = result.glass; doors = result.doors;
  handBellState = result.bell;
  const block = result.samples;
  if (result.caught) catches++;
  const hunting = monster?.snapshot().state.mode === 'hunt'; if (hunting && !wasHunting) huntEntries++; wasHunting = hunting;
  rattle.update(block.pressure, block.sensorCount, 2); samples += block.pressure.length;
  for (const value of block.pressure) sensorPeak = Math.max(sensorPeak, Math.abs(value));
}
solver.assertFinite();
const snapshot = solver.snapshot();
const finalHash = await hashJson({
  content, replay: { seed: replay.seed, commandCursor, tick: replay.durationTicks },
  acoustic: { ...snapshot, materials: [...snapshot.materials], state: Object.fromEntries(Object.entries(snapshot.state).map(([name, data]) => [name, [...data]])) },
  ...(monster ? { monster: monster.snapshot() } : {}), ...(handBellState ? { handBell: handBellState } : {}), player: player.snapshot(), mechanisms: { rattleEnergy: rattle.energy, ...(glass ? { glass: glass.snapshot() } : {}), ...(doors ? { doors: doors.snapshot() } : {}) },
});
console.log(JSON.stringify({ level: roomData.id, levelHash: replay.levelHash, replayHash: await hashJson(replay), seed: replay.seed,
  chapter: chapter?.level.chapter, completed: player.snapshot().completed, ticks: replay.durationTicks, steps: solver.stepIndex, samples, sensorPeak, finalHash,
  monsterPresent: !!monster, handBell: handBellState, glass: glass?.snapshot(), doors: doors?.snapshot(), sensorCount: sensors.length, huntEntries, catches, commandsConsumed: commandCursor, commandCount: replay.commands.length,
  hashIncludes: [...(monster ? ['complete monster body/listener/voices/navigation/receipt/RNG'] : []), ...(glass ? ['complete glass exposure/geometry state'] : []), ...(doors ? ['complete door exposure/geometry state'] : []), ...(handBellState ? ['hand-bell ownership/placement'] : []), 'authored content/floors', 'all five three-class fields', 'materials', 'solver step/config', 'all player/item state', 'rattle energy', 'seed', 'replay cursor'] }));
