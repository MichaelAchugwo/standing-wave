import { CpuAcoustics, type AcousticSnapshot } from '../acoustics/cpu/solver';
import type { AcousticConfig } from '../acoustics/config';
import { parseMaterialMap, type MaterialMap } from '../content/schema';
import { numberAt } from '../core/validation';
import { PlayerSimulation, type PlayerRoom, type PlayerState } from './player';
import { Rattle } from './rattle';
import { MonsterBody, type MonsterBodySnapshot, type MonsterDefinition } from '../world/encounter';
import { MONSTER_BODY } from '../world/encounter';
import { PLAYER } from './player';
import { GlassMechanisms, type GlassDefinition, type GlassSnapshot } from '../world/glass';
import { SoundDoors, type SoundDoorDefinition, type SoundDoorSnapshot } from '../world/sound-doors';
import { mechanismMap } from '../world/room-tick';
import { handBellMap, planHandBellPlacement, restoreHandBell, type HandBellState } from './hand-bell';

/** In-memory coherent world snapshots. Version 2 adds the complete current
 * monster body/listener/voice/route state. Version 3 binds glass exposure and
 * opened geometry to every actor and the complete acoustic state. Version 4
 * adds latched doors and their live cavity energy meters. Version 5 adds the
 * cloak; version 6 binds hand-bell ownership/placement to the complete field. */
export interface RoomCheckpoint {
  version: 1 | 2 | 3 | 4 | 5 | 6;
  levelHash: string;
  acoustic: AcousticSnapshot;
  player: PlayerState;
  rattleEnergy: number;
  monster?: MonsterBodySnapshot;
  glass?: GlassSnapshot;
  doors?: SoundDoorSnapshot;
  bell?: HandBellState;
}
export interface CheckpointLevel {
  hash: string;
  config: AcousticConfig;
  map: MaterialMap;
  floors: Uint8Array;
  room: PlayerRoom;
  monster?: MonsterDefinition;
  glass?: readonly GlassDefinition[];
  doors?: readonly SoundDoorDefinition[];
  sourceCells?: readonly number[];
}

/** Validate the whole transaction before exposing any restored world object.
 * Returned objects own their buffers; the retained checkpoint is never mutated. */
export function restoreRoomCheckpoint(checkpoint: RoomCheckpoint, level: CheckpointLevel) {
  if (![1, 2, 3, 4, 5, 6].includes(checkpoint.version) || !/^[0-9a-f]{64}$/.test(checkpoint.levelHash) || checkpoint.levelHash !== level.hash) throw new Error('Checkpoint belongs to different level content.');
  if ((checkpoint.version === 6) !== !!level.room.handBell || !!checkpoint.bell !== !!level.room.handBell) throw Error('Checkpoint hand bell differs from the level.');
  if (checkpoint.version < 6 && (checkpoint.version === 5) !== !!level.room.cloak) throw new Error('Checkpoint cloak differs from the level.');
  if ((checkpoint.version < 3 && (checkpoint.version === 2) !== !!level.monster) || !!checkpoint.monster !== !!level.monster) throw new Error('Checkpoint encounter type differs from the level.');
  if ((checkpoint.version < 5 && (checkpoint.version === 4) !== !!level.doors?.length) || !!checkpoint.doors !== !!level.doors?.length
    || (checkpoint.version < 4 && (checkpoint.version === 3) !== !!level.glass?.length) || !!checkpoint.glass !== !!level.glass?.length) throw new Error('Checkpoint mechanisms differ from the level.');
  const config = checkpoint.acoustic.config;
  if (config.width !== level.config.width || config.height !== level.config.height || config.components !== level.config.components || (config.halo ?? 0) !== (level.config.halo ?? 0)
    || level.map.width !== config.width || level.map.height !== config.height) throw new Error('Checkpoint physical configuration differs from the level.');
  const glass = level.glass?.length ? GlassMechanisms.restore(checkpoint.glass, level.glass, level.map, config.halo ?? 0, checkpoint.acoustic.step) : undefined;
  const doors = level.doors?.length ? SoundDoors.restore(checkpoint.doors, level.doors, level.map, config.halo ?? 0, checkpoint.acoustic.step) : undefined;
  const base = mechanismMap(glass, doors) ?? parseMaterialMap(level.map);
  const bell = level.room.handBell ? restoreHandBell(checkpoint.bell, base, config, checkpoint.acoustic.step) : undefined;
  if (bell && (!level.sourceCells || (bell.placed && !planHandBellPlacement(base, config, bell.placed, [], level.sourceCells)))) throw Error('Checkpoint bell overlaps or lacks reserved world sources.');
  const map = handBellMap(base, config, bell);
  if (checkpoint.acoustic.materials.length !== map.materials.length || checkpoint.acoustic.materials.some((id, i) => id !== map.materials[i])) throw new Error('Checkpoint collision and acoustic geometry disagree.');
  const cpu = CpuAcoustics.restore(checkpoint.acoustic);
  const player = PlayerSimulation.restore(checkpoint.player, map, level.floors, level.room);
  if (cpu.stepIndex !== player.snapshot().step) throw new Error('Checkpoint field and player clocks disagree.');
  const rattle = new Rattle(); rattle.energy = numberAt(checkpoint.rattleEnergy, 'checkpoint.rattleEnergy', 0);
  const monster = level.monster ? MonsterBody.restore(checkpoint.monster, map, level.monster, level.floors) : undefined;
  if (monster && monster.snapshot().state.step !== cpu.stepIndex) throw new Error('Checkpoint monster/field clocks disagree.');
  if (monster) {
    const p = player.snapshot(), m = monster.snapshot().state.pose;
    if (Math.hypot(p.x - m.x, p.y - m.y) < PLAYER.radius + MONSTER_BODY.radius - 1e-9) throw new Error('Checkpoint actors overlap.');
  }
  return { acoustic: cpu.snapshot(), player, rattle, monster, glass, doors, bell, map };
}
