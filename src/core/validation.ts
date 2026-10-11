/** Strict JSON-boundary checks shared by versioned content and replay formats. */
export class SchemaError extends Error {
  constructor(readonly path: string, problem: string) {
    super(`${path}: ${problem}`);
    this.name = 'SchemaError';
  }
}

export function objectAt(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new SchemaError(path, 'expected an object');
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new SchemaError(path, 'expected a plain JSON object');
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!keys.includes(key)) throw new SchemaError(`${path}.${key}`, 'unknown field');
  }
  for (const key of keys) {
    if (!Object.hasOwn(record, key)) throw new SchemaError(`${path}.${key}`, 'missing field');
  }
  return record;
}

export function numberAt(value: unknown, path: string, min = -Infinity, max = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new SchemaError(path, `expected a finite number in [${min}, ${max}]`);
  }
  return Object.is(value, -0) ? 0 : value;
}

export function integerAt(value: unknown, path: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const number = numberAt(value, path, min, max);
  if (!Number.isSafeInteger(number)) throw new SchemaError(path, 'expected a safe integer');
  return number;
}

export function booleanAt(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') throw new SchemaError(path, 'expected a boolean');
  return value;
}

export function stringAt(value: unknown, path: string, pattern: RegExp): string {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new SchemaError(path, 'invalid string');
  }
  return value;
}

export function arrayAt(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new SchemaError(path, 'expected an array');
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.hasOwn(value, index)) throw new SchemaError(`${path}[${index}]`, 'missing array entry');
  }
  return value as unknown[];
}

export function literalAt<T extends string | number>(value: unknown, path: string, expected: T): T {
  if (value !== expected) throw new SchemaError(path, `expected ${String(expected)}`);
  return expected;
}

export const CONTENT_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const UINT32_MAX = 0xffff_ffff;
