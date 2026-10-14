import { HEARING, type HearingObservation } from '../monster/perception';
import type { MonsterMode } from '../monster/behavior';
import { dataObject } from '../monster/contracts';
import { integerAt } from '../core/validation';

/** World-only fairness veto, never fed back to perception/behavior/navigation.
 * Attribution is sampled at the actual ears, not inferred from source events,
 * proximity, player input or bot identity. AI still reacts to total sound. */
export class CapturePermission {
  private lastAudiblePlayer = -Infinity;
  private expected = 14;
  observe(observation: HearingObservation, playerLeft: Float32Array, playerRight: Float32Array) {
    if (observation.step !== this.expected || playerLeft.length !== 14 || playerRight.length !== 14 || playerLeft.some((v) => !Number.isFinite(v)) || playerRight.some((v) => !Number.isFinite(v))
      || !Number.isFinite(observation.noiseRms) || observation.noiseRms < 0 || !Number.isFinite(observation.signalRms) || observation.signalRms < 0) throw new Error('Invalid physical hearing receipt.');
    let power = 0; for (let i = 0; i < 14; i++) power += (playerLeft[i]! ** 2 + playerRight[i]! ** 2) / 28;
    const threshold = Math.max(HEARING.absoluteRms, observation.noiseRms * Math.sqrt(HEARING.contrastPower));
    if (observation.heard && observation.signalRms > threshold && Math.sqrt(power) > threshold) this.lastAudiblePlayer = observation.step;
    this.expected += 14;
  }
  permits(step: number, mode: MonsterMode, attack: boolean, contact: boolean) {
    if (step !== this.expected - 14) throw new Error('Capture must use the current completed acoustic tick.');
    return mode === 'hunt' && attack && contact && step - this.lastAudiblePlayer <= 8 * 840;
  }
  snapshot() { return { version: 1 as const, expected: this.expected, lastAudiblePlayer: Number.isFinite(this.lastAudiblePlayer) ? this.lastAudiblePlayer : null }; }
  static restore(value: unknown): CapturePermission {
    const s = dataObject(value, 'capture', ['version', 'expected', 'lastAudiblePlayer']);
    const expected = integerAt(s.expected, 'capture.expected', 14, Number.MAX_SAFE_INTEGER - 14);
    if (s.version !== 1 || expected % 14) throw new Error('Invalid capture checkpoint.');
    const last = s.lastAudiblePlayer === null ? -Infinity : integerAt(s.lastAudiblePlayer, 'capture.lastAudiblePlayer', 14, expected - 14);
    if (Number.isFinite(last) && last % 14) throw new Error('Invalid capture receipt clock.');
    const result = new CapturePermission(); result.expected = expected; result.lastAudiblePlayer = last; return result;
  }
}
