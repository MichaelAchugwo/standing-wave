import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { directionLedger, maskingLedger } from '../../tools/perception-ledger';
import { DIRECTION, directionCorpus } from '../../tools/perception/direction-reference';

// Small synthetic reports exercise ingestion, not physical acceptance.
function direction(echoError = 1.5) {
  const corpus = directionCorpus(), seedCorpusHash = createHash('sha256').update(JSON.stringify(corpus)).digest('hex');
  const evidence = { fixtureHash: 'a'.repeat(64), seedCorpusHash };
  const report = { schemaVersion: 1, status: 'completed', count: 200, cachedReference: null as string | null,
    protocol: DIRECTION, corpus, seedCorpusHash, source: { fingerprint: evidence.fixtureHash }, quiet: { everyFinalFieldZero: true, earPeak: 0 },
    summary: { complete: true, openMissing: 0, echoMissing: 0, openMedian: 1, echoMedian: echoError, ratio: echoError, noEchoes: true, minSnrDb: 20 },
    trials: corpus.map((trial) => ({ trial: { ...trial }, convergence: { energyRatio: 0 }, translation: { steps: 60, maxError: 0, peak: 1 },
      open: { resolved: true, errorDegrees: 1 as number | null, sourceDbAboveNoiseFloor: 20 }, echo: { resolved: true, errorDegrees: echoError as number | null } })),
    results: [
      { id: 'A1', status: 'passed', evidence: { ...evidence, measured: { trials: 200, sourceDbAboveNoiseFloor: 20, noEchoes: true, medianErrorDegrees: 1, unresolved: 0 } } },
      { id: 'A2', status: echoError >= 2 ? 'passed' : 'failed', evidence: { ...evidence, measured: { echoToOpenMedianRatio: echoError, matchedOpenRoomCorpus: true, unresolved: 0 } } },
    ] };
  const bytes = () => Buffer.from(JSON.stringify(report));
  const audit = { inputSha256: createHash('sha256').update(bytes()).digest('hex'), summary: { trials: 200, replayedObservations: 10_800, missing: 0 },
    trials: corpus.map((t) => ({ index: t.index, resolved: true, errorDegrees: echoError as number | null })) };
  return { report, bytes, audit };
}
it('retains a completed A1 pass alongside a scientific A2 failure, but rejects interrupted or partial execution', () => {
  const original = direction();
  expect(directionLedger(original.bytes(), original.audit, 1, 0, []).map((r) => r.status)).toEqual(['passed', 'failed']);
  expect(() => directionLedger(original.bytes(), original.audit, 0, 0, [])).toThrow();
  const mutations: ((r: ReturnType<typeof direction>) => void)[] = [
    (r) => { r.report.status = 'execution-failed'; }, (r) => { r.report.count = 12; },
    (r) => { r.report.cachedReference = 'previous-run.json'; }, (r) => { r.report.summary.complete = false; },
    (r) => { r.report.trials.pop(); }, (r) => { r.report.results[1]!.id = 'A1'; },
    (r) => { r.report.results[0]!.evidence.measured.unresolved = 1; },
    (r) => { r.report.results[0]!.evidence.fixtureHash = ''; },
    (r) => { r.report.trials[1]!.trial.index = 0; }, (r) => { r.report.trials[0]!.echo.errorDegrees = null; },
    (r) => { r.report.trials[0]!.open.errorDegrees = NaN; }, (r) => { r.report.summary.ratio = 3; },
    (r) => { r.report.trials[0]!.convergence.energyRatio = 1; }, (r) => { r.report.quiet.earPeak = 1; },
    (r) => { r.audit.summary.replayedObservations--; }, (r) => { r.audit.trials[1]!.index = 0; },
    (r) => { r.audit.trials[0]!.errorDegrees = 10; }, (r) => { r.report.seedCorpusHash = 'b'.repeat(64); },
  ];
  for (const mutate of mutations) {
    const candidate = direction(); mutate(candidate);
    candidate.audit.inputSha256 = createHash('sha256').update(candidate.bytes()).digest('hex');
    expect(() => directionLedger(candidate.bytes(), candidate.audit, 1, 0, [])).toThrow();
  }
});
it('accepts complete audited A1/A2 results and binds the audit to the exact bytes and successful execution', () => {
  const valid = direction(2.5);
  expect(directionLedger(valid.bytes(), valid.audit, 0, 0, ['report', 'audit']).map((r) => r.status)).toEqual(['passed', 'passed']);
  expect(() => directionLedger(valid.bytes(), valid.audit, 0, 1, [])).toThrow();
  expect(() => directionLedger(valid.bytes(), { ...valid.audit, inputSha256: 'stale' }, 0, 0, [])).toThrow();
  valid.report.results[1]!.status = 'failed'; valid.audit.inputSha256 = createHash('sha256').update(valid.bytes()).digest('hex');
  expect(() => directionLedger(valid.bytes(), valid.audit, 1, 0, [])).toThrow();
});

function masking() {
  const report = { schemaVersion: 1, status: 'completed', count: 8, candidatePassed: true, qualified: false,
    source: { fingerprint: 'a'.repeat(64) }, seedCorpusHash: 'b'.repeat(64), durationMs: 1,
    environment: { machine: 'synthetic', node: 'test', backend: 'CPU' },
    trials: Array.from({ length: 8 }, () => ({ passed: true, complete: true, matched: true, heardTicks: { silence: 0, footstep: 6, machine: 0, mixed: 0 } })),
  };
  const bytes = () => Buffer.from(JSON.stringify(report));
  const audit = { inputSha256: createHash('sha256').update(bytes()).digest('hex'), auditPassed: true, candidatePassed: true,
    checkedArms: 32, checkedObservations: 15_360, reconstructionRelativeError: 1e-7 };
  return { report, bytes, audit };
}
it('requires a complete masking corpus and a successful independent audit of exactly those report bytes', () => {
  const valid = masking(); expect(maskingLedger(valid.bytes(), valid.audit, 0, 0, []).id).toBe('A3');
  expect(() => maskingLedger(valid.bytes(), valid.audit, 1, 0, [])).toThrow();
  expect(() => maskingLedger(valid.bytes(), valid.audit, 0, 1, [])).toThrow();
  const mutations: ((r: ReturnType<typeof masking>) => void)[] = [
    (r) => { r.audit.inputSha256 = 'stale'; }, (r) => { r.audit.checkedArms--; },
    (r) => { r.audit.checkedObservations--; }, (r) => { r.audit.auditPassed = false; },
    (r) => { r.audit.reconstructionRelativeError = NaN; },
    (r) => { r.report.trials[0]!.heardTicks.mixed = 1; },
    (r) => { r.report.trials[0]!.heardTicks.footstep = 0; },
    (r) => { r.report.trials[0]!.matched = false; }, (r) => { r.report.count = 1; },
  ];
  for (const mutate of mutations) {
    const candidate = masking(); mutate(candidate);
    // Keep the hash valid to test the actual control/count rejection too.
    if (candidate.audit.inputSha256 !== 'stale') candidate.audit.inputSha256 = createHash('sha256').update(candidate.bytes()).digest('hex');
    expect(() => maskingLedger(candidate.bytes(), candidate.audit, 0, 0, [])).toThrow();
  }
});
