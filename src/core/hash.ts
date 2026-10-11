import { arrayAt, SchemaError } from './validation';

/**
 * Canonical JSON for content fingerprints and deterministic state comparisons.
 * Object keys are sorted; array order is significant. Unsupported state must be
 * serialized explicitly so undefined, typed arrays and non-finite values cannot disappear.
 */
export function canonicalJson(value: unknown): string {
  const ancestors = new Set<object>();
  const encode = (item: unknown, path: string): string => {
    if (item === null) return 'null';
    if (typeof item === 'string' || typeof item === 'boolean') return JSON.stringify(item);
    if (typeof item === 'number' && Number.isFinite(item)) return JSON.stringify(item);
    if (typeof item !== 'object') throw new SchemaError(path, 'expected finite JSON data');
    if (ancestors.has(item)) throw new SchemaError(path, 'cyclic state is not serializable');
    ancestors.add(item);
    try {
      if (Array.isArray(item)) {
        return `[${arrayAt(item, path).map((entry, index) => encode(entry, `${path}[${index}]`)).join(',')}]`;
      }
      const prototype: unknown = Object.getPrototypeOf(item);
      if (prototype !== Object.prototype && prototype !== null) {
        throw new SchemaError(path, 'expected a plain JSON object');
      }
      const record = item as Record<string, unknown>;
      return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${encode(record[key], `${path}.${key}`)}`).join(',')}}`;
    } finally {
      ancestors.delete(item);
    }
  };
  return encode(value, 'state');
}

export async function hashJson(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
