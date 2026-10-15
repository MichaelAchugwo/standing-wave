import type { SensorBlock } from '../acoustics/sensors';
import { strings } from '../ui/strings';

type Side = 'left' | 'right' | 'both';
type Kind = 'player' | 'creature' | 'world' | 'mixed';
export interface SoundCaption { kind: Kind; side: Side; tone?: 'cry' }
// Presentation thresholds only. They never change pressure, audio or hearing.
// A creature sound whose received pitch stays high (only its hunting cry is
// above 26 Hz; steps are 9 Hz, other calls 8-20 Hz) is named as a cry.
export const CAPTIONS = Object.freeze({ minimumRms: 0.0001, minimumShare: 0.25, smoothingSteps: 42, holdSteps: 588, refreshSteps: 210, pitchWindow: 168, cryHz: 26 });
const kinds: Kind[] = ['player', 'creature', 'world'];
const priority: Kind[] = ['creature', 'world', 'player', 'mixed'];

/** Only the player's two ears enter this display. No actor state, source
 * locations, mechanism sensors or monster beliefs are accepted. */
export class SoundCaptions {
  private next: number | undefined;
  private total = 0;
  private energy = new Float64Array(6);
  private held: { cue: SoundCaption; until: number; refresh: number; cryUntil?: number }[] = [];
  private step = 0;
  private creature: number[] = [];
  reset() { this.next = undefined; this.total = 0; this.energy.fill(0); this.held = []; this.step = 0; this.creature = []; }
  /** Received pitch of the creature class at the two ears, from sign changes
   * with a small hysteresis band so faint ripples do not count. */
  private creaturePitch() {
    const samples = this.creature, rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / Math.max(1, samples.length)), band = 0.2 * rms;
    let sign = 0, crossings = 0;
    for (const value of samples) { const next = value > band ? 1 : value < -band ? -1 : 0; if (next && sign && next !== sign) crossings++; if (next) sign = next; }
    return samples.length < CAPTIONS.pitchWindow ? 0 : crossings * 840 / (2 * samples.length);
  }
  advance(block: SensorBlock): void {
    const classes = block.attribution;
    if (!Number.isSafeInteger(block.firstStep) || block.firstStep < 1 || (block.firstStep - 1) % 14 !== 0
      || !Number.isSafeInteger(block.firstStep + 14) || (this.next !== undefined && block.firstStep !== this.next)
      || block.count !== 14 || !Number.isInteger(block.sensorCount) || block.sensorCount < 2 || block.sensorCount > 16
      || !(block.pressure instanceof Float32Array) || block.pressure.length !== 14 * block.sensorCount
      || classes?.components !== 3 || !(classes.pressure instanceof Float32Array) || classes.pressure.length !== block.pressure.length * 3) throw Error('Invalid caption ear block.');
    // Validate before mutating. Other sensors are deliberately not inspected.
    for (let k = 0; k < 14; k++) for (let ear = 0; ear < 2; ear++) {
      const i = k * block.sensorCount + ear;
      if (!Number.isFinite(block.pressure[i]) || [0, 1, 2].some((c) => !Number.isFinite(classes.pressure[i * 3 + c]))) throw Error('Nonfinite caption ear sample.');
    }
    const decay = Math.exp(-1 / CAPTIONS.smoothingSteps);
    for (let k = 0; k < 14; k++) {
      const i = k * block.sensorCount;
      this.total = decay * this.total + (1 - decay) * (block.pressure[i]! ** 2 + block.pressure[i + 1]! ** 2) / 2;
      for (let ear = 0; ear < 2; ear++) for (let c = 0; c < 3; c++) {
        const j = c * 2 + ear;
        this.energy[j] = decay * this.energy[j]! + (1 - decay) * classes.pressure[(i + ear) * 3 + c]! ** 2;
      }
      this.creature.push((classes.pressure[i * 3 + 1]! + classes.pressure[(i + 1) * 3 + 1]!) / 2);
    }
    if (this.creature.length > CAPTIONS.pitchWindow) this.creature.splice(0, this.creature.length - CAPTIONS.pitchWindow);
    this.step = block.firstStep + 13; this.next = this.step + 1;
    this.held = this.held.filter((entry) => entry.until >= this.step);
    // A cry is named for its own hold time, then later steps read as sounds again.
    for (const entry of this.held) if (entry.cryUntil !== undefined && entry.cryUntil < this.step) { delete entry.cue.tone; delete entry.cryUntil; }
    const minimum = CAPTIONS.minimumRms ** 2;
    if (this.total < minimum) return;
    let named = false;
    for (const [c, kind] of kinds.entries()) {
      const left = this.energy[c * 2]!, right = this.energy[c * 2 + 1]!, energy = (left + right) / 2;
      // Do not name a tiny class buried in the mix or a cancelled field.
      if (energy < minimum || energy < CAPTIONS.minimumShare * this.total) continue;
      named = true;
      const side: Side = left > 4 * right ? 'left' : right > 4 * left ? 'right' : 'both';
      const existing = this.held.find((entry) => entry.cue.kind === kind), cry = kind === 'creature' && this.creaturePitch() >= CAPTIONS.cryHz;
      if (existing) {
        existing.until = this.step + CAPTIONS.holdSteps;
        if (this.step >= existing.refresh) { existing.cue.side = side; existing.refresh = this.step + CAPTIONS.refreshSteps; }
        if (cry) { existing.cue.tone = 'cry'; existing.cryUntil = this.step + CAPTIONS.holdSteps; }
      } else this.held.push({ cue: { kind, side, ...(cry ? { tone: 'cry' as const } : {}) }, until: this.step + CAPTIONS.holdSteps, refresh: this.step + CAPTIONS.refreshSteps, ...(cry ? { cryUntil: this.step + CAPTIONS.holdSteps } : {}) });
    }
    // Constructive mixing can cross the total threshold without any one class
    // being strong enough to name. Still describe the received sound honestly.
    if (!named) {
      this.held = this.held.filter((entry) => entry.cue.kind === 'mixed');
      const existing = this.held.find((entry) => entry.cue.kind === 'mixed');
      if (existing) existing.until = this.step + CAPTIONS.holdSteps;
      else this.held.push({ cue: { kind: 'mixed', side: 'both' }, until: this.step + CAPTIONS.holdSteps, refresh: this.step });
    } else this.held = this.held.filter((entry) => entry.cue.kind !== 'mixed');
  }
  snapshot() { return { step: this.step, cues: this.held.map((entry) => ({ ...entry.cue })).sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind)) }; }
}

export function captionText(cues: readonly SoundCaption[]): string {
  const labels = { player: strings.captionPlayer, creature: strings.captionCreature, world: strings.captionWorld, mixed: strings.captionMixed };
  return cues.map((cue) => (cue.tone === 'cry' ? strings.captionCreatureCry : labels[cue.kind]) + (cue.side === 'left' ? ` · ${strings.captionLeft}` : cue.side === 'right' ? ` · ${strings.captionRight}` : '')).join('\n');
}
