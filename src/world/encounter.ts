import { ACOUSTICS } from '../acoustics/config';
import { toneBurst } from '../acoustics/sources';
import type { SourceIncrement } from '../acoustics/cpu/solver';
import type { AcousticTicks } from '../acoustics/tick';
import type { SensorBlock, SensorPoint } from '../acoustics/sensors';
import { parseMaterialMap, type MaterialMap } from '../content/schema';
import { arrayAt, integerAt, numberAt } from '../core/validation';
import { type PlayerSimulation, PLAYER, type PlayerCommand } from '../game/player';
import { GridRoutes } from '../navigation/grid';
import { dataObject, parsePose, parseRouteReply, wrapAngle, type Pose, type RouteReply } from '../monster/contracts';
import type { MonsterMode } from '../monster/behavior';
import { ListeningMonster } from './listening-monster';
import { circleFits, circleAxis } from './collision';
import { copyFloors, FLOOR_GAIN } from './floors';

export const MONSTER_BODY = Object.freeze({ radius: 0.42, stride: 0.8, headSpeed: 3, selfNoiseTail: 210 });
/** Bodies count as touching within 1 mm. Separate-axis collision stops a
 * diagonal approach 20-80 micrometres short of exact tangency, so a
 * floating-point-only tolerance let a pinned, heard player stand against a
 * hunting creature without ever being touched. Hearing is still required. */
export const CONTACT_TOLERANCE = 0.001;
/** Bodies within this of exact tangency are touching for sliding: a body blocked
 * against the player rests there to floating-point precision, while even the
 * slowest step that opens a real gap (sneaking: 0.77 mm per substep) is far larger. */
const SLIDE_CONTACT = 1e-9;
const voices = {
  foot: toneBurst(9, 0.14, 0.009), sleep: toneBurst(8, 0.25, 0.008),
  listen: toneBurst(18, 0.16, 0.012), investigate: toneBurst(12, 0.2, 0.01),
  hunt: toneBurst(34, 0.3, 0.025), search: toneBurst(20, 0.25, 0.012), return: toneBurst(10, 0.2, 0.009),
};
type Voice = keyof typeof voices;
interface BodyState {
  step: number; pose: Pose; velocity: { x: number; y: number }; headTarget: number;
  distance: number; ownSoundUntil: number; visibility: number; mode: MonsterMode;
  pulses: { kind: Voice; cell: number; index: number; delay: number }[]; reply: RouteReply | null;
}
export interface MonsterDefinition { home: Pose; seed: number }
export interface MonsterBodySnapshot { version: 1; state: BodyState; listener: ReturnType<ListeningMonster['snapshot']> }
const copy = (state: BodyState): BodyState => ({ ...state, pose: { ...state.pose }, velocity: { ...state.velocity }, pulses: state.pulses.map((p) => ({ ...p })), reply: state.reply ? { ...state.reply, next: state.reply.next ? { ...state.reply.next } : null } : null });

/** Owns geometry/motor state outside the blind brain. The brain chooses routes
 * from acoustic beliefs; no player position reaches it or its route service. */
export class MonsterBody {
  private readonly map: MaterialMap;
  private readonly floors: Uint8Array;
  private readonly routes: GridRoutes;
  private listener: ListeningMonster;
  private state: BodyState;
  constructor(map: MaterialMap, definition: MonsterDefinition, floors: Uint8Array) {
    this.map = parseMaterialMap(map); const home = parsePose(definition.home);
    if (map.cellSizeMeters !== ACOUSTICS.cellSize || !circleFits(this.map, home.x, home.y, MONSTER_BODY.radius)) throw new Error('Monster spawn intersects geometry.');
    this.floors = copyFloors(floors, map.width * map.height);
    this.routes = new GridRoutes(this.map, MONSTER_BODY.radius);
    this.listener = new ListeningMonster(home, definition.seed, 3, 4);
    this.state = { step: 0, pose: home, velocity: { x: 0, y: 0 }, headTarget: home.heading, distance: 0, ownSoundUntil: 0, visibility: 0, mode: 'sleep', pulses: [], reply: null };
  }
  snapshot(): MonsterBodySnapshot { return { version: 1, state: copy(this.state), listener: this.listener.snapshot() }; }
  ears(pose: Pose = this.state.pose): SensorPoint[] {
    const dx = -Math.sin(pose.heading) * 0.375, dy = Math.cos(pose.heading) * 0.375;
    return [{ x: (pose.x + dx) / ACOUSTICS.cellSize, y: (pose.y + dy) / ACOUSTICS.cellSize }, { x: (pose.x - dx) / ACOUSTICS.cellSize, y: (pose.y - dy) / ACOUSTICS.cellSize }];
  }
  prepare() {
    const next = copy(this.state), start = this.state.step;
    const cellAt = (x: number, y: number) => Math.floor(y / ACOUSTICS.cellSize) * this.map.width + Math.floor(x / ACOUSTICS.cellSize);
    return { step: (player: { x: number; y: number }) => {
      if (next.step >= start + 14) throw new Error('Too many encounter substeps.');
      const solid = { ...player, radius: PLAYER.radius };
      const previous = { ...next.pose };
      const dx = next.velocity.x / 840, dy = next.velocity.y / 840;
      // At exact contact, a step that pushes into the player travels along the
      // contact instead: around the player's centre at the same distance, by the
      // step's tangential length. Axis-by-axis blocking alone froze a body whose
      // step pointed even slightly into the player on both axes. The slide is taken
      // only where the body fits and its cell stays on its own route grid; otherwise
      // the step is blocked as before. A body still closing a gap, however small,
      // closes it first.
      const nx = next.pose.x - solid.x, ny = next.pose.y - solid.y, apart = Math.hypot(nx, ny), inward = (dx * nx + dy * ny) / (apart || 1);
      let slid = false;
      if (apart > 0 && apart <= MONSTER_BODY.radius + solid.radius + SLIDE_CONTACT && inward < 0) {
        const tx = dx - inward * nx / apart, ty = dy - inward * ny / apart, angle = Math.sign(nx * ty - ny * tx) * Math.hypot(tx, ty) / apart;
        const x = solid.x + nx * Math.cos(angle) - ny * Math.sin(angle), y = solid.y + nx * Math.sin(angle) + ny * Math.cos(angle);
        if (angle !== 0 && circleFits(this.map, x, y, MONSTER_BODY.radius) && this.routes.routable({ x, y })) { next.pose.x = x; next.pose.y = y; slid = true; }
      }
      if (!slid) {
        const x = circleAxis(next.pose, dx, 'x', MONSTER_BODY.radius, solid);
        if (circleFits(this.map, x, next.pose.y, MONSTER_BODY.radius)) next.pose.x = x;
        const y = circleAxis(next.pose, dy, 'y', MONSTER_BODY.radius, solid);
        if (circleFits(this.map, next.pose.x, y, MONSTER_BODY.radius)) next.pose.y = y;
      }
      next.pose.heading = wrapAngle(next.pose.heading + Math.max(-MONSTER_BODY.headSpeed / 840, Math.min(MONSTER_BODY.headSpeed / 840, wrapAngle(next.headTarget - next.pose.heading))));
      next.distance += Math.hypot(next.pose.x - previous.x, next.pose.y - previous.y);
      const cell = cellAt(next.pose.x, next.pose.y);
      if (next.distance >= MONSTER_BODY.stride) { next.distance -= MONSTER_BODY.stride; next.pulses.push({ kind: 'foot', cell, index: 0, delay: 0 }); }
      const row: SourceIncrement[] = [];
      for (const pulse of next.pulses) {
        if (pulse.delay > 0) { pulse.delay--; continue; }
        // A planted foot keeps the strike surface for its complete pulse, even
        // after movement or checkpoint restoration places the body elsewhere.
        const gain = pulse.kind === 'foot' ? FLOOR_GAIN[this.floors[pulse.cell]!]! : 1;
        row.push({ cell: pulse.kind === 'foot' ? pulse.cell : cell, component: 1, value: Math.fround(voices[pulse.kind][pulse.index++]! * gain) });
      }
      if (row.length) next.ownSoundUntil = next.step + MONSTER_BODY.selfNoiseTail;
      next.pulses = next.pulses.filter((pulse) => pulse.index < voices[pulse.kind].length);
      next.step++;
      return { sources: row, sensors: this.ears(next.pose), solid: { x: next.pose.x, y: next.pose.y, radius: MONSTER_BODY.radius } };
    }, finish: (block: SensorBlock) => {
      if (this.state.step !== start || next.step !== start + 14 || block.firstStep !== start + 1) throw new Error('Stale encounter transaction.');
      // Prepare every fallible result before replacing committed state.
      const listener = ListeningMonster.restore(this.listener.snapshot());
      const intent = listener.react(block, next.pose, next.reply, next.step <= next.ownSoundUntil);
      next.mode = intent.mode; next.velocity = { ...intent.velocity }; next.headTarget = intent.headHeading;
      next.reply = intent.route ? this.routes.next(intent.route) : null;
      if (intent.tell) next.pulses.push({ kind: intent.tell, cell: cellAt(next.pose.x, next.pose.y), index: 0, delay: intent.tell === 'listen' ? 168 : 0 });
      let peak = 0; for (let k = 0; k < 14; k++) peak = Math.max(peak, Math.abs(block.pressure[k * block.sensorCount + 3]!), Math.abs(block.pressure[k * block.sensorCount + 4]!));
      next.visibility = Math.max(next.visibility * Math.exp(-1 / 60), Math.min(1, peak * 80));
      this.listener = listener; this.state = next;
    } };
  }
  catches(player: { x: number; y: number }) {
    const contact = Math.hypot(player.x - this.state.pose.x, player.y - this.state.pose.y) <= PLAYER.radius + MONSTER_BODY.radius + CONTACT_TOLERANCE;
    return this.listener.canCapture(contact);
  }
  static restore(value: unknown, map: MaterialMap, definition: MonsterDefinition, floors: Uint8Array): MonsterBody {
    const snapshot = dataObject(value, 'body', ['version', 'state', 'listener']);
    if (snapshot.version !== 1) throw new Error('Unknown monster body checkpoint.');
    const s = dataObject(snapshot.state, 'body.state', ['step', 'pose', 'velocity', 'headTarget', 'distance', 'ownSoundUntil', 'visibility', 'mode', 'pulses', 'reply']);
    const result = new MonsterBody(map, definition, floors), listener = ListeningMonster.restore(snapshot.listener), brain = listener.snapshot().brain;
    const step = integerAt(s.step, 'body.step');
    if (step % 14 || brain.hearing.expected !== step + 1 || s.mode !== brain.mode || JSON.stringify(brain.home) !== JSON.stringify(parsePose(definition.home))
      || listener.leftSensor !== 3 || listener.rightSensor !== 4) throw new Error('Monster checkpoint clocks/identity disagree.');
    const pose = parsePose(s.pose), velocity = dataObject(s.velocity, 'body.velocity', ['x', 'y']);
    if (!circleFits(map, pose.x, pose.y, MONSTER_BODY.radius)) throw new Error('Monster checkpoint intersects geometry.');
    const vx = numberAt(velocity.x, 'velocity.x', -2.6, 2.6), vy = numberAt(velocity.y, 'velocity.y', -2.6, 2.6);
    if (Math.hypot(vx, vy) > 2.6 + 1e-12) throw new Error('Invalid monster speed.');
    const reply = s.reply === null ? null : parseRouteReply(s.reply);
    if (reply && reply.id !== brain.requestId) throw new Error('Monster route checkpoint mismatch.');
    const pulses = arrayAt(s.pulses, 'body.pulses').map((value) => {
      const p = dataObject(value, 'body.pulse', ['kind', 'cell', 'index', 'delay']);
      if (typeof p.kind !== 'string' || !Object.hasOwn(voices, p.kind)) throw new Error('Unknown monster sound.');
      const kind = p.kind as Voice, cell = integerAt(p.cell, 'pulse.cell', 0, map.width * map.height - 1);
      if (map.materials[cell] === 1) throw new Error('Monster source inside stone.');
      return { kind, cell, index: integerAt(p.index, 'pulse.index', 0, voices[kind].length - 1), delay: integerAt(p.delay, 'pulse.delay', 0, 168) };
    });
    result.state = { step, pose, velocity: { x: vx, y: vy }, headTarget: numberAt(s.headTarget, 'headTarget', -Math.PI, Math.PI),
      distance: numberAt(s.distance, 'distance', 0, MONSTER_BODY.stride), ownSoundUntil: integerAt(s.ownSoundUntil, 'ownSoundUntil', 0, step + MONSTER_BODY.selfNoiseTail),
      visibility: numberAt(s.visibility, 'visibility', 0, 1), mode: brain.mode, pulses, reply };
    result.listener = listener; return result;
  }
}

/** One physical tick with both actors' sources and five moving sensors. */
export async function advanceEncounter(player: PlayerSimulation, monster: MonsterBody, ticks: AcousticTicks, commands: readonly PlayerCommand[], playerSensors: (position: { x: number; y: number }) => readonly SensorPoint[], extraSensors: readonly SensorPoint[] = []) {
  if (monster.snapshot().state.step !== ticks.stepIndex) throw new Error('Encounter clocks disagree.');
  const planned = monster.prepare(); let caught = false;
  const samples = await player.advance(ticks, commands, playerSensors, {
    beforeSubstep: (position) => { const step = planned.step(position); return { ...step, sensors: [...step.sensors, ...extraSensors] }; }, completed: (block, position) => { planned.finish(block); caught = monster.catches(position); },
  });
  return { samples, caught };
}
