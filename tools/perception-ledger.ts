import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import type { GateResult } from './gates';
import { DIRECTION, directionCorpus } from './perception/direction-reference';

interface DirectionEstimate { resolved: boolean; errorDegrees: number | null; sourceDbAboveNoiseFloor?: number }
interface DirectionReport {
  schemaVersion: number; status: string; count: number; cachedReference: unknown;
  protocol: unknown; corpus: ReturnType<typeof directionCorpus>; source: { fingerprint: string }; seedCorpusHash: string;
  quiet: { everyFinalFieldZero: boolean; earPeak: number }; summary: unknown;
  trials: { trial: ReturnType<typeof directionCorpus>[number]; open: DirectionEstimate; echo: DirectionEstimate;
    convergence: { energyRatio: number }; translation: { steps: number; maxError: number; peak: number } }[];
  results: GateResult[];
}
interface DirectionAudit {
  inputSha256: string; summary: { trials: number; replayedObservations: number; missing: number };
  trials: { index: number; resolved: boolean; errorDegrees: number | null }[];
}

/** A completed scientific failure may contain independently passing gates.
 * Execution failures, cached references and incomplete corpora never qualify. */
export function directionLedger(bytes: Uint8Array, auditValue: unknown, exitCode: number, auditExit: number, artifacts: string[]): GateResult[] {
  const report = JSON.parse(Buffer.from(bytes).toString('utf8')) as DirectionReport, audit = auditValue as DirectionAudit;
  assert.equal(auditExit, 0); assert.equal(audit.inputSha256, createHash('sha256').update(bytes).digest('hex'));
  assert.equal(report.schemaVersion, 1); assert.equal(report.status, 'completed');
  assert.equal(report.count, 200); assert.equal(report.cachedReference, null);
  assert.deepEqual(report.protocol, DIRECTION); assert.deepEqual(report.corpus, directionCorpus()); assert.equal(report.trials.length, 200);
  assert.equal(report.seedCorpusHash, createHash('sha256').update(JSON.stringify(report.corpus)).digest('hex'));
  assert.equal(audit.summary.trials, 200); assert.equal(audit.summary.replayedObservations, 10_800); assert.equal(audit.trials.length, 200);
  assert.equal(report.results.length, 2);
  assert.deepEqual(report.results.map((r) => r.id).sort(), ['A1', 'A2']);
  for (const [index, trial] of report.trials.entries()) {
    assert.deepEqual(trial.trial, report.corpus[index]);
    for (const estimate of [trial.open, trial.echo]) {
      assert.equal(typeof estimate.resolved, 'boolean'); assert.equal(estimate.resolved, estimate.errorDegrees !== null);
      if (estimate.errorDegrees !== null) assert.ok(Number.isFinite(estimate.errorDegrees) && estimate.errorDegrees >= 0 && estimate.errorDegrees <= 180);
    }
    assert.ok(Number.isFinite(trial.open.sourceDbAboveNoiseFloor));
    assert.ok(Number.isFinite(trial.convergence.energyRatio) && trial.convergence.energyRatio >= 0);
    assert.equal(trial.translation.steps, 60); assert.ok(Number.isFinite(trial.translation.maxError) && trial.translation.maxError >= 0);
    assert.ok(Number.isFinite(trial.translation.peak) && trial.translation.peak >= 0);
    assert.equal(audit.trials[index]!.index, index); assert.equal(audit.trials[index]!.resolved, trial.echo.resolved);
    assert.equal(audit.trials[index]!.errorDegrees, trial.echo.errorDegrees);
  }
  const median = (values: number[]) => { const a = [...values].sort((a, b) => a - b), n = a.length; return n ? (a[Math.floor((n - 1) / 2)]! + a[Math.floor(n / 2)]!) / 2 : null; };
  const openMissing = report.trials.filter((t) => !t.open.resolved).length, echoMissing = report.trials.filter((t) => !t.echo.resolved).length;
  const openMedian = median(report.trials.flatMap((t) => t.open.errorDegrees === null ? [] : [t.open.errorDegrees]));
  const echoMedian = median(report.trials.flatMap((t) => t.echo.errorDegrees === null ? [] : [t.echo.errorDegrees]));
  const ratio = openMedian !== null && openMedian > 0 && echoMedian !== null ? echoMedian / openMedian : null;
  const noEchoes = report.quiet.everyFinalFieldZero === true && report.quiet.earPeak === 0 && report.trials.every((t) => t.convergence.energyRatio < DIRECTION.maxReferenceEnergyRatio && t.translation.maxError === 0 && t.translation.peak > 0);
  const minSnrDb = Math.min(...report.trials.map((t) => t.open.sourceDbAboveNoiseFloor!));
  assert.deepEqual(report.summary, { openMissing, echoMissing, openMedian, echoMedian, ratio, noEchoes, minSnrDb, complete: true });
  assert.equal(audit.summary.missing, echoMissing);
  const openPassed = noEchoes && openMissing === 0 && minSnrDb >= 10 && openMedian !== null && openMedian <= 10;
  const echoPassed = openPassed && echoMissing === 0 && ratio !== null && ratio >= 2;
  for (const result of report.results) {
    const passed = result.id === 'A1' ? openPassed : echoPassed;
    assert.equal(result.status, passed ? 'passed' : 'failed');
    assert.match(result.evidence?.fixtureHash ?? '', /^[a-f0-9]{64}$/);
    assert.equal(result.evidence!.fixtureHash, report.source.fingerprint); assert.equal(result.evidence!.seedCorpusHash, report.seedCorpusHash);
    assert.deepEqual(result.evidence!.measured, result.id === 'A1'
      ? { trials: 200, sourceDbAboveNoiseFloor: minSnrDb, noEchoes, medianErrorDegrees: openMedian, unresolved: openMissing }
      : { echoToOpenMedianRatio: ratio, matchedOpenRoomCorpus: true, unresolved: echoMissing });
  }
  assert.equal(exitCode, report.results.some((r) => r.status === 'failed') ? 1 : 0);
  return report.results.map((r) => ({ ...r, evidence: { ...r.evidence!, artifacts } }));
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
