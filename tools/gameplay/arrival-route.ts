import { writeFile } from 'node:fs/promises';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { PlayerSimulation, type PlayerCommand, type PlayerState } from '../../src/game/player';
import { advanceRoomTick } from '../../src/world/room-tick';
import { parseChapter } from '../../src/game/campaign';
import { parseReplay, type ReplayEntry } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { openingChapter } from './opening-layout';

/** Records Arrival's ordinary solution the way a player who knows the room
 * plays it: clap, then hold one direction at a time until a wall stops the
 * body, clap again in the exit's half of the far room, and use the exit. Each
 * leg starts on the tick after the previous one ends. The log is written to an
 * unused path; listening-room.ts replays it independently. */
export const ARRIVAL_LEGS: readonly { name: string; command?: PlayerCommand; look?: number; until?: 'blocked' | 'exit' }[] = [
  { name: 'first clap', command: { kind: 'clap' }, look: 30 },
  { name: 'up to the north wall', command: { kind: 'move', x: 0, y: -1 }, until: 'blocked' },
  { name: 'east through the doorway to the partition', command: { kind: 'move', x: 1, y: 0 }, until: 'blocked' },
  { name: 'down the far room', command: { kind: 'move', x: 0, y: 1 }, until: 'blocked' },
  { name: 'east under the partition', command: { kind: 'move', x: 1, y: 0 }, until: 'blocked' },
  { name: 'clap in the exit half', command: { kind: 'clap' }, look: 12 },
  { name: 'up the east wall to the exit', command: { kind: 'move', x: 0, y: -1 }, until: 'exit' },
];

export async function recordArrival() {
  const content = openingChapter(1), c = parseChapter(content);
  const { width, height, halo, materials, floors, map, ambient, roomData } = c;
  const solver = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
  const room = { carriedStone: c.carriedStone, exit: roomData.exit };
  let player = new PlayerSimulation(map, roomData.spawn, floors, room);
  const backend = new CpuAcousticBackend(solver, c.sensors(player.snapshot()));
  const ticks = new AcousticTicks(new AmbientBackend(backend, ambient), 3);
  const commands: ReplayEntry[] = [], legs: { name: string; tick: number }[] = [];
  const step = async (tick: number, inputs: PlayerCommand[]) => {
    inputs.forEach((command, sequence) => commands.push({ tick, sequence, command }));
    const before = player.snapshot();
    player = (await advanceRoomTick({ player, monster: undefined, glass: undefined }, ticks, backend, inputs, c.sensors, { floors, room })).player;
    return { before, after: player.snapshot() };
  };
  const done = (leg: (typeof ARRIVAL_LEGS)[number], before: PlayerState, after: PlayerState) => leg.until === 'blocked'
    ? before.x === after.x && before.y === after.y
    : Math.hypot(after.x - roomData.exit.x, after.y - roomData.exit.y) <= roomData.exit.radius - 0.05;
  let tick = 0;
  for (const leg of ARRIVAL_LEGS) {
    legs.push({ name: leg.name, tick });
    let first = true;
    for (let held = 0; ; held++) {
      if (held > 600) throw Error(`Arrival leg "${leg.name}" did not finish.`);
      const { before, after } = await step(tick++, first && leg.command ? [leg.command] : []);
      first = false;
      if (leg.look !== undefined ? held + 1 >= leg.look : done(leg, before, after)) break;
    }
  }
  await step(tick++, [{ kind: 'move', x: 0, y: 0 }, { kind: 'interact' }]);
  if (!player.snapshot().completed) throw Error('The recorded Arrival route did not reach the exit.');
  const replay = parseReplay({ version: 1, levelId: roomData.id, levelHash: await hashJson(content), seed: 1, durationTicks: tick, commands });
  return { replay, legs, seconds: tick / 60 };
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('tools/gameplay/arrival-route.ts')) {
  const out = process.argv.slice(2).find((arg) => arg.startsWith('--out='))?.slice(6);
  if (!out || process.argv.length !== 3) throw Error('Usage: arrival-route.ts --out=unused-solution.json');
  const { replay, legs, seconds } = await recordArrival();
  await writeFile(out, JSON.stringify(replay, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ out, levelHash: replay.levelHash, durationTicks: replay.durationTicks, seconds, legs }));
}
