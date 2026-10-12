import { describe, expect, it } from 'vitest';
import { AcousticTicks } from '../../src/acoustics/tick';
import type { TickBackend } from '../../src/acoustics/tick';
import type { SensorBlock } from '../../src/acoustics/sensors';

const block = (firstStep = 1): SensorBlock => ({ firstStep, count: 14, sensorCount: 1, pressure: new Float32Array(14) });
describe('completed acoustic gameplay ticks', () => {
  it('waits for all sensors, prevents overlapping ticks and resumes without catch-up', async () => {
    let finish!: (value: SensorBlock) => void;
    const requested: number[] = [];
    const backend: TickBackend = { stepIndex: 0, advance: () => new Promise((resolve) => { finish = resolve; }) };
    const ticks = new AcousticTicks(backend, 1);
    const pending = ticks.advance((step) => { requested.push(step); return []; });
    expect(ticks.stepIndex).toBe(0); expect(ticks.inFlight).toBe(true);
    await expect(ticks.advance(() => [])).rejects.toThrow('busy');
    ticks.pause(); Object.assign(backend, { stepIndex: 14 }); finish(block());
    expect((await pending).pressure.length).toBe(14); expect(ticks.tickIndex).toBe(1);
    expect(requested).toEqual(Array.from({ length: 14 }, (_, i) => i));
    await expect(ticks.advance(() => [])).rejects.toThrow('paused');
    ticks.resume(); expect(ticks.stepIndex).toBe(14);
    const second = ticks.advance(() => []); Object.assign(backend, { stepIndex: 28 }); finish(block(15));
    await second; expect(ticks.tickIndex).toBe(2);
  });
  it('rejects missing samples and requires checkpoint recovery after a failed batch', async () => {
    const backend: TickBackend = { stepIndex: 0, advance: async () => { Object.assign(backend, { stepIndex: 14 }); return { ...block(), pressure: new Float32Array(13) }; } };
    const ticks = new AcousticTicks(backend, 1);
    await expect(ticks.advance(() => [])).rejects.toThrow('sensor block');
    expect(ticks.stepIndex).toBe(0); expect(ticks.inFlight).toBe(false);
    expect(() => ticks.resume()).toThrow('checkpoint');
    await expect(ticks.advance(() => [])).rejects.toThrow('failed');
  });
  it('requires a whole-tick checkpoint and rejects external backend advancement', async () => {
    const backend: TickBackend = { stepIndex: 1, advance: async () => block() };
    expect(() => new AcousticTicks(backend, 1)).toThrow('tick boundary');
    Object.assign(backend, { stepIndex: 28 }); const ticks = new AcousticTicks(backend, 1);
    expect(ticks.tickIndex).toBe(2);
    Object.assign(backend, { stepIndex: 42 });
    await expect(ticks.advance(() => [])).rejects.toThrow('disagree');
  });
  it('copies source commands before backend submission', async () => {
    const source = { cell: 0, component: 0, value: 0.25 };
    const backend: TickBackend = { stepIndex: 0, advance: async (steps) => {
      source.value = 99; expect(steps.every((step) => step[0]?.value === 0.25)).toBe(true);
      Object.assign(backend, { stepIndex: 14 }); return block();
    } };
    await new AcousticTicks(backend, 1).advance(() => [source]);
  });
});
