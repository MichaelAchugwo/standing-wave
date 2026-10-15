import { SeededRng } from '../core/rng';
import { Hearing, type HearingObservation } from './perception';
import { parseEarFrame, parsePose, parseRouteReply, wrapAngle, type Pose, type RouteRequest } from './contracts';
import { dataObject } from './contracts';
import { booleanAt, integerAt, numberAt } from '../core/validation';

export type MonsterMode = 'sleep' | 'listen' | 'investigate' | 'hunt' | 'search' | 'return';
interface Memory { x: number; y: number; uncertainty: number; heardStep: number }
export interface MonsterIntent {
  mode: MonsterMode; velocity: { x: number; y: number }; headHeading: number;
  attack: boolean; tell: MonsterMode | null; route: RouteRequest | null; hearing: HearingObservation;
}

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
  private memory: Memory | null = null;
  private requestId = 0;
  private routeAt = -840;
  private waypoint: { x: number; y: number } | null = null;
  private scanSign: number;
  private listenHeading: number;

  constructor(home: Pose, seed: number) { this.home = parsePose(home); this.listenHeading = this.home.heading; this.rng = new SeededRng(seed); this.scanSign = this.rng.int(0, 2) ? 1 : -1; }

  update(input: unknown, navigation: unknown = null, ownSound = false): MonsterIntent {
    booleanAt(ownSound, 'ownSound');
    const frame = parseEarFrame(input), reply = navigation === null ? null : parseRouteReply(navigation);
    if (reply && reply.id !== this.requestId) throw new Error('Unexpected route reply.');
    const heard = this.hearing.consume(frame), step = heard.step;
    if (reply) this.waypoint = reply.next ? { ...reply.next } : null;
    let tell: MonsterMode | null = null;
    const enter = (mode: MonsterMode) => { if (this.mode !== mode) {
      this.mode = mode; this.modeStep = step; this.waypoint = null; this.routeAt = -840; tell = mode;
      if (mode === 'listen') this.listenHeading = frame.pose.heading;
    } };
    const eligible = heard.heard && !ownSound;
    if (eligible) this.lastHeard = step;
    if (eligible && heard.onset && step - this.lastOnset >= 168) { this.lastOnset = step; this.alert = Math.min(4, this.alert + 1); }
    if (!ownSound && heard.bearing !== null && step - this.lastHeard < 168) {
      this.memory = { x: frame.pose.x + Math.cos(heard.bearing) * heard.distance, y: frame.pose.y + Math.sin(heard.bearing) * heard.distance, uncertainty: heard.uncertainty, heardStep: step };
    }
    if (eligible && this.mode === 'sleep') enter('listen');
    if (eligible && this.alert >= 3) enter('hunt');
    else if (eligible && (this.mode === 'return' || this.mode === 'search')) enter('listen');
    // Hold the first axis, turn once, then hold the second axis long enough to
    // sample another sound. Chasing each ambiguous bearing while listening
    // continually resets Hearing's stable-axis window.
    if (this.mode === 'listen' && step - this.modeStep >= 1008 && this.memory) enter('investigate');
    if ((this.mode === 'hunt' && step - this.lastHeard > 2100) || (this.mode === 'investigate' && step - this.lastHeard > 2520)
      || (this.mode === 'listen' && step - this.lastHeard > 2520)) enter('search');
    if (this.mode === 'search' && step - this.modeStep >= 2520) { this.alert = 0; enter('return'); }
    if (this.mode === 'return' && Math.hypot(frame.pose.x - this.home.x, frame.pose.y - this.home.y) < 0.25) { this.memory = null; enter('sleep'); }
    const moving = this.mode === 'investigate' || this.mode === 'hunt' || this.mode === 'return';
    const target = this.mode === 'return' ? this.home : this.memory;
    let route: RouteRequest | null = null;
    if (moving && target && (step - this.routeAt >= 168 || (this.waypoint && Math.hypot(this.waypoint.x - frame.pose.x, this.waypoint.y - frame.pose.y) < 0.04))) {
      if (!Number.isSafeInteger(this.requestId + 1)) throw new Error('Route sequence overflow.');
      route = { id: ++this.requestId, from: { x: frame.pose.x, y: frame.pose.y }, to: { x: target.x, y: target.y } }; this.routeAt = step;
    }
    let x = 0, y = 0;
    if (moving && this.waypoint) {
      const dx = this.waypoint.x - frame.pose.x, dy = this.waypoint.y - frame.pose.y, length = Math.hypot(dx, dy);
      const speed = this.mode === 'hunt' ? 2.6 : 1.1;
      if (length > 0.025) { x = dx / length * Math.min(speed, length * 60); y = dy / length * Math.min(speed, length * 60); }
    }
    const baseHeading = this.memory ? Math.atan2(this.memory.y - frame.pose.y, this.memory.x - frame.pose.x) : this.home.heading;
    const headHeading = this.mode === 'listen'
      ? wrapAngle(this.listenHeading + (step - this.modeStep >= 168 ? this.scanSign * 0.65 : 0))
      : wrapAngle(baseHeading + (this.mode === 'search' ? this.scanSign * (Math.floor((step - this.modeStep) / 252) % 2 ? -0.55 : 0.55) : 0));
    return { mode: this.mode, velocity: { x, y }, headHeading, attack: this.mode === 'hunt' && step - this.modeStep >= 294, tell, route, hearing: heard };
  }

  snapshot() { return { version: 2 as const, mode: this.mode, modeStep: this.modeStep, lastHeard: this.lastHeard, lastOnset: this.lastOnset, alert: this.alert,
    memory: this.memory ? { ...this.memory } : null, home: { ...this.home }, requestId: this.requestId, routeAt: this.routeAt,
    waypoint: this.waypoint ? { ...this.waypoint } : null, scanSign: this.scanSign, listenHeading: this.listenHeading, rng: this.rng.snapshot(), hearing: this.hearing.snapshot() }; }

  static restore(value: unknown): BlindMonster {
    const hasHeading = value !== null && typeof value === 'object' && Object.hasOwn(value, 'listenHeading');
    const s = dataObject(value, 'monster', ['version', 'mode', 'modeStep', 'lastHeard', 'lastOnset', 'alert', 'memory', 'home', 'requestId', 'routeAt', 'waypoint', 'scanSign', 'rng', 'hearing', ...(hasHeading ? ['listenHeading'] : [])]);
    if ((s.version !== 1 && s.version !== 2) || hasHeading !== (s.version === 2) || typeof s.mode !== 'string' || !['sleep', 'listen', 'investigate', 'hunt', 'search', 'return'].includes(s.mode)) throw new Error('Invalid monster checkpoint mode/version.');
    const home = parsePose(s.home), hearing = Hearing.restore(s.hearing), step = hearing.snapshot().expected - 1;
    const clock = (name: string, min = 0) => {
      const time = integerAt(s[name], `monster.${name}`, min, step);
      if (time % 14) throw new Error('Invalid monster checkpoint clock.');
      return time;
    };
    const point = (value: unknown) => { const p = dataObject(value, 'monster.point', ['x', 'y']); return { x: numberAt(p.x, 'point.x'), y: numberAt(p.y, 'point.y') }; };
    const monster = new BlindMonster(home, 0);
    monster.hearing = hearing; monster.mode = s.mode as MonsterMode; monster.modeStep = clock('modeStep');
    monster.lastHeard = clock('lastHeard'); monster.lastOnset = clock('lastOnset', -840); monster.routeAt = clock('routeAt', -840);
    monster.alert = integerAt(s.alert, 'monster.alert', 0, 4); monster.requestId = integerAt(s.requestId, 'monster.requestId');
    if (s.scanSign !== -1 && s.scanSign !== 1) throw new Error('Invalid head scan state.');
    monster.scanSign = s.scanSign; monster.rng.restore(s.rng);
    // Legacy saves have no listening anchor. Preserve their measured hearing
    // and world state, using the owned home heading for the new scan policy.
    monster.listenHeading = s.version === 1 ? home.heading : numberAt(s.listenHeading, 'monster.listenHeading', -Math.PI, Math.PI);
    monster.waypoint = s.waypoint === null ? null : point(s.waypoint);
    if (s.memory !== null) {
      const memory = dataObject(s.memory, 'monster.memory', ['x', 'y', 'uncertainty', 'heardStep']);
      const heardStep = integerAt(memory.heardStep, 'memory.heardStep', 14, step);
      if (heardStep % 14) throw new Error('Invalid sound memory clock.');
      monster.memory = { ...point({ x: memory.x, y: memory.y }), uncertainty: numberAt(memory.uncertainty, 'memory.uncertainty', 0, Math.PI), heardStep };
    }
    return monster;
  }
}
