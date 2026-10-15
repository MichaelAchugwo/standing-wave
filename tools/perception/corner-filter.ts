import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ACOUSTICS } from '../../src/acoustics/config';
import { CpuAcoustics, type SourceIncrement } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks, type TickBackend } from '../../src/acoustics/tick';
import { revealDecay } from '../../src/acoustics/gpu/reveal';
import { parseMaterialMap } from '../../src/content/schema';
import { PlayerSimulation, PLAYER, type PlayerCommand } from '../../src/game/player';
import { Hearing, HEARING } from '../../src/monster/perception';
import { MONSTER_BODY } from '../../src/world/encounter';
import { circleFits } from '../../src/world/collision';
import { GridRoutes } from '../../src/navigation/grid';

const [output, repeatsArg = '4', widthArg = '30', lining = 'rigid', offset = 'center'] = process.argv.slice(2);
const repeats = Number(repeatsArg), chamberWidth = Number(widthArg);
if (!output || process.argv.length > 7 || ![3, 4, 5, 6, 7, 11].includes(repeats) || ![10, 12, 14, 16, 20, 24, 30].includes(chamberWidth) || !['rigid', 'moss'].includes(lining) || !['center', 'west', 'east', 'north', 'south'].includes(offset)) throw Error('Usage: corner-filter.ts unused-output.json [3|4|5|6|7|11 repeats] [10|12|14|16|20|24|30 chamber-width-cells] [rigid|moss] [center|west|east|north|south]');
const extension = Math.max(0, repeats - 7) * 6;
const protocol = { width: 128 + extension, height: 96, halo: 8, ticks: 240, humTicks: 120, source: { x: 20.5 + (offset === 'west' ? -4 : offset === 'east' ? 4 : 0), y: 72.5 + (offset === 'north' ? -4 : offset === 'south' ? 4 : 0) },
  listenerX: 101.5 + extension, listenerY: [18.5, 20.5, 22.5, 24.5, 26.5], neckWidth: 6, neckLength: 3, chamberLength: 3, repeats, chamberWidth, lining };
const position = (p: { x: number; y: number }) => ({ x: p.x * ACOUSTICS.cellSize, y: p.y * ACOUSTICS.cellSize });
function geometry(expansions: boolean) {
  const { width, height, halo } = protocol, materials = new Uint8Array(width * height);
  const fill = (x0: number, y0: number, x1: number, y1: number, value: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) materials[y * width + x] = value; };
  fill(halo, halo, width - halo - 1, height - halo - 1, 1);
  fill(12, 60, 35, 82, 0); fill(24, 38, 29, 67, 0); // source room and first bend
  fill(24, 38, 79 + extension, 43, 0); // continuous six-cell passage
  // A seventh chamber extends toward the inlet, leaving the outlet bend intact.
  const start = repeats >= 7 ? 33 : 39;
  if (expansions) for (let index = 0; index < repeats; index++) fill(start + index * 6, 41 - chamberWidth / 2, start + 2 + index * 6, 40 + chamberWidth / 2, 0);
  fill(74 + extension, 20, 79 + extension, 43, 0); fill(74 + extension, 20, 89 + extension, 25, 0); fill(84 + extension, 12, 115 + extension, 34, 0);
  if (lining === 'moss') {
    const original = materials.slice();
    for (let y = halo + 1; y < height - halo - 1; y++) for (let x = halo + 1; x < width - halo - 1; x++) {
      const cell = y * width + x;
      if ((x < 36 || x >= 84 + extension) && original[cell] === 1 && [cell - 1, cell + 1, cell - width, cell + width].some((i) => original[i] === 0)) materials[cell] = 3;
    }
  }
  const map = parseMaterialMap({ width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials],
    walkable: Array.from(materials, (v, i) => v === 0 && i % width >= halo && i % width < width - halo && Math.floor(i / width) >= halo && Math.floor(i / width) < height - halo) });
  const spawn = position(protocol.source), destination = position({ x: protocol.listenerX, y: 22.5 });
  assert.ok(circleFits(map, spawn.x, spawn.y, PLAYER.radius));
  for (const y of protocol.listenerY) { const p = position({ x: protocol.listenerX, y }); assert.ok(circleFits(map, p.x, p.y, MONSTER_BODY.radius)); }
  const routes = new GridRoutes(map, PLAYER.radius), route = [spawn];
  for (let id = 1; id <= 100; id++) {
    const reply = routes.next({ id, from: route.at(-1)!, to: destination });
    if (!reply.next) break; route.push(reply.next);
  }
  assert.ok(Math.hypot(route.at(-1)!.x - destination.x, route.at(-1)!.y - destination.y) < ACOUSTICS.cellSize);
  return { materials, map, route };
}
type Sound = 'quiet' | 'deep' | 'sharp' | 'clap';
async function arm(expansions: boolean, sound: Sound) {
  const { width, height, halo } = protocol, { materials, map, route } = geometry(expansions);
  const player = new PlayerSimulation(map, position(protocol.source));
  const cpu = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
  const half = HEARING.earSpacing / (2 * ACOUSTICS.cellSize), sensors = protocol.listenerY.flatMap((y) => [-1, 1].map((side) => ({ x: protocol.listenerX, y: y + side * half })));
  const physical = new CpuAcousticBackend(cpu, sensors), sources: { step: number; values: SourceIncrement[] }[] = [];
  const recording: TickBackend = { get stepIndex() { return physical.stepIndex; }, advance(steps, timeline) {
    steps.forEach((values, index) => { if (values.length) sources.push({ step: physical.stepIndex + index, values: values.map((v) => ({ ...v })) }); }); return physical.advance(steps, timeline);
  } };
  const ticks = new AcousticTicks(recording, sensors.length), hearing = protocol.listenerY.map(() => new Hearing());
  const listeners = protocol.listenerY.map((y) => ({ x: protocol.listenerX, y, ears: [] as number[], observations: [] as ReturnType<Hearing['consume']>[], probeReveal: [] as number[] }));
  const light = new Float64Array(cpu.cellCount), maximumLight = new Float64Array(cpu.cellCount);
  let peakProbe = -1, peakFrame: { tick: number; pressure: number[]; light: number[] } | undefined;
  const commands: { tick: number; inputs: PlayerCommand[] }[] = [];
  for (let tick = 0; tick < protocol.ticks; tick++) {
    const inputs: PlayerCommand[] = sound === 'quiet' ? [] : sound === 'clap' ? tick === 0 ? [{ kind: 'clap' }] : []
      : tick === 0 || tick === protocol.humTicks ? [{ kind: 'hum', held: tick === 0, pitch: sound === 'deep' ? 0 : 1 }] : [];
    if (inputs.length) commands.push({ tick, inputs });
    const block = await player.advance(ticks, inputs, () => sensors);
    for (let cell = 0; cell < cpu.cellCount; cell++) {
      const x = cell % width, y = Math.floor(cell / width);
      const pressure = Math.max(...[cell, y * width + Math.max(0, x - 1), y * width + Math.min(width - 1, x + 1), Math.max(0, y - 1) * width + x, Math.min(height - 1, y + 1) * width + x].map((i) => Math.abs(cpu.state.p[i]!)));
      light[cell] = Math.max(Math.min(1, pressure * 45), light[cell]! * revealDecay);
      maximumLight[cell] = Math.max(maximumLight[cell]!, light[cell]!);
    }
    listeners.forEach((listener, index) => {
      const left = Float32Array.from({ length: 14 }, (_, k) => block.pressure[k * sensors.length + index * 2]!);
      const right = Float32Array.from({ length: 14 }, (_, k) => block.pressure[k * sensors.length + index * 2 + 1]!);
      for (let k = 0; k < 14; k++) listener.ears.push(left[k]!, right[k]!);
      listener.observations.push(hearing[index]!.consume({ firstStep: block.firstStep, left, right, pose: { ...position(listener), heading: 0 } }));
      const cell = Math.floor(listener.y) * width + Math.floor(listener.x);
      // Scalar light at a probe, matching the five-cell persistence formula.
      // This is not a screenshot or a claim about visible architectural detail.
      listener.probeReveal.push(light[cell]!);
    });
    const probe = listeners[2]!.probeReveal.at(-1)!;
    if (sound !== 'quiet' && probe > peakProbe) {
      peakProbe = probe; peakFrame = { tick, pressure: [...cpu.state.p.subarray(0, cpu.cellCount)], light: [...light] };
    }
  }
  cpu.assertFinite();
  const fieldHash = createHash('sha256'); for (const [key, values] of Object.entries(cpu.state)) fieldHash.update(key).update(Buffer.from(values.buffer, values.byteOffset, values.byteLength));
  assert.ok(cpu.state.p.subarray(cpu.cellCount).every((v) => v === 0));
  return { expansions, sound, steps: cpu.stepIndex, geometry: [...materials], geometryHash: createHash('sha256').update(materials).digest('hex'), route, commands, sources,
    sourceHash: createHash('sha256').update(JSON.stringify(sources)).digest('hex'), finalFieldHash: fieldHash.digest('hex'), spatial: { maximumLight: [...maximumLight], peakFrame }, listeners: listeners.map((l) => ({ ...l,
      energy: l.ears.reduce((sum, v) => sum + v * v, 0), peak: Math.max(...l.ears.map(Math.abs)), heardTicks: l.observations.filter((o) => o.heard).length, maxProbeReveal: Math.max(...l.probeReveal) })) };
}
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256'); for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/perception\/|package(?:-lock)?\.json$)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path)); return hash.digest('hex');
}
const started = performance.now(), source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() }, arms: Awaited<ReturnType<typeof arm>>[] = [];
const prefix = { schemaVersion: 3, protocol, source, qualified: false,
  scope: 'Stationary ordinary player sources, four seconds of full three-class propagation and five listeners. Matched bend passages differ only by side expansions. Static clearance route is not an input solution. No authored chapter, moving listener, GPU, phone, listening or performance acceptance.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
try {
  for (const expansions of [false, true]) for (const sound of ['quiet', 'deep', 'sharp', 'clap'] as const) {
    arms.push(await arm(expansions, sound)); assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit);
    await writeFile(output, JSON.stringify({ ...prefix, status: 'running', arms })); console.log(`${expansions ? 'expansion' : 'control'} ${sound} complete`);
  }
  for (const sound of ['quiet', 'deep', 'sharp', 'clap']) assert.equal(arms.find((a) => a.expansions && a.sound === sound)!.sourceHash, arms.find((a) => !a.expansions && a.sound === sound)!.sourceHash);
  assert.ok(arms.filter((a) => a.sound === 'quiet').every((a) => a.listeners.every((l) => l.energy === 0 && l.heardTicks === 0 && l.maxProbeReveal === 0)));
  const rows = arms.map((a) => ({ expansions: a.expansions, sound: a.sound, heardTicks: a.listeners.map((l) => l.heardTicks), peaks: a.listeners.map((l) => l.peak), probeReveal: a.listeners.map((l) => l.maxProbeReveal) }));
  const heard = (expansions: boolean, sound: Sound) => arms.find((a) => a.expansions === expansions && a.sound === sound)!.listeners.map((l) => l.heardTicks);
  const proposedLesson = heard(true, 'deep').every((v) => v > 0) && heard(true, 'clap').every((v) => v === 0) && heard(false, 'deep').every((v) => v > 0) && heard(false, 'clap').every((v) => v > 0);
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, arms, rows, proposedLesson }));
  console.log(JSON.stringify({ output, rows, proposedLesson, qualified: false }, null, 2));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), arms })); throw error; }
