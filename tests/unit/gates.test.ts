import { describe, expect, it } from 'vitest';
import { createVerificationReport, GATES, reportExitCode, type GateEvidence, type GateResult, type Measurement, type MobileDeviceEvidence } from '../../tools/gates';

const hash = 'a'.repeat(64);
const build = { commit: '1'.repeat(40), dirty: false, nodeVersion: 'v24.19.0', recordedAt: '2026-10-11T00:00:00.000Z' };

function evidence(measured: Record<string, Measurement>, overrides: Partial<GateEvidence> = {}): GateEvidence {
  return { fixtureHash: hash, seedCorpusHash: 'not-applicable', machine: 'synthetic contract-test fixture', browser: 'not-applicable', backend: 'node', measured, durationMs: 1, artifacts: ['synthetic-test-evidence.json'], ...overrides };
}

function foundationResults(): GateResult[] {
  return [
    { id: 'F1', status: 'passed', evidence: evidence({ lintExitCode: 0, typecheckExitCode: 0, unitExitCode: 0 }) },
    { id: 'F2', status: 'passed', evidence: evidence({ webgpuPathTested: true, webgl2PathTested: true, unsupportedPathTested: true }) },
    { id: 'F3', status: 'passed', evidence: evidence({ buildExitCode: 0, nestedPathPassed: true }) },
    { id: 'F4', status: 'passed', evidence: evidence({ browserExitCode: 0, consoleErrors: 0 }) },
    { id: 'F5', status: 'passed', evidence: evidence({ clockTestsPassed: true, rngTestsPassed: true, replaySchemaTestsPassed: true, levelSchemaTestsPassed: true }) },
    { id: 'F6', status: 'passed', evidence: evidence({ touchPortraitPassed: true, touchLandscapePassed: true, minTouchTargetCssPx: 44, horizontalOverflowCssPx: 0 }) },
    { id: 'U1', status: 'passed', evidence: evidence({ bannedMatches: 0, stringFieldsAudited: 12 }) },
    { id: 'U2', status: 'passed', evidence: evidence({ bundleBytes: 15_000_000, crossOriginRequests: 0 }) },
  ];
}

/** Intentionally fictional device records: only report validation is under test. */
function syntheticPhoneEvidence(platform: MobileDeviceEvidence['platform']): MobileDeviceEvidence {
  return { platform, browserFamily: platform === 'android' ? 'chrome' : 'safari', deviceModel: `synthetic ${platform} fixture`, osVersion: 'synthetic version', browserVersion: 'synthetic version', deviceClass: 'current-midrange', selectionRationale: 'Synthetic contract fixture, not a selected or tested phone.', observedAt: '2026-10-11T00:00:00.000Z', physicalDevice: true, emulated: false, adapter: 'synthetic phone GPU', rendererKind: 'hardware', hardwareAccelerated: true, chapters: [1, 2, 3, 4, 5, 6, 7, 8, 9], audioGestureStartPassed: true, backgroundPauseResumePassed: true, audioInterruptionRecoveryPassed: true, orientationChangesPassed: true, physicsIdenticalToPc: true, simulationRateMaintained: true, p95FrameMs: 16.7, simulationMs: 8, renderMs: 3, renderWidth: 720, renderHeight: 1280, benchmarkWarmupSeconds: 10, benchmarkMeasuredSeconds: 60, benchmarkRuns: 3, consoleErrors: 0, crossOriginRequests: 0, durationMs: 210_000, artifacts: ['synthetic-mobile-artifact.json'] };
}

/** Synthetic values exercise aggregation only; these are not physics or game results. */
function syntheticResultsForAggregationOnly(): GateResult[] {
  return GATES.map((gate) => ({
    id: gate.id,
    status: 'passed',
    evidence: evidence(Object.fromEntries(gate.criteria.map((criterion) => [criterion.metric,
      criterion.operator === 'lt' && typeof criterion.value === 'number' ? criterion.value / 2
        : criterion.operator === 'gt' && typeof criterion.value === 'number' ? criterion.value + 1
          : criterion.value,
    ])), { seedCorpusHash: hash, backend: gate.id === 'R1' ? 'webgpu' : gate.id === 'R2' ? 'webgl2' : 'cpu', hardwareAccelerated: true, targetHardware: 'intel-iris-xe', adapter: 'Intel Iris Xe', rendererKind: 'hardware', chapters: [1, 2, 3, 4, 5, 6, 7, 8, 9], mobileDevices: [syntheticPhoneEvidence('android'), syntheticPhoneEvidence('ios')] }),
  }));
}

describe('verification scope preserves the complete release contract', () => {
  it('keeps missing future gates visible and fails the default release run', () => {
    const report = createVerificationReport({ build, results: foundationResults() });
    expect(report.gates).toHaveLength(29);
    expect(report.gates.find((gate) => gate.id === 'P1')?.status).toBe('not-implemented');
    expect(report.gates.find((gate) => gate.id === 'U3')?.status).toBe('not-implemented');
    expect(report.counts.passed).toBe(8);
    expect(report.counts['not-implemented']).toBe(21);
    expect(report.releasePassed).toBe(false);
    expect(reportExitCode(report)).toBe(1);
  });

  it('can report M0 success while retaining an incomplete release and all future gates', () => {
    const report = createVerificationReport({ milestone: 'M0', build, results: foundationResults() });
    expect(report.scopePassed).toBe(true);
    expect(report.milestonePassed).toBe(true);
    expect(report.releaseStatus).toBe('incomplete');
    expect(report.gates.filter((gate) => gate.requiredInScope).map((gate) => gate.id)).toEqual(['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'U1', 'U2']);
    expect(reportExitCode(report)).toBe(0);
  });

  it('does not silently omit a required foundation gate', () => {
    const report = createVerificationReport({ milestone: 'M0', build, results: foundationResults().filter((result) => result.id !== 'F5') });
    expect(report.scopePassed).toBe(false);
    expect(report.gates.find((gate) => gate.id === 'F5')?.status).toBe('not-implemented');
  });

  it('requires all nine chapters for release even when a current milestone corpus passes', () => {
    const results = syntheticResultsForAggregationOnly().map((result) => ({ ...result, evidence: { ...result.evidence, chapters: [1, 2, 3] } }));
    const report = createVerificationReport({ milestone: 'M5', build, results });
    expect(report.scopePassed).toBe(true);
    expect(report.releasePassed).toBe(false);
    expect(report.releaseProblems.some((problem) => problem.includes('4, 5, 6, 7, 8, 9'))).toBe(true);
    expect(reportExitCode(createVerificationReport({ build, results }))).toBe(1);
  });

  it('requires a clean checkout before reporting full release success', () => {
    const results = syntheticResultsForAggregationOnly();
    expect(createVerificationReport({ build, results }).releasePassed).toBe(true);
    const report = createVerificationReport({ build: { ...build, dirty: true }, results });
    expect(report.releasePassed).toBe(false);
    expect(report.cleanCheckout).toBe(false);
    expect(reportExitCode(report)).toBe(1);
  });

  it('rejects unknown and duplicate gate IDs instead of overwriting evidence', () => {
    expect(() => createVerificationReport({ build, results: [{ id: 'invented', status: 'passed' }] })).toThrow('Unknown gate');
    expect(() => createVerificationReport({ build, results: [{ id: 'F1', status: 'failed', reason: 'first result' }, { id: 'F1', status: 'passed' }] })).toThrow('Duplicate gate');
  });
});

describe('required phone support', () => {
  it.each([
    { touchPortraitPassed: true, touchLandscapePassed: false, minTouchTargetCssPx: 44, horizontalOverflowCssPx: 0 },
    { touchPortraitPassed: true, touchLandscapePassed: true, minTouchTargetCssPx: 43.9, horizontalOverflowCssPx: 0 },
    { touchPortraitPassed: true, touchLandscapePassed: true, minTouchTargetCssPx: 44, horizontalOverflowCssPx: 1 },
  ])('rejects incomplete touch layouts or undersized targets (%j)', (measured) => {
    const results = foundationResults().map((result) => result.id === 'F6' ? { ...result, evidence: evidence(measured) } : result);
    expect(createVerificationReport({ milestone: 'M0', build, results }).scopePassed).toBe(false);
  });

  it('keeps full touch gameplay required at M3 even when emulated foundation layouts pass', () => {
    const report = createVerificationReport({ milestone: 'M3', build, results: foundationResults() });
    expect(report.gates.find((gate) => gate.id === 'F6')?.status).toBe('passed');
    expect(report.gates.find((gate) => gate.id === 'T1')).toMatchObject({ status: 'not-implemented', requiredInScope: true });
    expect(report.gates.find((gate) => gate.id === 'T2')).toMatchObject({ status: 'not-implemented', requiredInScope: false });
  });

  it('cannot claim real phone acceptance from emulation even when every measured check passes', () => {
    const results = syntheticResultsForAggregationOnly().map((result) => result.id === 'T2' ? { ...result, evidence: { ...result.evidence, mobileDevices: [syntheticPhoneEvidence('android'), { ...syntheticPhoneEvidence('ios'), physicalDevice: false, emulated: true }] } } : result);
    const report = createVerificationReport({ milestone: 'M7', build, results });
    expect(report.gates.find((gate) => gate.id === 'T2')?.status).toBe('failed');
    expect(report.releasePassed).toBe(false);
  });

  it('requires separate complete Android Chrome and iPhone Safari evidence', () => {
    const results = syntheticResultsForAggregationOnly().map((result) => result.id === 'T2' ? { ...result, evidence: { ...result.evidence, mobileDevices: [syntheticPhoneEvidence('android')] } } : result);
    const report = createVerificationReport({ build, results });
    expect(report.gates.find((gate) => gate.id === 'T2')?.reason).toContain('ios/safari: missing physical-device');
    expect(report.releasePassed).toBe(false);
  });

  it.each([
    { p95FrameMs: 16.71 },
    { chapters: [1, 2, 3] },
    { audioGestureStartPassed: false },
    { backgroundPauseResumePassed: false },
    { physicsIdenticalToPc: false },
    { simulationRateMaintained: false },
    { benchmarkMeasuredSeconds: 5 },
  ])('rejects incomplete mobile acceptance without lowering its contract (%j)', (override) => {
    const results = syntheticResultsForAggregationOnly().map((result) => result.id === 'T2' ? { ...result, evidence: { ...result.evidence, mobileDevices: [{ ...syntheticPhoneEvidence('android'), ...override }, syntheticPhoneEvidence('ios')] } } : result);
    const report = createVerificationReport({ build, results });
    expect(report.gates.find((gate) => gate.id === 'T2')?.status).toBe('failed');
    expect(report.releasePassed).toBe(false);
  });
});

describe('evidence validation', () => {
  it('rejects unmeasured pass claims and incomplete metadata', () => {
    const noEvidence = createVerificationReport({ build, results: [{ id: 'F1', status: 'passed' }] });
    expect(noEvidence.gates.find((gate) => gate.id === 'F1')?.status).toBe('failed');
    const results = foundationResults().map((result) => result.id === 'F1' ? { ...result, evidence: evidence({ lintExitCode: 0, typecheckExitCode: 0, unitExitCode: 0 }, { fixtureHash: '', artifacts: [] }) } : result);
    const report = createVerificationReport({ milestone: 'M0', build, results });
    expect(report.scopePassed).toBe(false);
    expect(report.gates.find((gate) => gate.id === 'F1')?.reason).toContain('SHA-256');
  });

  it('rejects a passing dependent when its real prerequisite failed', () => {
    const results = foundationResults().map((result) => result.id === 'F1' ? { id: 'F1', status: 'failed' as const, reason: 'Strict typecheck failed.' } : result);
    const report = createVerificationReport({ milestone: 'M0', build, results });
    expect(report.gates.find((gate) => gate.id === 'F4')?.status).toBe('failed');
    expect(report.gates.find((gate) => gate.id === 'U2')?.status).toBe('failed');
  });

  it('does not accept a threshold supplied by the caller to loosen the size gate', () => {
    const results = foundationResults().map((result) => result.id === 'U2' ? { ...result, evidence: evidence({ bundleBytes: 15_000_001, crossOriginRequests: 0 }, { threshold: 'size <= 20 MB' }) } : result);
    const report = createVerificationReport({ milestone: 'M0', build, results });
    expect(report.gates.find((gate) => gate.id === 'U2')?.status).toBe('failed');
    expect(report.scopePassed).toBe(false);
  });

  it.each([NaN, Infinity, -Infinity])('rejects a nonfinite measured duration (%s)', (durationMs) => {
    const results = foundationResults().map((result) => ({ ...result, evidence: { ...result.evidence, durationMs } }));
    expect(createVerificationReport({ milestone: 'M0', build, results }).scopePassed).toBe(false);
  });

  it('keeps strict under-1-percent edge reflection distinct from <=1-percent speed', () => {
    const results = syntheticResultsForAggregationOnly().map((result) => result.id === 'P4' ? { ...result, evidence: { ...result.evidence, measured: { normalReflectedEnergyFraction: 0.01, diagonalIncidenceDegrees: 45, diagonalReflectedEnergyFraction: 0.009 } } } : result);
    const report = createVerificationReport({ milestone: 'M1', build, results });
    expect(report.gates.find((gate) => gate.id === 'P1')?.status).toBe('passed');
    expect(report.gates.find((gate) => gate.id === 'P4')?.status).toBe('failed');
  });

  it('never turns a missing adapter into parity success', () => {
    const report = createVerificationReport({ build, results: [{ id: 'R1', status: 'environment-unavailable', reason: 'navigator.gpu.requestAdapter returned null in Chrome.' }] });
    expect(report.gates.find((gate) => gate.id === 'R1')?.status).toBe('environment-unavailable');
    expect(report.releasePassed).toBe(false);
    const missingReason = createVerificationReport({ build, results: [{ id: 'R1', status: 'environment-unavailable' }] });
    expect(missingReason.gates.find((gate) => gate.id === 'R1')?.status).toBe('failed');
  });

  it('cannot use environment skips for an unimplemented CPU gate', () => {
    const report = createVerificationReport({ build, results: [{ id: 'P1', status: 'environment-unavailable', reason: 'No CPU solver written yet.' }] });
    expect(report.gates.find((gate) => gate.id === 'P1')?.status).toBe('failed');
  });

  it('retains software parity while preventing software evidence from becoming hardware performance', () => {
    const results = syntheticResultsForAggregationOnly().map((result) => ['R1', 'R3'].includes(result.id) ? { ...result, evidence: { ...result.evidence, adapter: 'SwiftShader', rendererKind: 'software' as const, hardwareAccelerated: true } } : result);
    const report = createVerificationReport({ milestone: 'M2', build, results });
    const parity = report.gates.find((gate) => gate.id === 'R1');
    expect(parity?.status).toBe('passed');
    expect(parity?.evidence?.hardwareAccelerated).toBe(false);
    expect(report.gates.find((gate) => gate.id === 'R3')?.status).toBe('environment-unavailable');
    expect(report.scopePassed).toBe(false);
    expect(report.releasePassed).toBe(false);
    expect(results.find((result) => result.id === 'R1')?.evidence?.hardwareAccelerated).toBe(true);
  });

  it('does not hide an actual failed software benchmark as an unavailable measurement', () => {
    const results = syntheticResultsForAggregationOnly().map((result) => result.id === 'R3' ? { ...result, evidence: { ...result.evidence, adapter: 'SwiftShader', measured: { ...result.evidence?.measured, p95FrameMs: 200 } } } : result);
    const report = createVerificationReport({ milestone: 'M2', build, results });
    expect(report.gates.find((gate) => gate.id === 'R3')?.status).toBe('failed');
  });
});
