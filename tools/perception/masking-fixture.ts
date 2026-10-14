import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import type { SourceIncrement } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks, type TickBackend } from '../../src/acoustics/tick';
import { ACOUSTICS } from '../../src/acoustics/config';
import { AmbientBackend, AmbientSources } from '../../src/world/ambient';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { parseMaterialMap } from '../../src/content/schema';
import { Hearing, HEARING, type HearingObservation } from '../../src/monster/perception';
import { hashJson } from '../../src/core/hash';
import { SeededRng } from '../../src/core/rng';

/** Freeze geometry, ordinary commands and scoring before running the corpus.
 * Nothing in this harness changes the runtime hearing thresholds or footstep. */
export const MASKING = Object.freeze({
  version: 1, seed: 0x4d41534b, trials: 8,
  width: 80, height: 80, halo: 16, ticks: 480,
  movementTick: 360, stopTick: 381, scoreEndTick: 480,
  spawn: Object.freeze({ x: 2, y: 2.3 }),
  listener: Object.freeze({ x: 3.125, y: 3.125, heading: 0 }),
  machineCell: 40 * 80 + 48, machineAmplitude: 0.12,
});
export function maskingCorpus() {
  const rng = new SeededRng(MASKING.seed);
  return Array.from({ length: MASKING.trials }, (_, index) => ({ index, machineSeed: rng.nextUint32() }));
}
export type MaskingArmName = 'silence' | 'footstep' | 'machine' | 'mixed';
export interface MaskingArm {
  name: MaskingArmName; steps: number; footstepEvents: number;
  commands: { tick: number; inputs: PlayerCommand[] }[];
  sources: { step: number; sources: SourceIncrement[] }[];
  sourceHash: string; playerHash: string; finalHash: string;
  observations: HearingObservation[]; total: number[]; attribution: number[];
}

export async function maskingArm(name: MaskingArmName, machineSeed: number): Promise<MaskingArm> {
  const { width, height, halo, spawn, listener } = MASKING;
  const withFootstep = name === 'footstep' || name === 'mixed', withMachine = name === 'machine' || name === 'mixed';
  const materials = new Uint8Array(width * height), walkable = Array.from(materials, (_, cell) => {
    const x = cell % width, y = Math.floor(cell / width);
    return x >= halo && x < width - halo && y >= halo && y < height - halo;
  });
  const map = parseMaterialMap({ width, height, materials: [...materials], walkable, cellSizeMeters: ACOUSTICS.cellSize });
  const cpu = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
  const player = new PlayerSimulation(map, spawn), hearing = new Hearing();
  const ears = [-1, 1].map((side) => ({ x: listener.x / ACOUSTICS.cellSize,
    y: (listener.y + side * HEARING.earSpacing / 2) / ACOUSTICS.cellSize }));
  const ambient = new AmbientSources(withMachine ? [{ id: 'test-machine', kind: 'machine', cell: MASKING.machineCell,
    firstStep: 0, amplitude: MASKING.machineAmplitude, seed: machineSeed }] : [], { width, height, halo, materials });
  const physical = new AmbientBackend(new CpuAcousticBackend(cpu, ears), ambient);
  const sources: MaskingArm['sources'] = [];
  const recorded: TickBackend = { get stepIndex() { return physical.stepIndex; }, advance(steps, sensors) {
    const first = physical.stepIndex;
    steps.forEach((source, k) => { if (source.length) sources.push({ step: first + k, sources: source.map((s) => ({ ...s })) }); });
    return physical.advance(steps, sensors);
  } };
  const ticks = new AcousticTicks(recorded, 2), observations: HearingObservation[] = [], total: number[] = [], attribution: number[] = [];
  const commands: MaskingArm['commands'] = [];
  let footstepEvents = 0;
  for (let tick = 0; tick < MASKING.ticks; tick++) {
    const inputs: PlayerCommand[] = !withFootstep ? [] : tick === MASKING.movementTick ? [{ kind: 'move', x: 0, y: 1 }]
      : tick === MASKING.stopTick ? [{ kind: 'move', x: 0, y: 0 }] : [];
    if (inputs.length) commands.push({ tick, inputs });
    const block = await player.advance(ticks, inputs, () => ears), state = player.snapshot();
    if (state.pulses.some((pulse) => pulse.kind === 'foot' && pulse.index <= 14)) footstepEvents++;
    const left = Float32Array.from({ length: 14 }, (_, i) => block.pressure[i * 2]!);
    const right = Float32Array.from({ length: 14 }, (_, i) => block.pressure[i * 2 + 1]!);
    // The observer receives only the physical total ears and its own fixed pose.
    observations.push(hearing.consume({ firstStep: block.firstStep, pose: { ...listener }, left, right }));
    total.push(...block.pressure); attribution.push(...block.attribution!.pressure);
  }
  cpu.assertFinite();
  const snapshot = cpu.snapshot();
  return { name, steps: cpu.stepIndex, footstepEvents, commands, sources, sourceHash: await hashJson(sources),
    playerHash: await hashJson(player.snapshot()), finalHash: await hashJson({ player: player.snapshot(), hearing: hearing.snapshot(),
      acoustic: { ...snapshot, materials: [...snapshot.materials], state: Object.fromEntries(Object.entries(snapshot.state).map(([key, values]) => [key, [...values]])) } }),
    observations, total, attribution };
}

export function assessMasking(arms: MaskingArm[]) {
  const [silence, footstep, machine, mixed] = ['silence', 'footstep', 'machine', 'mixed'].map((name) => arms.find((arm) => arm.name === name));
  if (arms.length !== 4 || !silence || !footstep || !machine || !mixed) throw new Error('All four masking controls are required.');
  const samples = MASKING.ticks * 14 * 2;
  const complete = arms.every((arm) => arm.steps === MASKING.ticks * 14 && arm.observations.length === MASKING.ticks
    && arm.total.length === samples && arm.attribution.length === samples * 3
    && [...arm.total, ...arm.attribution].every(Number.isFinite)
    && arm.observations.every((o, tick) => o.step === (tick + 1) * 14 && Number.isFinite(o.signalRms) && o.signalRms >= 0 && Number.isFinite(o.noiseRms) && o.noiseRms >= 0));
  const score = (arm: MaskingArm) => arm.observations.slice(MASKING.movementTick, MASKING.scoreEndTick);
  const heardTicks = Object.fromEntries(arms.map((arm) => [arm.name, score(arm).filter((o) => o.heard).length]));
  const expectedCommands = [{ tick: MASKING.movementTick, inputs: [{ kind: 'move', x: 0, y: 1 }] }, { tick: MASKING.stopTick, inputs: [{ kind: 'move', x: 0, y: 0 }] }];
  const commandsMatchProtocol = JSON.stringify(footstep.commands) === JSON.stringify(expectedCommands)
    && JSON.stringify(mixed.commands) === JSON.stringify(expectedCommands) && silence.commands.length === 0 && machine.commands.length === 0;
  const sameFootstep = commandsMatchProtocol && footstep.footstepEvents === 1 && mixed.footstepEvents === 1 && silence.footstepEvents === 0 && machine.footstepEvents === 0
    && footstep.sources.length > 0 && footstep.sourceHash === mixed.sourceHash && footstep.playerHash === mixed.playerHash
    && JSON.stringify(footstep.sources) === JSON.stringify(mixed.sources) && silence.sources.length === 0 && machine.sources.length === 0;
  let samePlayerPressure = true, sameMachinePressure = true, controlsClean = true, footPeak = 0, machinePeak = 0;
  for (let i = 0; i < samples; i++) {
    samePlayerPressure &&= footstep.attribution[i * 3] === mixed.attribution[i * 3];
    sameMachinePressure &&= machine.attribution[i * 3 + 2] === mixed.attribution[i * 3 + 2];
    controlsClean &&= silence.total[i] === 0 && footstep.attribution[i * 3 + 2] === 0 && machine.attribution[i * 3] === 0
      && arms.every((arm) => arm.attribution[i * 3 + 1] === 0);
    footPeak = Math.max(footPeak, Math.abs(footstep.attribution[i * 3] ?? NaN));
    machinePeak = Math.max(machinePeak, Math.abs(machine.attribution[i * 3 + 2] ?? NaN));
  }
  const footRmsPeak = Math.max(...score(footstep).map((o) => o.signalRms));
  const machineRms = Math.sqrt(score(machine).reduce((sum, o) => sum + o.signalRms ** 2, 0) / score(machine).length);
  const matched = complete && sameFootstep && samePlayerPressure && sameMachinePressure && controlsClean && footPeak > 0 && machinePeak > 0;
  return { complete, matched, commandsMatchProtocol, sameFootstep, samePlayerPressure, sameMachinePressure, controlsClean, heardTicks, footPeak, machinePeak,
    footRmsPeak, machineRms, machineToFootDb: 20 * Math.log10(machineRms / footRmsPeak),
    passed: matched && heardTicks.silence === 0 && heardTicks.footstep! > 0 && heardTicks.machine === 0 && heardTicks.mixed === 0 && machineRms > footRmsPeak };
}

export async function maskingTrial(machineSeed: number) {
  const arms: MaskingArm[] = [];
  for (const name of ['silence', 'footstep', 'machine', 'mixed'] as const) arms.push(await maskingArm(name, machineSeed));
  return { machineSeed, ...assessMasking(arms), arms };
}
