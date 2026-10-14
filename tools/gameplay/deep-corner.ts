import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CpuAcoustics, type SourceIncrement } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks, type TickBackend } from '../../src/acoustics/tick';
import { ACOUSTICS } from '../../src/acoustics/config';
import { parseMaterialMap } from '../../src/content/schema';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { Hearing, HEARING } from '../../src/monster/perception';
import { parseChapter } from '../../src/game/campaign';
import { cornerChambers } from './corner-chambers';

const [output, layout = 'edge', mode = 'standard', candidatePath = 'src/content/chapters/chapter-4-draft.json'] = process.argv.slice(2);
if (!output || process.argv.length > 6 || !['edge', 'dogleg', 'three-bends', 'chapter4', 'chambers8', 'chambers12', 'chambers16', 'chambers8moss', 'chambers8compact', 'chambers8compactmoss'].includes(layout) || !['standard', 'sweep'].includes(mode) || (process.argv[5] && layout !== 'chapter4')) throw new Error('Usage: deep-corner.ts unused-output.json [edge|dogleg|three-bends|chapter4|chambers8|chambers12|chambers16|chambers8moss|chambers8compact|chambers8compactmoss] [standard|sweep] [chapter4-candidate.json]');
const chamberGap = layout.startsWith('chambers') ? Number(layout.slice(8).replace('moss', '').replace('compact', '')) : undefined;
const compact = layout.includes('compact');
const candidateBytes = layout === 'chapter4' ? await readFile(candidatePath) : undefined;
const chapter = candidateBytes ? parseChapter(JSON.parse(candidateBytes.toString('utf8'))) : undefined;
if (chapter && (chapter.width !== 224 || chapter.height !== 128 || chapter.halo !== 16 || chapter.roomData.spawn.x !== 56.5 * ACOUSTICS.cellSize || chapter.roomData.spawn.y !== 56.5 * ACOUSTICS.cellSize)) throw new Error('Candidate differs from the fixed comparison dimensions/source position.');
// Fixed before measuring. These isolated edge experiments are not authored halls.
const protocol = { layout, mode, width: compact ? 112 : layout === 'edge' ? 160 : layout === 'dogleg' ? 192 : 224,
  height: compact ? 80 : 128, halo: compact ? 8 : 16, ticks: 180, humTicks: 120,
  walls: chamberGap ? (compact ? [[40, 56], [56, 24], [72, 56]] : [[80, 88], [112, 40], [144, 88]]).flatMap(([x, center]) => [{ x: x!, top: compact ? 10 : 18, bottom: center! - chamberGap / 2 - 1 }, { x: x!, top: center! + chamberGap / 2, bottom: compact ? 69 : 109 }]) : [{ x: 80, top: 16, bottom: 80 }, ...(layout !== 'edge' ? [{ x: 112, top: 48, bottom: 111 }] : []),
    ...(layout === 'three-bends' || chapter ? [{ x: 144, top: 16, bottom: 80 }] : [])], source: compact ? { x: 16.5, y: 40.5 } : { x: 56.5, y: 56.5 },
  listenerX: compact ? 88.5 : layout === 'edge' ? 108.5 : layout === 'dogleg' ? 148.5 : 180.5,
  listenerY: compact ? [24.5, 32.5, 40.5, 48.5, 56.5] : chapter ? [56.5, 56.5, 56.5, 56.5, 56.5] : [40.5, 48.5, 56.5, 64.5, 72.5], listenerXs: chapter ? [174.5, 177.5, 180.5, 183.5, 186.5] : undefined };
type Sound = 'quiet' | 'deep' | 'sharp' | 'clap' | `hum:${number}`;
const sounds: Sound[] = mode === 'standard' ? ['quiet', 'deep', 'sharp', 'clap'] : ['quiet', ...[6, 8, 10, 12, 14, 16, 32].map((frequency): Sound => `hum:${frequency}`), 'clap'];
async function arm(wall: boolean, sound: Sound) {
  const { width, height, halo, ticks: count, source } = protocol;
  const materials = chapter ? chapter.materials.slice() : chamberGap ? cornerChambers(width, height, halo, chamberGap, wall, layout.endsWith('moss')) : new Uint8Array(width * height);
  if (chapter && !wall) for (const segment of protocol.walls) for (let y = Math.max(18, segment.top); y <= Math.min(109, segment.bottom); y++) materials[y * width + segment.x] = 0;
  if (!chapter && !chamberGap && wall) for (const segment of protocol.walls) for (let y = segment.top; y <= segment.bottom; y++) materials[y * width + segment.x] = 1;
  const map = parseMaterialMap({ width, height, cellSizeMeters: ACOUSTICS.cellSize, materials: [...materials],
    walkable: Array.from(materials, (v, i) => !v && i % width >= halo && i % width < width - halo && Math.floor(i / width) >= halo && Math.floor(i / width) < height - halo) });
  const player = new PlayerSimulation(map, { x: source.x * ACOUSTICS.cellSize, y: source.y * ACOUSTICS.cellSize }, chapter?.floors);
  const cpu = new CpuAcoustics({ width, height, halo, components: 3, debug: false }, materials);
  const half = HEARING.earSpacing / (2 * ACOUSTICS.cellSize);
  const sensors = protocol.listenerY.flatMap((y, i) => [-1, 1].map((side) => ({ x: protocol.listenerXs?.[i] ?? protocol.listenerX, y: y + side * half })));
  const physical = new CpuAcousticBackend(cpu, sensors), sources: { step: number; values: SourceIncrement[] }[] = [];
  const recording: TickBackend = { get stepIndex() { return physical.stepIndex; }, advance(steps, timeline) {
    steps.forEach((values, i) => { if (values.length) sources.push({ step: physical.stepIndex + i, values: values.map((v) => ({ ...v })) }); });
    return physical.advance(steps, timeline);
  } };
  const ticks = new AcousticTicks(recording, sensors.length), hearing = protocol.listenerY.map(() => new Hearing());
  const listeners = protocol.listenerY.map((y, i) => ({ x: protocol.listenerXs?.[i] ?? protocol.listenerX, y, ears: [] as number[], observations: [] as ReturnType<Hearing['consume']>[] }));
  const commands: { tick: number; inputs: PlayerCommand[] }[] = [];
  for (let tick = 0; tick < count; tick++) {
    const inputs: PlayerCommand[] = sound === 'quiet' ? [] : sound === 'clap' ? tick === 0 ? [{ kind: 'clap' }] : []
      : tick === 0 || tick === protocol.humTicks ? [{ kind: 'hum', held: tick === 0, pitch: sound === 'deep' ? 0 : sound === 'sharp' ? 1 : (Number(sound.slice(4)) - 6) / 26 }] : [];
    if (inputs.length) commands.push({ tick, inputs });
    const block = await player.advance(ticks, inputs, () => sensors);
    listeners.forEach((listener, index) => {
      const left = Float32Array.from({ length: 14 }, (_, k) => block.pressure[k * sensors.length + index * 2]!);
      const right = Float32Array.from({ length: 14 }, (_, k) => block.pressure[k * sensors.length + index * 2 + 1]!);
      for (let k = 0; k < 14; k++) listener.ears.push(left[k]!, right[k]!);
      listener.observations.push(hearing[index]!.consume({ firstStep: block.firstStep, left, right,
        pose: { x: listener.x * ACOUSTICS.cellSize, y: listener.y * ACOUSTICS.cellSize, heading: 0 } }));
    });
  }
  cpu.assertFinite();
  const hash = createHash('sha256');
  for (const [key, values] of Object.entries(cpu.state)) hash.update(key).update(Buffer.from(values.buffer, values.byteOffset, values.byteLength));
  return { wall, sound, steps: cpu.stepIndex, commands, sources, sourceHash: createHash('sha256').update(JSON.stringify(sources)).digest('hex'),
    ...(chamberGap ? { geometry: [...materials], chamberGap } : {}), geometryHash: createHash('sha256').update(materials).digest('hex'), finalFieldHash: hash.digest('hex'), listeners: listeners.map((l) => ({ ...l,
      energy: l.ears.reduce((sum, value) => sum + value * value, 0), peak: Math.max(...l.ears.map(Math.abs)), heardTicks: l.observations.filter((o) => o.heard).length })) };
}

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const path of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/gameplay\/|package(?:-lock)?\.json$)/.test(p)).sort()) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() }, started = performance.now();
const arms: Awaited<ReturnType<typeof arm>>[] = [];
const prefix = { schemaVersion: 1, protocol, source, qualified: false,
  ...(candidateBytes ? { candidate: { path: candidatePath, sha256: createHash('sha256').update(candidateBytes).digest('hex') } } : {}),
  scope: 'Ordinary stationary player hum/clap on the full three-component CPU field, matched wall/no-wall controls. No authored chapter or moving-monster acceptance.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
try {
  for (const wall of [false, true]) for (const sound of sounds) {
    arms.push(await arm(wall, sound)); assert.equal(await fingerprint(), source.fingerprint); assert.equal(git('rev-parse', 'HEAD'), source.commit);
    if (candidateBytes) assert.deepEqual(await readFile(candidatePath), candidateBytes);
    await writeFile(output, JSON.stringify({ ...prefix, status: 'running', arms })); console.log(`${wall ? 'corner' : 'open'} ${sound} complete`);
  }
  for (const sound of sounds) assert.equal(arms.find((a) => a.wall && a.sound === sound)!.sourceHash, arms.find((a) => !a.wall && a.sound === sound)!.sourceHash);
  assert.ok(arms.filter((a) => a.sound === 'quiet').every((a) => a.listeners.every((l) => l.energy === 0 && l.heardTicks === 0)));
  const comparisons = protocol.listenerY.map((y, i) => {
    const ratio = (sound: Sound) => arms.find((a) => a.wall && a.sound === sound)!.listeners[i]!.energy / arms.find((a) => !a.wall && a.sound === sound)!.listeners[i]!.energy;
    const spectrum = sounds.filter((s) => s !== 'quiet').map((sound) => {
      const listener = arms.find((a) => a.wall && a.sound === sound)!.listeners[i]!;
      return { sound, ratio: ratio(sound), heardTicks: listener.heardTicks, peak: listener.peak };
    });
    if (mode === 'sweep') return { x: protocol.listenerXs?.[i] ?? protocol.listenerX, y, spectrum };
    return { x: protocol.listenerXs?.[i] ?? protocol.listenerX, y, deepRatio: ratio('deep'), sharpRatio: ratio('sharp'), clapRatio: ratio('clap'), deepOverSharpDb: 10 * Math.log10(ratio('deep') / ratio('sharp')),
      heard: Object.fromEntries(arms.filter((a) => a.wall).map((a) => [a.sound, a.listeners[i]!.heardTicks])) };
  });
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, arms, comparisons }));
  console.log(JSON.stringify({ output, comparisons }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), arms })); throw error; }
