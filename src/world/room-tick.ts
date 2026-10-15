import type { AcousticTicks } from '../acoustics/tick';
import type { SensorPoint } from '../acoustics/sensors';
import { PLAYER, PlayerSimulation, type PlayerCommand, type PlayerRoom } from '../game/player';
import { MONSTER_BODY, MonsterBody, advanceEncounter, type MonsterDefinition } from './encounter';
import type { GlassMechanisms } from './glass';
import type { SoundDoors } from './sound-doors';
import { parseMaterialMap, type MaterialMap } from '../content/schema';
import { openedMaterials } from '../acoustics/geometry';
import type { AcousticConfig } from '../acoustics/config';
import { handBellMap, prepareHandBellCommands, type HandBellState } from '../game/hand-bell';

interface RoomActors { player: PlayerSimulation; monster: MonsterBody | undefined; glass: GlassMechanisms | undefined; doors?: SoundDoors | undefined; bell?: HandBellState | undefined }
interface RoomGeometry { floors: Uint8Array; room: PlayerRoom; monster?: MonsterDefinition | undefined; map?: MaterialMap; config?: AcousticConfig; sourceCells?: readonly number[] }
interface OpeningBackend { readonly stepIndex: number; openCells(cells: readonly number[]): Promise<void>; insertMaterials?(materials: Uint8Array): Promise<void> }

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
  let { player, monster, bell } = state;
  let placedMap: MaterialMap | undefined;
  if (ticks.inFlight || player.inFlight || backend.stepIndex !== ticks.stepIndex || player.snapshot().step !== ticks.stepIndex
    || !!monster !== !!geometry.monster || (glass && glass.snapshot().expected !== ticks.stepIndex + 1) || (doors && doors.snapshot().expected !== ticks.stepIndex + 1)) throw new Error('Room mechanism or actor configuration disagrees.');
  if (!!bell !== !!geometry.room.handBell) throw Error('Hand-bell ownership differs from the room.');
  if (bell && (!geometry.map || !geometry.config || !geometry.sourceCells || !backend.insertMaterials)) throw Error('Hand-bell runtime is incomplete.');
  if (bell && !bell.placed && commands.some((command) => command.kind === 'throw')) {
    if (!geometry.map || !geometry.config || !backend.insertMaterials) throw Error('Hand-bell runtime is incomplete.');
    const p = player.snapshot(), m = monster?.snapshot();
    const base = mechanismMap(glass, doors) ?? geometry.map;
    const bodies = [{ ...p, radius: PLAYER.radius }, ...(m ? [{ ...m.state.pose, radius: MONSTER_BODY.radius }, { ...geometry.monster!.home, radius: MONSTER_BODY.radius }] : [])];
    if (geometry.room.cloak) bodies.push({ ...p, ...geometry.room.cloak, radius: PLAYER.radius });
    const sources = [...(geometry.sourceCells ?? []), ...p.pulses.map((v) => v.cell), ...(m?.state.pulses.map((v) => v.cell) ?? [])];
    if (p.stone) sources.push(Math.floor(p.stone.y / base.cellSizeMeters) * base.width + Math.floor(p.stone.x / base.cellSizeMeters));
    // Routes treat doors and glass as open: they may open after placement.
    const mechanismCells = [...(glass?.snapshot().definitions.flatMap((d) => d.cells) ?? []), ...(doors?.snapshot().definitions.flatMap((d) => d.cells) ?? [])];
    const mechanismSet = new Set(mechanismCells);
    const openMap = mechanismCells.length ? parseMaterialMap({ ...base, materials: base.materials.map((id, cell) => mechanismSet.has(cell) ? 0 : id), walkable: base.walkable.map((open, cell) => open || mechanismSet.has(cell)) }) : base;
    const routes = geometry.room.exit ? { openMap, exit: geometry.room.exit, player: PLAYER.radius } : undefined;
    const prepared = prepareHandBellCommands(bell, commands, p, base, geometry.config, bodies, sources, routes);
    if (prepared.placement) {
      placedMap = prepared.placement.map;
      // Prepare every fallible actor restore before committing GPU geometry.
      const nextPlayer = PlayerSimulation.restore({ ...p, pulses: [...p.pulses, { kind: 'impact', cell: prepared.placement.sourceCell, index: 0, gain: 1 }] }, placedMap, geometry.floors, geometry.room);
      const nextMonster = m ? MonsterBody.restore(m, placedMap, geometry.monster!, geometry.floors) : undefined;
      await backend.insertMaterials(Uint8Array.from(placedMap.materials));
      player = nextPlayer; monster = nextMonster;
    }
    bell = prepared.state; commands = prepared.commands;
  }
  const glassSensors = glass?.sensors ?? [], extra = [...glassSensors, ...(doors?.sensors ?? [])];
  const encounter = monster ? await advanceEncounter(player, monster, ticks, commands, ears, extra) : undefined;
  const samples = encounter?.samples ?? await player.advance(ticks, commands, (position) => [...ears(position), ...extra]);
  const openings = glass ? await glass.advance(samples, samples.sensorCount - extra.length, backend) : [];
  const doorOpenings = doors ? await doors.advance(samples, samples.sensorCount - extra.length + glassSensors.length, backend) : [];
  const openedMap = openings.length || doorOpenings.length ? mechanismMap(glass, doors) : undefined;
  const map = openedMap ? (bell ? handBellMap(openedMap, geometry.config!, bell) : openedMap) : placedMap;
  if (map) {
    // Rebuild geometry-owning actors together, preserving all motor, source,
    // listener and belief state. The new route service owns the opened map.
    player = PlayerSimulation.restore(player.snapshot(), map, geometry.floors, geometry.room);
    monster = monster ? MonsterBody.restore(monster.snapshot(), map, geometry.monster!, geometry.floors) : undefined;
  }
  return { player, monster, glass, doors, bell, samples, caught: encounter?.caught ?? false, openings, doorOpenings, map };
}
