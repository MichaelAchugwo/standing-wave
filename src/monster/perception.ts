import { ACOUSTICS } from '../acoustics/config';
import { parseEarFrame, wrapAngle, type Pose } from './contracts';
import { dataObject, parsePose } from './contracts';
import { arrayAt, booleanAt, integerAt, numberAt } from '../core/validation';

export const HEARING = Object.freeze({ earSpacing: 0.75, window: 168, minWindow: 84, absoluteRms: 0.00002, contrastPower: 10, noiseSeconds: 0.75, memorySteps: 1680 });
const maxDelay = HEARING.earSpacing / ACOUSTICS.soundSpeed * ACOUSTICS.sampleRate;
interface BearingCue { heading: number; lateral: number; confidence: number; step: number; x: number; y: number }
export interface HearingObservation {
  step: number; heard: boolean; onset: boolean; signalRms: number; noiseRms: number;
  delaySamples: number | null; bearing: number | null; ambiguous: boolean;
  uncertainty: number; confidence: number; distance: number;
}

/** No sound labels, source coordinates, emitter strengths or world callbacks.
 * A stable head segment estimates delay by bounded normalized correlation.
 * Different head axes constrain the two mirror bearings using only own pose. */
export class Hearing {
  private expected = 1;
  private left: number[] = [];
  private right: number[] = [];
  private axis: Pose | undefined;
  private noisePower = HEARING.absoluteRms ** 2 / HEARING.contrastPower;
  private wasHeard = false;
  private lastHeard = -HEARING.window;
  private cues: BearingCue[] = [];

  consume(input: unknown): HearingObservation {
    const frame = parseEarFrame(input);
    if (frame.firstStep !== this.expected) throw new Error('Monster ears are discontinuous.');
    this.expected += 14;
    if (!this.axis || Math.abs(wrapAngle(frame.pose.heading - this.axis.heading)) > 0.02 || Math.hypot(frame.pose.x - this.axis.x, frame.pose.y - this.axis.y) > 0.1) {
      this.left = []; this.right = []; this.axis = { ...frame.pose };
    }
    this.left.push(...frame.left); this.right.push(...frame.right);
    if (this.left.length > HEARING.window) { this.left.splice(0, 14); this.right.splice(0, 14); }
    const step = frame.firstStep + 13;
    let energy = 0;
    for (let i = 0; i < 14; i++) energy += (frame.left[i]! ** 2 + frame.right[i]! ** 2) / 28;
    const floor = this.noisePower;
    const heard = energy > Math.max(HEARING.absoluteRms ** 2, floor * HEARING.contrastPower);
    const onset = heard && !this.wasHeard;
    this.wasHeard = heard; if (heard) this.lastHeard = step;
    const alpha = 1 - Math.exp(-14 / (ACOUSTICS.sampleRate * HEARING.noiseSeconds));
    this.noisePower = Math.max(HEARING.absoluteRms ** 2 / HEARING.contrastPower, floor + alpha * (energy - floor));
    const result: HearingObservation = { step, heard, onset, signalRms: Math.sqrt(energy), noiseRms: Math.sqrt(floor), delaySamples: null, bearing: null, ambiguous: true, uncertainty: Math.PI, confidence: 0, distance: Math.max(0.6, Math.min(10, 0.006 / Math.max(HEARING.absoluteRms, Math.sqrt(energy)))) };
    this.cues = this.cues.filter((cue) => step - cue.step <= HEARING.memorySteps && Math.hypot(cue.x - frame.pose.x, cue.y - frame.pose.y) <= 0.4);
    if (this.left.length < HEARING.minWindow || step - this.lastHeard > HEARING.window) return result;
    let leftEnergy = 0, rightEnergy = 0;
    for (let i = 0; i < this.left.length; i++) { leftEnergy += this.left[i]! ** 2; rightEnergy += this.right[i]! ** 2; }
    const norm = Math.sqrt(leftEnergy * rightEnergy);
    if (norm < 1e-18) return result;
    const limit = Math.ceil(maxDelay), scores: number[] = [];
    for (let delay = -limit; delay <= limit; delay++) {
      let cross = 0;
      for (let i = Math.max(0, -delay); i < Math.min(this.left.length, this.right.length - delay); i++) cross += this.left[i]! * this.right[i + delay]!;
      scores.push(cross / norm);
    }
    let best = 0; for (let i = 1; i < scores.length; i++) if (scores[i]! > scores[best]!) best = i;
    const confidence = scores[best]!; if (confidence < 0.2) return result;
    let delay = best - limit;
    if (best > 0 && best < scores.length - 1) {
      const a = scores[best - 1]!, b = scores[best]!, c = scores[best + 1]!, denominator = a - 2 * b + c;
      if (Math.abs(denominator) > 1e-12) delay += Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / denominator));
    }
    const lateral = Math.max(-1, Math.min(1, delay / maxDelay));
    const cue: BearingCue = { heading: frame.pose.heading, lateral, confidence, step, x: frame.pose.x, y: frame.pose.y };
    const sameAxis = this.cues.findIndex((other) => Math.abs(wrapAngle(other.heading - cue.heading)) < 0.15);
    if (sameAxis >= 0) this.cues[sameAxis] = cue; else this.cues.push(cue);
    if (this.cues.length > 8) this.cues.shift();
    const distinct = this.cues.some((other) => Math.abs(Math.sin(other.heading - cue.heading)) > 0.25);
    let bearing = wrapAngle(frame.pose.heading + Math.asin(lateral)), residual = 0;
    if (distinct) {
      let minimum = Infinity;
      for (let index = 0; index < 720; index++) {
        const angle = index * Math.PI / 360 - Math.PI;
        const error = this.cues.reduce((sum, observation) => sum + observation.confidence * (Math.sin(angle - observation.heading) - observation.lateral) ** 2, 0);
        if (error < minimum) { minimum = error; bearing = angle; }
      }
      residual = Math.sqrt(minimum / this.cues.length);
    }
    return { ...result, delaySamples: delay, bearing, ambiguous: !distinct, confidence,
      uncertainty: distinct ? Math.min(Math.PI, 0.12 + residual * 3 + (1 - confidence) * 0.8) : Math.PI / 2 };
  }

  snapshot() { return { version: 1 as const, expected: this.expected, left: [...this.left], right: [...this.right], axis: this.axis ? { ...this.axis } : null, noisePower: this.noisePower, wasHeard: this.wasHeard, lastHeard: this.lastHeard, cues: this.cues.map((cue) => ({ ...cue })) }; }

  static restore(value: unknown): Hearing {
    const s = dataObject(value, 'hearing', ['version', 'expected', 'left', 'right', 'axis', 'noisePower', 'wasHeard', 'lastHeard', 'cues']);
    if (s.version !== 1) throw new Error('Unknown hearing checkpoint version.');
    const result = new Hearing(), expected = integerAt(s.expected, 'hearing.expected', 1, Number.MAX_SAFE_INTEGER - 14);
    if ((expected - 1) % 14) throw new Error('Hearing checkpoint is not at a tick boundary.');
    // Preserve the measured sample bits, including negative zero. General JSON
    // scalar validation canonicalizes -0, which would alter a physical history.
    const samples = (value: unknown) => arrayAt(value, 'hearing.samples').map((v) => { numberAt(v, 'hearing.sample'); return v as number; });
    const left = samples(s.left), right = samples(s.right);
    const axis = s.axis === null ? undefined : parsePose(s.axis);
    if (left.length !== right.length || left.length % 14 || left.length > HEARING.window || left.length > expected - 1 || (left.length > 0 && !axis)) throw new Error('Invalid hearing checkpoint window.');
    const lastHeard = integerAt(s.lastHeard, 'hearing.lastHeard', -HEARING.window, expected - 1);
    if (lastHeard !== -HEARING.window && (lastHeard < 14 || lastHeard % 14)) throw new Error('Invalid hearing detection clock.');
    const cues = arrayAt(s.cues, 'hearing.cues').map((value): BearingCue => {
      const cue = dataObject(value, 'hearing.cue', ['heading', 'lateral', 'confidence', 'step', 'x', 'y']);
      const step = integerAt(cue.step, 'cue.step', 14, expected - 1);
      if (step % 14) throw new Error('Invalid hearing cue clock.');
      return { ...parsePose({ x: cue.x, y: cue.y, heading: cue.heading }), step,
        lateral: numberAt(cue.lateral, 'cue.lateral', -1, 1), confidence: numberAt(cue.confidence, 'cue.confidence', 0.2, 1 + 1e-12) };
    });
    if (cues.length > 8) throw new Error('Too many checkpoint hearing cues.');
    result.expected = expected; result.left = left; result.right = right; result.axis = axis; result.cues = cues;
    result.noisePower = numberAt(s.noisePower, 'hearing.noisePower', HEARING.absoluteRms ** 2 / HEARING.contrastPower);
    result.wasHeard = booleanAt(s.wasHeard, 'hearing.wasHeard'); result.lastHeard = lastHeard;
    return result;
  }
}
