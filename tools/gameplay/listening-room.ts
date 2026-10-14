import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation } from '../../src/game/player';
import { Rattle } from '../../src/game/rattle';
import { listeningRoom, roomData, roomSensors as ears } from '../../src/game/listening-room';
import solutionData from '../../src/content/listening-room-solution.json';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';

const replay = parseReplay(solutionData);
assertReplayMatchesLevel(replay, roomData.id, await hashJson(roomData));
const { width, height, halo, materials, floors, map } = listeningRoom();
const solver = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
const player = new PlayerSimulation(map, roomData.spawn, floors, { carriedStone: true, exit: roomData.exit });
const ticks = new AcousticTicks(new CpuAcousticBackend(solver, ears(player.snapshot())), 3), rattle = new Rattle();
let commandCursor = 0, samples = 0, sensorPeak = 0;
for (let tick = 0; tick < replay.durationTicks; tick++) {
  const inputs = [];
  while (replay.commands[commandCursor]?.tick === tick) inputs.push(replay.commands[commandCursor++]!.command);
  const block = await player.advance(ticks, inputs, ears);
  rattle.update(block.pressure, block.sensorCount, 2); samples += block.pressure.length;
  for (const value of block.pressure) sensorPeak = Math.max(sensorPeak, Math.abs(value));
}
solver.assertFinite();
const snapshot = solver.snapshot();
const finalHash = await hashJson({
  content: roomData, replay: { seed: replay.seed, commandCursor, tick: replay.durationTicks },
  acoustic: { ...snapshot, materials: [...snapshot.materials], state: Object.fromEntries(Object.entries(snapshot.state).map(([name, data]) => [name, [...data]])) },
  player: player.snapshot(), mechanisms: { rattleEnergy: rattle.energy },
});
console.log(JSON.stringify({ level: roomData.id, levelHash: replay.levelHash, replayHash: await hashJson(replay), seed: replay.seed,
  completed: player.snapshot().completed, ticks: replay.durationTicks, steps: solver.stepIndex, samples, sensorPeak, finalHash,
  monsterPresent: false, huntEntries: 0, commandsConsumed: commandCursor, commandCount: replay.commands.length,
  hashIncludes: ['authored content/floors', 'all five three-class fields', 'materials', 'solver step/config', 'all player/item state', 'rattle energy', 'seed', 'replay cursor'] }));
