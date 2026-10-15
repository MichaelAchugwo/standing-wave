import type { MonsterMode } from '../monster/behavior';
import type { AcousticSnapshot } from '../acoustics/cpu/solver';
import type { MonsterBodySnapshot } from '../world/encounter';
import type { GlassSnapshot } from '../world/glass';
import type { SoundDoorSnapshot } from '../world/sound-doors';
import type { RoomCheckpoint } from './checkpoint';
import type { HandBellState } from './hand-bell';
import type { PlayerState } from './player';

/** Authored mid-level checkpoints. The rule is pure and world-side: it may read
 * the player's committed state and the creature body's current mode, but it
 * never writes anything back into the creature, the field or the player. */
export const ENTRY_CHECKPOINT = 'entry';
/** Player-centre reach from the authored cell centre, in metres. */
export const CHECKPOINT_REACH = 0.6;

export interface CheckpointSite { readonly id: string; readonly order: number; readonly x: number; readonly y: number }
export interface CheckpointWorld {
  readonly player: { readonly x: number; readonly y: number; readonly completed: boolean; readonly pulses: readonly unknown[]; readonly stone: { readonly remaining: number } | null;
    /** The continuous hum source: held, or still ramping down after release. */
    readonly hum: boolean; readonly humGain: number };
  /** An acoustic/player tick or geometry transaction has not committed yet. */
  readonly tickInFlight: boolean;
  /** World-side body mode; undefined for rooms without a creature. */
  readonly creatureMode?: MonsterMode | undefined;
}
export type CheckpointBlock = 'tick' | 'pulse' | 'hum' | 'stone' | 'creature';
export type CheckpointDecision =
  | { readonly kind: 'none' }
  | { readonly kind: 'pending'; readonly site: CheckpointSite; readonly blocked: readonly CheckpointBlock[] }
  | { readonly kind: 'activate'; readonly site: CheckpointSite };

/** Every non-entry checkpoint, in authored order, at its cell centre. */
export function checkpointSites(level: { readonly checkpoints: readonly { readonly id: string; readonly position: { readonly x: number; readonly y: number } }[]; readonly map: { readonly cellSizeMeters: number } }): CheckpointSite[] {
  const size = level.map.cellSizeMeters;
  if (!(size > 0) || !Number.isFinite(size)) throw Error('Invalid checkpoint cell size.');
  return level.checkpoints.flatMap((checkpoint, order) => checkpoint.id === ENTRY_CHECKPOINT ? []
    : [{ id: checkpoint.id, order, x: (checkpoint.position.x + 0.5) * size, y: (checkpoint.position.y + 0.5) * size }]);
}

export const calmCreature = (mode: MonsterMode | undefined) => mode === undefined || mode === 'sleep' || mode === 'return';

/** The latest authored site later than the active one whose zone contains the
 * player's centre. Completed players and skipped (failed) sites never count. */
export function checkpointZone(sites: readonly CheckpointSite[], activeOrder: number, player: CheckpointWorld['player'], skip: ReadonlySet<string> = new Set()) {
  if (player.completed || ![player.x, player.y].every(Number.isFinite)) return undefined;
  let site: CheckpointSite | undefined;
  for (const candidate of sites) {
    if (candidate.order <= activeOrder || skip.has(candidate.id)) continue;
    if (Math.hypot(player.x - candidate.x, player.y - candidate.y) > CHECKPOINT_REACH) continue;
    if (!site || candidate.order > site.order) site = candidate;
  }
  return site;
}

/** Choose the latest authored checkpoint whose zone contains the player and
 * that is later than the active one. It activates only on a settled, calm tick:
 * no tick in flight, no player source still emitting (pulse envelopes, or a
 * hum that is held or still ramping down), no item in flight and a sleeping or
 * homeward creature. Otherwise it stays pending. */
export function checkpointDecision(sites: readonly CheckpointSite[], activeOrder: number, world: CheckpointWorld, skip: ReadonlySet<string> = new Set()): CheckpointDecision {
  const { player } = world, site = checkpointZone(sites, activeOrder, player, skip);
  if (!site) return { kind: 'none' };
  const blocked: CheckpointBlock[] = [];
  if (world.tickInFlight) blocked.push('tick');
  if (player.pulses.length) blocked.push('pulse');
  if (player.hum || player.humGain > 0) blocked.push('hum');
  if (player.stone && player.stone.remaining > 0) blocked.push('stone');
  if (!calmCreature(world.creatureMode)) blocked.push('creature');
  return blocked.length ? { kind: 'pending', site, blocked } : { kind: 'activate', site };
}

/** The entry and every later checkpoint of one room share this format. */
export function roomCheckpointVersion(room: { readonly handBell: boolean; readonly cloak: boolean; readonly doors: number; readonly glass: number; readonly monster: boolean }): RoomCheckpoint['version'] {
  return room.handBell ? 6 : room.cloak ? 5 : room.doors ? 4 : room.glass ? 3 : room.monster ? 2 : 1;
}

export interface CheckpointActors {
  readonly player: { snapshot(): PlayerState };
  readonly monster?: { snapshot(): MonsterBodySnapshot } | undefined;
  readonly glass?: { snapshot(): GlassSnapshot } | undefined;
  readonly doors?: { snapshot(): SoundDoorSnapshot } | undefined;
  readonly bell?: HandBellState | undefined;
  readonly rattleEnergy: number;
}

/** Read-only capture at a committed tick boundary. Every value is an owned
 * copy; the caller supplies the field snapshot read back at the same step and
 * must validate the result with restoreRoomCheckpoint before relying on it. */
export function captureRoomCheckpoint(version: RoomCheckpoint['version'], levelHash: string, acoustic: AcousticSnapshot, actors: CheckpointActors): RoomCheckpoint {
  return { version, levelHash, acoustic, player: actors.player.snapshot(), rattleEnergy: actors.rattleEnergy,
    ...(actors.monster ? { monster: actors.monster.snapshot() } : {}), ...(actors.glass ? { glass: actors.glass.snapshot() } : {}),
    ...(actors.doors ? { doors: actors.doors.snapshot() } : {}), ...(actors.bell ? { bell: structuredClone(actors.bell) } : {}) };
}

export interface ActiveCheckpoint<T> { readonly site: CheckpointSite; readonly step: number; readonly value: T }
export interface CheckpointFailure { readonly id: string; readonly step: number; readonly error: string }

/** Run-scoped progress. Respawning at a checkpoint keeps it; a full chapter
 * restart from the entry clears it. A failed capture keeps the previous
 * checkpoint, is recorded, and is not retried during the same run. */
export class CheckpointProgress<T> {
  private current: ActiveCheckpoint<T> | undefined;
  private readonly failed = new Set<string>();
  private readonly failureLog: CheckpointFailure[] = [];
  constructor(readonly sites: readonly CheckpointSite[]) {}
  get active() { return this.current; }
  get failures(): readonly CheckpointFailure[] { return this.failureLog; }
  zone(player: CheckpointWorld['player']) { return checkpointZone(this.sites, this.current?.site.order ?? -1, player, this.failed); }
  decide(world: CheckpointWorld) { return checkpointDecision(this.sites, this.current?.site.order ?? -1, world, this.failed); }
  activate(site: CheckpointSite, step: number, value: T) {
    if (!this.sites.includes(site) || site.order <= (this.current?.site.order ?? -1) || this.failed.has(site.id)) throw Error('Checkpoint is not later than the active one.');
    this.current = { site, step, value };
  }
  fail(site: CheckpointSite, step: number, error: unknown) {
    this.failed.add(site.id);
    this.failureLog.push({ id: site.id, step, error: String(error) });
    if (this.failureLog.length > 16) this.failureLog.shift();
  }
  /** Full restart from the entry. Failure history stays for diagnostics. */
  reset() { this.current = undefined; this.failed.clear(); }
}
