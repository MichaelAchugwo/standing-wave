import { parseCommand, type GameCommand } from './commands';
import { arrayAt, CONTENT_ID, integerAt, literalAt, objectAt, SchemaError, stringAt, UINT32_MAX } from './validation';

export interface ReplayEntry {
  /** Apply before acoustic substep zero of this world tick. */
  readonly tick: number;
  /** Zero-based, contiguous ordering within this tick. */
  readonly sequence: number;
  readonly command: GameCommand;
}

export interface Replay {
  readonly version: 1;
  readonly levelId: string;
  /** SHA-256 of the canonical authored level payload; changing content invalidates a replay. */
  readonly levelHash: string;
  readonly seed: number;
  readonly durationTicks: number;
  readonly commands: readonly ReplayEntry[];
}

export function parseReplay(value: unknown): Replay {
  const record = objectAt(value, 'replay', ['version', 'levelId', 'levelHash', 'seed', 'durationTicks', 'commands']);
  const durationTicks = integerAt(record.durationTicks, 'replay.durationTicks', 1);
  const entries = arrayAt(record.commands, 'replay.commands');
  let previousTick = -1;
  let previousSequence = -1;
  const commands = entries.map((entry, index): ReplayEntry => {
    const path = `replay.commands[${index}]`;
    const item = objectAt(entry, path, ['tick', 'sequence', 'command']);
    const tick = integerAt(item.tick, `${path}.tick`, 0, durationTicks - 1);
    const sequence = integerAt(item.sequence, `${path}.sequence`);
    if (tick < previousTick) throw new SchemaError(`${path}.tick`, 'ticks must be nondecreasing');
    const expectedSequence = tick === previousTick ? previousSequence + 1 : 0;
    if (sequence !== expectedSequence) {
      throw new SchemaError(`${path}.sequence`, `expected ${expectedSequence}`);
    }
    previousTick = tick;
    previousSequence = sequence;
    return { tick, sequence, command: parseCommand(item.command, `${path}.command`) };
  });
  return {
    version: literalAt(record.version, 'replay.version', 1),
    levelId: stringAt(record.levelId, 'replay.levelId', CONTENT_ID),
    levelHash: stringAt(record.levelHash, 'replay.levelHash', /^[0-9a-f]{64}$/),
    seed: integerAt(record.seed, 'replay.seed', 0, UINT32_MAX),
    durationTicks,
    commands,
  };
}

export function assertReplayMatchesLevel(replay: Replay, levelId: string, levelHash: string): void {
  if (replay.levelId !== levelId || replay.levelHash !== levelHash) {
    throw new Error('Replay was recorded for different level content');
  }
}
