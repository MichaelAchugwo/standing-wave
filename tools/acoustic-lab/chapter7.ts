import { loadChapterDraft } from '../../src/game/chapter-drafts';
import solution from '../../src/content/chapters/chapter-7-draft-solution.json';
import { parseReplay, assertReplayMatchesLevel } from '../../src/core/replay';
import { canonicalJson, hashJson } from '../../src/core/hash';
import { CpuAcoustics, type AcousticSnapshot } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { WebGpuAcoustics } from '../../src/acoustics/gpu/webgpu';
import { WebGlAcoustics } from '../../src/acoustics/gpu/webgl';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { GlassMechanisms } from '../../src/world/glass';
import { SoundDoors } from '../../src/world/sound-doors';
import { MonsterBody } from '../../src/world/encounter';
import { PlayerSimulation } from '../../src/game/player';
import { freshHandBell } from '../../src/game/hand-bell';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';
import { advanceRoomTick } from '../../src/world/room-tick';

/** Two complete worlds consume the authored commands. Each world's own ears
 * drive its creature and door. Restores use only the GPU world's saved state. */
export async function checkChapter7(backend: 'webgpu' | 'webgl2') {
  if (backend !== 'webgpu' && backend !== 'webgl2') throw Error('Unknown chapter backend.');
  const world = loadChapterDraft(7), replay = parseReplay(solution), hash = await hashJson(world.content);
  assertReplayMatchesLevel(replay, world.level.id, hash);
  const config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const };
  const room = { carriedStone: world.carriedStone, handBell: world.handBell, exit: world.roomData.exit };
  const level = { ...world, config, room, hash, monster: world.monster!, sourceCells: world.ambient.cells };
  const cpu = new CpuAcoustics(config, world.materials);
  const initial: RoomCheckpoint = { version: 6, levelHash: hash, acoustic: cpu.snapshot(),
    player: new PlayerSimulation(world.map, world.roomData.spawn, world.floors, room).snapshot(),
    monster: new MonsterBody(world.map, world.monster!, world.floors).snapshot(), bell: freshHandBell(),
    glass: new GlassMechanisms(world.glass, world.map, world.halo).snapshot(),
    doors: new SoundDoors(world.doors, world.map, world.halo).snapshot(), rattleEnergy: 0 };
  let reference = restoreRoomCheckpoint(initial, level), tested = restoreRoomCheckpoint(initial, level);
  const sensors = [...world.sensors(reference.player.snapshot()), ...reference.monster!.ears(), ...reference.glass!.sensors, ...reference.doors!.sensors];
  const cpuBackend = new CpuAcousticBackend(cpu, sensors), cpuTicks = new AcousticTicks(new AmbientBackend(cpuBackend, world.ambient), sensors.length);
  const adapter = backend === 'webgpu' ? await navigator.gpu?.requestAdapter() : undefined;
  if (backend === 'webgpu' && !adapter) throw Error('WebGPU unavailable.');
  const device = await adapter?.requestDevice(), errors: string[] = [];
  device?.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const canvas = document.createElement('canvas'); document.body.append(canvas);
  const create = async (snapshot: AcousticSnapshot) => {
    const solver = device ? await WebGpuAcoustics.create(device, snapshot, sensors) : new WebGlAcoustics(canvas, snapshot, sensors);
    try { await solver.presentOn(canvas, 384, 256, !!device, true); return solver; } catch (error) { solver.destroy(); throw error; }
  };
  let gpu: Awaited<ReturnType<typeof create>> | undefined;
  let cursor = 0, samples = 0, peak = 0, sensorError = 0, classError = 0, fieldError = 0, rattleError = 0;
  let actorsAgree = true, mechanismsAgree = true, geometryAgree = true, captures = 0, hunts = 0;
  let playersAgree = true, decisionsAgree = true, mechanismDecisionsAgree = true, bodyMaxMeters = 0, mechanismEnergyError = 0;
  const exactDifferences: { tick: number; kind: string; path: string; reference: unknown; tested: unknown }[] = [];
  const difference = (a: unknown, b: unknown, path = ''): { path: string; reference: unknown; tested: unknown } | undefined => {
    if (canonicalJson(a) === canonicalJson(b)) return;
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
      for (const key of new Set([...Object.keys(x), ...Object.keys(y)])) {
        if (!(key in x) || !(key in y)) return { path: `${path}.${key}`, reference: key in x, tested: key in y };
        const result = difference(x[key], y[key], `${path}.${key}`); if (result) return result;
      }
    }
    return { path, reference: a, tested: b };
  };
  const fieldSteps: number[] = [], restores: { step: number; doorOpen: boolean; bellPlaced: boolean; activeImpact: boolean; glassBroken: boolean; rattleEnergy: number }[] = [];
  const classPeaks = [0, 0, 0];
  const actorState = (state: typeof reference) => ({ player: state.player.snapshot(), monster: state.monster!.snapshot(), bell: state.bell! });
  const checkpoint = (acoustic: AcousticSnapshot): RoomCheckpoint => ({ version: 6, levelHash: hash, acoustic,
    ...actorState(tested), glass: tested.glass!.snapshot(), doors: tested.doors!.snapshot(), rattleEnergy: tested.rattle.energy });
  const compareFields = async () => {
    cpu.assertFinite(); const snapshot = await gpu!.snapshot();
    if (snapshot.step !== cpu.stepIndex || canonicalJson(snapshot.config) !== canonicalJson(cpu.snapshot().config)) throw Error('Field clock/config differs.');
    if (snapshot.materials.length !== cpu.materials.length || snapshot.materials.some((value, i) => value !== cpu.materials[i])) throw Error('Acoustic material state differs.');
    for (const key of ['p', 'vx', 'vy', 'px', 'py'] as const) {
      if (snapshot.state[key].length !== cpu.state[key].length) throw Error('Field shape differs.');
      for (let i = 0; i < cpu.state[key].length; i++) {
        const value = snapshot.state[key][i]!; if (!Number.isFinite(value)) throw Error('Nonfinite GPU field.');
        fieldError = Math.max(fieldError, Math.abs(cpu.state[key][i]! - value));
      }
    }
    fieldSteps.push(snapshot.step); return snapshot;
  };
  try {
    gpu = await create(initial.acoustic); let gpuTicks = new AcousticTicks(new AmbientBackend(gpu, world.ambient), sensors.length);
    for (let tick = 0; tick < replay.durationTicks; tick++) {
      const commands = [];
      while (replay.commands[cursor]?.tick === tick) commands.push(replay.commands[cursor++]!.command);
      const a = await advanceRoomTick(reference, cpuTicks, cpuBackend, commands, world.sensors, level);
      const b = await advanceRoomTick(tested, gpuTicks, gpu, commands, world.sensors, level);
      reference = { ...reference, ...a, map: a.map ?? reference.map }; tested = { ...tested, ...b, map: b.map ?? tested.map };
      const x = a.samples, y = b.samples;
      if (x.firstStep !== y.firstStep || y.count !== 14 || y.sensorCount !== 7 || y.pressure.length !== 98 || y.attribution?.components !== 3 || y.attribution.pressure.length !== 294) throw Error('Missing chapter sensor interval.');
      for (let i = 0; i < 98; i++) { if (!Number.isFinite(y.pressure[i])) throw Error('Nonfinite GPU sensor.'); sensorError = Math.max(sensorError, Math.abs(x.pressure[i]! - y.pressure[i]!)); samples++; }
      for (let i = 0; i < 294; i++) {
        const value = y.attribution.pressure[i]!; if (!Number.isFinite(value)) throw Error('Nonfinite GPU attributed sensor.');
        classError = Math.max(classError, Math.abs(x.attribution!.pressure[i]! - value)); classPeaks[i % 3] = Math.max(classPeaks[i % 3]!, Math.abs(value));
      }
      reference.rattle.update(x.pressure, 7, 2); tested.rattle.update(y.pressure, 7, 2);
      rattleError = Math.max(rattleError, Math.abs(reference.rattle.energy - tested.rattle.energy));
      actorsAgree &&= canonicalJson(actorState(reference)) === canonicalJson(actorState(tested));
      if (!actorsAgree && !exactDifferences.some((d) => d.kind === 'actors')) exactDifferences.push({ tick, kind: 'actors', ...difference(actorState(reference), actorState(tested))! });
      const am = reference.monster!.snapshot(), bm = tested.monster!.snapshot();
      playersAgree &&= canonicalJson(reference.player.snapshot()) === canonicalJson(tested.player.snapshot()) && canonicalJson(reference.bell) === canonicalJson(tested.bell);
      // Use the existing encounter contract: identical decisions, bounded body
      // displacement, and independently computed ears. Retain exact-state
      // diagnostics above rather than pretending floating filters are identical.
      const decisions = (m: typeof am) => {
        const { mode, modeStep, lastHeard, lastOnset, alert, requestId, routeAt, waypoint, scanSign, listenHeading, rng, hearing } = m.listener.brain;
        return { mode, modeStep, lastHeard, lastOnset, alert, requestId, routeAt, waypoint, scanSign, listenHeading, rng,
          heard: hearing.wasHeard, hearingStep: hearing.expected, capture: m.listener.capture,
          step: m.state.step, ownSoundUntil: m.state.ownSoundUntil, pulses: m.state.pulses, reply: m.state.reply };
      };
      decisionsAgree &&= a.caught === b.caught && canonicalJson(decisions(am)) === canonicalJson(decisions(bm));
      bodyMaxMeters = Math.max(bodyMaxMeters, Math.hypot(am.state.pose.x - bm.state.pose.x, am.state.pose.y - bm.state.pose.y));
      mechanismsAgree &&= canonicalJson(a.doorOpenings) === canonicalJson(b.doorOpenings)
        && canonicalJson(a.openings) === canonicalJson(b.openings)
        && canonicalJson(reference.glass!.snapshot()) === canonicalJson(tested.glass!.snapshot())
        && canonicalJson(reference.doors!.snapshot()) === canonicalJson(tested.doors!.snapshot());
      const mechanismState = (state: typeof reference) => ({ doors: state.doors!.snapshot(), glass: state.glass!.snapshot() });
      if (!mechanismsAgree && !exactDifferences.some((d) => d.kind === 'mechanisms')) exactDifferences.push({ tick, kind: 'mechanisms', ...difference(mechanismState(reference), mechanismState(tested))! });
      mechanismDecisionsAgree &&= canonicalJson(a.doorOpenings) === canonicalJson(b.doorOpenings) && canonicalJson(a.openings) === canonicalJson(b.openings);
      for (const [x, y] of [[reference.doors!.snapshot().doors, tested.doors!.snapshot().doors], [reference.glass!.snapshot().panes, tested.glass!.snapshot().panes]] as const) {
        for (let i = 0; i < x.length; i++) {
          const { energy: ae, ...ad } = x[i]!, { energy: be, ...bd } = y[i]!;
          mechanismEnergyError = Math.max(mechanismEnergyError, Math.abs(ae - be));
          mechanismDecisionsAgree &&= canonicalJson(ad) === canonicalJson(bd);
        }
      }
      geometryAgree &&= canonicalJson(reference.map) === canonicalJson(tested.map);
      if (a.caught || b.caught) captures++; if (reference.monster!.snapshot().state.mode === 'hunt' || tested.monster!.snapshot().state.mode === 'hunt') hunts++;
      for (const value of cpu.state.p) peak = Math.max(peak, Math.abs(value));
      if ([99, 111, 511, 541, 830, 913, 999].includes(tick)) {
        const acoustic = await compareFields();
        if ([99, 511, 541, 913].includes(tick)) {
          const saved = checkpoint(acoustic), before = canonicalJson(actorState(tested));
          const doorOpen = saved.doors!.doors[0]!.openedAt !== null, bellPlaced = !!saved.bell!.placed;
          const activeImpact = saved.player.pulses.some((pulse) => pulse.kind === 'impact');
          const glassBroken = saved.glass!.panes[0]!.brokenAt !== null;
          if (saved.rattleEnergy <= 0 || doorOpen !== (tick !== 99) || bellPlaced !== (tick !== 99) || activeImpact !== (tick === 511) || glassBroken !== (tick === 913)) throw Error('Intended checkpoint phase was not exercised.');
          tested = restoreRoomCheckpoint(saved, level);
          if (before !== canonicalJson(actorState(tested))) throw Error('Restoring changed actor or bell state.');
          restores.push({ step: acoustic.step, doorOpen, bellPlaced, activeImpact, glassBroken, rattleEnergy: saved.rattleEnergy });
          gpu.destroy(); gpu = await create(tested.acoustic); gpuTicks = new AcousticTicks(new AmbientBackend(gpu, world.ambient), sensors.length);
          await compareFields();
        }
      }
    }
    const relative = { field: fieldError / peak, sensors: sensorError / peak, attribution: classError / peak, rattleEnergy: rattleError / (peak * peak), mechanismEnergy: mechanismEnergyError / (peak * peak) };
    const completed = reference.player.snapshot().completed && tested.player.snapshot().completed;
    return { backend, contentHash: hash, replayHash: await hashJson(replay), ticks: replay.durationTicks, steps: cpu.stepIndex,
      samples, attributionSamples: samples * 3, commandsConsumed: cursor, commandCount: replay.commands.length,
      fieldSteps, restores, classPeaks, relative, referencePeak: peak, actorsAgree, mechanismsAgree, geometryAgree, captures, hunts, completed,
      exactDifferences, playersAgree, decisionsAgree, mechanismDecisionsAgree, bodyMaxMeters,
      final: { ...actorState(tested), glass: tested.glass!.snapshot(), doors: tested.doors!.snapshot(), rattleEnergy: tested.rattle.energy }, errors,
      passed: errors.length === 0 && peak > 0 && Object.values(relative).every((v) => Number.isFinite(v) && v <= 0.001)
        && playersAgree && decisionsAgree && mechanismDecisionsAgree && bodyMaxMeters <= 1e-6 && geometryAgree && captures === 0 && hunts === 0 && completed && cursor === replay.commands.length
        && samples === replay.durationTicks * 98 && restores.length === 4,
      scope: 'Authored chamber and gallery full CPU/GPU worlds with independent ears, creature, door, glass and ordinary bell placement; four complete-world restores. Offscreen WebGPU. No physical phones, audible quality, performance or full-chapter acceptance.' };
  } finally { gpu?.destroy(); device?.destroy(); if (!device) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
}
