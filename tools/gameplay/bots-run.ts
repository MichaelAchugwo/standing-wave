import { execFileSync, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { arch, platform, release } from 'node:os';
import { BOT_PROTOCOL, botCorpus } from './bots';

const args = process.argv.slice(2), count = Number(args.find((a) => a.startsWith('--trials='))?.slice(9) ?? 100);
const output = args.find((a) => a.startsWith('--out='))?.slice(6) ?? 'artifacts/gameplay/bot-diagnostic.json';
const modes = args.find((a) => a.startsWith('--modes='))?.slice(8).split(',') ?? ['reckless'];
const draftArg = args.find((a) => a.startsWith('--draft='));
if (args.some((a) => !/^--(?:trials|out|modes|draft)=/.test(a)) || new Set(args.map((a) => a.split('=')[0])).size !== args.length || args.length > 4 || (draftArg !== undefined && draftArg !== '--draft=4' && draftArg !== '--draft=5') || !output || !Number.isInteger(count) || count < 1 || count > 100 || !modes.length || new Set(modes).size !== modes.length || modes.some((m) => !['reckless', 'frozen-entry', 'frozen-world'].includes(m))) throw new Error('Use --trials=1..100 --modes=reckless,frozen-entry,frozen-world --out=path [--draft=4|5]');
const chapters = draftArg ? [Number(draftArg.slice(8))] : [2, 3];
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
async function fingerprint() {
  const files = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter((p) => /^(src\/|tools\/gameplay\/|package(?:-lock)?\.json$)/.test(p)).sort(), hash = createHash('sha256');
  for (const path of files) hash.update(path).update('\0').update(await readFile(path)).update('\0');
  return hash.digest('hex');
}
const corpus = botCorpus(), prefix = { schemaVersion: 1, protocol: BOT_PROTOCOL, corpus, count, modes, ...(draftArg ? { draft: Number(draftArg.slice(8)) } : {}), seedCorpusHash: createHash('sha256').update(JSON.stringify(corpus)).digest('hex'),
  source: { commit: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain', '--untracked-files=normal'), fingerprint: await fingerprint() },
  environment: { machine: `${platform()} ${release()} ${arch()}`, node: process.version, backend: 'Float32 CPU reference', hardwareAccelerated: false },
  scope: `Development diagnostics for ${draftArg ? `isolated chapter-${draftArg.slice(8)} draft` : 'chapters 2-3 only'}. No G2/G3 acceptance: perception prerequisites, all shipped starts/checkpoints and authored ambient-cycle coverage are incomplete.` };
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ ...prefix, status: 'running', trials: [] }, null, 2), { flag: 'wx' });
const log = `${output}.jsonl`; await writeFile(log, '', { flag: 'wx' });
type Trial = { chapter: number; mode: string; index: number; result: string; frozenInvariant: boolean | null; ticks: number };
const trials: Trial[] = [], crashes: { chapter: number; mode: string; index: number; exit: string }[] = [], started = performance.now();
try {
for (const chapter of chapters) for (const mode of modes) for (let index = 0; index < count; index++) {
  if (await fingerprint() !== prefix.source.fingerprint || git('rev-parse', 'HEAD') !== prefix.source.commit) throw new Error('Source changed during bot corpus; retained prefix is incomplete.');
  const attempt = () => new Promise<Trial | { crashed: string }>((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'tools/gameplay/bot-trial.ts', draftArg ? `draft${chapter}` : String(chapter), String(index), mode], { windowsHide: true });
    let stdout = '', stderr = ''; child.stdout.on('data', (data) => { stdout += String(data); }); child.stderr.on('data', (data) => { stderr += String(data); });
    child.on('error', reject); child.on('close', (code, signal) => {
      const exit = `exit ${String(code)}${signal ? `, signal ${signal}` : ''}`;
      // A process that dies without a word (no stderr, no output) crashed outside the trial's own code.
      if (code !== 0 && !stderr.trim() && !stdout.trim()) resolve({ crashed: exit });
      else if (code !== 0) reject(new Error(`Trial ${chapter}/${mode}/${index} failed (${exit}): ${stderr}`));
      else { try { resolve(JSON.parse(stdout) as Trial); } catch (error) { reject(error); } }
    });
  });
  // Trials are deterministic, so a silent process crash is retried once and recorded; any other failure stops the corpus.
  let trial = await attempt();
  if ('crashed' in trial) {
    crashes.push({ chapter, mode, index, exit: trial.crashed }); console.log(`${chapter}/${mode}/${index}: process crashed silently (${trial.crashed}); retrying once`);
    trial = await attempt();
    if ('crashed' in trial) throw new Error(`Trial ${chapter}/${mode}/${index} crashed silently twice (${trial.crashed}).`);
  }
  trials.push(trial); await appendFile(log, `${JSON.stringify(trial)}\n`);
  await writeFile(output, JSON.stringify({ ...prefix, status: 'running', durationMs: performance.now() - started, crashes, trials }, null, 2));
  console.log(`${chapter}/${mode}/${index}: ${trial.result}, ${trial.ticks} ticks, frozen=${String(trial.frozenInvariant)}`);
}
if (await fingerprint() !== prefix.source.fingerprint || git('rev-parse', 'HEAD') !== prefix.source.commit) throw new Error('Source changed during the final bot trial.');
} catch (error) {
  await writeFile(output, JSON.stringify({ ...prefix, status: 'execution-failed', error: String(error), durationMs: performance.now() - started, crashes, trials }, null, 2));
  throw error;
}
const summary = chapters.flatMap((chapter) => modes.map((mode) => { const rows = trials.filter((t) => t.chapter === chapter && t.mode === mode); return { chapter, mode, trials: rows.length, caught: rows.filter((t) => t.result === 'caught').length, escaped: rows.filter((t) => t.result === 'escaped').length, timedOut: rows.filter((t) => t.result === 'timeout').length, frozenViolations: rows.filter((t) => t.frozenInvariant === false).length }; }));
await writeFile(output, JSON.stringify({ ...prefix, status: 'completed', durationMs: performance.now() - started, crashes, summary, trials }, null, 2));
console.log(JSON.stringify({ output, summary }, null, 2));
if (summary.some((row) => row.frozenViolations > 0 || (row.mode === 'reckless' && row.caught / row.trials < 0.9))) process.exitCode = 1;
