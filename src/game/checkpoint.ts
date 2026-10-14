import { CpuAcoustics, type AcousticSnapshot } from '../acoustics/cpu/solver';
import type { AcousticConfig } from '../acoustics/config';
import type { MaterialMap } from '../content/schema';
import { numberAt } from '../core/validation';
import { PlayerSimulation, type PlayerRoom, type PlayerState } from './player';
import { Rattle } from './rattle';

/** In-memory version for the currently implemented world: player/item, field
 * and rattle. Campaign AI/mechanisms must extend this version before use. */
export interface RoomCheckpoint {
  version: 1;
  levelHash: string;
  acoustic: AcousticSnapshot;
  player: PlayerState;
  rattleEnergy: number;
}
export interface CheckpointLevel {
  hash: string;
  config: AcousticConfig;
  map: MaterialMap;
  floors: Uint8Array;
  room: PlayerRoom;
}

/** Validate the whole transaction before exposing any restored world object.
 * Returned objects own their buffers; the retained checkpoint is never mutated. */
export function restoreRoomCheckpoint(checkpoint: RoomCheckpoint, level: CheckpointLevel) {
  if (checkpoint.version !== 1 || !/^[0-9a-f]{64}$/.test(checkpoint.levelHash) || checkpoint.levelHash !== level.hash) throw new Error('Checkpoint belongs to different level content.');
  const config = checkpoint.acoustic.config;
  if (config.width !== level.config.width || config.height !== level.config.height || config.components !== level.config.components || (config.halo ?? 0) !== (level.config.halo ?? 0)
    || level.map.width !== config.width || level.map.height !== config.height) throw new Error('Checkpoint physical configuration differs from the level.');
  if (checkpoint.acoustic.materials.length !== level.map.materials.length || checkpoint.acoustic.materials.some((id, i) => id !== level.map.materials[i])) throw new Error('Checkpoint collision and acoustic geometry disagree.');
  const cpu = CpuAcoustics.restore(checkpoint.acoustic);
  const player = PlayerSimulation.restore(checkpoint.player, level.map, level.floors, level.room);
  if (cpu.stepIndex !== player.snapshot().step) throw new Error('Checkpoint field and player clocks disagree.');
  const rattle = new Rattle(); rattle.energy = numberAt(checkpoint.rattleEnergy, 'checkpoint.rattleEnergy', 0);
  return { acoustic: cpu.snapshot(), player, rattle };
}
