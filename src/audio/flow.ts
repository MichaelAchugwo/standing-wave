/** Producer credit based on the consumer's last acknowledged read position.
 * Counts messages in transit too; stale acknowledgments can only delay work. */
export class AudioFlow {
  private sentUntil: number;
  private consumedUntil: number;
  constructor(firstStep: number, readonly capacity: number) {
    this.sentUntil = firstStep; this.consumedUntil = firstStep;
  }
  acknowledge(expected: number, queued: number) {
    if (!Number.isSafeInteger(expected) || !Number.isSafeInteger(queued) || queued < 0 || queued > this.capacity
      || expected > this.sentUntil || expected - queued < this.consumedUntil) throw new Error('Invalid audio consumption acknowledgment.');
    this.consumedUntil = expected - queued;
  }
  get pending() { return this.sentUntil - this.consumedUntil; }
  get available() { return this.pending + 14 <= this.capacity; }
  submit(firstStep: number) {
    if (!this.available || firstStep !== this.sentUntil) throw new Error('Audio producer exceeded credit or sample order.');
    this.sentUntil += 14;
  }
}
