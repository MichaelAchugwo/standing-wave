import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { platform, release, arch } from 'node:os';

/** Draft regression, deliberately outside the shipped G1/G4 gates: every
 * chapter draft's ordinary solution runs twice in fresh CPU processes and must
 * complete without hunt or capture with identical full-state hashes. Drafts
 * are never counted as shipped levels. Output refuses to overwrite. */
const args = process.argv.slice(2), output = args.find((a) => a.startsWith('--out='))?.slice(6);
if (!output || args.length !== 1) throw Error('Usage: drafts-run.ts --out=unused-report.json');
const drafts = [4, 5, 7], started = performance.now();
const git = (...command: string[]) => execFileSync('git', command, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const files = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => p.startsWith('src/') || p.startsWith('tools/gameplay/')).sort();
  const hash = createHash('sha256'); for (const path of files) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const source = { commit: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain', '--untracked-files=normal'), fingerprint: await fingerprint() };
type Run = { level: string; completed: boolean; huntEntries: number; catches: number; ticks: number; finalHash: string; commandsConsumed: number; commandCount: number };
// Every trial is a fresh process that loads the source again, so after each one
// check that the source and commit are still the ones recorded.
const runs: { draft: number; trials: Run[] }[] = [];
for (const draft of drafts) {
  const trials: Run[] = [];
  for (let trial = 0; trial < 2; trial++) {
    trials.push(JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', 'tools/gameplay/listening-room.ts', `--draft=${draft}`], { encoding: 'utf8', windowsHide: true, timeout: 600000 })) as Run);
    if (await fingerprint() !== source.fingerprint || git('rev-parse', 'HEAD') !== source.commit) throw Error('Source changed during the draft replays; the trials would not describe one revision.');
  }
  runs.push({ draft, trials });
}
const results = runs.map(({ draft, trials }) => ({ draft, level: trials[0]!.level, ticks: trials[0]!.ticks, finalHash: trials[0]!.finalHash,
  passed: trials.every((t) => t.completed && t.huntEntries === 0 && t.catches === 0 && t.commandsConsumed === t.commandCount) && trials[0]!.finalHash === trials[1]!.finalHash, trials }));
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ schemaVersion: 1, scope: 'Chapter drafts 4, 5 and 7: development regression only, not shipped-level G1/G4 evidence.', recordedAt: new Date().toISOString(),
  source, environment: { machine: `${platform()} ${release()} ${arch()}`, node: process.version, backend: 'Float32 CPU reference' },
  durationMs: performance.now() - started, results }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ output, results: results.map((r) => ({ draft: r.draft, level: r.level, ticks: r.ticks, finalHash: r.finalHash, passed: r.passed })) }, null, 2));
if (results.some((r) => !r.passed)) process.exitCode = 1;
