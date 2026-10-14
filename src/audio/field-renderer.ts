/** Two field-only audible prototypes. Shared code runs in tests and AudioWorklet.
 * No source identities, positions or gameplay events enter this DSP. */
export class FieldRenderer {
  static readonly capacity = 280;
  readonly samples = new Float32Array(4096);
  read = 0; write = 0; queued = 0; fraction = 0; phase = 0; expected = 1;
  primed = false; underruns = 0; frames = 0; nonzero = 0; peak = 0; failed = false;
  fade = 0; lastLeft = 0; lastRight = 0;
  constructor(readonly rate: number, readonly mode: 'signed' | 'envelope' = 'signed') {
    if (!(rate >= 8000 && rate <= 192000)) throw new Error('Unsupported output sample rate.');
  }
  reset(firstStep: number) {
    this.read = 0; this.write = 0; this.queued = 0; this.fraction = 0; this.phase = 0; this.expected = firstStep; this.primed = false; this.failed = false;
    this.fade = 0; this.lastLeft = 0; this.lastRight = 0;
  }
  push(firstStep: number, stereo: Float32Array) {
    if (this.failed || firstStep !== this.expected || stereo.length !== 28 || stereo.some((v) => !Number.isFinite(v)) || this.queued + 14 > FieldRenderer.capacity) {
      const reason = this.failed ? 'Audio renderer already failed.' : firstStep !== this.expected ? 'Discontinuous audio block.'
        : stereo.length !== 28 || stereo.some((v) => !Number.isFinite(v)) ? 'Invalid audio block.' : 'Audio queue overflow.';
      this.failed = true; throw new Error(reason);
    }
    for (let i = 0; i < 14; i++) {
      const index = (this.write % 2048) * 2;
      this.samples[index] = stereo[i * 2]!; this.samples[index + 1] = stereo[i * 2 + 1]!; this.write++; this.queued++;
    }
    this.expected += 14;
  }
  render(left: Float32Array, right: Float32Array) {
    const values = [left, right];
    for (let i = 0; i < left.length; i++) {
      if (!this.primed && this.queued >= 42) this.primed = true;
      if (this.primed && this.queued < 2) { this.primed = false; this.underruns++; }
      if (!this.primed || this.failed) {
        this.fade = Math.max(0, this.fade - 1 / (this.rate * 0.005));
        left[i] = this.lastLeft * this.fade; right[i] = this.lastRight * this.fade; continue;
      }
      this.fade = Math.min(1, this.fade + 1 / (this.rate * 0.005));
      const a = (this.read % 2048) * 2, b = ((this.read + 1) % 2048) * 2;
      const carrier = Math.sin(this.phase);
      for (let c = 0; c < 2; c++) {
        const field = this.samples[a + c]! + this.fraction * (this.samples[b + c]! - this.samples[a + c]!);
        const mapped = this.mode === 'signed' ? field : Math.abs(field);
        const value = 0.4 * Math.tanh(18 * mapped * carrier);
        values[c]![i] = value * this.fade; if (c === 0) this.lastLeft = value; else this.lastRight = value;
        this.peak = Math.max(this.peak, Math.abs(value)); if (Math.abs(value) > 1e-7) this.nonzero++;
      }
      this.phase = (this.phase + 2 * Math.PI * (this.mode === 'signed' ? 240 : 420) / this.rate) % (2 * Math.PI);
      this.fraction += 840 / this.rate;
      while (this.fraction >= 1) { this.fraction--; this.read++; this.queued--; }
      this.frames++;
    }
  }
  stats() { return { queued: this.queued, underruns: this.underruns, frames: this.frames, nonzero: this.nonzero, peak: this.peak, failed: this.failed, expected: this.expected }; }
}
