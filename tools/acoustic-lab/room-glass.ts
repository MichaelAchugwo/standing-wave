import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { WebGpuAcoustics } from '../../src/acoustics/gpu/webgpu';
import { WebGlAcoustics } from '../../src/acoustics/gpu/webgl';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { GlassMechanisms, type GlassOpening } from '../../src/world/glass';
import { advanceRoomTick } from '../../src/world/room-tick';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { Rattle } from '../../src/game/rattle';
import { restoreRoomCheckpoint } from '../../src/game/checkpoint';
import { listeningRoom, roomData, roomSensors } from '../../src/game/listening-room';
import { canonicalJson, hashJson } from '../../src/core/hash';

/** The actual authored room, ambient schedule, actors and mechanism loop.
 * Independent GPU pressure drives its geometry; the CPU never supplies ears. */
export async function checkRoomGlass(backend: 'webgpu' | 'webgl2') {
  if (backend !== 'webgpu' && backend !== 'webgl2') throw new Error('Unknown room backend.');
  const adapter = backend === 'webgpu' ? await navigator.gpu?.requestAdapter() : undefined;
  if (backend === 'webgpu' && !adapter) throw new Error('WebGPU unavailable.');
  const device = await adapter?.requestDevice(), errors: string[] = [];
  device?.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const canvas = document.createElement('canvas'); document.body.append(canvas);
  const world = listeningRoom(), { width, height, halo, materials, map, floors } = world;
  const config = { width, height, halo, components: 3 as const }, room = { carriedStone: true, exit: roomData.exit };
  const level = { hash: await hashJson(roomData), config, map, floors, room, glass: world.glass };
  const cpu = new CpuAcoustics(config, materials), glass = new GlassMechanisms(world.glass, map, halo);
  let reference = new PlayerSimulation(map, roomData.spawn, floors, room), tested = PlayerSimulation.restore(reference.snapshot(), map, floors, room);
  let mechanism = new GlassMechanisms(world.glass, map, halo);
  const ears = [...roomSensors(reference.snapshot()), ...glass.sensors];
  const cpuBackend = new CpuAcousticBackend(cpu, ears), a = new AcousticTicks(new AmbientBackend(cpuBackend, world.ambient), ears.length);
  const create = async (snapshot: ReturnType<CpuAcoustics['snapshot']>) => {
    const solver = device ? await WebGpuAcoustics.create(device, snapshot, ears) : new WebGlAcoustics(canvas, snapshot, ears);
    try { await solver.presentOn(canvas, 384, 256, !!device, true); return solver; } catch (error) { solver.destroy(); throw error; }
  };
  let solver: Awaited<ReturnType<typeof create>> | undefined;
  const rattle = new Rattle(); let gpuRattle = new Rattle();
  const openings: GlassOpening[] = [], restoredSteps: number[] = [];
  let peak = 0, fieldError = 0, sensorError = 0, classError = 0, actorsAgree = true, decisionsAgree = true;
  try {
    solver = await create(cpu.snapshot()); let b = new AcousticTicks(new AmbientBackend(solver, world.ambient), ears.length);
    for (let tick = 0; tick < 260; tick++) {
      const commands: PlayerCommand[] = tick === 0 ? [{ kind: 'move', x: 0, y: -1 }] : tick === 36 ? [{ kind: 'move', x: 1, y: 0 }]
        : tick === 120 ? [{ kind: 'hum', held: true, pitch: 0.6 }] : [];
      const x = await advanceRoomTick({ player: reference, monster: undefined, glass }, a, cpuBackend, commands, roomSensors, { floors, room });
      const y = await advanceRoomTick({ player: tested, monster: undefined, glass: mechanism }, b, solver, commands, roomSensors, { floors, room });
      reference = x.player; tested = y.player; openings.push(...y.openings);
      rattle.update(x.samples.pressure, ears.length, 2); gpuRattle.update(y.samples.pressure, ears.length, 2);
      peak = Math.max(peak, cpu.state.p.reduce((max, value) => Math.max(max, Math.abs(value)), 0));
      for (let i = 0; i < x.samples.pressure.length; i++) sensorError = Math.max(sensorError, Math.abs(x.samples.pressure[i]! - y.samples.pressure[i]!));
      for (let i = 0; i < x.samples.attribution!.pressure.length; i++) classError = Math.max(classError, Math.abs(x.samples.attribution!.pressure[i]! - y.samples.attribution!.pressure[i]!));
      actorsAgree &&= canonicalJson(reference.snapshot()) === canonicalJson(tested.snapshot());
      decisionsAgree &&= canonicalJson(x.openings) === canonicalJson(y.openings) && glass.snapshot().panes.every((p, i) => p.brokenAt === mechanism.snapshot().panes[i]!.brokenAt && p.aboveSteps === mechanism.snapshot().panes[i]!.aboveSteps);
      if (tick === 134 || tick === 169 || tick === 259) {
        const snapshot = await solver.snapshot();
        for (const key of ['p', 'vx', 'vy', 'px', 'py'] as const) for (let i = 0; i < cpu.state[key].length; i++) fieldError = Math.max(fieldError, Math.abs(cpu.state[key][i]! - snapshot.state[key][i]!));
        if (tick !== 259) {
          const saved = restoreRoomCheckpoint({ version: 3, levelHash: level.hash, acoustic: snapshot, player: tested.snapshot(), glass: mechanism.snapshot(), rattleEnergy: gpuRattle.energy }, level);
          if (tick === 134 && (saved.glass!.snapshot().panes[0]!.aboveSteps === 0 || saved.glass!.snapshot().panes[0]!.brokenAt !== null)) throw new Error('Partial glass exposure not exercised.');
          solver.destroy(); solver = await create(saved.acoustic); b = new AcousticTicks(new AmbientBackend(solver, world.ambient), ears.length);
          tested = saved.player; mechanism = saved.glass!; gpuRattle = saved.rattle; restoredSteps.push(snapshot.step);
        }
      }
    }
    const relative = { field: fieldError / peak, sensors: sensorError / peak, attribution: classError / peak, rattleEnergy: Math.abs(rattle.energy - gpuRattle.energy) / (peak * peak) };
    return { backend, contentHash: level.hash, steps: cpu.stepIndex, samples: cpu.stepIndex * ears.length, attributionSamples: cpu.stepIndex * ears.length * 3,
      openings, restoredSteps, finalX: tested.snapshot().x, actorsAgree, decisionsAgree, referencePeak: peak, relative, errors,
      passed: errors.length === 0 && peak > 0 && Object.values(relative).every((v) => Number.isFinite(v) && v <= 0.001) && actorsAgree && decisionsAgree
        && openings.length === 1 && tested.snapshot().x > 56 * 0.078125 && canonicalJson(restoredSteps) === '[1890,2380]',
      scope: 'Authored quiet-room field, ambient, ordinary player, live glass/collision, rattle and version-3 restoration. Software numerical comparison; no hardware timing or phone/audio-quality acceptance.' };
  } finally { solver?.destroy(); device?.destroy(); if (!device) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
}
