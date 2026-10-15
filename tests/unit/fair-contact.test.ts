import { expect, it } from 'vitest';
import { loadChapter } from '../../src/game/campaign';
import { PlayerSimulation } from '../../src/game/player';
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks, type TickBackend } from '../../src/acoustics/tick';
import { toneBurst } from '../../src/acoustics/sources';

it('world sound can drive hunt/contact without capture, while identical player-origin waves permit it', async () => {
  const c = loadChapter(3), spawn = { x: 6.3671875, y: 4.7265625 }, pulse = toneBurst(30, 0.12, 0.12);
  const worlds = [0, 2].map((component) => {
    const player = new PlayerSimulation(c.map, spawn, c.floors);
    const monster = new MonsterBody(c.map, { ...c.monster!, seed: 3876525046 }, c.floors);
    const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
    const native = new CpuAcousticBackend(cpu, [...c.sensors(spawn), ...monster.ears()]);
    const backend: TickBackend = { get stepIndex() { return native.stepIndex; }, advance(steps, sensors) {
      const first = native.stepIndex, cell = Math.floor(spawn.y / c.map.cellSizeMeters) * c.width + Math.floor(spawn.x / c.map.cellSizeMeters);
      return native.advance(steps.map((sources, k) => {
        const value = pulse[(first + k) % 840];
        return value === undefined ? sources : [...sources, { cell, component, value }];
      }), sensors);
    } };
    return { player, monster, ticks: new AcousticTicks(backend, 5) };
  });
  const control = worlds[0]!, silent = worlds[1]!; let controlCaptures = 0, worldHunts = 0;
  for (let tick = 0; tick < 200; tick++) {
    // The control injects player attribution directly as a physical source;
    // it is not claimed to be a silent player's ordinary gameplay input.
    const a = await advanceEncounter(control.player, control.monster, control.ticks, [], c.sensors);
    const b = await advanceEncounter(silent.player, silent.monster, silent.ticks, [], c.sensors);
    expect(b.samples.pressure).toEqual(a.samples.pressure);
    expect(silent.monster.snapshot().state).toEqual(control.monster.snapshot().state);
    expect(silent.monster.snapshot().listener.brain).toEqual(control.monster.snapshot().listener.brain);
    expect(silent.monster.snapshot().listener.capture.lastAudiblePlayer).toBeNull();
    expect(b.caught).toBe(false);
    if (a.caught) controlCaptures++;
    if (silent.monster.snapshot().state.mode === 'hunt') worldHunts++;
  }
  expect(controlCaptures).toBeGreaterThan(0); expect(worldHunts).toBeGreaterThan(21);
  expect(silent.player.snapshot().x).toBe(spawn.x); expect(silent.player.snapshot().y).toBe(spawn.y);
}, 60000);
