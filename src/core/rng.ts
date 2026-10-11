import { arrayAt, integerAt, literalAt, objectAt, SchemaError, UINT32_MAX } from './validation';

export interface RngSnapshot {
  readonly algorithm: 'xoshiro128ss-v1';
  readonly state: readonly [number, number, number, number];
  readonly draws: number;
}

function rotateLeft(value: number, count: number): number {
  return ((value << count) | (value >>> (32 - count))) >>> 0;
}

export function parseRngSnapshot(value: unknown): RngSnapshot {
  const record = objectAt(value, 'rng', ['algorithm', 'state', 'draws']);
  const values = arrayAt(record.state, 'rng.state');
  if (values.length !== 4) throw new SchemaError('rng.state', 'expected four uint32 words');
  const state: [number, number, number, number] = [
    integerAt(values[0], 'rng.state[0]', 0, UINT32_MAX),
    integerAt(values[1], 'rng.state[1]', 0, UINT32_MAX),
    integerAt(values[2], 'rng.state[2]', 0, UINT32_MAX),
    integerAt(values[3], 'rng.state[3]', 0, UINT32_MAX),
  ];
  if (state.every((word) => word === 0)) throw new SchemaError('rng.state', 'all-zero state is invalid');
  return {
    algorithm: literalAt(record.algorithm, 'rng.algorithm', 'xoshiro128ss-v1'),
    state,
    draws: integerAt(record.draws, 'rng.draws'),
  };
}

/**
 * Deterministic gameplay randomness, not a cryptographic generator.
 * xoshiro128** 1.1 by David Blackman and Sebastiano Vigna (public domain):
 * https://prng.di.unimi.it/xoshiro128starstar.c
 */
export class SeededRng {
  private state: [number, number, number, number];
  private draws = 0;

  constructor(seed: number) {
    let word = integerAt(seed, 'seed', 0, UINT32_MAX);
    const splitMix32 = (): number => {
      word = (word + 0x9e37_79b9) >>> 0;
      let mixed = word;
      mixed = Math.imul(mixed ^ (mixed >>> 16), 0x21f0_aaad);
      mixed = Math.imul(mixed ^ (mixed >>> 15), 0x735a_2d97);
      return (mixed ^ (mixed >>> 15)) >>> 0;
    };
    this.state = [splitMix32(), splitMix32(), splitMix32(), splitMix32()];
  }

  nextUint32(): number {
    if (this.draws === Number.MAX_SAFE_INTEGER) throw new RangeError('RNG draw count overflow');
    let [a, b, c, d] = this.state;
    const result = Math.imul(rotateLeft(Math.imul(b, 5), 7), 9) >>> 0;
    const shifted = b << 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= shifted;
    d = rotateLeft(d, 11);
    this.state = [a >>> 0, b >>> 0, c >>> 0, d];
    this.draws += 1;
    return result;
  }

  nextFloat(): number {
    return this.nextUint32() / 0x1_0000_0000;
  }

  /** Rejection sampling avoids modulo bias. Bounds are integers and the upper bound is exclusive. */
  int(minInclusive: number, maxExclusive: number): number {
    const min = integerAt(minInclusive, 'minInclusive', Number.MIN_SAFE_INTEGER);
    const max = integerAt(maxExclusive, 'maxExclusive', Number.MIN_SAFE_INTEGER);
    const range = max - min;
    if (range < 1 || range > 0x1_0000_0000) throw new RangeError('RNG range must contain 1 to 2^32 integers');
    const limit = Math.floor(0x1_0000_0000 / range) * range;
    let sample: number;
    do { sample = this.nextUint32(); } while (sample >= limit);
    return min + (sample % range);
  }

  snapshot(): RngSnapshot {
    return { algorithm: 'xoshiro128ss-v1', state: [...this.state], draws: this.draws };
  }

  restore(value: unknown): void {
    const snapshot = parseRngSnapshot(value);
    this.state = [...snapshot.state];
    this.draws = snapshot.draws;
  }
}
