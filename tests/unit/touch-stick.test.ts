import { describe, expect, it } from 'vitest';
import { readStick, STICK } from '../../src/game/touch-stick';
import { normalizeMovement, parseCommand } from '../../src/core/commands';

const r = STICK.radius;
describe('touch stick reading', () => {
  it('ignores a resting thumb inside the dead zone but stays engaged', () => {
    expect(readStick(0, 0, r, 'still')).toEqual({ active: true, x: 0, y: 0, gait: 'still' });
    expect(readStick(r * (STICK.deadZone - 0.01), 0, r, 'walk').gait).toBe('still');
  });
  it('chooses sneak for a light push, walk for a fuller push and run past the rim', () => {
    expect(readStick(r * 0.4, 0, r, 'still')).toMatchObject({ gait: 'sneak', x: 1, y: 0 });
    expect(readStick(0, r * 0.9, r, 'sneak')).toMatchObject({ gait: 'walk', x: 0, y: 1 });
    expect(readStick(-r * 1.5, 0, r, 'walk')).toMatchObject({ gait: 'run', x: -1, y: 0 });
  });
  it('holds a gait across its boundary until the thumb clearly leaves it', () => {
    const between = r * (STICK.walkEnter + STICK.walkLeave) / 2;
    expect(readStick(between, 0, r, 'sneak').gait).toBe('sneak');
    expect(readStick(between, 0, r, 'walk').gait).toBe('walk');
    const rim = r * (STICK.runEnter + STICK.runLeave) / 2;
    expect(readStick(rim, 0, r, 'walk').gait).toBe('walk');
    expect(readStick(rim, 0, r, 'run').gait).toBe('run');
  });
  it('quantizes direction to fixed steps and always yields a valid ordinary movement command', () => {
    const step = 360 / STICK.directions;
    for (let degrees = -180; degrees <= 180; degrees += 0.7) {
      const a = degrees * Math.PI / 180, reading = readStick(Math.cos(a) * r, Math.sin(a) * r, r, 'walk');
      const angle = Math.atan2(reading.y, reading.x) * 180 / Math.PI;
      expect(Math.abs(Math.round(angle / step) * step - angle)).toBeLessThan(1e-3);
      expect(Math.hypot(reading.x, reading.y)).toBeLessThanOrEqual(1);
      expect(parseCommand(normalizeMovement(reading.x, reading.y))).toEqual(normalizeMovement(reading.x, reading.y));
    }
    // Small thumb jitter inside one step does not produce a new direction.
    expect(readStick(r, 0.01 * r, r, 'walk')).toEqual(readStick(r, -0.01 * r, r, 'walk'));
  });
  it('rejects nonfinite input safely', () => {
    expect(readStick(Number.NaN, 0, r, 'walk').active).toBe(false);
    expect(readStick(1, 1, 0, 'walk').active).toBe(false);
  });
});
