import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { platform, release, arch } from 'node:os';
import type { GateResult } from '../gates';
import { campaignChapters } from '../../src/game/campaign';

const args = process.argv.slice(2);
if (args.length > 1 || args.some((arg) => !arg.startsWith('--out='))) throw new Error('Usage: npm run test:gameplay -- [--out=path]');
const output = args[0]?.slice(6) ?? 'artifacts/gameplay/listening-room.json';
const started = performance.now();
const inputs = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', windowsHide: true }).split('\0')
  .filter((path) => path.startsWith('src/') || path.startsWith('tools/gameplay/')).sort();
const hash = createHash('sha256');
for (const path of inputs) hash.update(path).update('\0').update(await readFile(path)).update('\0');
const shippedLevels = ['listening-room', 'listening-encounter', 'bell-room', 'cloak-room', 'machine-room', 'hand-bell-room', ...campaignChapters.map((n) => `chapter-${n}`)];
const trials = shippedLevels.flatMap((level) => [0, 1].map(() => JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', 'tools/gameplay/listening-room.ts', ...(level.startsWith('chapter-') ? [`--chapter=${level.slice(8)}`] : level === 'listening-encounter' ? ['--encounter'] : level === 'bell-room' ? ['--bell'] : level === 'cloak-room' ? ['--cloak'] : level === 'machine-room' ? ['--machine'] : level === 'hand-bell-room' ? ['--handbell'] : [])], { encoding: 'utf8', windowsHide: true, timeout: 120000 })) as {
  completed: boolean; level: string; finalHash: string; seed: number; replayHash: string; huntEntries: number; steps: number; samples: number; sensorPeak: number; ticks: number; commandCount: number; commandsConsumed: number; monsterPresent: boolean; catches: number; handBell?: { placed: unknown };
}));
const uncovered = trials.length !== shippedLevels.length * 2 || shippedLevels.some((level) => trials.filter((run) => run.level === level).length !== 2) || trials.some((run) => !shippedLevels.includes(run.level) || (run.level === 'hand-bell-room' && !run.handBell?.placed) || run.monsterPresent !== (!['listening-room', 'bell-room', 'cloak-room', 'hand-bell-room', 'chapter-1'].includes(run.level)) || run.steps !== run.ticks * 14 || run.samples !== run.steps * (['listening-room', 'bell-room', 'cloak-room', 'hand-bell-room'].includes(run.level) ? 4 : run.level === 'listening-encounter' ? 6 : run.monsterPresent ? 5 : 3) || !Number.isFinite(run.sensorPeak) || run.sensorPeak <= 0 || run.commandsConsumed !== run.commandCount) ? 1 : 0;
const evidence = {
  fixtureHash: hash.digest('hex'), seedCorpusHash: createHash('sha256').update(JSON.stringify(trials.map((run) => [run.seed, run.replayHash]))).digest('hex'),
  machine: `${platform()} ${release()} ${arch()}`, browser: 'not-applicable (Node CPU)', backend: 'Float32 CPU reference', adapter: 'not-applicable', rendererKind: 'software' as const, hardwareAccelerated: false,
  durationMs: performance.now() - started, artifacts: [output], chapters: [...campaignChapters],
};
const incompleteSolutions = trials.filter((run) => !run.completed || run.catches > 0).length, huntEntries = Math.max(...trials.map((run) => run.huntEntries));
const hashMismatches = shippedLevels.reduce((sum, level) => sum + Math.abs(new Set(trials.filter((run) => run.level === level).map((run) => run.finalHash)).size - 1), 0);
const results: GateResult[] = [
  { id: 'G1', status: !uncovered && !incompleteSolutions && !huntEntries ? 'passed' : 'failed', ...(!uncovered && !incompleteSolutions && !huntEntries ? {} : { reason: 'Shipped room solution or physical coverage failed; inspect the two trials per room.' }), evidence: { ...evidence, measured: { uncoveredShippedLevels: uncovered, incompleteSolutions, huntEntries } } },
  { id: 'G4', status: !uncovered && !hashMismatches ? 'passed' : 'failed', ...(!uncovered && !hashMismatches ? {} : { reason: 'Shipped room full-state hashes or physical coverage differ.' }), evidence: { ...evidence, measured: { uncoveredShippedLevels: uncovered, hashMismatches, freshProcesses: 2 } } },
];
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ schemaVersion: 1, scope: 'Six prototype rooms and authored opening chapters 1-3; no later-chapter or bot-gate acceptance', recordedAt: new Date().toISOString(), shippedLevels, trials, results }, null, 2));
console.log(JSON.stringify({ output, results, finalHashes: Object.fromEntries(trials.map((run) => [run.level, run.finalHash])) }, null, 2));
if (results.some((entry) => entry.status !== 'passed')) process.exitCode = 1;
