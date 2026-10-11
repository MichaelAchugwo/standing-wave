/** Section 9 is a release contract. Scoping a run never removes a contract gate. */
export const MILESTONES = ['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8'] as const;
export type Milestone = (typeof MILESTONES)[number];
export type GateStatus = 'passed' | 'failed' | 'not-implemented' | 'environment-unavailable';
export type Measurement = string | number | boolean | null;

export interface Criterion {
  metric: string;
  operator: 'eq' | 'lt' | 'lte' | 'gte' | 'gt';
  value: string | number | boolean;
  description: string;
}

export interface GateDefinition {
  id: string;
  title: string;
  firstMilestone: Milestone;
  source: string;
  prerequisites: readonly string[];
  criteria: readonly Criterion[];
  fixtureRequirements: readonly string[];
  requiresSeedCorpus: boolean;
  allowsEnvironmentUnavailable: boolean;
  requiresTargetHardware: boolean;
}

const rule = (metric: string, operator: Criterion['operator'], value: Criterion['value'], description: string): Criterion => ({ metric, operator, value, description });

function defineGate(
  id: string,
  title: string,
  firstMilestone: Milestone,
  source: string,
  prerequisites: readonly string[],
  criteria: readonly Criterion[],
  fixtureRequirements: readonly string[],
  options: Partial<Pick<GateDefinition, 'requiresSeedCorpus' | 'allowsEnvironmentUnavailable' | 'requiresTargetHardware'>> = {},
): GateDefinition {
  return { id, title, firstMilestone, source, prerequisites, criteria, fixtureRequirements, requiresSeedCorpus: false, allowsEnvironmentUnavailable: false, requiresTargetHardware: false, ...options };
}

export const GATES: readonly GateDefinition[] = [
  defineGate('F1', 'Toolchain checks', 'M0', 'M0.3 / M0.7', [], [
    rule('lintExitCode', 'eq', 0, 'ESLint completes successfully.'),
    rule('typecheckExitCode', 'eq', 0, 'Strict TypeScript checking completes successfully.'),
    rule('unitExitCode', 'eq', 0, 'The actual unit suite completes successfully.'),
  ], ['Lockfile and source hash; Node and npm versions; executed commands and test counts.']),
  defineGate('F2', 'Real graphics capability detection', 'M0', 'M0.4 / M0.5', ['F1'], [
    rule('webgpuPathTested', 'eq', true, 'WebGPU detection, actual compute/readback when available, and failure handling are tested.'),
    rule('webgl2PathTested', 'eq', true, 'WebGL2 detection, actual float draw/readback when available, and failure handling are tested.'),
    rule('unsupportedPathTested', 'eq', true, 'Neither-supported behavior is tested and has a friendly message.'),
  ], ['Browser versions, adapter names, software/hardware classification, device/readback results, and forced-backend tests.']),
  defineGate('F3', 'Static build and nested hosting', 'M0', 'M0.4 / M0.8', ['F1'], [
    rule('buildExitCode', 'eq', 0, 'The production static build succeeds.'),
    rule('nestedPathPassed', 'eq', true, 'The real production build starts below a nested static base path.'),
  ], ['Built artifact hash, static serving command, tested base path, and browser evidence.']),
  defineGate('F4', 'Foundation browser smoke', 'M0', 'M0.7', ['F2', 'F3'], [
    rule('browserExitCode', 'eq', 0, 'The actual foundation Playwright suite succeeds.'),
    rule('consoleErrors', 'eq', 0, 'There are zero console errors or uncaught page exceptions.'),
  ], ['Browser test names and results; console/page-error records. This does not satisfy U3 campaign coverage.']),
  defineGate('F5', 'Deterministic foundations and schemas', 'M0', 'M0.6', ['F1'], [
    rule('clockTestsPassed', 'eq', true, 'Integer clock tests demonstrate exact steps, snapshot restoration and overflow rejection.'),
    rule('rngTestsPassed', 'eq', true, 'Seeded RNG tests demonstrate reproducibility and state restoration.'),
    rule('replaySchemaTestsPassed', 'eq', true, 'Replay/input validation accepts valid recordings and rejects malformed data.'),
    rule('levelSchemaTestsPassed', 'eq', true, 'Level/material schema validation rejects invalid geometry and material data.'),
  ], ['Exact executed test names, seed examples, invalid-input fixtures, and source hash.']),
  defineGate('F6', 'Phone foundation', 'M0', 'User requirement: PC and phones / M0', ['F3', 'F4'], [
    rule('touchPortraitPassed', 'eq', true, 'The actual emulated portrait touch layout and start-button test passes.'),
    rule('touchLandscapePassed', 'eq', true, 'The actual emulated landscape touch layout and start-button test passes.'),
    rule('minTouchTargetCssPx', 'gte', 44, 'Every touch target is at least 44 CSS pixels in both dimensions.'),
    rule('horizontalOverflowCssPx', 'eq', 0, 'Neither phone orientation has horizontal document overflow.'),
  ], ['Emulated phone viewport, orientation, touch events, measured target rectangles and document/client widths; screenshots and browser test results.', 'Emulation validates the foundation only; it cannot supply T2 physical-device evidence.']),
  defineGate('P1', 'Wave speed', 'M1', '9.1', ['F5'], [
    rule('minPeakWavelengthCells', 'gte', 20, 'A pulse has peak wavelength at least 20 cells, including an exactly-20-cell case.'),
    rule('includesTwentyCellPulse', 'eq', true, 'The frozen fixture includes the lower boundary of exactly 20 cells.'),
    rule('axisRelativeError', 'lte', 0.01, 'Axis speed is within 1% of configured speed.'),
    rule('diagonalRelativeError', 'lte', 0.01, 'Diagonal speed is within 1% of configured speed.'),
  ], ['Grid, dt, configured speed, pulse spectrum, axis/diagonal probes, transport metric, fit uncertainty, and arrival traces.']),
  defineGate('P2', 'Double slit', 'M1', '9.1', ['P1'], [
    rule('arcOverSlitSpacing', 'gte', 10, 'Measurement arc is at least 10 times slit spacing away.'),
    rule('measuredNoncentralOrders', 'eq', 4, 'Measure m=1 and m=2 on both sides.'),
    rule('maxSinThetaRelativeError', 'lte', 0.03, 'Every measured first/second maximum agrees with sin(theta)=m*lambda/d within 3%.'),
  ], ['Wavelength, slit dimensions/spacing, arc radius, aperture geometry, peak fitting, expected/measured angles for both signs and orders.']),
  defineGate('P3', 'Pipe forest transmission', 'M1', '9.1', ['P1'], [
    rule('squareLattice', 'eq', true, 'Pipes form a square lattice.'),
    rule('rigidPipes', 'eq', true, 'Pipes use rigid boundaries.'),
    rule('rows', 'gte', 6, 'The lattice is at least six rows deep.'),
    rule('dipCenterRelativeError', 'lte', 0.2, 'Transmission-dip center is within +/-20% of c/(2a), whose wavelength is 2a.'),
    rule('referenceFrequencyRatio', 'eq', 0.6, 'Comparison frequency is 0.6 times c/(2a).'),
    rule('dipDepthDb', 'gte', 10, 'The dip is at least 10 dB deeper than the comparison transmission.'),
  ], ['Spacing a, radius, rows/columns, sweep frequencies, aperture power, no-lattice normalization, windows, and complete transmission curve.']),
  defineGate('P4', 'Absorbing edges', 'M1', '9.1', ['P1'], [
    rule('normalReflectedEnergyFraction', 'lt', 0.01, 'Reflected energy is under 1% at normal incidence.'),
    rule('diagonalIncidenceDegrees', 'eq', 45, 'The second incidence angle is 45 degrees.'),
    rule('diagonalReflectedEnergyFraction', 'lt', 0.01, 'Reflected energy is under 1% at 45-degree incidence.'),
  ], ['Absorbing coefficients/width, pulse spectrum, incident/reflected energy windows or flux/reference-domain method, and both energy traces.']),
  defineGate('P5', 'Long-run stability', 'M1', '9.1', ['F5'], [
    rule('steps', 'gte', 100_000, 'Run at least 100,000 steps.'),
    rule('closedRigidBox', 'eq', true, 'Use a closed rigid box.'),
    rule('absorption', 'eq', 0, 'No absorption is present.'),
    rule('initialEnergy', 'gt', 0, 'The initial state is nonzero.'),
    rule('energyDriftFraction', 'lt', 0.01, 'Total energy drifts under 1%.'),
    rule('upwardTrend', 'eq', false, 'There is no upward energy trend under the frozen trend procedure.'),
    rule('nonFiniteValues', 'eq', 0, 'No NaN or infinite state occurs, with assertions enabled.'),
  ], ['Nonzero initial condition, energy invariant derivation, separately reported physical energy, predeclared trend method, full-run finite assertions, and energy series.']),
  defineGate('P6', 'Material reflection', 'M1', '9.1', ['P1'], [
    rule('stoneAmplitudeReflection', 'gte', 0.9, 'Normal-incidence stone pressure-amplitude reflection is at least 0.9.'),
    rule('mossAmplitudeReflection', 'lte', 0.3, 'Normal-incidence moss pressure-amplitude reflection is at most 0.3.'),
    rule('allMeasuredValuesDocumented', 'eq', true, 'Document every measured material value.'),
  ], ['Material coefficient/version hash, incident and reflected pressure amplitudes, normal-incidence geometry, wavelengths, and published measurements.']),
  ...(['webgpu', 'webgl2'] as const).map((backend, index) => defineGate(`R${String(index + 1)}`, `${backend} CPU parity`, 'M2', '9.4', ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'], [
    rule('steps', 'eq', 1_000, 'Compare after 1,000 steps of a standard scene.'),
    rule('cpuReferencePeak', 'gt', 0, 'Normalize against a fixed nonzero CPU reference peak amplitude.'),
    rule('maxRelativeError', 'lte', 0.001, 'Maximum GPU/CPU difference is at most 0.1% of peak amplitude.'),
    rule('backend', 'eq', backend, `Measure ${backend} separately.`),
  ], ['Standard-scene hash, common coefficients/source schedule, state layout, reference-peak definition, maximum-error location, browser and actual adapter.', 'If no adapter is available, include attempted configuration and failure reason; never mark that as passed.'], { allowsEnvironmentUnavailable: true })),
  defineGate('R3', 'Target performance', 'M2', '9.4 / section 3', ['R1', 'R2'], [
    rule('p95FrameMs', 'lte', 16.7, 'p95 total frame time is at most 16.7 ms (60 fps target).'),
    rule('canvasWidth', 'eq', 1_920, 'Render at 1080p width.'),
    rule('canvasHeight', 'eq', 1_080, 'Render at 1080p height.'),
    rule('simulationMs', 'gte', 0, 'Report measured simulation time per frame and timing-method limits.'),
    rule('renderMs', 'gte', 0, 'Report measured render time per frame and timing-method limits.'),
    rule('simulationRateMaintained', 'eq', true, 'No skipped steps, slowed time, sustained backlog or increased sensor latency.'),
  ], ['Export from /bench.html; full representative domain, attribution, sources, sensors, material changes, fixed source schedule, backend and rendering tier.', '10-second warm-up and 60-second measured play, three recorded runs per backend/tier; p50/p95/p99, missed deadlines, readback latency, audio underruns, CPU submission and available GPU timing.', 'Record local SwiftShader measurements separately from verified Intel Iris Xe or Apple M1 class hardware evidence.'], { requiresTargetHardware: true }),
  defineGate('A1', 'Open-room direction', 'M4', '9.2', ['P1', 'P4'], [
    rule('trials', 'eq', 200, 'Run 200 open-room trials.'),
    rule('sourceDbAboveNoiseFloor', 'gte', 10, 'The one source is at least 10 dB above the measured noise floor.'),
    rule('noEchoes', 'eq', true, 'The open room has no echoes.'),
    rule('medianErrorDegrees', 'lte', 10, 'Median direction error is at most 10 degrees.'),
  ], ['Frozen 200-trial CPU corpus, source strengths/locations, noise floor, ear spacing, head orientation, estimates and angular errors.'], { requiresSeedCorpus: true }),
  defineGate('A2', 'Echo confusion', 'M4', '9.2', ['A1'], [
    rule('echoToOpenMedianRatio', 'gte', 2, 'Echo-hall median error is at least twice open-room median error.'),
    rule('matchedOpenRoomCorpus', 'eq', true, 'Use matched conditions and the unchanged open-room perception algorithm.'),
  ], ['Matched echo-hall/open-room corpus and both median errors; no artificial degradation of open-room estimates.'], { requiresSeedCorpus: true }),
  defineGate('A3', 'Machine masking', 'M4', '9.2', ['A1'], [
    rule('footstepDetectedInSilence', 'eq', true, 'The footstep is detected in silence.'),
    rule('footstepDetectedWithMachine', 'eq', false, 'The same footstep is undetected next to a loud machine.'),
  ], ['Identical footstep schedule/strength, physical machine source, CPU ear samples, noise floor and decisions.'], { requiresSeedCorpus: true }),
  defineGate('A4', 'Lattice hearing', 'M4', '9.2', ['P3', 'A1'], [
    rule('dipFrequencyDetected', 'eq', false, 'Sound behind the lattice at the measured dip frequency is undetected.'),
    rule('comparisonFrequencyRatio', 'eq', 0.6, 'Comparison is at 0.6 times that dip frequency.'),
    rule('comparisonFrequencyDetected', 'eq', true, 'The otherwise identical sound at the comparison frequency is detected.'),
  ], ['P3 lattice hash and measured dip, identical source strength/position, CPU ear samples and common detector thresholds.'], { requiresSeedCorpus: true }),
  defineGate('A5', 'Monster honesty', 'M4', '9.2', ['F1', 'F5'], [
    rule('forbiddenImports', 'eq', 0, 'Perception/behavior never import player position or other privileged state.'),
    rule('privilegedInputs', 'eq', 0, 'They never receive privileged state through values, references or callbacks.'),
    rule('counterfactualPassed', 'eq', true, 'Identical ears, own state and navigation replies yield identical decisions under hidden-player changes.'),
  ], ['Dependency graph, runtime schema/object-boundary checks, counterfactual fixtures, and restricted navigation contract.']),
  defineGate('G1', 'Every level solution', 'M3', '9.3', ['F5', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6'], [
    rule('uncoveredShippedLevels', 'eq', 0, 'Every shipped level has an ordinary-input solution replay; sandbox at M3, chapters 1-3 at M5 and 1-9 at M6.'),
    rule('incompleteSolutions', 'eq', 0, 'Every solution completes its level.'),
    rule('huntEntries', 'eq', 0, 'No solution allows the monster to enter hunt.'),
  ], ['Shipped-level inventory, ordinary input logs, solver/content hashes, seed corpus, completion ticks and monster state trace for every level.'], { requiresSeedCorpus: true }),
  defineGate('G2', 'Reckless bot', 'M5', '9.3', ['A1', 'A2', 'A3', 'A4', 'A5', 'G1'], [
    rule('minRunsPerChapter', 'gte', 100, 'Run 100 seeded trials per eligible chapter.'),
    rule('minCatchFractionPerChapter', 'gte', 0.9, 'At least 90% are caught in each chapter 2-9 once shipped.'),
    rule('uncoveredEligibleChapters', 'eq', 0, 'Include chapters 2-3 at M5 and chapters 2-9 at M6; chapter 1 is exempt.'),
    rule('clapIntervalSeconds', 'eq', 1, 'Clap every second.'),
    rule('fullSpeed', 'eq', true, 'The bot runs at full speed using generic progressing navigation.'),
  ], ['Frozen 100-seed corpus, generic bot policy, routes, predeclared timeouts, per-seed outcome and per-chapter catch count; keep failed seeds.'], { requiresSeedCorpus: true }),
  defineGate('G3', 'Frozen bot', 'M5', '9.3', ['A5', 'G1'], [
    rule('catches', 'eq', 0, 'A frozen bot that never moves or makes sound is never caught in the declared corpus.'),
    rule('movementOrSourceActions', 'eq', 0, 'The frozen bot issues no movement or sound actions.'),
    rule('uncoveredShippedLevels', 'eq', 0, 'All shipped levels are covered.'),
  ], ['Starts/checkpoints, full relevant ambient cycles, trial durations, CPU input/state traces and outcomes; no idle identity exemption.', 'Finite corpus evidence does not resolve the separate universal unheard-player fairness rule; that design contract must remain explicit.'], { requiresSeedCorpus: true }),
  defineGate('G4', 'CPU replay determinism', 'M3', '9.3', ['F5', 'G1'], [
    rule('hashMismatches', 'eq', 0, 'Identical seed and inputs produce identical full relevant final state hashes.'),
    rule('freshProcesses', 'gte', 2, 'Compare runs from at least two fresh processes.'),
    rule('uncoveredShippedLevels', 'eq', 0, 'Cover every shipped level.'),
  ], ['Replay and seed hashes; field/auxiliary buffers, materials, entities, AI memory, inventory, timers, mechanisms, RNG and replay position in hash; CPU backend.'], { requiresSeedCorpus: true }),
  defineGate('T1', 'Complete touch gameplay', 'M3', 'User requirement: PC and phones / M3', ['F6', 'G1', 'G4'], [
    rule('touchVerbsPassed', 'eq', 7, 'All seven ordinary gameplay verbs work through touch: move, sneak, run, clap, hum/pitch, throw/aim and interact.'),
    rule('pointerCancellationPassed', 'eq', true, 'Pointer cancellation and lost capture release held controls without stuck actions.'),
    rule('simultaneousGesturesPassed', 'eq', true, 'Supported simultaneous gestures work, including movement combined with an action.'),
    rule('ordinaryInputReplayEquivalent', 'eq', true, 'Equivalent touch and keyboard/mouse actions create equivalent ordinary-input replays and CPU outcomes.'),
    rule('physicsIdenticalAcrossDevices', 'eq', true, 'A level uses the same fixed simulation grid, timestep, sources and gameplay on PC and phones.'),
  ], ['Seven-verb touch trace, simultaneous pointer IDs, pointercancel/lostpointercapture sequences, orientation changes and normal command-queue recordings.', 'Matching CPU replay/input hashes and outcomes; no touch-only win commands or device-specific physics.'], { requiresSeedCorpus: true }),
  defineGate('T2', 'Real phone release acceptance', 'M7', 'User requirement: current midrange Android Chrome and iPhone Safari', ['T1', 'G1', 'G2', 'G3', 'G4', 'U1', 'U2', 'U3'], [
    rule('androidChromeAccepted', 'eq', true, 'A named actual current midrange Android phone running Chrome passes the complete acceptance corpus.'),
    rule('iphoneSafariAccepted', 'eq', true, 'A named actual current midrange iPhone running Safari passes the complete acceptance corpus.'),
    rule('physicsIdenticalAcrossDevices', 'eq', true, 'Simulation resolution and gameplay remain identical to PC; only rendering quality may adapt.'),
  ], ['Separate physical-device records for Android Chrome and iPhone Safari: exact model, OS/browser versions, dated current-midrange selection rationale, hardware renderer and artifact references.', 'Chapters 1-9 complete on each phone, tap-start audio, background/foreground pause-resume, audio interruption recovery, orientation changes, zero console errors and no cross-origin runtime requests.', 'Each actual phone meets unchanged 60 fps / p95 <=16.7 ms on the representative complete workload; record render dimensions, simulation/render timing and fixed-rate/latency evidence. Emulation, desktop WebKit and SwiftShader cannot satisfy this gate.'], { requiresSeedCorpus: true, allowsEnvironmentUnavailable: true }),
  defineGate('U1', 'Player language', 'M0', '9.4 / section 5', ['F3'], [
    rule('bannedMatches', 'eq', 0, 'Built UI strings and level text contain none of: wave, frequency, Hz, resonance, diffraction, interference, band gap, decibel.'),
    rule('stringFieldsAudited', 'gte', 1, 'Audit real built player text, including captions, accessibility and debug/lab labels.'),
  ], ['Built string catalog and level-text inventory; exempt only the exact title field, not arbitrary matching strings.']),
  defineGate('U2', 'Size and network', 'M0', '9.4', ['F3', 'F4'], [
    rule('bundleBytes', 'lte', 15_000_000, 'The complete deployable bundle is at most 15 MB.'),
    rule('crossOriginRequests', 'eq', 0, 'No runtime network requests except same-origin assets; bundle every dependency.'),
  ], ['Built file/byte inventory, initial compressed transfer when measured, browser runtime request log, and origin.']),
  defineGate('U3', 'Full campaign console', 'M5', '9.4', ['G1', 'F4'], [
    rule('consoleErrors', 'eq', 0, 'Zero console errors or uncaught page exceptions in the full Playwright campaign run.'),
    rule('uncoveredRequiredChapters', 'eq', 0, 'Run chapters 1-3 at M5 and extend to every chapter once M6 lands.'),
  ], ['Ordinary-input browser replay for each required chapter, completion evidence, all console/page-error records and browser versions.'], { requiresSeedCorpus: true }),
];

export interface MobileDeviceEvidence {
  platform: 'android' | 'ios';
  browserFamily: 'chrome' | 'safari';
  deviceModel: string;
  osVersion: string;
  browserVersion: string;
  deviceClass: 'current-midrange';
  selectionRationale: string;
  observedAt: string;
  physicalDevice: boolean;
  emulated: boolean;
  adapter: string;
  rendererKind: 'software' | 'hardware' | 'unknown';
  hardwareAccelerated: boolean;
  chapters: readonly number[];
  audioGestureStartPassed: boolean;
  backgroundPauseResumePassed: boolean;
  audioInterruptionRecoveryPassed: boolean;
  orientationChangesPassed: boolean;
  physicsIdenticalToPc: boolean;
  simulationRateMaintained: boolean;
  p95FrameMs: number;
  simulationMs: number;
  renderMs: number;
  renderWidth: number;
  renderHeight: number;
  benchmarkWarmupSeconds: number;
  benchmarkMeasuredSeconds: number;
  benchmarkRuns: number;
  consoleErrors: number;
  crossOriginRequests: number;
  durationMs: number;
  artifacts: readonly string[];
}

export interface GateEvidence {
  fixtureHash?: string;
  seedCorpusHash?: string;
  machine?: string;
  browser?: string;
  backend?: string;
  measured?: Readonly<Record<string, Measurement>>;
  /** Descriptive only. The immutable gate criteria above own the thresholds. */
  threshold?: string;
  durationMs?: number;
  artifacts?: readonly string[];
  hardwareAccelerated?: boolean;
  targetHardware?: 'intel-iris-xe' | 'apple-m1';
  adapter?: string;
  rendererKind?: 'software' | 'hardware' | 'unknown';
  /** Actual completed chapter numbers, never inferred from current scope. */
  chapters?: readonly number[];
  mobileDevices?: readonly MobileDeviceEvidence[];
}

export interface GateResult {
  id: string;
  status: GateStatus;
  reason?: string;
  evidence?: GateEvidence;
}

export interface BuildIdentity {
  commit: string;
  dirty: boolean;
  nodeVersion: string;
  recordedAt: string;
}

export interface ReportGate extends GateResult {
  title: string;
  firstMilestone: Milestone;
  source: string;
  requiredInScope: boolean;
  criteria: readonly Criterion[];
  prerequisites: readonly string[];
}

export interface VerificationReport {
  schemaVersion: 1;
  scope: Milestone | 'release';
  build: BuildIdentity;
  gates: readonly ReportGate[];
  counts: Record<GateStatus, number>;
  scopePassed: boolean;
  milestonePassed: boolean;
  releasePassed: boolean;
  releaseStatus: 'passed' | 'incomplete';
  cleanCheckout: boolean;
  problems: readonly string[];
  releaseProblems: readonly string[];
}

function criterionPasses(criterion: Criterion, observed: Measurement | undefined): boolean {
  if (typeof observed === 'number' && !Number.isFinite(observed)) return false;
  if (criterion.operator === 'eq') return observed === criterion.value;
  if (typeof observed !== 'number' || typeof criterion.value !== 'number') return false;
  switch (criterion.operator) {
    case 'lt': return observed < criterion.value;
    case 'lte': return observed <= criterion.value;
    case 'gte': return observed >= criterion.value;
    case 'gt': return observed > criterion.value;
  }
}

const sha256 = /^[a-f0-9]{64}$/i;

function softwareEvidence(evidence: GateEvidence): boolean {
  return evidence.rendererKind === 'software' || /swiftshader|software|basic render|warp/i.test(`${evidence.machine ?? ''} ${evidence.browser ?? ''} ${evidence.backend ?? ''} ${evidence.adapter ?? ''}`);
}

function evidenceProblems(gate: GateDefinition, evidence: GateEvidence | undefined): string[] {
  if (!evidence) return ['Missing evidence.'];
  const problems: string[] = [];
  if (!evidence.fixtureHash || !sha256.test(evidence.fixtureHash)) problems.push('Missing SHA-256 fixture/build-input hash.');
  if (!evidence.seedCorpusHash || !(sha256.test(evidence.seedCorpusHash) || (!gate.requiresSeedCorpus && evidence.seedCorpusHash === 'not-applicable'))) problems.push('Missing seed-corpus hash (or permitted not-applicable marker).');
  for (const name of ['machine', 'browser', 'backend'] as const) {
    if (!evidence[name]?.trim()) problems.push(`Missing ${name} identity; use an explicit not-applicable value if appropriate.`);
  }
  if (evidence.durationMs === undefined || !Number.isFinite(evidence.durationMs) || evidence.durationMs < 0) problems.push('Missing finite nonnegative duration.');
  if (!evidence.artifacts?.length || evidence.artifacts.some((path) => !path.trim())) problems.push('Missing artifact locations.');
  for (const criterion of gate.criteria) {
    if (!criterionPasses(criterion, evidence.measured?.[criterion.metric])) problems.push(`${criterion.metric}: ${criterion.description}`);
  }
  if (gate.id === 'T2') problems.push(...mobileEvidenceProblems(evidence.mobileDevices));
  return problems;
}

function mobileEvidenceProblems(devices: readonly MobileDeviceEvidence[] | undefined): string[] {
  const problems: string[] = [];
  for (const [platform, browserFamily] of [['android', 'chrome'], ['ios', 'safari']] as const) {
    const matches = devices?.filter((device) => device.platform === platform && device.browserFamily === browserFamily) ?? [];
    const label = `${platform}/${browserFamily}`;
    if (matches.length === 0) {
      problems.push(`${label}: missing physical-device acceptance evidence.`);
      continue;
    }
    for (const device of matches) {
      if (!device.physicalDevice || device.emulated || device.rendererKind !== 'hardware' || !device.hardwareAccelerated || softwareEvidence({ adapter: device.adapter, rendererKind: device.rendererKind })) problems.push(`${label}: requires an actual hardware-accelerated phone; emulation/software cannot pass.`);
      for (const field of ['deviceModel', 'osVersion', 'browserVersion', 'selectionRationale', 'adapter'] as const) {
        if (!device[field]?.trim()) problems.push(`${label}: missing ${field}.`);
      }
      if (device.deviceClass !== 'current-midrange' || !Number.isFinite(Date.parse(device.observedAt))) problems.push(`${label}: missing dated current-midrange device selection evidence.`);
      if ([1, 2, 3, 4, 5, 6, 7, 8, 9].some((chapter) => !device.chapters.includes(chapter))) problems.push(`${label}: every chapter 1-9 must complete on this phone.`);
      for (const field of ['audioGestureStartPassed', 'backgroundPauseResumePassed', 'audioInterruptionRecoveryPassed', 'orientationChangesPassed', 'physicsIdenticalToPc', 'simulationRateMaintained'] as const) {
        if (device[field] !== true) problems.push(`${label}: ${field} did not pass.`);
      }
      if (!Number.isFinite(device.p95FrameMs) || device.p95FrameMs < 0 || device.p95FrameMs > 16.7) problems.push(`${label}: p95 frame time must be <=16.7 ms; no reduced mobile frame-rate target.`);
      for (const field of ['simulationMs', 'renderMs'] as const) {
        if (!Number.isFinite(device[field]) || device[field] < 0) problems.push(`${label}: missing finite nonnegative ${field}.`);
      }
      for (const field of ['renderWidth', 'renderHeight', 'durationMs'] as const) {
        if (!Number.isFinite(device[field]) || device[field] <= 0) problems.push(`${label}: missing positive ${field}.`);
      }
      if (!Number.isFinite(device.benchmarkWarmupSeconds) || device.benchmarkWarmupSeconds < 10 || !Number.isFinite(device.benchmarkMeasuredSeconds) || device.benchmarkMeasuredSeconds < 60 || !Number.isInteger(device.benchmarkRuns) || device.benchmarkRuns < 3) problems.push(`${label}: benchmark needs at least 10 seconds warm-up, 60 seconds measured and three runs.`);
      if (device.consoleErrors !== 0 || device.crossOriginRequests !== 0) problems.push(`${label}: browser errors and cross-origin runtime requests must both be zero.`);
      if (!device.artifacts?.length || device.artifacts.some((path) => !path.trim())) problems.push(`${label}: missing device-specific artifact locations.`);
    }
  }
  return problems;
}

/** Validate evidence and aggregate the full manifest, including future gates. */
export function createVerificationReport(input: {
  milestone?: Milestone;
  build: BuildIdentity;
  results: readonly GateResult[];
}): VerificationReport {
  if (input.milestone !== undefined && !MILESTONES.includes(input.milestone)) throw new Error(`Unknown milestone: ${String(input.milestone)}`);
  const knownIds = new Set(GATES.map((gate) => gate.id));
  const supplied = new Map<string, GateResult>();
  for (const result of input.results) {
    if (!knownIds.has(result.id)) throw new Error(`Unknown gate: ${result.id}`);
    if (supplied.has(result.id)) throw new Error(`Duplicate gate result: ${result.id}`);
    if (!['passed', 'failed', 'not-implemented', 'environment-unavailable'].includes(result.status)) throw new Error(`Unknown gate status for ${result.id}.`);
    supplied.set(result.id, result);
  }
  const problems: string[] = [];
  const gates = GATES.map((definition): ReportGate => {
    const provided = supplied.get(definition.id);
    const result: GateResult = provided ? { ...provided } : { id: definition.id, status: 'not-implemented', reason: 'No implementation result was supplied; the contract remains outstanding.' };
    if (result.evidence && softwareEvidence(result.evidence)) result.evidence = { ...result.evidence, hardwareAccelerated: false, rendererKind: 'software' };
    if (result.status === 'passed') {
      const invalid = evidenceProblems(definition, result.evidence);
      if (invalid.length > 0) {
        result.status = 'failed';
        result.reason = `Evidence rejected: ${invalid.join(' ')}`;
      } else if (definition.requiresTargetHardware && (result.evidence?.hardwareAccelerated !== true || result.evidence.targetHardware === undefined)) {
        result.status = 'environment-unavailable';
        result.reason = 'Local measurements are retained, but verified Intel Iris Xe or Apple M1 class hardware evidence is missing. Software results cannot prove target performance.';
      }
    }
    if (result.status === 'environment-unavailable' && !definition.allowsEnvironmentUnavailable && !definition.requiresTargetHardware) {
      result.status = 'failed';
      result.reason = `This gate does not permit environment-unavailable as a substitute for an implemented check. ${result.reason ?? ''}`.trim();
    }
    if (result.status !== 'passed' && !result.reason?.trim()) {
      result.status = 'failed';
      result.reason = 'A non-passing result requires a specific reason.';
    }
    return { ...result, title: definition.title, firstMilestone: definition.firstMilestone, source: definition.source, criteria: definition.criteria, prerequisites: definition.prerequisites, requiredInScope: input.milestone === undefined || MILESTONES.indexOf(definition.firstMilestone) <= MILESTONES.indexOf(input.milestone) };
  });
  // Iterate to a fixed point: declarations need not be ordered by dependency.
  const byId = new Map(gates.map((gate) => [gate.id, gate]));
  let changed: boolean;
  do {
    changed = false;
    for (const gate of gates) {
      if (gate.status !== 'passed') continue;
      const unmet = gate.prerequisites.filter((id) => byId.get(id)?.status !== 'passed');
      if (unmet.length > 0) {
        gate.status = 'failed';
        gate.reason = `Required prerequisite gates did not pass: ${unmet.join(', ')}.`;
        changed = true;
      }
    }
  } while (changed);
  const counts: Record<GateStatus, number> = { passed: 0, failed: 0, 'not-implemented': 0, 'environment-unavailable': 0 };
  for (const gate of gates) {
    counts[gate.status] += 1;
    if (gate.status !== 'passed' && gate.requiredInScope) problems.push(`${gate.id}: ${gate.reason ?? gate.status}`);
  }
  const releaseProblems = gates.filter((gate) => gate.status !== 'passed').map((gate) => `${gate.id}: ${gate.reason ?? gate.status}`);
  for (const id of ['G1', 'G2', 'G3', 'G4', 'U3']) {
    const covered = byId.get(id)?.evidence?.chapters ?? [];
    const required = id === 'G2' ? [2, 3, 4, 5, 6, 7, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const missing = required.filter((chapter) => !covered.includes(chapter));
    if (missing.length > 0) releaseProblems.push(`${id}: full-release chapter evidence missing for ${missing.join(', ')}.`);
  }
  if (input.build.dirty) releaseProblems.push('Full release requires verification from a clean checkout.');
  const releasePassed = releaseProblems.length === 0;
  const scopePassed = input.milestone === undefined ? releasePassed : gates.filter((gate) => gate.requiredInScope).every((gate) => gate.status === 'passed');
  return { schemaVersion: 1, scope: input.milestone ?? 'release', build: input.build, gates, counts, scopePassed, milestonePassed: input.milestone !== undefined && scopePassed, releasePassed, releaseStatus: releasePassed ? 'passed' : 'incomplete', cleanCheckout: !input.build.dirty, problems, releaseProblems };
}

/** A scoped success is explicitly not a release success. Default scope is release. */
export function reportExitCode(report: VerificationReport): 0 | 1 {
  return report.scopePassed ? 0 : 1;
}
