import type { AcousticTicks } from '../acoustics/tick';
import type { SensorPoint } from '../acoustics/sensors';
import { PlayerSimulation, type PlayerCommand, type PlayerRoom } from '../game/player';
import { MonsterBody, advanceEncounter, type MonsterDefinition } from './encounter';
import type { GlassMechanisms } from './glass';

interface RoomActors { player: PlayerSimulation; monster: MonsterBody | undefined; glass: GlassMechanisms | undefined }
interface RoomGeometry { floors: Uint8Array; room: PlayerRoom; monster?: MonsterDefinition | undefined }
interface OpeningBackend { readonly stepIndex: number; openCells(cells: readonly number[]): Promise<void> }

/** Shared by the browser and ordinary CPU replay. Mechanism sensors follow the
 * player's three and the creature's two; the blind listener keeps its contract.
 * No caller may publish a checkpoint while this whole tick is in flight. */
export async function advanceRoomTick(state: RoomActors, ticks: AcousticTicks, backend: OpeningBackend, commands: readonly PlayerCommand[], ears: (position: { x: number; y: number }) => readonly SensorPoint[], geometry: RoomGeometry) {
  const { glass } = state;
  let { player, monster } = state;
  if (!!monster !== !!geometry.monster || (glass && glass.snapshot().expected !== ticks.stepIndex + 1)) throw new Error('Room mechanism or actor configuration disagrees.');
  const extra = glass?.sensors ?? [];
  const encounter = monster ? await advanceEncounter(player, monster, ticks, commands, ears, extra) : undefined;
  const samples = encounter?.samples ?? await player.advance(ticks, commands, (position) => [...ears(position), ...extra]);
  const openings = glass ? await glass.advance(samples, samples.sensorCount - extra.length, backend) : [];
  const map = openings.length ? glass!.collisionMap() : undefined;
  if (map) {
    // Rebuild geometry-owning actors together, preserving all motor, source,
    // listener and belief state. The new route service owns the opened map.
    player = PlayerSimulation.restore(player.snapshot(), map, geometry.floors, geometry.room);
    monster = monster ? MonsterBody.restore(monster.snapshot(), map, geometry.monster!) : undefined;
  }
  return { player, monster, glass, samples, caught: encounter?.caught ?? false, openings, map };
}
