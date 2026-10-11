import { booleanAt, numberAt, objectAt, SchemaError } from './validation';

export const INPUT_GROUPS = ['move', 'sneak', 'run', 'clap', 'hum', 'throw', 'interact'] as const;
export type InputGroup = (typeof INPUT_GROUPS)[number];

export interface WorldAim {
  readonly x: number;
  readonly y: number;
}

/** Only release may launch an item. Cancellation clears a hold without a gameplay effect. */
export type ThrowCommand =
  | { readonly kind: 'throw'; readonly phase: 'hold'; readonly aim: WorldAim }
  | { readonly kind: 'throw'; readonly phase: 'release'; readonly aim: WorldAim }
  | { readonly kind: 'throw'; readonly phase: 'cancel' };

/** Input-device independent commands. Aim is a point in world metres, never screen pixels. */
export type GameCommand =
  | { readonly kind: 'move'; readonly x: number; readonly y: number }
  | { readonly kind: 'sneak'; readonly held: boolean }
  | { readonly kind: 'run'; readonly held: boolean }
  | { readonly kind: 'clap' }
  | { readonly kind: 'hum'; readonly held: boolean; readonly pitch: number }
  | ThrowCommand
  | { readonly kind: 'interact' };

export function normalizeMovement(x: number, y: number): Extract<GameCommand, { kind: 'move' }> {
  const finiteX = numberAt(x, 'move.x', -1, 1);
  const finiteY = numberAt(y, 'move.y', -1, 1);
  const length = Math.hypot(finiteX, finiteY);
  const scale = Math.max(1, length);
  return { kind: 'move', x: finiteX / scale, y: finiteY / scale };
}

export function parseCommand(value: unknown, path = 'command'): GameCommand {
  if (value === null || typeof value !== 'object' || !('kind' in value)) {
    throw new SchemaError(path, 'expected a command with a kind');
  }
  switch (value.kind) {
    case 'move': {
      const record = objectAt(value, path, ['kind', 'x', 'y']);
      const x = numberAt(record.x, `${path}.x`, -1, 1);
      const y = numberAt(record.y, `${path}.y`, -1, 1);
      // The tiny tolerance accepts a normalized diagonal after IEEE-754 rounding.
      if (Math.hypot(x, y) > 1 + 2 * Number.EPSILON) {
        throw new SchemaError(path, 'movement vector must have length at most one');
      }
      return { kind: 'move', x, y };
    }
    case 'sneak':
    case 'run': {
      const record = objectAt(value, path, ['kind', 'held']);
      return { kind: value.kind, held: booleanAt(record.held, `${path}.held`) };
    }
    case 'clap':
    case 'interact':
      objectAt(value, path, ['kind']);
      return { kind: value.kind };
    case 'hum': {
      const record = objectAt(value, path, ['kind', 'held', 'pitch']);
      return {
        kind: 'hum',
        held: booleanAt(record.held, `${path}.held`),
        pitch: numberAt(record.pitch, `${path}.pitch`, 0, 1),
      };
    }
    case 'throw': {
      if (!('phase' in value)) throw new SchemaError(`${path}.phase`, 'missing field');
      if (value.phase === 'cancel') {
        objectAt(value, path, ['kind', 'phase']);
        return { kind: 'throw', phase: 'cancel' };
      }
      if (value.phase !== 'hold' && value.phase !== 'release') {
        throw new SchemaError(`${path}.phase`, 'expected hold, release or cancel');
      }
      const record = objectAt(value, path, ['kind', 'phase', 'aim']);
      const aim = objectAt(record.aim, `${path}.aim`, ['x', 'y']);
      return {
        kind: 'throw',
        phase: value.phase,
        aim: { x: numberAt(aim.x, `${path}.aim.x`), y: numberAt(aim.y, `${path}.aim.y`) },
      };
    }
    default:
      throw new SchemaError(`${path}.kind`, 'unknown input group');
  }
}
