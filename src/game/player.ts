import { ACOUSTICS } from '../acoustics/config';
import type { SourceIncrement } from '../acoustics/cpu/solver';
import { toneBurst } from '../acoustics/sources';
import type { AcousticTicks } from '../acoustics/tick';
import type { SensorPoint } from '../acoustics/sensors';
import type { SensorBlock } from '../acoustics/sensors';
import type { GameCommand } from '../core/commands';
import { parseCommand } from '../core/commands';
import { parseMaterialMap } from '../content/schema';
import type { MaterialMap } from '../content/schema';
import { arrayAt, booleanAt, integerAt, numberAt, objectAt } from '../core/validation';
import { circleAxis, type CircleBody } from '../world/collision';
import { copyFloors, FLOOR_GAIN } from '../world/floors';
import { CLOAK, advanceCloak, freshCloak, restoreCloak, type CloakState } from './cloak';

export type PlayerCommand = GameCommand;
// Provisional authoring choices shared by PC, touch and replay. Acoustic
// propagation and sample rate are unchanged; floors are separate from walls.
export const PLAYER = Object.freeze({ radius: 0.18, walk: 1.8, sneak: 0.65, run: 3.4, stride: 0.6 });
/** Doorway assist: how far sideways a blocked single-axis push may look for an
 * opening, and the probe spacing. Static geometry only. */
export const DOORWAY_ASSIST = Object.freeze({ reach: 0.24, probe: ACOUSTICS.cellSize / 2 });
const pulses = { clap: toneBurst(30, 0.12, 0.12), foot: toneBurst(9, 0.18, 0.018), impact: toneBurst(18, 0.3, 0.12) };

interface Pulse { kind: keyof typeof pulses; cell: number; index: number; gain: number }
export interface PlayerState {
  step: number; x: number; y: number; moveX: number; moveY: number;
  sneak: boolean; run: boolean; hum: boolean; pitch: number; phase: number;
  humGain: number; distance: number; pulses: Pulse[];
  hiding: boolean; carrying: boolean; throwHeld: boolean; impacts: number; completed: boolean;
  stone: { x: number; y: number; vx: number; vy: number; remaining: number } | null;
  cloak?: CloakState;
  /** Stones lying on the floor, in metres. Present only in rooms that author
   * ground stones, so every other room's state and hashes are unchanged. */
  groundStones?: { x: number; y: number }[];
}
const copy = (state: PlayerState): PlayerState => ({ ...state, ...(state.cloak ? { cloak: { ...state.cloak } } : {}), ...(state.groundStones ? { groundStones: state.groundStones.map((p) => ({ ...p })) } : {}), stone: state.stone ? { ...state.stone } : null, pulses: state.pulses.map((pulse) => ({ ...pulse })) });
/** `groundStones` are authored stone positions in metres that the player can
 * pick up with the ordinary interact when empty-handed. */
export interface PlayerRoom { carriedStone?: boolean; exit?: { x: number; y: number; radius: number }; cloak?: { x: number; y: number }; handBell?: boolean; groundStones?: readonly { x: number; y: number }[] }
/** Reach for picking up a stone from the floor, thrown or authored. */
export const STONE_REACH = 0.6;
export interface PlayerWorldTick {
  beforeSubstep: (player: { x: number; y: number }) => { sources: readonly SourceIncrement[]; sensors: readonly SensorPoint[]; solid: CircleBody };
  completed: (samples: SensorBlock, player: Readonly<PlayerState>) => void;
}

/** First player-to-field integration. It accepts the same normalized commands
 * from every input adapter and commits movement only after all sensors arrive.
 * Throw cancellation has no launch effect; all item impacts enter the field. */
export class PlayerSimulation {
  private readonly map: MaterialMap;
  private readonly floors: Uint8Array;
  private state: PlayerState;
  private pending = false;
  constructor(map: MaterialMap, spawn: { x: number; y: number }, floors: Uint8Array = new Uint8Array(map.width * map.height), private readonly room: PlayerRoom = {}) {
    this.map = parseMaterialMap(map);
    if (map.cellSizeMeters !== ACOUSTICS.cellSize) throw new Error('Invalid player floor/grid configuration.');
    this.floors = copyFloors(floors, map.width * map.height);
    if (!Number.isFinite(spawn.x) || !Number.isFinite(spawn.y) || !this.fits(spawn.x, spawn.y)) throw new Error('Player spawn intersects blocked geometry.');
    this.state = { step: 0, x: spawn.x, y: spawn.y, moveX: 0, moveY: 0, sneak: false, run: false, hum: false, pitch: 0, phase: 0, humGain: 0, distance: 0, pulses: [], hiding: false, carrying: room.carriedStone ?? false, throwHeld: false, impacts: 0, completed: false, stone: null };
    this.room = structuredClone(room);
    if (room.cloak) {
      const point = objectAt(room.cloak, 'room.cloak', ['x', 'y']);
      if (!this.fits(numberAt(point.x, 'cloak.x'), numberAt(point.y, 'cloak.y'))) throw new Error('Cloak is outside reachable floor geometry.');
      this.state.cloak = freshCloak();
    }
    if (room.groundStones) {
      if (room.handBell) throw new Error('A hand-bell room cannot also hold ground stones.');
      this.state.groundStones = arrayAt(room.groundStones, 'room.groundStones').map((value, index) => {
        const point = objectAt(value, `room.groundStones[${index}]`, ['x', 'y']), x = numberAt(point.x, 'groundStone.x'), y = numberAt(point.y, 'groundStone.y');
        if (!this.onFloor(x, y)) throw new Error('Ground stone is outside playable geometry.');
        return { x, y };
      });
      if (!this.state.groundStones.length) throw new Error('A ground-stone room needs at least one stone.');
    }
  }
  /** Stones authored on the floor plus the one carried in; throws and pickups only move them. */
  private stoneCount() { return (this.room.groundStones?.length ?? 0) + (this.room.carriedStone ? 1 : 0); }
  private onFloor(x: number, y: number) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= this.map.width * ACOUSTICS.cellSize || y >= this.map.height * ACOUSTICS.cellSize) return false;
    const cell = this.cell(x, y);
    return this.map.walkable[cell] === true && this.map.materials[cell] !== 1;
  }
  snapshot() { return copy(this.state); }
  get inFlight() { return this.pending; }
  /** Restore the complete physical player state, including active sources and
   * item flight. UI cancellation is a separate ordinary command after restore. */
  static restore(value: unknown, map: MaterialMap, floors: Uint8Array, room: PlayerRoom = {}) {
    const s = objectAt(value, 'player', ['step', 'x', 'y', 'moveX', 'moveY', 'sneak', 'run', 'hum', 'pitch', 'phase', 'humGain', 'distance', 'pulses', 'hiding', 'carrying', 'throwHeld', 'impacts', 'completed', 'stone', ...(room.cloak ? ['cloak'] : []), ...(room.groundStones ? ['groundStones'] : [])]);
    const scalar = (key: string, min = -Infinity, max = Infinity) => numberAt(s[key], `player.${key}`, min, max);
    const flag = (key: string) => booleanAt(s[key], `player.${key}`);
    const movement = parseCommand({ kind: 'move', x: s.moveX, y: s.moveY });
    if (movement.kind !== 'move') throw new Error('Invalid checkpoint movement.');
    const player = new PlayerSimulation(map, { x: scalar('x'), y: scalar('y') }, floors, room);
    const step = integerAt(s.step, 'player.step');
    if (step % ACOUSTICS.substeps) throw new Error('Player checkpoint must be at a completed tick.');
    const state: PlayerState = { step, x: scalar('x'), y: scalar('y'), moveX: movement.x, moveY: movement.y,
      sneak: flag('sneak'), run: flag('run'), hum: flag('hum'), pitch: scalar('pitch', 0, 1), phase: scalar('phase', 0, 2 * Math.PI),
      humGain: scalar('humGain', 0, 1), distance: scalar('distance', 0, PLAYER.stride), hiding: flag('hiding'), carrying: flag('carrying'),
      throwHeld: flag('throwHeld'), impacts: integerAt(s.impacts, 'player.impacts'), completed: flag('completed'), stone: null,
      pulses: arrayAt(s.pulses, 'player.pulses').map((value, index) => {
        const p = objectAt(value, `player.pulses[${index}]`, ['kind', 'cell', 'index', 'gain']);
        if (p.kind !== 'clap' && p.kind !== 'foot' && p.kind !== 'impact') throw new Error('Unknown checkpoint source.');
        const cell = integerAt(p.cell, 'pulse.cell', 0, map.width * map.height - 1);
        if (map.materials[cell] === 1) throw new Error('Checkpoint source inside stone.');
        return { kind: p.kind, cell, index: integerAt(p.index, 'pulse.index', 0, pulses[p.kind].length - 1), gain: numberAt(p.gain, 'pulse.gain', 0) };
      }),
    };
    if (s.stone !== null) {
      const stone = objectAt(s.stone, 'player.stone', ['x', 'y', 'vx', 'vy', 'remaining']);
      const x = numberAt(stone.x, 'stone.x', 0, map.width * ACOUSTICS.cellSize), y = numberAt(stone.y, 'stone.y', 0, map.height * ACOUSTICS.cellSize);
      const cell = player.cell(x, y);
      if (x >= map.width * ACOUSTICS.cellSize || y >= map.height * ACOUSTICS.cellSize || !map.walkable[cell] || map.materials[cell] === 1) throw new Error('Checkpoint item outside playable geometry.');
      state.stone = { x, y, vx: numberAt(stone.vx, 'stone.vx', -6, 6), vy: numberAt(stone.vy, 'stone.vy', -6, 6), remaining: numberAt(stone.remaining, 'stone.remaining', 0, 3.5 / 6) };
      // Only a room with ground stones lets a second stone reach the hand while one is out.
      if (Math.hypot(state.stone.vx, state.stone.vy) > 6 + 1e-12 || (state.carrying && !room.groundStones)) throw new Error('Invalid checkpoint item state.');
    }
    if (state.throwHeld && !state.carrying) throw new Error('Cannot restore a held throw without an item.');
    if (room.cloak) state.cloak = restoreCloak(s.cloak);
    if (room.groundStones) {
      state.groundStones = arrayAt(s.groundStones, 'player.groundStones').map((value, index) => {
        const point = objectAt(value, `player.groundStones[${index}]`, ['x', 'y']), x = numberAt(point.x, 'groundStone.x'), y = numberAt(point.y, 'groundStone.y');
        if (!player.onFloor(x, y)) throw new Error('Checkpoint ground stone outside playable geometry.');
        return { x, y };
      });
      // Pickups and throws move stones between floor, hand and flight; none appear or vanish.
      if (state.groundStones.length + Number(state.carrying) + Number(state.stone !== null) !== player.stoneCount()) throw new Error('Checkpoint stones differ from the room.');
    }
    player.state = state;
    return player;
  }
  private cell(x: number, y: number) { return Math.floor(y / ACOUSTICS.cellSize) * this.map.width + Math.floor(x / ACOUSTICS.cellSize); }
  private fits(x: number, y: number) {
    const size = ACOUSTICS.cellSize, radius = PLAYER.radius, { width, height, walkable, materials } = this.map;
    if (x - radius < 0 || y - radius < 0 || x + radius > width * size || y + radius > height * size) return false;
    for (let row = Math.floor((y - radius) / size); row <= Math.floor((y + radius) / size); row++) {
      for (let column = Math.floor((x - radius) / size); column <= Math.floor((x + radius) / size); column++) {
        const i = row * width + column;
        if (column < 0 || row < 0 || column >= width || row >= height) continue;
        if (walkable[i] && materials[i] !== 1) continue;
        const dx = x - Math.max(column * size, Math.min(x, (column + 1) * size));
        const dy = y - Math.max(row * size, Math.min(y, (row + 1) * size));
        if (dx * dx + dy * dy < radius * radius) return false;
      }
    }
    return true;
  }
  /** A mostly single-axis push that a wall stopped completely slides sideways,
   * at the same speed, toward the nearest opening within reach, so narrow gaps
   * do not snag on their corners. Only static walls count: a stop caused by the
   * creature's body, or a push with no opening in reach, is left as it was. */
  private assist(next: PlayerState, dx: number, dy: number, oldX: number, oldY: number, solid?: CircleBody) {
    const ax = Math.abs(dx), ay = Math.abs(dy), vertical = ay >= 2 * ax, horizontal = ax >= 2 * ay;
    if (ax + ay === 0 || (!vertical && !horizontal) || (vertical ? next.y !== oldY : next.x !== oldX)) return;
    const forward = Math.sign(vertical ? dy : dx), size = ACOUSTICS.cellSize, step = Math.max(ax, ay);
    const at = (lateral: number, ahead: number) => vertical ? this.fits(next.x + lateral, next.y + ahead) : this.fits(next.x + ahead, next.y + lateral);
    if (at(0, forward * size)) return;
    const preferred = Math.sign(vertical ? dx : dy), sides = preferred ? [preferred, -preferred] : [1, -1], open = [true, true];
    for (let offset = DOORWAY_ASSIST.probe; offset <= DOORWAY_ASSIST.reach + 1e-12; offset += DOORWAY_ASSIST.probe) {
      for (const [index, side] of sides.entries()) {
        if (!open[index] || !(open[index] = at(side * offset, 0))) continue;
        if (!at(side * offset, forward * size)) continue;
        const axis = vertical ? 'x' : 'y', moved = circleAxis(next, side * Math.min(step, offset), axis, PLAYER.radius, solid);
        if (vertical ? this.fits(moved, next.y) : this.fits(next.x, moved)) { if (vertical) next.x = moved; else next.y = moved; }
        return;
      }
    }
  }
  private prepare(commands: readonly PlayerCommand[], sensorsAt?: (position: { x: number; y: number }) => readonly SensorPoint[], world?: PlayerWorldTick) {
    const next = copy(this.state); let clap = false;
    for (const input of commands) {
      const command = parseCommand(input);
      switch (command.kind) {
        case 'move': next.moveX = command.x; next.moveY = command.y; break;
        case 'sneak': next.sneak = command.held; break;
        case 'run': next.run = command.held; break;
        case 'hum': next.hum = command.held; next.pitch = command.pitch; break;
        case 'clap': clap = true; break;
        case 'throw': {
          if (command.phase === 'hold') next.throwHeld = next.carrying;
          else if (command.phase === 'cancel') next.throwHeld = false;
          else {
            // One stone flies at a time; a landed stone stays on the floor to be picked up again.
            if (next.throwHeld && next.carrying && !(next.stone && next.stone.remaining > 0)) {
              const dx = command.aim.x - next.x, dy = command.aim.y - next.y, length = Math.hypot(dx, dy);
              if (length > 0.05) {
                if (next.stone && next.groundStones) next.groundStones.push({ x: next.stone.x, y: next.stone.y });
                next.stone = { x: next.x, y: next.y, vx: dx / length * 6, vy: dy / length * 6, remaining: Math.min(length, 3.5) / 6 }; next.carrying = false;
              }
            }
            next.throwHeld = false;
          }
          break;
        }
        case 'interact': {
          const exit = this.room.exit;
          if (exit && Math.hypot(next.x - exit.x, next.y - exit.y) <= exit.radius) next.completed = true;
          else if (next.cloak && !next.cloak.used && this.room.cloak && Math.hypot(next.x - this.room.cloak.x, next.y - this.room.cloak.y) <= CLOAK.reach) {
            next.cloak.used = true; next.cloak.remaining = CLOAK.durationSteps;
          }
          else if (!next.carrying && next.stone?.remaining === 0 && Math.hypot(next.x - next.stone.x, next.y - next.stone.y) < STONE_REACH) { next.carrying = true; next.stone = null; }
          else if (!next.carrying && next.groundStones?.some((p) => Math.hypot(next.x - p.x, next.y - p.y) < STONE_REACH)) {
            const distance = (p: { x: number; y: number }) => Math.hypot(next.x - p.x, next.y - p.y);
            const nearest = next.groundStones.reduce((best, p, index) => distance(p) < distance(next.groundStones![best]!) ? index : best, 0);
            next.groundStones.splice(nearest, 1); next.carrying = true;
          }
          else if ([3, 4, 5].includes(this.floors[this.cell(next.x, next.y)]!)) next.hiding = !next.hiding;
          break;
        }
      }
    }
    // Multiple adapter events in one tick cause one clap, never an input-rate-dependent burst.
    if (clap) next.pulses.push({ kind: 'clap', cell: this.cell(next.x, next.y), index: 0, gain: next.hiding ? 0.25 : 1 });
    const steps: SourceIncrement[][] = [];
    const positions: (readonly SensorPoint[])[] = [];
    for (let substep = 0; substep < ACOUSTICS.substeps; substep++) {
      const cloakGain = next.cloak ? advanceCloak(next.cloak) : 1;
      const external = world?.beforeSubstep({ x: next.x, y: next.y });
      const speed = next.sneak ? PLAYER.sneak : next.run ? PLAYER.run : PLAYER.walk;
      const dx = next.moveX * speed / ACOUSTICS.sampleRate, dy = next.moveY * speed / ACOUSTICS.sampleRate;
      const oldX = next.x, oldY = next.y;
      if (dx !== 0 || dy !== 0) next.hiding = false;
      // Fixed x-then-y circle collision gives deterministic wall sliding. Maximum
      // substep travel is below a cell, preventing wall tunneling.
      const x = circleAxis(next, dx, 'x', PLAYER.radius, external?.solid);
      if (this.fits(x, next.y)) next.x = x;
      const y = circleAxis(next, dy, 'y', PLAYER.radius, external?.solid);
      if (this.fits(next.x, y)) next.y = y;
      this.assist(next, dx, dy, oldX, oldY, external?.solid);
      next.distance += Math.hypot(next.x - oldX, next.y - oldY);
      const cell = this.cell(next.x, next.y);
      if (next.stone && next.stone.remaining > 0) {
        const stone = next.stone, dt = Math.min(1 / ACOUSTICS.sampleRate, stone.remaining);
        const x = stone.x + stone.vx * dt, y = stone.y + stone.vy * dt;
        const candidate = this.cell(x, y);
        if (x < 0 || y < 0 || x >= this.map.width * ACOUSTICS.cellSize || y >= this.map.height * ACOUSTICS.cellSize || !this.map.walkable[candidate] || this.map.materials[candidate] === 1) stone.remaining = 0;
        else { stone.x = x; stone.y = y; stone.remaining = Math.max(0, stone.remaining - dt); }
        if (stone.remaining === 0) { next.impacts++; next.pulses.push({ kind: 'impact', cell: this.cell(stone.x, stone.y), index: 0, gain: 1 }); }
      }
      if (next.distance >= PLAYER.stride) {
        next.distance -= PLAYER.stride;
        next.pulses.push({ kind: 'foot', cell, index: 0, gain: FLOOR_GAIN[this.floors[cell]!]! * (next.sneak ? 0.2 : next.run ? 2 : 1) });
      }
      const sources: SourceIncrement[] = [];
      for (const pulse of next.pulses) {
        sources.push({ cell: pulse.cell, component: 0, value: Math.fround(pulses[pulse.kind][pulse.index]! * pulse.gain * (pulse.kind === 'impact' ? 1 : cloakGain)) });
        pulse.index++;
      }
      next.pulses = next.pulses.filter((pulse) => pulse.index < pulses[pulse.kind].length);
      next.humGain += Math.max(-1 / 28, Math.min(1 / 28, Number(next.hum) - next.humGain));
      const frequency = 6 + next.pitch * 26;
      if (next.humGain > 0) sources.push({ cell, component: 0, value: Math.fround(0.008 * next.humGain * Math.sin(next.phase) * (next.hiding ? 0.25 : 1) * cloakGain) });
      next.phase = (next.phase + 2 * Math.PI * frequency / ACOUSTICS.sampleRate) % (2 * Math.PI);
      next.step++; steps.push([...sources, ...(external?.sources ?? [])]);
      if (sensorsAt) positions.push([...sensorsAt(next), ...(external?.sensors ?? [])].map((p) => ({ x: Math.fround(p.x), y: Math.fround(p.y) })));
    }
    return { next, steps, positions };
  }
  async advance(ticks: AcousticTicks, commands: readonly PlayerCommand[], sensorsAt?: (position: { x: number; y: number }) => readonly SensorPoint[], world?: PlayerWorldTick) {
    if (this.pending || ticks.stepIndex !== this.state.step) throw new Error('Player/acoustic tick is busy or misaligned.');
    const prepared = this.prepare(commands, sensorsAt, world), start = this.state.step;
    this.pending = true;
    try {
      const sensors = await ticks.advance((step) => prepared.steps[step - start]!, sensorsAt ? (step) => prepared.positions[step - start]! : undefined);
      world?.completed(sensors, prepared.next);
      this.state = prepared.next;
      return sensors;
    } finally { this.pending = false; }
  }
}
