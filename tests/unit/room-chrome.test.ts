import { describe, expect, it } from 'vitest';
import { classifyInventory, classifyRoomState } from '../../src/ui/room-chrome';

describe('room chrome classification', () => {
  it('maps every published room phase to its visual state', () => {
    for (const phase of ['preparing', 'running', 'paused', 'caught', 'completed'] as const) expect(classifyRoomState(phase)).toBe(phase);
    expect(classifyRoomState('stopped')).toBe('error');
    expect(classifyRoomState('briefing')).toBe('briefing');
  });
  it('treats a missing or unknown phase as the briefing', () => {
    expect(classifyRoomState(undefined)).toBe('briefing');
    expect(classifyRoomState('Paused. Held controls released.')).toBe('briefing');
  });
  it('maps the published carried item to an inventory badge kind', () => {
    expect(classifyInventory('stone')).toBe('stone');
    expect(classifyInventory('handbell')).toBe('handbell');
    expect(classifyInventory('cloak')).toBe('cloak');
    expect(classifyInventory('none')).toBe('empty');
    expect(classifyInventory(undefined)).toBe('empty');
    expect(classifyInventory('lantern')).toBe('item');
  });
});
