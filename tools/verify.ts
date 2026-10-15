import { spawn, execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { platform, arch, release } from 'node:os';
import { auditBuild } from './audit';
import { createVerificationReport, MILESTONES, reportExitCode } from './gates';
import type { GateEvidence, GateResult, Milestone } from './gates';
import type { CapabilityReport } from '../src/platform/capabilities';
import { directionLedger, maskingLedger } from './perception-ledger';

interface UnitReport {
  numTotalTests: number;
  numPassedTests: number;
  numPendingTests: number;
  testResults: { assertionResults: { fullName: string; status: string }[] }[];
}
interface BrowserResult {
  status: string;
  attachments: { name: string; body?: string }[];
}
interface BrowserSpec { title: string; tests: { results: BrowserResult[] }[] }
interface BrowserSuite { specs?: BrowserSpec[]; suites?: BrowserSuite[] }
interface BrowserReport { suites: BrowserSuite[]; stats: { expected: number; unexpected: number; skipped: number } }
interface BrowserAudit { consoleErrors: string[]; crossOriginRequests: string[]; failedRequests: string[]; browser?: string; audioOutput?: string }

const args = process.argv.slice(2);
const scope = args.find((arg) => arg.startsWith('--milestone='))?.split('=')[1];
if (args.some((arg) => !arg.startsWith('--milestone=')) || args.length > 1 || (scope !== undefined && !MILESTONES.includes(scope as Milestone))) {
  throw new Error('Usage: npm run verify [-- --milestone=M0]. Omitting scope checks the full release.');
}
const start = Date.now();
const runDirectory = `artifacts/verification/${new Date(start).toISOString().replaceAll(':', '-')}`;
await mkdir(runDirectory, { recursive: true });
const git = (...parameters: string[]) => execFileSync('git', parameters, { encoding: 'utf8', windowsHide: true }).trim();
const commit = git('rev-parse', 'HEAD');
const dirty = git('status', '--porcelain').length > 0;
async function fingerprint() {
  const sourcePaths = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter(Boolean).sort();
  const hasher = createHash('sha256');
  for (const path of sourcePaths) hasher.update(path).update('\0').update(await readFile(path)).update('\0');
  return { sourcePaths, fixtureHash: hasher.digest('hex') };
}
const { sourcePaths, fixtureHash } = await fingerprint();
await writeFile(`${runDirectory}/inputs.json`, JSON.stringify({ commit, dirty, fixtureHash, sourcePaths }, null, 2));

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run this verifier through npm run verify.');
async function run(name: string, parameters: string[]): Promise<number> {
  console.log(`Running ${name}…`);
  let output = '';
  const code = await new Promise<number>((resolve) => {
    const child = spawn(process.execPath, [npmCli!, ...parameters], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    child.on('error', (error) => { output += error.message; resolve(1); });
    child.on('close', (exitCode) => { resolve(exitCode ?? 1); });
  });
  await writeFile(`${runDirectory}/${name}.log`, output);
  console.log(`${name}: ${code === 0 ? 'passed' : `failed (${code})`}`);
  if (code !== 0) console.log(output.slice(-8000));
  return code;
}

const lintExitCode = await run('lint', ['run', 'lint']);
const typecheckExitCode = await run('typecheck', ['run', 'typecheck']);
await rm('artifacts/unit.json', { force: true });
const unitExitCode = await run('unit', ['run', 'test', '--', '--reporter=json', '--outputFile=artifacts/unit.json']);
const buildExitCode = await run('build', ['run', 'build']);
await rm('artifacts/playwright.json', { force: true });
const browserExitCode = buildExitCode === 0 ? await run('browser', ['run', 'test:browser']) : 1;
const results: GateResult[] = [];
let unit: UnitReport | undefined;
let browser: BrowserReport | undefined;
try { unit = JSON.parse(await readFile('artifacts/unit.json', 'utf8')) as UnitReport; await copyFile('artifacts/unit.json', `${runDirectory}/unit.json`); } catch { /* Missing evidence cannot pass below. */ }
if (buildExitCode === 0) {
  try { browser = JSON.parse(await readFile('artifacts/playwright.json', 'utf8')) as BrowserReport; await copyFile('artifacts/playwright.json', `${runDirectory}/browser.json`); } catch { /* Missing evidence cannot pass below. */ }
}
const assertions = unit?.testResults.flatMap((file) => file.assertionResults) ?? [];
function unitGroupPassed(prefix: string): boolean {
  const group = assertions.filter((assertion) => assertion.fullName.startsWith(prefix));
  return unitExitCode === 0 && group.length > 0 && group.every((assertion) => assertion.status === 'passed');
}
function flatten(suites: BrowserSuite[]): BrowserSpec[] {
  return suites.flatMap((suite) => [...(suite.specs ?? []), ...flatten(suite.suites ?? [])]);
}
const browserSpecs = flatten(browser?.suites ?? []);
function browserTestPassed(title: string): boolean {
  const spec = browserSpecs.find((entry) => entry.title === title);
  return browserExitCode === 0 && !!spec && spec.tests.length > 0 && spec.tests.every((test) => test.results.length === 1 && test.results[0]?.status === 'passed');
}
const audits = browserSpecs.flatMap((spec) => spec.tests.flatMap((test) => test.results.flatMap((result) => result.attachments.filter((attachment) => attachment.name === 'browser-audit' && attachment.body).map((attachment) => JSON.parse(Buffer.from(attachment.body!, 'base64').toString('utf8')) as BrowserAudit))));
const auditComplete = browserExitCode === 0 && browser?.stats.skipped === 0 && browser.stats.unexpected === 0 && browserSpecs.length > 0 && browserSpecs.every((spec) =>
  spec.tests.length > 0 && spec.tests.every((test) => test.results.length === 1 && test.results[0]?.status === 'passed' &&
    test.results[0].attachments.filter((attachment) => attachment.name === 'browser-audit' && attachment.body).length === 1));
const consoleErrors = auditComplete ? audits.reduce((sum, audit) => sum + audit.consoleErrors.length, 0) : -1;
const crossOriginRequests = auditComplete ? audits.reduce((sum, audit) => sum + audit.crossOriginRequests.length, 0) : -1;
// Renderer identity comes from successful browser compute/draw evidence, never the requested profile.
const capabilityReports = browserSpecs.flatMap((spec) => spec.tests.flatMap((test) => test.results
  .filter((entry) => entry.status === 'passed')
  .flatMap((entry) => entry.attachments.filter((attachment) => attachment.name === 'capability' && attachment.body)
    .map((attachment) => JSON.parse(Buffer.from(attachment.body!, 'base64').toString('utf8')) as CapabilityReport))));
const observedBackends = (['webgpu', 'webgl2'] as const).map((backend) => {
  const attempt = capabilityReports.find((report) => report.backend === backend && report.available)?.attempts.find((entry) => entry.backend === backend && entry.available);
  const renderer = attempt?.software === false ? 'hardware' : attempt?.software === true ? 'software' : 'unknown';
  const adapter = attempt?.adapter;
  return { backend, renderer, adapter: adapter ? [adapter.vendor, adapter.architecture, adapter.device, adapter.description].filter(Boolean).join(' ') : 'unavailable' };
});
const rendererKind = observedBackends.every((entry) => entry.renderer === 'hardware') ? 'hardware'
  : observedBackends.every((entry) => entry.renderer === 'software') ? 'software' : 'unknown';

function result(id: string, passed: boolean, measured: NonNullable<GateEvidence['measured']>, reason: string): void {
  results.push({
    id, status: passed ? 'passed' : 'failed', ...(passed ? {} : { reason }),
    evidence: {
      fixtureHash, seedCorpusHash: 'not-applicable', machine: `${platform()} ${release()} ${arch()}`,
      browser: `${audits.find((audit) => audit.browser)?.browser ?? 'Chrome via Playwright'}; audio output: ${[...new Set(audits.map((audit) => audit.audioOutput ?? 'unrecorded'))].join(', ')}`,
      backend: `CPU / ${observedBackends.map((entry) => `${entry.backend} (${entry.renderer})`).join(' / ')}`,
      adapter: observedBackends.map((entry) => `${entry.backend}: ${entry.adapter}`).join(' / '),
      rendererKind, hardwareAccelerated: rendererKind === 'hardware',
      measured, durationMs: Date.now() - start, artifacts: [`${runDirectory}/inputs.json`, `${runDirectory}/unit.json`, `${runDirectory}/browser.json`, `${runDirectory}/build-audit.json`],
    },
  });
}
result('F1', lintExitCode === 0 && typecheckExitCode === 0 && unitExitCode === 0 && !!unit && unit.numTotalTests > 0 && unit.numPassedTests === unit.numTotalTests && unit.numPendingTests === 0,
  { lintExitCode, typecheckExitCode, unitExitCode, testsPassed: unit?.numPassedTests ?? 0 }, 'Toolchain or unit checks failed, were skipped, or produced no evidence.');
result('F2', browserExitCode === 0, {
  webgpuPathTested: browserTestPassed('WebGPU performs float compute and readback') && browserTestPassed('automatic selection falls back when WebGPU is unavailable'),
  webgl2PathTested: browserTestPassed('WebGL2 draws into a float framebuffer and reads back'),
  unsupportedPathTested: browserTestPassed('neither backend available gives a useful message') && browserTestPassed('forced unavailable path stays explicit'),
}, 'Required real browser capability cases did not all pass.');
result('F3', buildExitCode === 0 && browserExitCode === 0, { buildExitCode, nestedPathPassed: browserTestPassed('nested static hosting, storage denial and keyboard retry work') }, 'Static build or nested hosting check failed.');
result('F4', browserExitCode === 0 && auditComplete, { browserExitCode, consoleErrors }, 'Browser suite or complete console evidence failed.');
result('F5', unitExitCode === 0, {
  clockTestsPassed: unitGroupPassed('integer simulation clock'), rngTestsPassed: unitGroupPassed('seeded random state'),
  replaySchemaTestsPassed: unitGroupPassed('versioned replay boundary') && unitGroupPassed('normalized seven-input commands'),
  levelSchemaTestsPassed: unitGroupPassed('level and material schema boundary'),
}, 'Required deterministic foundation suites did not all pass.');
const phonePassed = browserTestPassed('phone portrait and landscape support touch and readable layout');
const phoneAttachment = browserSpecs.flatMap((spec) => spec.tests.flatMap((test) => test.results.flatMap((result) => result.attachments))).find((attachment) => attachment.name === 'phone-layout' && attachment.body);
const phoneMeasurements = phoneAttachment?.body ? JSON.parse(Buffer.from(phoneAttachment.body, 'base64').toString('utf8')) as { minTouchTargetCssPx: number; horizontalOverflowCssPx: number } : undefined;
result('F6', phonePassed && !!phoneMeasurements, {
  touchPortraitPassed: phonePassed, touchLandscapePassed: phonePassed,
  minTouchTargetCssPx: phoneMeasurements?.minTouchTargetCssPx ?? 0,
  horizontalOverflowCssPx: phoneMeasurements?.horizontalOverflowCssPx ?? -1,
}, 'Emulated phone touch and orientation evidence failed or is missing; actual phone gameplay remains a later gate.');
try {
  if (buildExitCode !== 0) throw new Error('Build failed; stale dist is not eligible for an audit.');
  const buildAudit = await auditBuild();
  await writeFile(`${runDirectory}/build-audit.json`, JSON.stringify(buildAudit, null, 2));
  result('U1', buildAudit.bannedMatches === 0 && browserTestPassed('built visible and accessible copy uses the audited catalog'), { bannedMatches: buildAudit.bannedMatches, stringFieldsAudited: buildAudit.stringFieldsAudited }, 'Built player text audit failed.');
  result('U2', buildAudit.bundleBytes <= 15_000_000 && auditComplete, { bundleBytes: buildAudit.bundleBytes, crossOriginRequests }, 'Release size or runtime network audit failed.');
} catch (error) {
  for (const id of ['U1', 'U2']) results.push({ id, status: 'failed', reason: String(error) });
}
const physicsPath = `${runDirectory}/physics.json`;
const physicsExitCode = await run('physics', ['run', 'test:physics', '--', `--out=${physicsPath}`]);
try {
  const physics = JSON.parse(await readFile(physicsPath, 'utf8')) as { results: GateResult[] };
  if (!Array.isArray(physics.results) || physics.results.length !== 6
    || new Set(physics.results.map((entry) => entry.id)).size !== 6
    || physics.results.some((entry) => !/^P[1-6]$/.test(entry.id))) throw new Error('Missing complete CPU physics ledger.');
  for (const entry of physics.results) {
    if (!/^P[1-6]$/.test(entry.id)) throw new Error('Unexpected physics gate identifier.');
    if (physicsExitCode !== 0 && entry.status === 'passed') {
      results.push({ ...entry, status: 'failed', reason: 'Physics process failed; retained measurement cannot establish a passing run.' });
    } else results.push(entry);
  }
} catch (error) {
  results.push({ id: 'P5', status: 'failed', reason: `CPU physics execution/evidence failed: ${String(error)}` });
}
const gameplayPath = `${runDirectory}/gameplay.json`;
const gameplayExitCode = await run('gameplay', ['run', 'test:gameplay', '--', `--out=${gameplayPath}`]);
try {
  const gameplay = JSON.parse(await readFile(gameplayPath, 'utf8')) as { results: GateResult[] };
  if (gameplayExitCode !== 0 || gameplay.results.length !== 2 || new Set(gameplay.results.map((entry) => entry.id)).size !== 2 || gameplay.results.some((entry) => !['G1', 'G4'].includes(entry.id))) throw new Error('Incomplete gameplay replay evidence.');
  results.push(...gameplay.results);
} catch (error) { for (const id of ['G1', 'G4']) results.push({ id, status: 'failed', reason: `Gameplay replay failed: ${String(error)}` }); }
const directionPath = `${runDirectory}/direction.json`, directionAuditPath = `${directionPath}.audit.json`;
const directionExit = await run('direction', ['run', 'test:direction', '--', `--out=${directionPath}`]);
const directionAuditExit = await run('direction-audit', ['exec', '--', 'tsx', 'tools/perception/echo-analysis.ts', directionPath, directionAuditPath]);
try {
  results.push(...directionLedger(await readFile(directionPath), JSON.parse(await readFile(directionAuditPath, 'utf8')), directionExit, directionAuditExit, [directionPath, directionAuditPath]));
} catch (error) { for (const id of ['A1', 'A2']) results.push({ id, status: 'failed', reason: `Direction execution/evidence failed: ${String(error)}` }); }
const maskingPath = `${runDirectory}/masking.json`, maskingAuditPath = `${maskingPath}.audit.json`;
const maskingExit = await run('masking', ['run', 'test:masking', '--', `--out=${maskingPath}`]);
const maskingAuditExit = maskingExit === 0 ? await run('masking-audit', ['run', 'test:masking:audit', '--', maskingPath, maskingAuditPath]) : 1;
try {
  results.push(maskingLedger(await readFile(maskingPath), JSON.parse(await readFile(maskingAuditPath, 'utf8')), maskingExit, maskingAuditExit, [maskingPath, maskingAuditPath]));
} catch (error) { results.push({ id: 'A3', status: 'failed', reason: `Masking execution/audit failed: ${String(error)}` }); }
const honestyPath = `${runDirectory}/honesty.json`;
const honestyExit = await run('honesty', ['run', 'test:honesty', '--', `--out=${honestyPath}`]);
try {
  const honesty = JSON.parse(await readFile(honestyPath, 'utf8')) as { schemaVersion: number; status: string; trials: unknown[]; results: GateResult[] };
  if (honestyExit !== 0 || honesty.schemaVersion !== 1 || honesty.status !== 'completed' || honesty.trials.length !== 8
    || honesty.results.length !== 1 || honesty.results[0]?.id !== 'A5' || honesty.results[0].status !== 'passed') throw new Error('Incomplete architecture/counterfactual evidence.');
  results.push(...honesty.results);
} catch (error) { results.push({ id: 'A5', status: 'failed', reason: `Honesty execution/evidence failed: ${String(error)}` }); }
const latticePath = `${runDirectory}/lattice-hearing.json`;
const latticeExit = await run('lattice-hearing', ['run', 'test:lattice-hearing', '--', `--physics=${physicsPath}`, `--out=${latticePath}`]);
try {
  const lattice = JSON.parse(await readFile(latticePath, 'utf8')) as { schemaVersion: number; status: string; probe: unknown[]; validation: unknown[]; results: GateResult[] };
  const entry = lattice.results?.[0];
  if (lattice.schemaVersion !== 1 || lattice.status !== 'completed' || lattice.probe.length !== 4
    || lattice.results.length !== 1 || entry?.id !== 'A4' || !['passed', 'failed'].includes(entry.status)
    || latticeExit !== (entry.status === 'passed' ? 0 : 1)
    || (entry.status === 'passed' && lattice.validation.length !== 4)) throw new Error('Incomplete or contradictory lattice hearing evidence.');
  results.push(...lattice.results);
} catch (error) { results.push({ id: 'A4', status: 'failed', reason: `Lattice hearing execution/evidence failed: ${String(error)}` }); }
const acousticBuildExitCode = await run('acoustic-build', ['run', 'acoustic:build']);
const gpuPath = `${runDirectory}/gpu.json`;
const gpuExitCode = acousticBuildExitCode === 0 ? await run('gpu', ['run', 'test:gpu', '--', `--out=${gpuPath}`]) : 1;
try {
  const gpu = JSON.parse(await readFile(gpuPath, 'utf8')) as { results: GateResult[] };
  if (gpuExitCode !== 0 || !Array.isArray(gpu.results) || gpu.results.length !== 2
    || new Set(gpu.results.map((entry) => entry.id)).size !== 2 || gpu.results.some((entry) => !['R1', 'R2'].includes(entry.id))) throw new Error('GPU execution or complete parity ledger failed.');
  results.push(...gpu.results);
} catch (error) {
  for (const id of ['R1', 'R2']) results.push({ id, status: 'failed', reason: `GPU parity failed: ${String(error)}` });
}
if ((await fingerprint()).fixtureHash !== fixtureHash || git('rev-parse', 'HEAD') !== commit) {
  const foundation = results.find((entry) => entry.id === 'F1');
  if (foundation) { foundation.status = 'failed'; foundation.reason = 'Source files or revision changed during verification; rerun on stable inputs.'; }
}
const report = createVerificationReport({ ...(scope ? { milestone: scope as Milestone } : {}), build: { commit, dirty, nodeVersion: process.version, recordedAt: new Date().toISOString() }, results });
await writeFile(`${runDirectory}/report.json`, JSON.stringify(report, null, 2));
await writeFile('artifacts/verification.json', JSON.stringify(report, null, 2));
for (const gate of report.gates) console.log(`${gate.id.padEnd(3)} ${gate.status.padEnd(23)} ${gate.title}`);
console.log(`\nScope ${report.scope}: ${report.scopePassed ? 'passed' : 'incomplete or failed'}. Full release: ${report.releaseStatus}. Clean checkout: ${String(report.cleanCheckout)}.`);
for (const problem of report.problems) console.log(problem);
console.log(`Report: ${runDirectory}/report.json`);
process.exitCode = reportExitCode(report);
