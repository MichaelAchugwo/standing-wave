import { SeededRng } from '../core/rng';
import { Hearing, type HearingObservation } from './perception';
import { parseEarFrame, parsePose, parseRouteReply, wrapAngle, type Pose, type RouteRequest } from './contracts';
import { dataObject } from './contracts';
import { booleanAt, integerAt, numberAt } from '../core/validation';

export type MonsterMode = 'sleep' | 'listen' | 'investigate' | 'hunt' | 'search' | 'return';
interface Point { x: number; y: number }
interface Memory { x: number; y: number; uncertainty: number; heardStep: number }
/** One continuous heard sound. Its belief keeps the nearest loudness estimate
 * and the most trustworthy bearing instead of the latest trailing tick. */
interface Episode {
  start: number; last: number; distance: number;
  bearing: number | null; ambiguous: boolean; confidence: number; uncertainty: number;
  pose: Pose;
}
interface Search { probes: Point[]; index: number; phase: 'walk' | 'hold'; phaseStep: number; holdHeading: number }
export interface MonsterIntent {
  mode: MonsterMode; velocity: { x: number; y: number }; headHeading: number;
  attack: boolean; tell: MonsterMode | null; route: RouteRequest | null; hearing: HearingObservation;
}

/** Behaviour timing in acoustic steps (840 per simulated second). */
export const BEHAVIOR = Object.freeze({
  onsetSpacing: 168, huntAlert: 3, maxAlert: 4, alertDecay: 5040,
  listenHold: 1008, listenTurnAt: 168, listenTurn: 0.65,
  huntTimeout: 2100, quietTimeout: 2520, attackDelay: 294,
  routeRefresh: 168, waypointReach: 0.04, huntSpeed: 2.6, walkSpeed: 1.1,
  // A moving body masks its own ears. Stop after each leg for the 210-step
  // self-noise tail plus a full stable hearing window, then continue.
  investigateLeg: 1344, huntLeg: 1008, pause: 462,
  // Search walks to its own belief, the unresolved mirror and seeded nearby
  // points, holding still to listen at each before giving up.
  searchProbes: 3, searchLeg: 1260, searchHold: 588, searchLimit: 4620, probeNear: 0.5, probeMin: 0.8, probeSpread: 0.8,
  // Investigation walks to the believed source and listens there before
  // searching; a quiet investigation that cannot arrive still ends.
  arriveNear: 0.3, investigateLimit: 5040,
  // A return that cannot reach home (for example, blocked in a doorway) ends by
  // elapsed time alone: the creature settles where it is. No sense of touch.
  // The budget comes from its own distance home when it turns back: twice the
  // straight walking time plus four seconds, and never under eight seconds.
  returnLimit: 6720, returnMargin: 3360,
});

const point = (value: unknown, path: string): Point => { const p = dataObject(value, path, ['x', 'y']); return { x: numberAt(p.x, `${path}.x`), y: numberAt(p.y, `${path}.y`) }; };

/** The world supplies only owned ear data/pose and a data-only reply to a route
 * this agent requested. Contact, source attribution and player state never enter. */
export class BlindMonster {
  private hearing = new Hearing();
  private readonly rng: SeededRng;
  private readonly home: Pose;
  private mode: MonsterMode = 'sleep';
  private modeStep = 0;
  private lastHeard = 0;
  private lastOnset = -840;
  private alert = 0;
  private alertStep = 0;
  private memory: Memory | null = null;
  private mirror: Point | null = null;
  private episode: Episode | null = null;
  private requestId = 0;
  private routeAt = -840;
  private waypoint: Point | null = null;
  private arrived = false;
  private legStep = 0;
  private pauseUntil = -1;
  private pauseHeading = 0;
  private arrivedAt = -1;
  private arrivedEpisode = -1;
  private returnDeadline = -1;
  private search: Search | null = null;
  private scanSign: number;
  private listenHeading: number;

  constructor(home: Pose, seed: number) { this.home = parsePose(home); this.listenHeading = this.home.heading; this.rng = new SeededRng(seed); this.scanSign = this.rng.int(0, 2) ? 1 : -1; }

  update(input: unknown, navigation: unknown = null, ownSound = false): MonsterIntent {
    booleanAt(ownSound, 'ownSound');
    const frame = parseEarFrame(input), reply = navigation === null ? null : parseRouteReply(navigation);
    if (reply && reply.id !== this.requestId) throw new Error('Unexpected route reply.');
    const heard = this.hearing.consume(frame), step = heard.step, pose = frame.pose;
    if (reply) { this.waypoint = reply.next ? { ...reply.next } : null; this.arrived = reply.reached; }
    let tell: MonsterMode | null = null;
    const enter = (mode: MonsterMode) => { if (this.mode !== mode) {
      const previous = this.mode;
      this.mode = mode; this.modeStep = step; this.waypoint = null; this.arrived = false; this.routeAt = -840; tell = mode;
      this.legStep = step; this.pauseUntil = -1; this.search = null; this.arrivedAt = -1; this.arrivedEpisode = -1; this.returnDeadline = -1;
      if (mode === 'return') {
        const walk = 2 * Math.hypot(pose.x - this.home.x, pose.y - this.home.y) / BEHAVIOR.walkSpeed * 840;
        this.returnDeadline = step + Math.max(BEHAVIOR.returnLimit, Math.ceil((walk + BEHAVIOR.returnMargin) / 14) * 14);
      }
      if (mode === 'listen') {
        this.listenHeading = pose.heading;
        // Each renewed listening episode chooses its own turn direction.
        if (previous === 'search' || previous === 'return') this.scanSign = this.rng.int(0, 2) ? 1 : -1;
      }
      if (mode === 'search') this.search = this.plan(pose, step);
    } };
    const eligible = heard.heard && !ownSound;
    if (eligible) this.lastHeard = step;
    if (eligible && heard.onset && step - this.lastOnset >= BEHAVIOR.onsetSpacing) { this.lastOnset = step; this.alert = Math.min(BEHAVIOR.maxAlert, this.alert + 1); this.alertStep = step; }
    else if (this.alert > 0 && step - this.alertStep >= BEHAVIOR.alertDecay) { this.alert--; this.alertStep = step; }
    this.believe(heard, pose, step, eligible, ownSound);
    if (eligible && this.mode === 'sleep') enter('listen');
    if (eligible && this.alert >= BEHAVIOR.huntAlert) enter('hunt');
    else if (eligible && (this.mode === 'return' || this.mode === 'search')) enter('listen');
    // Hold the first axis, turn once, then hold the second axis long enough to
    // sample another sound before walking anywhere.
    if (this.mode === 'listen' && step - this.modeStep >= BEHAVIOR.listenHold && this.memory) enter('investigate');
    if (this.mode === 'investigate' && this.arrivedAt >= 0 && step - this.arrivedAt >= BEHAVIOR.searchHold) enter('search');
    if ((this.mode === 'hunt' && step - this.lastHeard > BEHAVIOR.huntTimeout) || (this.mode === 'investigate' && step - this.lastHeard > BEHAVIOR.quietTimeout && step - this.modeStep >= BEHAVIOR.investigateLimit)
      || (this.mode === 'listen' && step - this.lastHeard > BEHAVIOR.quietTimeout)) enter('search');
    if (this.mode === 'search' && (step - this.modeStep >= BEHAVIOR.searchLimit || this.search!.index >= this.search!.probes.length)) { this.alert = 0; this.alertStep = step; enter('return'); }
    if (this.mode === 'return' && (Math.hypot(pose.x - this.home.x, pose.y - this.home.y) < 0.25 || step >= this.returnDeadline)) { this.memory = null; this.mirror = null; enter('sleep'); }

    let target: Point | null = null, moving = false, held: number | null = null;
    if (this.mode === 'investigate' || this.mode === 'hunt') {
      target = this.memory;
      const leg = this.mode === 'hunt' ? BEHAVIOR.huntLeg : BEHAVIOR.investigateLeg;
      if (step >= this.pauseUntil && this.pauseUntil >= 0) { this.pauseUntil = -1; this.legStep = step; this.routeAt = -840; }
      // Only walking counts toward a leg: standing still at a reached belief does not.
      if (this.pauseUntil < 0 && !this.waypoint) this.legStep = step;
      if (this.pauseUntil < 0 && step - this.legStep >= leg && this.waypoint) { this.pauseUntil = step + BEHAVIOR.pause; this.pauseHeading = pose.heading; this.waypoint = null; }
      moving = this.pauseUntil < 0;
      if (!moving) held = this.pauseHeading;
      if (this.mode === 'investigate' && target) {
        // A newer sound episode sends it on: once that episode has a bearing (so
        // memory points at it), forget the old arrival and ask for a fresh route.
        // Until then it keeps standing and listening at the old belief.
        if (this.arrivedAt >= 0 && this.episode && this.episode.start !== this.arrivedEpisode && this.episode.bearing !== null) { this.arrivedAt = -1; this.arrived = false; this.routeAt = -840; this.legStep = step; }
        const close = this.arrived || Math.hypot(target.x - pose.x, target.y - pose.y) < BEHAVIOR.arriveNear;
        // An episode still waiting for its bearing is not the one it arrived for:
        // leave it unrecorded so that, once located, it sends the creature on.
        if (this.arrivedAt < 0 && close && this.pauseUntil < 0) { this.arrivedAt = step; this.arrivedEpisode = this.episode && this.episode.bearing !== null ? this.episode.start : -1; this.pauseHeading = pose.heading; this.waypoint = null; }
        if (this.arrivedAt >= 0) { moving = false; held = wrapAngle(this.pauseHeading + (step - this.arrivedAt >= BEHAVIOR.searchHold / 2 ? this.scanSign * BEHAVIOR.listenTurn : 0)); }
      }
    } else if (this.mode === 'return') { target = this.home; moving = true; }
    else if (this.mode === 'search') {
      const s = this.search!;
      if (s.phase === 'walk' && (this.arrived || step - s.phaseStep >= BEHAVIOR.searchLeg)) { s.phase = 'hold'; s.phaseStep = step; s.holdHeading = pose.heading; this.waypoint = null; this.arrived = false; }
      if (s.phase === 'hold' && step - s.phaseStep >= BEHAVIOR.searchHold) {
        s.index++; s.phase = 'walk'; s.phaseStep = step; this.routeAt = -840; this.arrived = false;
      }
      if (s.index < s.probes.length) {
        if (s.phase === 'walk') { target = s.probes[s.index]!; moving = true; }
        else held = wrapAngle(s.holdHeading + (step - s.phaseStep >= BEHAVIOR.searchHold / 2 ? this.scanSign * BEHAVIOR.listenTurn : 0));
      } else held = pose.heading;
    }
    let route: RouteRequest | null = null;
    if (moving && target && (step - this.routeAt >= BEHAVIOR.routeRefresh || (this.waypoint && Math.hypot(this.waypoint.x - pose.x, this.waypoint.y - pose.y) < BEHAVIOR.waypointReach))) {
      if (!Number.isSafeInteger(this.requestId + 1)) throw new Error('Route sequence overflow.');
      route = { id: ++this.requestId, from: { x: pose.x, y: pose.y }, to: { x: target.x, y: target.y } }; this.routeAt = step;
    }
    let x = 0, y = 0;
    if (moving && this.waypoint) {
      const dx = this.waypoint.x - pose.x, dy = this.waypoint.y - pose.y, length = Math.hypot(dx, dy);
      const speed = this.mode === 'hunt' ? BEHAVIOR.huntSpeed : BEHAVIOR.walkSpeed;
      if (length > 0.025) { x = dx / length * Math.min(speed, length * 60); y = dy / length * Math.min(speed, length * 60); }
    }
    const facing = target ?? this.memory;
    const baseHeading = facing && Math.hypot(facing.x - pose.x, facing.y - pose.y) > 1e-9 ? Math.atan2(facing.y - pose.y, facing.x - pose.x) : this.home.heading;
    const headHeading = this.mode === 'listen'
      ? wrapAngle(this.listenHeading + (step - this.modeStep >= BEHAVIOR.listenTurnAt ? this.scanSign * BEHAVIOR.listenTurn : 0))
      : held ?? wrapAngle(baseHeading);
    return { mode: this.mode, velocity: { x, y }, headHeading, attack: this.mode === 'hunt' && step - this.modeStep >= BEHAVIOR.attackDelay, tell, route, hearing: heard };
  }

  /** Accumulate the current episode. Its nearest loudness estimate and best
   * bearing (resolved before ambiguous, then most correlated) define memory. */
  private believe(heard: HearingObservation, pose: Pose, step: number, eligible: boolean, ownSound: boolean) {
    if (eligible) {
      if (!this.episode || step - this.episode.last > BEHAVIOR.onsetSpacing) this.episode = { start: step, last: step, distance: heard.distance, bearing: null, ambiguous: true, confidence: 0, uncertainty: Math.PI, pose: { ...pose } };
      this.episode.last = step; this.episode.distance = Math.min(this.episode.distance, heard.distance);
    }
    const e = this.episode;
    if (!e || ownSound || step - e.last >= BEHAVIOR.onsetSpacing) return;
    if (heard.bearing !== null && (e.bearing === null || (e.ambiguous && !heard.ambiguous) || (e.ambiguous === heard.ambiguous && heard.confidence >= e.confidence))) {
      e.bearing = heard.bearing; e.ambiguous = heard.ambiguous; e.confidence = heard.confidence; e.uncertainty = heard.uncertainty; e.pose = { ...pose };
    }
    if (e.bearing === null) return;
    this.memory = { x: e.pose.x + Math.cos(e.bearing) * e.distance, y: e.pose.y + Math.sin(e.bearing) * e.distance, uncertainty: e.uncertainty, heardStep: step };
    // A single head axis cannot tell front from back: keep the mirror image.
    const mirror = wrapAngle(2 * e.pose.heading + Math.PI - e.bearing);
    this.mirror = e.ambiguous ? { x: e.pose.x + Math.cos(mirror) * e.distance, y: e.pose.y + Math.sin(mirror) * e.distance } : null;
  }

  private plan(pose: Pose, step: number): Search {
    const probes: Point[] = [], base = this.memory ? { x: this.memory.x, y: this.memory.y } : { x: pose.x, y: pose.y };
    if (this.memory && Math.hypot(this.memory.x - pose.x, this.memory.y - pose.y) > BEHAVIOR.probeNear) probes.push(base);
    if (this.mirror) probes.push({ ...this.mirror });
    while (probes.length < BEHAVIOR.searchProbes) {
      const angle = this.rng.nextFloat() * 2 * Math.PI, radius = BEHAVIOR.probeMin + this.rng.nextFloat() * BEHAVIOR.probeSpread;
      probes.push({ x: base.x + Math.cos(angle) * radius, y: base.y + Math.sin(angle) * radius });
    }
    return { probes, index: 0, phase: 'walk', phaseStep: step, holdHeading: pose.heading };
  }

  snapshot() { return { version: 3 as const, mode: this.mode, modeStep: this.modeStep, lastHeard: this.lastHeard, lastOnset: this.lastOnset, alert: this.alert, alertStep: this.alertStep,
    memory: this.memory ? { ...this.memory } : null, mirror: this.mirror ? { ...this.mirror } : null,
    episode: this.episode ? { ...this.episode, pose: { ...this.episode.pose } } : null, home: { ...this.home }, requestId: this.requestId, routeAt: this.routeAt,
    waypoint: this.waypoint ? { ...this.waypoint } : null, arrived: this.arrived, legStep: this.legStep, pauseUntil: this.pauseUntil, pauseHeading: this.pauseHeading,
    arrivedAt: this.arrivedAt, arrivedEpisode: this.arrivedEpisode, returnDeadline: this.returnDeadline,
    search: this.search ? { ...this.search, probes: this.search.probes.map((p) => ({ ...p })) } : null,
    scanSign: this.scanSign, listenHeading: this.listenHeading, rng: this.rng.snapshot(), hearing: this.hearing.snapshot() }; }

  static restore(value: unknown): BlindMonster {
    const has = (key: string) => value !== null && typeof value === 'object' && Object.hasOwn(value, key);
    const version = has('version') ? (value as { version: unknown }).version : undefined;
    const v3 = ['alertStep', 'mirror', 'episode', 'arrived', 'legStep', 'pauseUntil', 'pauseHeading', 'arrivedAt', 'arrivedEpisode', 'returnDeadline', 'search'];
    const keys = ['version', 'mode', 'modeStep', 'lastHeard', 'lastOnset', 'alert', 'memory', 'home', 'requestId', 'routeAt', 'waypoint', 'scanSign', 'rng', 'hearing',
      ...(version === 1 ? [] : ['listenHeading']), ...(version === 3 ? v3 : [])];
    const s = dataObject(value, 'monster', keys);
    if (![1, 2, 3].includes(s.version as number) || typeof s.mode !== 'string' || !['sleep', 'listen', 'investigate', 'hunt', 'search', 'return'].includes(s.mode)) throw new Error('Invalid monster checkpoint mode/version.');
    const home = parsePose(s.home), hearing = Hearing.restore(s.hearing), step = hearing.snapshot().expected - 1;
    const clock = (raw: unknown, name: string, min = 0) => {
      const time = integerAt(raw, `monster.${name}`, min, step);
      if (time % 14) throw new Error('Invalid monster checkpoint clock.');
      return time;
    };
    const monster = new BlindMonster(home, 0);
    monster.hearing = hearing; monster.mode = s.mode as MonsterMode; monster.modeStep = clock(s.modeStep, 'modeStep');
    monster.lastHeard = clock(s.lastHeard, 'lastHeard'); monster.lastOnset = clock(s.lastOnset, 'lastOnset', -840); monster.routeAt = clock(s.routeAt, 'routeAt', -840);
    monster.alert = integerAt(s.alert, 'monster.alert', 0, BEHAVIOR.maxAlert); monster.requestId = integerAt(s.requestId, 'monster.requestId');
    if (s.scanSign !== -1 && s.scanSign !== 1) throw new Error('Invalid head scan state.');
    monster.scanSign = s.scanSign; monster.rng.restore(s.rng);
    // Legacy saves have no listening anchor. Preserve their measured hearing
    // and world state, using the owned home heading for the new scan policy.
    monster.listenHeading = s.version === 1 ? home.heading : numberAt(s.listenHeading, 'monster.listenHeading', -Math.PI, Math.PI);
    monster.waypoint = s.waypoint === null ? null : point(s.waypoint, 'monster.waypoint');
    if (s.memory !== null) {
      const memory = dataObject(s.memory, 'monster.memory', ['x', 'y', 'uncertainty', 'heardStep']);
      const heardStep = integerAt(memory.heardStep, 'memory.heardStep', 14, step);
      if (heardStep % 14) throw new Error('Invalid sound memory clock.');
      monster.memory = { ...point({ x: memory.x, y: memory.y }, 'monster.memory'), uncertainty: numberAt(memory.uncertainty, 'memory.uncertainty', 0, Math.PI), heardStep };
    }
    if (s.version !== 3) {
      // Earlier brains kept no episode, cadence or search plan. Continue from
      // their measured hearing and belief; a restored search plans afresh.
      monster.alertStep = monster.lastOnset < 0 ? 0 : monster.lastOnset; monster.legStep = monster.modeStep;
      if (monster.mode === 'return') monster.returnDeadline = monster.modeStep + BEHAVIOR.returnLimit;
      if (monster.mode === 'search') monster.search = monster.plan(home, monster.modeStep);
      return monster;
    }
    monster.alertStep = clock(s.alertStep, 'alertStep');
    monster.mirror = s.mirror === null ? null : point(s.mirror, 'monster.mirror');
    if (s.mirror !== null && s.memory === null) throw new Error('Mirror belief without a memory.');
    if (s.episode !== null) {
      const e = dataObject(s.episode, 'monster.episode', ['start', 'last', 'distance', 'bearing', 'ambiguous', 'confidence', 'uncertainty', 'pose']);
      const start = clock(e.start, 'episode.start', 14), last = clock(e.last, 'episode.last', 14);
      if (last < start) throw new Error('Invalid sound episode clock.');
      monster.episode = { start, last, distance: numberAt(e.distance, 'episode.distance', 0.6, 10), bearing: e.bearing === null ? null : numberAt(e.bearing, 'episode.bearing', -Math.PI, Math.PI),
        ambiguous: booleanAt(e.ambiguous, 'episode.ambiguous'), confidence: numberAt(e.confidence, 'episode.confidence', 0, 1 + 1e-12),
        uncertainty: numberAt(e.uncertainty, 'episode.uncertainty', 0, Math.PI), pose: parsePose(e.pose) };
    }
    monster.arrived = booleanAt(s.arrived, 'monster.arrived'); monster.legStep = clock(s.legStep, 'legStep');
    monster.pauseUntil = integerAt(s.pauseUntil, 'monster.pauseUntil', -1, step + BEHAVIOR.pause);
    if (monster.pauseUntil >= 0 && monster.pauseUntil % 14) throw new Error('Invalid pause clock.');
    monster.pauseHeading = numberAt(s.pauseHeading, 'monster.pauseHeading', -Math.PI, Math.PI);
    monster.arrivedAt = integerAt(s.arrivedAt, 'monster.arrivedAt', -1, step); monster.arrivedEpisode = integerAt(s.arrivedEpisode, 'monster.arrivedEpisode', -1, step);
    monster.returnDeadline = integerAt(s.returnDeadline, 'monster.returnDeadline', -1, Number.MAX_SAFE_INTEGER);
    if ((monster.returnDeadline >= 0) !== (monster.mode === 'return') || (monster.returnDeadline >= 0 && monster.returnDeadline % 14)) throw new Error('Invalid return deadline.');
    if ((monster.arrivedAt >= 0 && (monster.arrivedAt % 14 || monster.mode !== 'investigate')) || (monster.arrivedEpisode >= 0 && monster.arrivedEpisode % 14)) throw new Error('Invalid arrival clock.');
    if (s.search !== null) {
      const plan = dataObject(s.search, 'monster.search', ['probes', 'index', 'phase', 'phaseStep', 'holdHeading']);
      if (!Array.isArray(plan.probes) || plan.probes.length < 1 || plan.probes.length > BEHAVIOR.searchProbes) throw new Error('Invalid search plan.');
      const probes = plan.probes.map((p, i) => point(p, `search.probes[${i}]`));
      if (plan.phase !== 'walk' && plan.phase !== 'hold') throw new Error('Invalid search phase.');
      monster.search = { probes, index: integerAt(plan.index, 'search.index', 0, probes.length), phase: plan.phase, phaseStep: clock(plan.phaseStep, 'search.phaseStep'),
        holdHeading: numberAt(plan.holdHeading, 'search.holdHeading', -Math.PI, Math.PI) };
    }
    if ((monster.search !== null) !== (monster.mode === 'search')) throw new Error('Search plan and mode disagree.');
    return monster;
  }
}
