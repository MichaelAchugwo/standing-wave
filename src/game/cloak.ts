import { booleanAt, integerAt, objectAt } from '../core/validation';

// One use, ten simulation seconds. Two tick fades avoid an abrupt source edge.
export const CLOAK = Object.freeze({ durationSteps: 8400, fadeSteps: 28, gain: 0.25, reach: 0.6 });
export interface CloakState { used: boolean; remaining: number; fade: number }
export function cloakSourceGain(state?: CloakState): number { return state ? 1 - (1 - CLOAK.gain) * state.fade / CLOAK.fadeSteps : 1; }
export function freshCloak(): CloakState { return { used: false, remaining: 0, fade: 0 }; }
export function restoreCloak(value: unknown): CloakState {
  const s = objectAt(value, 'cloak', ['used', 'remaining', 'fade']);
  const state = { used: booleanAt(s.used, 'cloak.used'), remaining: integerAt(s.remaining, 'cloak.remaining', 0, CLOAK.durationSteps),
    fade: integerAt(s.fade, 'cloak.fade', 0, CLOAK.fadeSteps) };
  if (!state.used && (state.remaining || state.fade)) throw new Error('Unused cloak cannot be active.');
  return state;
}
export function advanceCloak(state: CloakState): number {
  state.fade = Math.max(0, Math.min(CLOAK.fadeSteps, state.fade + (state.remaining > 0 ? 1 : -1)));
  if (state.remaining) state.remaining--;
  return cloakSourceGain(state);
}
