/** This mechanism receives its local pressure samples only, never source pitch. */
export class Rattle {
  energy = 0;
  update(samples: Float32Array, sensorCount: number, index: number) {
    if (sensorCount < 1 || index < 0 || index >= sensorCount || samples.length % sensorCount) throw new Error('Invalid rattle samples.');
    const decay = Math.exp(-1 / (840 * 0.22));
    for (let k = index; k < samples.length; k += sensorCount) {
      const p = samples[k]!; if (!Number.isFinite(p)) throw new Error('Nonfinite rattle sample.');
      this.energy = decay * this.energy + (1 - decay) * p * p;
    }
  }
  get needle() { return Math.min(1, Math.sqrt(this.energy) * 550); }
}
