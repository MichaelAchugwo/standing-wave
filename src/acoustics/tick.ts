import { FixedClock, ACOUSTIC_STEPS_PER_TICK } from '../core/clock';
import type { SourceIncrement } from './cpu/solver';
import { SensorInbox } from './sensors';
import type { SensorBlock, SensorPoint, SensorTimeline } from './sensors';

export interface TickBackend {
  readonly stepIndex: number;
  advance(steps: readonly (readonly SourceIncrement[])[], sensors?: SensorTimeline): Promise<SensorBlock>;
}

/** Gameplay consumes a tick only after all fourteen physical updates and their
 * sensors complete. One outstanding tick; no dropped updates or wall-clock
 * catch-up. Pause lets the outstanding tick finish at a coherent boundary. */
export class AcousticTicks {
  private readonly clock = new FixedClock();
  private readonly inbox: SensorInbox;
  private pending = false;
  private paused = false;
  private failure: unknown;
  constructor(private readonly backend: TickBackend, sensorCount: number) {
    this.clock.restore({ version: 1, acousticStep: backend.stepIndex });
    if (!this.clock.atTickBoundary) throw new Error('Acoustic gameplay must start at a tick boundary.');
    this.inbox = new SensorInbox(sensorCount, backend.stepIndex + 1, 1);
  }
  get tickIndex() { return this.clock.tick; }
  get stepIndex() { return this.clock.acousticStep; }
  get inFlight() { return this.pending; }
  pause() { this.paused = true; }
  resume() {
    if (this.failure !== undefined) throw new Error('Restore a valid checkpoint before resuming a failed acoustic backend.');
    this.paused = false;
  }
  async advance(sourceAt: (step: number) => readonly SourceIncrement[], sensorsAt?: (step: number) => readonly SensorPoint[]): Promise<SensorBlock> {
    if (this.pending || this.paused || this.failure !== undefined) throw new Error('Acoustic tick is busy, paused or failed.');
    if (this.backend.stepIndex !== this.stepIndex) throw new Error('Acoustic backend and gameplay clock disagree.');
    const firstStep = this.stepIndex + 1;
    if (!Number.isSafeInteger(this.stepIndex + ACOUSTIC_STEPS_PER_TICK)) throw new Error('Acoustic tick overflow.');
    // Copy commands before submission so later input mutations cannot change a queued tick.
    const steps = Array.from({ length: ACOUSTIC_STEPS_PER_TICK }, (_, k) => sourceAt(this.stepIndex + k).map((source) => ({ ...source })));
    this.pending = true;
    try {
      const sensors = sensorsAt ? steps.map((_, k) => sensorsAt(this.stepIndex + k).map((point) => ({ ...point }))) : undefined;
      const result = await this.backend.advance(steps, sensors);
      if (result.firstStep !== firstStep || this.backend.stepIndex !== this.stepIndex + ACOUSTIC_STEPS_PER_TICK) throw new Error('Acoustic backend completed an unexpected interval.');
      this.inbox.push(result);
      const block = this.inbox.take();
      if (!block) throw new Error('Acoustic sensor interval is missing.');
      this.clock.advanceTick();
      return block;
    } catch (error) { this.failure = error ?? new Error('Acoustic backend failed.'); throw error; }
    finally { this.pending = false; }
  }
}
