import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import type { GateResult } from './gates';

/** A completed scientific failure may contain independently passing gates.
 * Execution failures, cached references and incomplete corpora never qualify. */
export function directionLedger(value: unknown, exitCode: number): GateResult[] {
  const report = value as { schemaVersion: number; status: string; count: number; cachedReference: unknown;
    summary: { complete: boolean }; trials: unknown[]; results: GateResult[] };
  assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed');
  assert.equal(report.count, 200); assert.equal(report.cachedReference, null);
  assert.equal(report.summary.complete, true); assert.equal(report.trials.length, 200);
  assert.equal(report.results.length, 2);
  assert.deepEqual(report.results.map((r) => r.id).sort(), ['A1', 'A2']);
  for (const result of report.results) {
    assert.ok(result.status === 'passed' || result.status === 'failed');
    assert.match(result.evidence?.fixtureHash ?? '', /^[a-f0-9]{64}$/);
    assert.match(result.evidence?.seedCorpusHash ?? '', /^[a-f0-9]{64}$/);
    assert.ok(result.evidence?.measured);
    if (result.status === 'passed') assert.equal(result.evidence.measured.unresolved, 0);
  }
  assert.equal(exitCode, report.results.some((r) => r.status === 'failed') ? 1 : 0);
  return report.results;
}

interface MaskingReport {
  schemaVersion: number; status: string; count: number; candidatePassed: boolean; qualified: boolean;
  source: { fingerprint: string }; seedCorpusHash: string; durationMs: number;
  environment: { machine: string; node: string; backend: string };
  trials: { passed: boolean; complete: boolean; matched: boolean; heardTicks: Record<string, number> }[];
}
interface MaskingAudit {
  inputSha256: string; auditPassed: boolean; candidatePassed: boolean;
  checkedArms: number; checkedObservations: number; reconstructionRelativeError: number;
}

/** The audit separately replays all saved ears and checks the frozen protocol.
 * A1 is enforced by the cumulative gate graph, not inferred from this fixture. */
export function maskingLedger(bytes: Uint8Array, auditValue: unknown, runExit: number, auditExit: number, artifacts: string[]): GateResult {
  const report = JSON.parse(Buffer.from(bytes).toString('utf8')) as MaskingReport, audit = auditValue as MaskingAudit;
  assert.equal(runExit, 0); assert.equal(auditExit, 0);
  assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed');
  assert.equal(report.count, 8); assert.equal(report.trials.length, 8);
  assert.equal(report.candidatePassed, true); assert.equal(report.qualified, false);
  assert.equal(audit.auditPassed, true); assert.equal(audit.candidatePassed, true);
  assert.equal(audit.inputSha256, createHash('sha256').update(bytes).digest('hex'));
  assert.equal(audit.checkedArms, 32); assert.equal(audit.checkedObservations, 15_360);
  assert.ok(Number.isFinite(audit.reconstructionRelativeError) && audit.reconstructionRelativeError >= 0 && audit.reconstructionRelativeError <= 1e-6);
  assert.match(report.source.fingerprint, /^[a-f0-9]{64}$/); assert.match(report.seedCorpusHash, /^[a-f0-9]{64}$/);
  for (const trial of report.trials) {
    assert.equal(trial.passed, true); assert.equal(trial.complete, true); assert.equal(trial.matched, true);
    assert.equal(trial.heardTicks.silence, 0); assert.equal(trial.heardTicks.machine, 0);
    assert.equal(trial.heardTicks.mixed, 0); assert.ok(trial.heardTicks.footstep! > 0);
  }
  return { id: 'A3', status: 'passed', evidence: {
    fixtureHash: report.source.fingerprint, seedCorpusHash: report.seedCorpusHash,
    machine: report.environment.machine, browser: `not-applicable (${report.environment.node})`,
    backend: report.environment.backend, adapter: 'not-applicable', rendererKind: 'software', hardwareAccelerated: false,
    durationMs: report.durationMs, artifacts,
    measured: { footstepDetectedInSilence: true, footstepDetectedWithMachine: false, trials: 8, checkedArms: 32, checkedObservations: 15_360 },
  } };
}
