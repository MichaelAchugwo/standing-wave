import { integerAt, literalAt, objectAt } from './validation';

export const ACOUSTIC_STEPS_PER_SECOND = 840;
export const WORLD_TICKS_PER_SECOND = 60;
export const ACOUSTIC_STEPS_PER_TICK = ACOUSTIC_STEPS_PER_SECOND / WORLD_TICKS_PER_SECOND;

export interface ClockSnapshot {
  readonly version: 1;
  /** Number of completed acoustic updates; zero is the initial state. */
  readonly acousticStep: number;
}

export function parseClockSnapshot(value: unknown): ClockSnapshot {
  const record = objectAt(value, 'clock', ['version', 'acousticStep']);
  return {
    version: literalAt(record.version, 'clock.version', 1),
    acousticStep: integerAt(record.acousticStep, 'clock.acousticStep'),
  };
}

/** Simulation time only. Rendering and platform clocks must schedule, never mutate, game time. */
export class FixedClock {
  private completedSteps = 0;

  get acousticStep(): number { return this.completedSteps; }
  get tick(): number { return Math.floor(this.completedSteps / ACOUSTIC_STEPS_PER_TICK); }
  get substep(): number { return this.completedSteps % ACOUSTIC_STEPS_PER_TICK; }
  get atTickBoundary(): boolean { return this.substep === 0; }
  get seconds(): number { return this.completedSteps / ACOUSTIC_STEPS_PER_SECOND; }

  advanceSubstep(): void {
    this.advance(1);
  }

  /** Intended for a coordinator that has already completed every update in this tick. */
  advanceTick(): void {
    if (!this.atTickBoundary) throw new Error('Cannot advance a whole tick from a partial tick');
    this.advance(ACOUSTIC_STEPS_PER_TICK);
  }

  snapshot(): ClockSnapshot {
    return { version: 1, acousticStep: this.completedSteps };
  }

  restore(value: unknown): void {
    this.completedSteps = parseClockSnapshot(value).acousticStep;
  }

  private advance(count: number): void {
    if (this.completedSteps > Number.MAX_SAFE_INTEGER - count) {
      throw new RangeError('Simulation clock exceeded the safe integer range');
    }
    this.completedSteps += count;
  }
}
