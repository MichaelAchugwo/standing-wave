import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { directionLedger, maskingLedger } from '../../tools/perception-ledger';

// Small synthetic reports exercise ingestion, not physical acceptance.
function direction() {
  const evidence = { fixtureHash: 'a'.repeat(64), seedCorpusHash: 'b'.repeat(64), measured: { unresolved: 0 } };
  return { schemaVersion: 1, status: 'completed', count: 200, cachedReference: null as string | null,
    summary: { complete: true }, trials: Array(200).fill(null), results: [
      { id: 'A1', status: 'passed', evidence }, { id: 'A2', status: 'failed', evidence },
    ] };
}
it('retains a completed A1 pass alongside a scientific A2 failure, but rejects interrupted or partial execution', () => {
  expect(directionLedger(direction(), 1).map((r) => r.status)).toEqual(['passed', 'failed']);
  expect(() => directionLedger(direction(), 0)).toThrow();
  const mutations: ((r: ReturnType<typeof direction>) => void)[] = [
    (r) => { r.status = 'execution-failed'; }, (r) => { r.count = 12; },
    (r) => { r.cachedReference = 'previous-run.json'; }, (r) => { r.summary.complete = false; },
    (r) => { r.trials.pop(); }, (r) => { r.results[1]!.id = 'A1'; },
    (r) => { r.results[0]!.evidence.measured.unresolved = 1; },
    (r) => { r.results[0]!.evidence.fixtureHash = ''; },
  ];
  for (const mutate of mutations) { const candidate = direction(); mutate(candidate); expect(() => directionLedger(candidate, 1)).toThrow(); }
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
