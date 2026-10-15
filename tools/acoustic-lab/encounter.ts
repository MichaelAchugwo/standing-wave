import { loadChapter } from '../../src/game/campaign';
import { brainDecisions } from './brain-decisions';
import solution from '../../src/content/chapters/chapter-3-solution.json';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { canonicalJson, hashJson } from '../../src/core/hash';
import { CpuAcoustics, type AcousticSnapshot } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks, type TickBackend } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import type { SensorPoint } from '../../src/acoustics/sensors';
import { PlayerSimulation } from '../../src/game/player';
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';

/** Independent complete worlds consume the ordinary chapter solution. The GPU
 * receives its own source/motion plan; CPU samples never drive the GPU brain. */
export async function encounterComparison(create: (snapshot: AcousticSnapshot, sensors: SensorPoint[]) => Promise<TickBackend & { snapshot(): Promise<AcousticSnapshot>; destroy(): void }>) {
  const c = loadChapter(3), replay = parseReplay(solution);
  assertReplayMatchesLevel(replay, c.roomData.id, await hashJson(c.content));
  const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
  const player = () => new PlayerSimulation(c.map, c.roomData.spawn, c.floors, { carriedStone: c.carriedStone, exit: c.roomData.exit });
  const a = player(), b = player(), ma = new MonsterBody(c.map, c.monster!, c.floors), mb = new MonsterBody(c.map, c.monster!, c.floors);
  const sensors = [...c.sensors(a.snapshot()), ...ma.ears()], gpu = await create(cpu.snapshot(), sensors);
  const cpuTicks = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(cpu, sensors), c.ambient), 5), gpuTicks = new AcousticTicks(new AmbientBackend(gpu, c.ambient), 5);
  let cursor = 0, samples = 0, cpuPeak = 0, sensorError = 0, attributionError = 0, stateError = 0, bodyError = 0;
  let decisionsAgree = true, playersAgree = true, captures = 0, hunts = 0, sideRoom = false;
  try {
    for (let tick = 0; tick < replay.durationTicks; tick++) {
      const commands = [];
      while (replay.commands[cursor]?.tick === tick) commands.push(replay.commands[cursor++]!.command);
      const expected = await advanceEncounter(a, ma, cpuTicks, commands, c.sensors);
      const actual = await advanceEncounter(b, mb, gpuTicks, commands, c.sensors);
      const x = expected.samples, y = actual.samples;
      if (x.firstStep !== y.firstStep || y.pressure.length !== 70 || y.attribution?.components !== 3 || y.attribution.pressure.length !== 210) throw new Error('Incomplete encounter sensor interval.');
      for (let k = 0; k < 70; k++) { sensorError = Math.max(sensorError, Math.abs(x.pressure[k]! - y.pressure[k]!)); samples++; }
      for (let k = 0; k < 210; k++) attributionError = Math.max(attributionError, Math.abs(x.attribution!.pressure[k]! - y.attribution.pressure[k]!));
      const am = ma.snapshot(), bm = mb.snapshot();
      playersAgree &&= JSON.stringify(a.snapshot()) === JSON.stringify(b.snapshot());
      decisionsAgree &&= canonicalJson(brainDecisions(am)) === canonicalJson(brainDecisions(bm)) && expected.caught === actual.caught;
      bodyError = Math.max(bodyError, Math.hypot(am.state.pose.x - bm.state.pose.x, am.state.pose.y - bm.state.pose.y));
      if (actual.caught) captures++; if (bm.state.mode === 'hunt') hunts++; if (bm.state.pose.y < c.roomData.spawn.y - 0.6) sideRoom = true;
      for (const value of cpu.state.p) cpuPeak = Math.max(cpuPeak, Math.abs(value));
    }
    const snapshot = await gpu.snapshot();
    for (const name of ['p', 'vx', 'vy', 'px', 'py'] as const) for (let k = 0; k < cpu.state[name].length; k++) stateError = Math.max(stateError, Math.abs(cpu.state[name][k]! - snapshot.state[name][k]!));
    const normalized = { sensorMaxRelativeError: sensorError / cpuPeak, attributionMaxRelativeError: attributionError / cpuPeak, stateMaxRelativeError: stateError / cpuPeak };
    const completed = a.snapshot().completed && b.snapshot().completed, impacts = b.snapshot().impacts;
    return { chapter: 3, ticks: replay.durationTicks, steps: cpu.stepIndex, samples, attributionSamples: samples * 3, cpuPeak, ...normalized,
      bodyMaxMeters: bodyError, decisionsAgree, playersAgree, captures, hunts, sideRoom, completed, impacts,
      passed: cpuPeak > 0 && Object.values(normalized).every((value) => Number.isFinite(value) && value <= 0.001) && bodyError <= 1e-6
        && decisionsAgree && playersAgree && captures === 0 && hunts === 0 && sideRoom && completed && impacts === 1,
      scope: 'Chapter 3 full field/player/stone/moving-monster solution; independent CPU/GPU brains. No input UI, audio quality, other chapters or perception-gate qualification.' };
  } finally { gpu.destroy(); }
}
