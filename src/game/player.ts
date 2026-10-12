import { ACOUSTICS } from '../acoustics/config';
import type { SourceIncrement } from '../acoustics/cpu/solver';
import { toneBurst } from '../acoustics/sources';
import type { AcousticTicks } from '../acoustics/tick';
import type { GameCommand } from '../core/commands';
import { parseCommand } from '../core/commands';
import { parseMaterialMap } from '../content/schema';
import type { MaterialMap } from '../content/schema';

export type PlayerCommand = Extract<GameCommand, { kind: 'move' | 'sneak' | 'run' | 'clap' | 'hum' }>;
// Provisional authoring choices shared by PC, touch and replay. Acoustic
// propagation and sample rate are unchanged; floors are separate from walls.
export const PLAYER = Object.freeze({ radius: 0.18, walk: 1.8, sneak: 0.65, run: 3.4, stride: 0.6 });
const pulses = { clap: toneBurst(30, 0.12, 0.12), foot: toneBurst(9, 0.18, 0.018) };
const floorGain = [1, 1, 2, 0.5, 0.65, 1.7, 1.2];
interface Pulse { kind: keyof typeof pulses; cell: number; index: number; gain: number }
interface PlayerState {
  step: number; x: number; y: number; moveX: number; moveY: number;
  sneak: boolean; run: boolean; hum: boolean; pitch: number; phase: number;
  humGain: number; distance: number; pulses: Pulse[];
}
const copy = (state: PlayerState): PlayerState => ({ ...state, pulses: state.pulses.map((pulse) => ({ ...pulse })) });

/** First player-to-field integration. It accepts the same normalized commands
 * from every input adapter and commits movement only after all sensors arrive.
 * Throw/items/hiding are deliberately not accepted until implemented. */
export class PlayerSimulation {
  private readonly map: MaterialMap;
  private readonly floors: Uint8Array;
  private state: PlayerState;
  private pending = false;
  constructor(map: MaterialMap, spawn: { x: number; y: number }, floors = new Uint8Array(map.width * map.height)) {
    this.map = parseMaterialMap(map);
    if (map.cellSizeMeters !== ACOUSTICS.cellSize || floors.length !== map.width * map.height || floors.some((id) => id >= floorGain.length)) throw new Error('Invalid player floor/grid configuration.');
    this.floors = floors.slice();
    if (!Number.isFinite(spawn.x) || !Number.isFinite(spawn.y) || !this.fits(spawn.x, spawn.y)) throw new Error('Player spawn intersects blocked geometry.');
    this.state = { step: 0, x: spawn.x, y: spawn.y, moveX: 0, moveY: 0, sneak: false, run: false, hum: false, pitch: 0, phase: 0, humGain: 0, distance: 0, pulses: [] };
  }
  snapshot() { return copy(this.state); }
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
  private prepare(commands: readonly PlayerCommand[]) {
    const next = copy(this.state); let clap = false;
    for (const input of commands) {
      const command = parseCommand(input);
      switch (command.kind) {
        case 'move': next.moveX = command.x; next.moveY = command.y; break;
        case 'sneak': next.sneak = command.held; break;
        case 'run': next.run = command.held; break;
        case 'hum': next.hum = command.held; next.pitch = command.pitch; break;
        case 'clap': clap = true; break;
        default: throw new Error('Player interaction is not implemented.');
      }
    }
    // Multiple adapter events in one tick cause one clap, never an input-rate-dependent burst.
    if (clap) next.pulses.push({ kind: 'clap', cell: this.cell(next.x, next.y), index: 0, gain: 1 });
    const steps: SourceIncrement[][] = [];
    for (let substep = 0; substep < ACOUSTICS.substeps; substep++) {
      const speed = next.sneak ? PLAYER.sneak : next.run ? PLAYER.run : PLAYER.walk;
      const dx = next.moveX * speed / ACOUSTICS.sampleRate, dy = next.moveY * speed / ACOUSTICS.sampleRate;
      const oldX = next.x, oldY = next.y;
      // Fixed x-then-y circle collision gives deterministic wall sliding. Maximum
      // substep travel is below a cell, preventing wall tunneling.
      if (this.fits(next.x + dx, next.y)) next.x += dx;
      if (this.fits(next.x, next.y + dy)) next.y += dy;
      next.distance += Math.hypot(next.x - oldX, next.y - oldY);
      const cell = this.cell(next.x, next.y);
      if (next.distance >= PLAYER.stride) {
        next.distance -= PLAYER.stride;
        next.pulses.push({ kind: 'foot', cell, index: 0, gain: floorGain[this.floors[cell]!]! * (next.sneak ? 0.2 : next.run ? 2 : 1) });
      }
      const sources: SourceIncrement[] = [];
      for (const pulse of next.pulses) {
        sources.push({ cell: pulse.cell, component: 0, value: Math.fround(pulses[pulse.kind][pulse.index]! * pulse.gain) });
        pulse.index++;
      }
      next.pulses = next.pulses.filter((pulse) => pulse.index < pulses[pulse.kind].length);
      next.humGain += Math.max(-1 / 28, Math.min(1 / 28, Number(next.hum) - next.humGain));
      const frequency = 6 + next.pitch * 26;
      if (next.humGain > 0) sources.push({ cell, component: 0, value: Math.fround(0.008 * next.humGain * Math.sin(next.phase)) });
      next.phase = (next.phase + 2 * Math.PI * frequency / ACOUSTICS.sampleRate) % (2 * Math.PI);
      next.step++; steps.push(sources);
    }
    return { next, steps };
  }
  async advance(ticks: AcousticTicks, commands: readonly PlayerCommand[]) {
    if (this.pending || ticks.stepIndex !== this.state.step) throw new Error('Player/acoustic tick is busy or misaligned.');
    const prepared = this.prepare(commands), start = this.state.step;
    this.pending = true;
    try {
      const sensors = await ticks.advance((step) => prepared.steps[step - start]!);
      this.state = prepared.next;
      return sensors;
    } finally { this.pending = false; }
  }
}
