import { integerAt, numberAt, objectAt } from '../core/validation';

export interface Pose { x: number; y: number; heading: number }
export interface EarFrame { firstStep: number; pose: Pose; left: Float32Array; right: Float32Array }
export interface RouteRequest { id: number; from: { x: number; y: number }; to: { x: number; y: number } }
export interface RouteReply { id: number; next: { x: number; y: number } | null; reached: boolean }

/** Only data crosses the AI boundary. Reject accessors/symbols before reading
 * values; all accepted objects and sample storage are copied. */
export function dataObject(value: unknown, path: string, keys: readonly string[]) {
  if (value && typeof value === 'object') {
    if (Object.getOwnPropertySymbols(value).length) throw new Error(`${path}: symbol fields are forbidden.`);
    for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(value))) if (!('value' in descriptor)) throw new Error(`${path}: accessors are forbidden.`);
    if (Object.getOwnPropertyNames(value).some((key) => !keys.includes(key))) throw new Error(`${path}: unknown property.`);
  }
  return objectAt(value, path, keys);
}
export function parsePose(value: unknown): Pose {
  const p = dataObject(value, 'ownPose', ['x', 'y', 'heading']);
  return { x: numberAt(p.x, 'ownPose.x'), y: numberAt(p.y, 'ownPose.y'), heading: numberAt(p.heading, 'ownPose.heading', -Math.PI, Math.PI) };
}
export function parseEarFrame(value: unknown): EarFrame {
  const frame = dataObject(value, 'ears', ['firstStep', 'pose', 'left', 'right']);
  const samples = (value: unknown) => {
    if (!(value instanceof Float32Array) || Object.getPrototypeOf(value) !== Float32Array.prototype) throw new Error('Expected plain Float32 ear samples.');
    // Reject instance overrides before reading buffer/length or calling methods.
    // This is a trusted-code data boundary, not a sandbox against JavaScript proxies.
    if (Object.getOwnPropertySymbols(value).length || Object.entries(Object.getOwnPropertyDescriptors(value)).some(([key, descriptor]) => !/^(?:[0-9]|1[0-3])$/.test(key) || !('value' in descriptor))) throw new Error('Ear sample overrides are forbidden.');
    if (!(value.buffer instanceof ArrayBuffer)
      || value.length !== 14 || value.some((v) => !Number.isFinite(v))) throw new Error('Expected fourteen finite owned ear samples.');
    return value.slice();
  };
  const firstStep = integerAt(frame.firstStep, 'ears.firstStep', 1, Number.MAX_SAFE_INTEGER - 14);
  if ((firstStep - 1) % 14) throw new Error('Ear samples must begin at a tick boundary.');
  return { firstStep, pose: parsePose(frame.pose), left: samples(frame.left), right: samples(frame.right) };
}
export function parseRouteReply(value: unknown): RouteReply {
  const r = dataObject(value, 'route', ['id', 'next', 'reached']);
  if (typeof r.reached !== 'boolean') throw new Error('Invalid route completion.');
  const point = r.next === null ? null : dataObject(r.next, 'route.next', ['x', 'y']);
  return { id: integerAt(r.id, 'route.id', 1), reached: r.reached, next: point ? { x: numberAt(point.x, 'route.x'), y: numberAt(point.y, 'route.y') } : null };
}
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
