import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { WebGpuAcoustics } from '../../src/acoustics/gpu/webgpu';
import { WebGlAcoustics } from '../../src/acoustics/gpu/webgl';
import { AcousticTicks } from '../../src/acoustics/tick';
import { SoundDoors, type DoorOpening } from '../../src/world/sound-doors';
import { advanceRoomTick } from '../../src/world/room-tick';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { Rattle } from '../../src/game/rattle';
import { restoreRoomCheckpoint } from '../../src/game/checkpoint';
import { bellRoom, bellRoomData, bellRoomSensors } from '../../src/game/bell-room';
import { canonicalJson, hashJson } from '../../src/core/hash';

/** Independent total-pressure decisions, with no CPU ears supplied to the GPU. */
export async function checkBellRoom(backend: 'webgpu' | 'webgl2') {
  if (backend !== 'webgpu' && backend !== 'webgl2') throw new Error('Unknown bell backend.');
  const adapter = backend === 'webgpu' ? await navigator.gpu?.requestAdapter() : undefined;
  if (backend === 'webgpu' && !adapter) throw new Error('WebGPU unavailable.');
  const device = await adapter?.requestDevice(), errors: string[] = [];
  device?.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const canvas = document.createElement('canvas'); document.body.append(canvas);
  const f = bellRoom(), config = { width: f.width, height: f.height, halo: f.halo, components: 3 as const }, room = { carriedStone: true, exit: bellRoomData.exit };
  const level = { ...f, config, room, hash: await hashJson(bellRoomData) }, cpu = new CpuAcoustics(config, f.materials);
  let reference = new PlayerSimulation(f.map, bellRoomData.spawn, f.floors, room), tested = PlayerSimulation.restore(reference.snapshot(), f.map, f.floors, room);
  const doors = new SoundDoors(f.doors, f.map, f.halo); let mechanism = new SoundDoors(f.doors, f.map, f.halo);
  const sensors = [...bellRoomSensors(reference.snapshot()), ...doors.sensors];
  const cpuBackend = new CpuAcousticBackend(cpu, sensors), a = new AcousticTicks(cpuBackend, sensors.length);
  const create = async (snapshot: ReturnType<CpuAcoustics['snapshot']>) => {
    const solver = device ? await WebGpuAcoustics.create(device, snapshot, sensors) : new WebGlAcoustics(canvas, snapshot, sensors);
    try { await solver.presentOn(canvas, 384, 256, !!device, true); return solver; } catch (error) { solver.destroy(); throw error; }
  };
  let solver: Awaited<ReturnType<typeof create>> | undefined;
  const rattle = new Rattle(); let gpuRattle = new Rattle();
  const openings: DoorOpening[] = [], restores: { step: number; energy: number; openedAt: number | null }[] = [];
  let peak = 0, fieldError = 0, sensorError = 0, classError = 0, actorsAgree = true, decisionsAgree = true;
  try {
    solver = await create(cpu.snapshot()); let b = new AcousticTicks(solver, sensors.length);
    for (let tick = 0; tick < 480; tick++) {
      const commands: PlayerCommand[] = tick === 0 ? [{ kind: 'hum', held: true, pitch: 0.04 }]
        : tick === 360 ? [{ kind: 'hum', held: false, pitch: 0.04 }, { kind: 'move', x: -1, y: 0 }]
        : tick === 410 ? [{ kind: 'move', x: 0, y: 0 }, { kind: 'interact' }] : [];
      const x = await advanceRoomTick({ player: reference, monster: undefined, glass: undefined, doors }, a, cpuBackend, commands, bellRoomSensors, { floors: f.floors, room });
      const y = await advanceRoomTick({ player: tested, monster: undefined, glass: undefined, doors: mechanism }, b, solver, commands, bellRoomSensors, { floors: f.floors, room });
      reference = x.player; tested = y.player; openings.push(...y.doorOpenings);
      rattle.update(x.samples.pressure, 4, 2); gpuRattle.update(y.samples.pressure, 4, 2);
      peak = Math.max(peak, cpu.state.p.reduce((max, value) => Math.max(max, Math.abs(value)), 0));
      for (let i = 0; i < x.samples.pressure.length; i++) sensorError = Math.max(sensorError, Math.abs(x.samples.pressure[i]! - y.samples.pressure[i]!));
      for (let i = 0; i < x.samples.attribution!.pressure.length; i++) classError = Math.max(classError, Math.abs(x.samples.attribution!.pressure[i]! - y.samples.attribution!.pressure[i]!));
      actorsAgree &&= canonicalJson(reference.snapshot()) === canonicalJson(tested.snapshot());
      decisionsAgree &&= canonicalJson(x.doorOpenings) === canonicalJson(y.doorOpenings) && doors.snapshot().doors.every((d, i) => d.openedAt === mechanism.snapshot().doors[i]!.openedAt && d.aboveSteps === mechanism.snapshot().doors[i]!.aboveSteps);
      if (tick === 119 || tick === 419 || tick === 479) {
        const snapshot = await solver.snapshot();
        for (const key of ['p', 'vx', 'vy', 'px', 'py'] as const) for (let i = 0; i < cpu.state[key].length; i++) fieldError = Math.max(fieldError, Math.abs(cpu.state[key][i]! - snapshot.state[key][i]!));
        if (tick !== 479) {
          const saved = restoreRoomCheckpoint({ version: 4, levelHash: level.hash, acoustic: snapshot, player: tested.snapshot(), doors: mechanism.snapshot(), rattleEnergy: gpuRattle.energy }, level);
          const state = saved.doors!.snapshot().doors[0]!;
          if (tick === 119 && (state.energy <= 0 || state.openedAt !== null)) throw new Error('Bell build-up not exercised.');
          if (tick === 419 && state.openedAt === null) throw new Error('Open bell door not exercised.');
          restores.push({ step: snapshot.step, energy: state.energy, openedAt: state.openedAt });
          solver.destroy(); solver = await create(saved.acoustic); b = new AcousticTicks(solver, sensors.length); tested = saved.player; mechanism = saved.doors!; gpuRattle = saved.rattle;
        }
      }
    }
    const relative = { field: fieldError / peak, sensors: sensorError / peak, attribution: classError / peak, rattleEnergy: Math.abs(rattle.energy - gpuRattle.energy) / (peak * peak) };
    return { backend, steps: cpu.stepIndex, samples: cpu.stepIndex * 4, attributionSamples: cpu.stepIndex * 12, contentHash: level.hash,
      openings, restores, finalPlayer: tested.snapshot(), relative, referencePeak: peak, actorsAgree, decisionsAgree, errors,
      passed: errors.length === 0 && peak > 0 && Object.values(relative).every((v) => Number.isFinite(v) && v <= 0.001) && actorsAgree && decisionsAgree && openings.length === 1 && tested.snapshot().completed,
      scope: 'Full authored bell-room CPU/GPU comparison and version-4 restoration. Offscreen WebGPU; software numerical evidence, not phone or performance acceptance.' };
  } finally { solver?.destroy(); device?.destroy(); if (!device) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
}
