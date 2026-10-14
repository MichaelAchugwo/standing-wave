import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { platform, release, arch } from 'node:os';
import { MASKING, maskingCorpus, maskingTrial } from './masking-fixture';
import { HEARING } from '../../src/monster/perception';

const args = process.argv.slice(2), count = Number(args.find((x) => x.startsWith('--trials='))?.slice(9) ?? MASKING.trials);
const output = args.find((x) => x.startsWith('--out='))?.slice(6) ?? 'artifacts/perception/masking.json';
if (args.length > 2 || new Set(args.map((x) => x.split('=')[0])).size !== args.length || args.some((x) => !/^--(?:trials|out)=/.test(x))
  || !Number.isInteger(count) || count < 1 || count > MASKING.trials || !output) throw new Error('Use --trials=1..8 --out=unused-path');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const hash = createHash('sha256');
  const files = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/perception\/|package(?:-lock)?\.json$)/.test(p)).sort();
  for (const file of files) hash.update(file).update('\0').update(await readFile(file)).update('\0');
  return hash.digest('hex');
}
const corpus = maskingCorpus(), prefix = { schemaVersion: 1, protocol: MASKING, hearing: HEARING, corpus, count,
  seedCorpusHash: createHash('sha256').update(JSON.stringify(corpus)).digest('hex'),
  source: { commit: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain'), fingerprint: await fingerprint() },
  environment: { machine: `${platform()} ${release()} ${arch()}`, node: process.version, backend: 'Float32 CPU reference', hardwareAccelerated: false },
  scope: 'Physical masking candidate with four matched controls. This standalone command does not establish A1; cumulative verification must enforce prerequisites. No campaign, real-phone, GPU or audio qualification.' };
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ ...prefix, status: 'running', trials: [] }, null, 2), { flag: 'wx' });
const journal = `${output}.jsonl`; await writeFile(journal, '', { flag: 'wx' });
const started = performance.now(), trials: Awaited<ReturnType<typeof maskingTrial>>[] = [];
try {
  for (const trial of corpus.slice(0, count)) {
    if (await fingerprint() !== prefix.source.fingerprint || git('rev-parse', 'HEAD') !== prefix.source.commit) throw new Error('Source changed during masking corpus.');
    const result = await maskingTrial(trial.machineSeed); trials.push(result);
    await appendFile(journal, `${JSON.stringify(result)}\n`);
    await writeFile(output, JSON.stringify({ ...prefix, status: 'running', durationMs: performance.now() - started, trials }));
    console.log(JSON.stringify({ index: trial.index, seed: trial.machineSeed, passed: result.passed, matched: result.matched, heardTicks: result.heardTicks, machineToFootDb: result.machineToFootDb }));
  }
  if (await fingerprint() !== prefix.source.fingerprint || git('rev-parse', 'HEAD') !== prefix.source.commit) throw new Error('Source changed during final masking trial.');
} catch (error) {
  await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), durationMs: performance.now() - started, trials }));
  throw error;
}
const passed = trials.every((trial) => trial.passed);
await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, candidatePassed: passed, qualified: false, trials }));
console.log(JSON.stringify({ output, trials: trials.length, candidatePassed: passed, qualified: false }));
if (!passed) process.exitCode = 1;
