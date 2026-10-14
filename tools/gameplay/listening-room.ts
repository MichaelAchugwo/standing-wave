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
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { loadChapter } from '../../src/game/campaign';
import { readFile } from 'node:fs/promises';

const args = process.argv.slice(2), encounter = args.includes('--encounter');
const chapterArg = args.find((arg) => /^--chapter=\d+$/.test(arg));
if (args.length > 1 || args.some((arg) => arg !== '--encounter' && arg !== chapterArg)) throw new Error('Unknown room replay option.');
const chapter = chapterArg ? loadChapter(Number(chapterArg.slice(10))) : undefined;
const roomData = chapter?.roomData ?? (encounter ? { ...quietData, ...encounterData } : quietData);
const content = chapter?.content ?? roomData, ears = chapter?.sensors ?? quietEars;
const solution = chapter ? JSON.parse(await readFile(`src/content/chapters/chapter-${chapter.level.chapter}-solution.json`, 'utf8')) as unknown : encounter ? encounterSolution : quietSolution;
const replay = parseReplay(solution);
assertReplayMatchesLevel(replay, roomData.id, await hashJson(content));
const { width, height, halo, materials, floors, map, ambient } = chapter ?? (encounter ? encounterRoom() : listeningRoom());
const solver = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
const player = new PlayerSimulation(map, roomData.spawn, floors, { carriedStone: chapter?.carriedStone ?? true, exit: roomData.exit });
const definition = chapter?.monster ?? (encounter ? encounterData.monster : undefined);
const monster = definition ? new MonsterBody(map, definition) : undefined;
const ticks = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(solver, [...ears(player.snapshot()), ...(monster?.ears() ?? [])]), ambient), monster ? 5 : 3), rattle = new Rattle();
let commandCursor = 0, samples = 0, sensorPeak = 0, huntEntries = 0, catches = 0, wasHunting = false;
for (let tick = 0; tick < replay.durationTicks; tick++) {
  const inputs = [];
  while (replay.commands[commandCursor]?.tick === tick) inputs.push(replay.commands[commandCursor++]!.command);
  const result = monster ? await advanceEncounter(player, monster, ticks, inputs, ears) : undefined;
  const block = result?.samples ?? await player.advance(ticks, inputs, ears);
  if (result?.caught) catches++;
  const hunting = monster?.snapshot().state.mode === 'hunt'; if (hunting && !wasHunting) huntEntries++; wasHunting = hunting;
  rattle.update(block.pressure, block.sensorCount, 2); samples += block.pressure.length;
  for (const value of block.pressure) sensorPeak = Math.max(sensorPeak, Math.abs(value));
}
solver.assertFinite();
const snapshot = solver.snapshot();
const finalHash = await hashJson({
  content, replay: { seed: replay.seed, commandCursor, tick: replay.durationTicks },
  acoustic: { ...snapshot, materials: [...snapshot.materials], state: Object.fromEntries(Object.entries(snapshot.state).map(([name, data]) => [name, [...data]])) },
  ...(monster ? { monster: monster.snapshot() } : {}), player: player.snapshot(), mechanisms: { rattleEnergy: rattle.energy },
});
console.log(JSON.stringify({ level: roomData.id, levelHash: replay.levelHash, replayHash: await hashJson(replay), seed: replay.seed,
  chapter: chapter?.level.chapter, completed: player.snapshot().completed, ticks: replay.durationTicks, steps: solver.stepIndex, samples, sensorPeak, finalHash,
  monsterPresent: !!monster, huntEntries, catches, commandsConsumed: commandCursor, commandCount: replay.commands.length,
  hashIncludes: [...(monster ? ['complete monster body/listener/voices/navigation/receipt/RNG'] : []), 'authored content/floors', 'all five three-class fields', 'materials', 'solver step/config', 'all player/item state', 'rattle energy', 'seed', 'replay cursor'] }));
