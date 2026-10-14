import type { AcousticTicks } from '../acoustics/tick';
import type { SensorPoint } from '../acoustics/sensors';
import { PlayerSimulation, type PlayerCommand, type PlayerRoom } from '../game/player';
import { MonsterBody, advanceEncounter, type MonsterDefinition } from './encounter';
import type { GlassMechanisms } from './glass';
import type { SoundDoors } from './sound-doors';
import { parseMaterialMap } from '../content/schema';
import { openedMaterials } from '../acoustics/geometry';

interface RoomActors { player: PlayerSimulation; monster: MonsterBody | undefined; glass: GlassMechanisms | undefined; doors?: SoundDoors | undefined }
interface RoomGeometry { floors: Uint8Array; room: PlayerRoom; monster?: MonsterDefinition | undefined }
interface OpeningBackend { readonly stepIndex: number; openCells(cells: readonly number[]): Promise<void> }

/** Glass and doors occupy disjoint materials in the authored map. Compose all
 * openings so a later door transaction cannot close previously broken glass. */
export function mechanismMap(glass?: GlassMechanisms, doors?: SoundDoors) {
  const map = glass?.collisionMap() ?? doors?.collisionMap();
  if (!map || !glass || !doors) return map;
  const cells = doors.openedCells, walkable = [...map.walkable];
  for (const cell of cells) walkable[cell] = true;
  return parseMaterialMap({ ...map, materials: [...openedMaterials(Uint8Array.from(map.materials), cells)], walkable });
}

/** Shared by the browser and ordinary CPU replay. Mechanism sensors follow the
 * player's three and the creature's two; the blind listener keeps its contract.
 * No caller may publish a checkpoint while this whole tick is in flight. */
export async function advanceRoomTick(state: RoomActors, ticks: AcousticTicks, backend: OpeningBackend, commands: readonly PlayerCommand[], ears: (position: { x: number; y: number }) => readonly SensorPoint[], geometry: RoomGeometry) {
  const { glass, doors } = state;
  let { player, monster } = state;
  if (!!monster !== !!geometry.monster || (glass && glass.snapshot().expected !== ticks.stepIndex + 1) || (doors && doors.snapshot().expected !== ticks.stepIndex + 1)) throw new Error('Room mechanism or actor configuration disagrees.');
  const glassSensors = glass?.sensors ?? [], extra = [...glassSensors, ...(doors?.sensors ?? [])];
  const encounter = monster ? await advanceEncounter(player, monster, ticks, commands, ears, extra) : undefined;
  const samples = encounter?.samples ?? await player.advance(ticks, commands, (position) => [...ears(position), ...extra]);
  const openings = glass ? await glass.advance(samples, samples.sensorCount - extra.length, backend) : [];
  const doorOpenings = doors ? await doors.advance(samples, samples.sensorCount - extra.length + glassSensors.length, backend) : [];
  const map = openings.length || doorOpenings.length ? mechanismMap(glass, doors) : undefined;
  if (map) {
    // Rebuild geometry-owning actors together, preserving all motor, source,
    // listener and belief state. The new route service owns the opened map.
    player = PlayerSimulation.restore(player.snapshot(), map, geometry.floors, geometry.room);
    monster = monster ? MonsterBody.restore(monster.snapshot(), map, geometry.monster!) : undefined;
  }
  return { player, monster, glass, doors, samples, caught: encounter?.caught ?? false, openings, doorOpenings, map };
}
