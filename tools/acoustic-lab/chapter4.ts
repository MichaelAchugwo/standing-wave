import { loadChapterDraft } from '../../src/game/chapter-drafts';
import solution from '../../src/content/chapters/chapter-4-filter-draft-solution.json';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { canonicalJson, hashJson } from '../../src/core/hash';
import { CpuAcoustics, type AcousticSnapshot } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { WebGpuAcoustics } from '../../src/acoustics/gpu/webgpu';
import { WebGlAcoustics } from '../../src/acoustics/gpu/webgl';
import { AcousticTicks } from '../../src/acoustics/tick';
import { PlayerSimulation } from '../../src/game/player';
import { MonsterBody, type MonsterBodySnapshot } from '../../src/world/encounter';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';
import { advanceRoomTick } from '../../src/world/room-tick';

/** Independent full worlds, including creature decisions from each world's own
 * ears. Four restores use the GPU world's saved state, never a CPU replacement. */
export async function checkChapter4(backend: 'webgpu' | 'webgl2') {
  if (!['webgpu', 'webgl2'].includes(backend)) throw Error('Unknown chapter backend.');
  const world = loadChapterDraft(4), replay = parseReplay(solution), hash = await hashJson(world.content);
  assertReplayMatchesLevel(replay, world.level.id, hash);
  const config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const };
  const room = { carriedStone: false, exit: world.roomData.exit }, level = { ...world, config, room, hash, monster: world.monster! };
  const cpu = new CpuAcoustics(config, world.materials);
  const initial: RoomCheckpoint = { version: 2, levelHash: hash, acoustic: cpu.snapshot(),
    player: new PlayerSimulation(world.map, world.roomData.spawn, world.floors, room).snapshot(),
    monster: new MonsterBody(world.map, world.monster!, world.floors).snapshot(), rattleEnergy: 0 };
  let reference = restoreRoomCheckpoint(initial, level), tested = restoreRoomCheckpoint(initial, level);
  const sensors = [...world.sensors(reference.player.snapshot()), ...reference.monster!.ears()];
  const cpuBackend = new CpuAcousticBackend(cpu, sensors), cpuTicks = new AcousticTicks(cpuBackend, sensors.length);
  const adapter = backend === 'webgpu' ? await navigator.gpu?.requestAdapter() : undefined;
  if (backend === 'webgpu' && !adapter) throw Error('WebGPU unavailable.');
  const device = await adapter?.requestDevice(), errors: string[] = [];
  device?.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const canvas = document.createElement('canvas'); document.body.append(canvas);
  const create = async (snapshot: AcousticSnapshot) => {
    const solver = device ? await WebGpuAcoustics.create(device, snapshot, sensors) : new WebGlAcoustics(canvas, snapshot, sensors);
    try { await solver.presentOn(canvas, 380, 240, !!device, true); return solver; } catch (error) { solver.destroy(); throw error; }
  };
  let gpu: Awaited<ReturnType<typeof create>> | undefined;
  let cursor = 0, samples = 0, peak = 0, fieldError = 0, sensorError = 0, classError = 0, rattleError = 0, bodyMaxMeters = 0;
  let playersAgree = true, decisionsAgree = true, hunts = 0, catches = 0;
  const fieldSteps: number[] = [], restores: { step: number; mode: string; hum: boolean; pulses: string[]; completed: boolean }[] = [], classPeaks = [0, 0, 0];
  let firstDecisionDifference: { tick: number; reference: unknown; tested: unknown } | undefined;
  const decisions = (m: MonsterBodySnapshot) => {
    const { mode, modeStep, lastHeard, lastOnset, alert, requestId, routeAt, waypoint, scanSign, listenHeading, rng, hearing } = m.listener.brain;
    return { mode, modeStep, lastHeard, lastOnset, alert, requestId, routeAt, waypoint, scanSign, listenHeading, rng,
      heard: hearing.wasHeard, hearingStep: hearing.expected, capture: m.listener.capture, step: m.state.step,
      ownSoundUntil: m.state.ownSoundUntil, pulses: m.state.pulses, reply: m.state.reply };
  };
  const compareFields = async () => {
    cpu.assertFinite(); const snapshot = await gpu!.snapshot();
    if (snapshot.step !== cpu.stepIndex || canonicalJson(snapshot.config) !== canonicalJson(cpu.snapshot().config) || canonicalJson([...snapshot.materials]) !== canonicalJson([...cpu.materials])) throw Error('Field clocks, configuration or materials differ.');
    for (const key of ['p', 'vx', 'vy', 'px', 'py'] as const) for (let i = 0; i < cpu.state[key].length; i++) {
      const value = snapshot.state[key][i]!; if (!Number.isFinite(value)) throw Error('Nonfinite GPU field.');
      fieldError = Math.max(fieldError, Math.abs(cpu.state[key][i]! - value));
    }
    fieldSteps.push(snapshot.step); return snapshot;
  };
  try {
    gpu = await create(initial.acoustic); let gpuTicks = new AcousticTicks(gpu, sensors.length);
    for (let tick = 0; tick < replay.durationTicks; tick++) {
      const commands = []; while (replay.commands[cursor]?.tick === tick) commands.push(replay.commands[cursor++]!.command);
      const a = await advanceRoomTick(reference, cpuTicks, cpuBackend, commands, world.sensors, level);
      const b = await advanceRoomTick(tested, gpuTicks, gpu, commands, world.sensors, level);
      reference = { ...reference, ...a, map: a.map ?? reference.map }; tested = { ...tested, ...b, map: b.map ?? tested.map };
      const x = a.samples, y = b.samples;
      if (x.firstStep !== y.firstStep || y.count !== 14 || y.sensorCount !== 5 || y.pressure.length !== 70 || y.attribution?.components !== 3 || y.attribution.pressure.length !== 210) throw Error('Missing chapter sensor interval.');
      for (let i = 0; i < 70; i++) { if (!Number.isFinite(y.pressure[i])) throw Error('Nonfinite GPU sensor.'); sensorError = Math.max(sensorError, Math.abs(x.pressure[i]! - y.pressure[i]!)); samples++; }
      for (let i = 0; i < 210; i++) { const value = y.attribution.pressure[i]!; if (!Number.isFinite(value)) throw Error('Nonfinite attributed sensor.');
        classError = Math.max(classError, Math.abs(x.attribution!.pressure[i]! - value)); classPeaks[i % 3] = Math.max(classPeaks[i % 3]!, Math.abs(value)); }
      reference.rattle.update(x.pressure, 5, 2); tested.rattle.update(y.pressure, 5, 2);
      rattleError = Math.max(rattleError, Math.abs(reference.rattle.energy - tested.rattle.energy));
      playersAgree &&= canonicalJson(reference.player.snapshot()) === canonicalJson(tested.player.snapshot());
      const am = reference.monster!.snapshot(), bm = tested.monster!.snapshot(), sameDecision = a.caught === b.caught && canonicalJson(decisions(am)) === canonicalJson(decisions(bm));
      if (!sameDecision && !firstDecisionDifference) firstDecisionDifference = { tick, reference: decisions(am), tested: decisions(bm) };
      decisionsAgree &&= sameDecision; bodyMaxMeters = Math.max(bodyMaxMeters, Math.hypot(am.state.pose.x - bm.state.pose.x, am.state.pose.y - bm.state.pose.y));
      if (am.state.mode === 'hunt' || bm.state.mode === 'hunt') hunts++; if (a.caught || b.caught) catches++;
      for (const value of cpu.state.p) peak = Math.max(peak, Math.abs(value));
      const restore = [27, 119, 700, 1320].includes(tick);
      if (restore || tick === replay.durationTicks - 1) {
        const acoustic = await compareFields();
        if (restore) {
          const saved: RoomCheckpoint = { version: 2, levelHash: hash, acoustic, player: tested.player.snapshot(), monster: tested.monster!.snapshot(), rattleEnergy: tested.rattle.energy };
          tested = restoreRoomCheckpoint(saved, level);
          if (canonicalJson(saved.player) !== canonicalJson(tested.player.snapshot()) || canonicalJson(saved.monster) !== canonicalJson(tested.monster!.snapshot())) throw Error('Restore changed an actor state.');
          restores.push({ step: acoustic.step, mode: saved.monster!.state.mode, hum: saved.player.hum, pulses: saved.monster!.state.pulses.map((p) => p.kind), completed: saved.player.completed });
          gpu.destroy(); gpu = await create(tested.acoustic); gpuTicks = new AcousticTicks(gpu, sensors.length); await compareFields();
        }
      }
    }
    const relative = { field: fieldError / peak, sensors: sensorError / peak, attribution: classError / peak, rattleEnergy: rattleError / (peak * peak) };
    const completed = reference.player.snapshot().completed && tested.player.snapshot().completed;
    return { backend, contentHash: hash, replayHash: await hashJson(replay), ticks: replay.durationTicks, steps: cpu.stepIndex, samples, attributionSamples: samples * 3,
      fieldSteps, restores, classPeaks, relative, peak, playersAgree, decisionsAgree, firstDecisionDifference, bodyMaxMeters, hunts, catches, completed, errors,
      passed: errors.length === 0 && peak > 0 && Object.values(relative).every((v) => Number.isFinite(v) && v <= 0.001) && playersAgree && decisionsAgree && bodyMaxMeters <= 1e-6
        && hunts === 0 && catches === 0 && completed && cursor === replay.commands.length && samples === replay.durationTicks * 70 && restores.length === 4 && classPeaks[0]! > 0 && classPeaks[1]! > 0 && classPeaks[2] === 0,
      scope: 'Full independent CPU/GPU chapter-four candidate worlds and four GPU-world restores. WebGPU offscreen; no phone, audio-quality, performance or finished-chapter acceptance.' };
  } finally { gpu?.destroy(); device?.destroy(); if (!device) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
}
