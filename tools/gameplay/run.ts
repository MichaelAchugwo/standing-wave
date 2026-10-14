import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { platform, release, arch } from 'node:os';
import type { GateResult } from '../gates';

const args = process.argv.slice(2);
if (args.length > 1 || args.some((arg) => !arg.startsWith('--out='))) throw new Error('Usage: npm run test:gameplay -- [--out=path]');
const output = args[0]?.slice(6) ?? 'artifacts/gameplay/listening-room.json';
const started = performance.now();
const inputs = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', windowsHide: true }).split('\0')
  .filter((path) => path.startsWith('src/') || path.startsWith('tools/gameplay/')).sort();
const hash = createHash('sha256');
for (const path of inputs) hash.update(path).update('\0').update(await readFile(path)).update('\0');
const trials = [0, 1].map(() => JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', 'tools/gameplay/listening-room.ts'], { encoding: 'utf8', windowsHide: true, timeout: 120000 })) as {
  completed: boolean; level: string; finalHash: string; seed: number; replayHash: string; huntEntries: number; steps: number; samples: number; sensorPeak: number; ticks: number; commandCount: number; commandsConsumed: number;
});
const uncovered = trials.some((run) => run.level !== 'listening-room' || run.steps !== run.ticks * 14 || run.samples !== run.steps * 3 || !Number.isFinite(run.sensorPeak) || run.sensorPeak <= 0 || run.commandsConsumed !== run.commandCount) ? 1 : 0;
const evidence = {
  fixtureHash: hash.digest('hex'), seedCorpusHash: createHash('sha256').update(JSON.stringify(trials.map((run) => [run.seed, run.replayHash]))).digest('hex'),
  machine: `${platform()} ${release()} ${arch()}`, browser: 'not-applicable (Node CPU)', backend: 'Float32 CPU reference', adapter: 'not-applicable', rendererKind: 'software' as const, hardwareAccelerated: false,
  durationMs: performance.now() - started, artifacts: [output], chapters: [],
};
const incompleteSolutions = trials.filter((run) => !run.completed).length, huntEntries = Math.max(...trials.map((run) => run.huntEntries));
const hashMismatches = new Set(trials.map((run) => run.finalHash)).size - 1;
const results: GateResult[] = [
  { id: 'G1', status: !uncovered && !incompleteSolutions && !huntEntries ? 'passed' : 'failed', ...(!uncovered && !incompleteSolutions && !huntEntries ? {} : { reason: 'Listening Room solution or physical coverage failed; inspect both trials.' }), evidence: { ...evidence, measured: { uncoveredShippedLevels: uncovered, incompleteSolutions, huntEntries } } },
  { id: 'G4', status: !uncovered && !hashMismatches ? 'passed' : 'failed', ...(!uncovered && !hashMismatches ? {} : { reason: 'Listening Room full-state hashes or physical coverage differ.' }), evidence: { ...evidence, measured: { uncoveredShippedLevels: uncovered, hashMismatches, freshProcesses: 2 } } },
];
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ schemaVersion: 1, scope: 'M3 Listening Room only; no monster/campaign acceptance', recordedAt: new Date().toISOString(), shippedLevels: ['listening-room'], trials, results }, null, 2));
console.log(JSON.stringify({ output, results, finalHash: trials[0]!.finalHash }, null, 2));
if (results.some((entry) => entry.status !== 'passed')) process.exitCode = 1;
