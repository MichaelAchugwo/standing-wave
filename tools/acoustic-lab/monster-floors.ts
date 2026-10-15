import { ACOUSTICS } from '../../src/acoustics/config';
import { CpuAcoustics, type AcousticSnapshot } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { WebGpuAcoustics } from '../../src/acoustics/gpu/webgpu';
import { WebGlAcoustics } from '../../src/acoustics/gpu/webgl';
import { AcousticTicks } from '../../src/acoustics/tick';
import { MonsterBody, MONSTER_BODY, advanceEncounter } from '../../src/world/encounter';
import { PlayerSimulation } from '../../src/game/player';
import { restoreRoomCheckpoint } from '../../src/game/checkpoint';
import { hashJson, canonicalJson } from '../../src/core/hash';

/** Focused physical source regression, not an authored encounter or timing test.
 * Each GPU world hears its own field and restores only its own checkpoint. */
export async function checkMonsterFloors(backend: 'webgpu' | 'webgl2') {
  if (!['webgpu', 'webgl2'].includes(backend)) throw Error('Unknown floor-test backend.');
  const adapter = backend === 'webgpu' ? await navigator.gpu?.requestAdapter() : undefined;
  if (backend === 'webgpu' && !adapter) throw Error('WebGPU unavailable.');
  const device = await adapter?.requestDevice(), errors: string[] = [];
  device?.addEventListener('uncapturederror', (event) => errors.push(event.error.message));
  const canvas = document.createElement('canvas'); document.body.append(canvas);
  const cases = [];
  try {
    for (const surface of [0, 2, 3, 5]) {
      const width = 64, height = 48, config = { width, height, halo: 4, components: 3 as const };
      const map = { width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: Array<number>(width * height).fill(0), walkable: Array<boolean>(width * height).fill(true) };
      const strike = 24 * width + 26, floors = new Uint8Array(width * height).fill(5); floors[strike] = surface;
      const definition = { home: { x: 26.6 * ACOUSTICS.cellSize, y: 24.5 * ACOUSTICS.cellSize, heading: 0 }, seed: 3917 };
      const initial = new MonsterBody(map, definition, floors).snapshot();
      initial.state.distance = MONSTER_BODY.stride - 0.001; initial.state.velocity.x = 2.6;
      const cpu = new CpuAcoustics(config, new Uint8Array(map.materials));
      const reference = new PlayerSimulation(map, { x: 0.8, y: 0.8 }, floors), monster = MonsterBody.restore(initial, map, definition, floors);
      let tested = PlayerSimulation.restore(reference.snapshot(), map, floors), otherMonster = MonsterBody.restore(initial, map, definition, floors);
      const ears = (p: { x: number; y: number }) => [{ x: p.x / ACOUSTICS.cellSize, y: p.y / ACOUSTICS.cellSize }, { x: p.x / ACOUSTICS.cellSize + 1, y: p.y / ACOUSTICS.cellSize }, { x: 26, y: 24 }];
      const sensors = [...ears(reference.snapshot()), ...monster.ears()];
      const level = { hash: await hashJson({ map, floors: [...floors], definition }), config, map, floors, room: {}, monster: definition };
      const create = async (snapshot: AcousticSnapshot) => device ? WebGpuAcoustics.create(device, snapshot, sensors) : new WebGlAcoustics(canvas, snapshot, sensors);
      let gpu: Awaited<ReturnType<typeof create>> | undefined;
      let peak = 0, fieldError = 0, sensorError = 0, attributionError = 0, samples = 0, decisionsAgree = true, strikeExercised = false, crossedSurface = false;
      const restores: number[] = [], classPeaks = [0, 0, 0];
      try {
        gpu = await create(cpu.snapshot());
        const a = new AcousticTicks(new CpuAcousticBackend(cpu, sensors), 5); let b = new AcousticTicks(gpu, 5);
        for (let tick = 0; tick < 20; tick++) {
          const x = await advanceEncounter(reference, monster, a, [], ears), y = await advanceEncounter(tested, otherMonster, b, [], ears);
          if (x.samples.firstStep !== y.samples.firstStep || y.samples.count !== 14 || y.samples.sensorCount !== 5 || y.samples.pressure.length !== 70 || y.samples.attribution?.components !== 3 || y.samples.attribution.pressure.length !== 210) throw Error('Missing floor-test samples.');
          for (let i = 0; i < 70; i++) sensorError = Math.max(sensorError, Math.abs(x.samples.pressure[i]! - y.samples.pressure[i]!));
          for (let i = 0; i < 210; i++) attributionError = Math.max(attributionError, Math.abs(x.samples.attribution!.pressure[i]! - y.samples.attribution.pressure[i]!));
          samples += 70;
          const m = monster.snapshot(), n = otherMonster.snapshot();
          decisionsAgree &&= canonicalJson({ ...m.state, visibility: 0 }) === canonicalJson({ ...n.state, visibility: 0 }) && canonicalJson(reference.snapshot()) === canonicalJson(tested.snapshot()) && canonicalJson(m.listener.capture) === canonicalJson(n.listener.capture) && x.caught === y.caught && !y.caught && n.state.mode === 'sleep';
          if (tick === 0) {
            strikeExercised = n.state.pulses.some((p) => p.kind === 'foot' && p.cell === strike && p.index === 14);
            crossedSurface = Math.floor(n.state.pose.x / ACOUSTICS.cellSize) === 27;
          }
          for (let c = 0; c < 3; c++) for (const value of cpu.state.p.subarray(c * cpu.cellCount, (c + 1) * cpu.cellCount)) classPeaks[c] = Math.max(classPeaks[c]!, Math.abs(value));
          peak = Math.max(peak, ...classPeaks);
          const snapshot = await gpu.snapshot();
          for (const name of ['p', 'vx', 'vy', 'px', 'py'] as const) for (let i = 0; i < cpu.state[name].length; i++) fieldError = Math.max(fieldError, Math.abs(cpu.state[name][i]! - snapshot.state[name][i]!));
          if (tick === 0 || tick === 4) {
            if (!n.state.pulses.some((p) => p.kind === 'foot' && p.cell === strike && p.index > 0)) throw Error('Restore missed the active planted foot.');
            const saved = restoreRoomCheckpoint({ version: 2, levelHash: level.hash, acoustic: snapshot, player: tested.snapshot(), monster: n, rattleEnergy: 0 }, level);
            gpu.destroy(); gpu = await create(saved.acoustic); b = new AcousticTicks(gpu, 5);
            tested = saved.player; otherMonster = saved.monster!; restores.push(snapshot.step);
          }
        }
        const relative = { field: fieldError / peak, sensors: sensorError / peak, attribution: attributionError / peak };
        cases.push({ surface, sourceCell: strike, steps: cpu.stepIndex, samples, attributionSamples: samples * 3, restores, referencePeak: peak, classPeaks, relative, decisionsAgree, strikeExercised, crossedSurface,
          passed: cpu.stepIndex === 280 && samples === 1400 && restores.length === 2 && strikeExercised && crossedSurface && decisionsAgree && classPeaks[0] === 0 && classPeaks[1]! > 0 && classPeaks[2] === 0 && Object.values(relative).every((v) => Number.isFinite(v) && v <= 0.001) });
      } finally { gpu?.destroy(); }
    }
    const gl = backend === 'webgl2' ? canvas.getContext('webgl2') : null, debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return { backend, adapter: adapter ? { vendor: adapter.info.vendor, architecture: adapter.info.architecture, device: adapter.info.device, description: adapter.info.description } : { renderer: gl?.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) as string },
      cases, errors, passed: cases.length === 4 && cases.every((c) => c.passed) && errors.length === 0,
      scope: 'Four controlled motor fixtures with independent CPU/GPU fields and brains, eight complete-world restores, fixed resolution and three classes. No ordinary input, chapter completion, audio or performance acceptance.' };
  } finally { device?.destroy(); if (!device) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); }
}
