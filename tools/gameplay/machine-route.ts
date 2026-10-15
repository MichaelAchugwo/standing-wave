import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { machineRoom, machineRoomData as data, machineRoomSensors as ears } from '../../src/game/machine-room';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { MonsterBody, advanceEncounter } from '../../src/world/encounter';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend, AmbientSources } from '../../src/world/ambient';
import { hashJson } from '../../src/core/hash';

const output = process.argv[2]; if (process.argv.length !== 3 || !output) throw Error('Usage: machine-route.ts unused-report.json');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  for (const file of git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/gameplay\/)/.test(p)).sort()) hash.update(file).update('\0').update(await readFile(file)).update('\0');
  return hash.digest('hex');
}
const prefix = { schemaVersion: 1, source: { commit: git('rev-parse', 'HEAD'), fingerprint: await fingerprint() }, content: data,
  protocol: { ticks: 300, stopTick: 240, movement: 'ordinary walk +x, no wait', cloak: 'ordinary interact at tick zero', backend: 'Float32 CPU, three components, fourteen substeps' },
  scope: 'Candidate machine route and matched machine/cloth controls; no acceptance-gate or real-device claim.' };
await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify({ ...prefix, status: 'running' }), { flag: 'wx' });
await writeFile(`${output}.jsonl`, '', { flag: 'wx' });
const arms = [], started = performance.now();
try {
  for (const { machine, cloak, walking } of [
    { machine: false, cloak: false, walking: false }, { machine: true, cloak: false, walking: false },
    ...[false, true].flatMap((machine) => [false, true].map((cloak) => ({ machine, cloak, walking: true }))),
  ]) {
    if (await fingerprint() !== prefix.source.fingerprint || git('rev-parse', 'HEAD') !== prefix.source.commit) throw Error('Source changed');
    const world = machineRoom(), cpu = new CpuAcoustics({ width: world.width, height: world.height, halo: world.halo, components: 3, debug: false }, world.materials);
    const player = new PlayerSimulation(world.map, data.spawn, world.floors, { cloak: data.cloak, exit: data.exit });
    const monster = new MonsterBody(world.map, data.monster, world.floors), backend = new CpuAcousticBackend(cpu, [...ears(data.spawn), ...monster.ears()]);
    const ticks = new AcousticTicks(new AmbientBackend(backend, machine ? world.ambient : new AmbientSources([], world)), 5);
    const commands = [], trace = []; let catches = 0, hunts = 0, heard = 0, worldEarPeak = 0, playerEarPeak = 0;
    for (let tick = 0; tick < 300; tick++) {
      const inputs: PlayerCommand[] = !walking ? [] : tick === 0 ? [...(cloak ? [{ kind: 'interact' as const }] : []), { kind: 'move', x: 1, y: 0 }]
        : tick === 240 ? [{ kind: 'move', x: 0, y: 0 }, { kind: 'interact' }] : [];
      if (inputs.length) commands.push({ tick, inputs });
      const result = await advanceEncounter(player, monster, ticks, inputs, ears), p = player.snapshot(), m = monster.snapshot();
      if (result.caught) catches++; if (m.state.mode === 'hunt') hunts++; if (m.listener.brain.lastHeard === m.state.step) heard++;
      for (let k = 0; k < 14; k++) for (const ear of [3, 4]) {
        const i = (k * 5 + ear) * 3;
        playerEarPeak = Math.max(playerEarPeak, Math.abs(result.samples.attribution!.pressure[i]!));
        worldEarPeak = Math.max(worldEarPeak, Math.abs(result.samples.attribution!.pressure[i + 2]!));
      }
      trace.push({ tick, x: p.x, y: p.y, cloak: p.cloak, completed: p.completed, pose: m.state.pose, mode: m.state.mode,
        alert: m.listener.brain.alert, lastHeard: m.listener.brain.lastHeard, caught: result.caught,
        total: [...result.samples.pressure], attribution: [...result.samples.attribution!.pressure] });
    }
    cpu.assertFinite(); const acoustic = cpu.snapshot();
    const result = { machine, cloak, walking, commands, trace, summary: { completed: player.snapshot().completed, catches, hunts, heard, worldEarPeak, playerEarPeak,
      x: player.snapshot().x, y: player.snapshot().y, mode: monster.snapshot().state.mode },
      finalHash: await hashJson({ player: player.snapshot(), monster: monster.snapshot(), acoustic: { ...acoustic, materials: [...acoustic.materials],
        state: Object.fromEntries(Object.entries(acoustic.state).map(([key, values]) => [key, [...values]])) } }) };
    arms.push(result); await appendFile(`${output}.jsonl`, JSON.stringify(result) + '\n'); console.log(JSON.stringify({ machine, cloak, walking, ...result.summary }));
  }
  if (await fingerprint() !== prefix.source.fingerprint || git('rev-parse', 'HEAD') !== prefix.source.commit) throw Error('Source changed');
  await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, arms }));
} catch (error) { await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), arms })); throw error; }
