import { describe, expect, it } from 'vitest';
import solution from '../../src/content/chapters/chapter-7-draft-solution.json';
import { CpuAcoustics, type AcousticSnapshot } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { MonsterBody } from '../../src/world/encounter';
import { GlassMechanisms } from '../../src/world/glass';
import { SoundDoors } from '../../src/world/sound-doors';
import { advanceRoomTick } from '../../src/world/room-tick';
import { freshHandBell } from '../../src/game/hand-bell';
import { restoreRoomCheckpoint, type RoomCheckpoint } from '../../src/game/checkpoint';
import { CHECKPOINT_REACH, CheckpointProgress, calmCreature, captureRoomCheckpoint, checkpointDecision, checkpointSites, roomCheckpointVersion, type CheckpointWorld } from '../../src/game/checkpoints';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { loadChapter, parseChapter } from '../../src/game/campaign';
import { parseReplay } from '../../src/core/replay';
import { hashJson } from '../../src/core/hash';
import { listeningRoom, roomData as quietRoomData } from '../../src/game/listening-room';

const level = { map: { cellSizeMeters: 0.125 }, checkpoints: [{ id: 'entry', position: { x: 1, y: 1 } }, { id: 'hall', position: { x: 10, y: 10 } }, { id: 'stairs', position: { x: 30, y: 10 } }, { id: 'landing', position: { x: 33, y: 10 } }] };
const at = (x: number, y: number, extra: Partial<CheckpointWorld['player']> = {}): CheckpointWorld => ({ player: { x, y, completed: false, pulses: [], stone: null, hum: false, humGain: 0, ...extra }, tickInFlight: false, creatureMode: 'sleep' });

describe('mid-level checkpoint activation rule', () => {
  it('lists non-entry sites at cell centres in authored order', () => {
    expect(checkpointSites(level)).toEqual([{ id: 'hall', order: 1, x: 1.3125, y: 1.3125 }, { id: 'stairs', order: 2, x: 3.8125, y: 1.3125 }, { id: 'landing', order: 3, x: 4.1875, y: 1.3125 }]);
    expect(checkpointSites({ ...level, checkpoints: level.checkpoints.slice(0, 1) })).toEqual([]);
    expect(() => checkpointSites({ ...level, map: { cellSizeMeters: 0 } })).toThrow();
  });

  it('activates only inside the reach on a settled tick with a calm creature', () => {
    const sites = checkpointSites(level), hall = sites[0]!;
    expect(checkpointDecision(sites, -1, at(1.3125 + CHECKPOINT_REACH + 1e-6, 1.3125))).toEqual({ kind: 'none' });
    expect(checkpointDecision(sites, -1, at(1.3125, 1.3125 + CHECKPOINT_REACH - 1e-6))).toEqual({ kind: 'activate', site: hall });
    expect(checkpointDecision(sites, -1, { ...at(1, 1), creatureMode: undefined })).toEqual({ kind: 'activate', site: hall });
    expect(checkpointDecision(sites, -1, { ...at(1, 1), creatureMode: 'return' })).toEqual({ kind: 'activate', site: hall });
    for (const mode of ['listen', 'investigate', 'hunt', 'search'] as const) {
      expect(checkpointDecision(sites, -1, { ...at(1, 1), creatureMode: mode })).toEqual({ kind: 'pending', site: hall, blocked: ['creature'] });
      expect(calmCreature(mode)).toBe(false);
    }
    expect(checkpointDecision(sites, -1, { ...at(1, 1), tickInFlight: true })).toMatchObject({ kind: 'pending', blocked: ['tick'] });
    expect(checkpointDecision(sites, -1, at(1, 1, { pulses: [{ kind: 'foot' }] }))).toMatchObject({ kind: 'pending', blocked: ['pulse'] });
    expect(checkpointDecision(sites, -1, at(1, 1, { stone: { remaining: 0.1 } }))).toMatchObject({ kind: 'pending', blocked: ['stone'] });
    expect(checkpointDecision(sites, -1, at(1, 1, { stone: { remaining: 0 } }))).toEqual({ kind: 'activate', site: hall });
    // Hum is a continuous player source: held, or still ramping down after release.
    expect(checkpointDecision(sites, -1, at(1, 1, { hum: true, humGain: 1 }))).toMatchObject({ kind: 'pending', blocked: ['hum'] });
    expect(checkpointDecision(sites, -1, at(1, 1, { hum: true, humGain: 0 }))).toMatchObject({ kind: 'pending', blocked: ['hum'] });
    expect(checkpointDecision(sites, -1, at(1, 1, { hum: false, humGain: 1 / 28 }))).toMatchObject({ kind: 'pending', blocked: ['hum'] });
    expect(checkpointDecision(sites, -1, at(1, 1, { completed: true }))).toEqual({ kind: 'none' });
    expect(checkpointDecision(sites, -1, at(Number.NaN, 1))).toEqual({ kind: 'none' });
    expect(checkpointDecision(sites, -1, { ...at(1, 1, { pulses: [{}], stone: { remaining: 1 }, hum: true, humGain: 0.5 }), tickInFlight: true, creatureMode: 'hunt' }))
      .toMatchObject({ kind: 'pending', blocked: ['tick', 'pulse', 'hum', 'stone', 'creature'] });
  });

  it('uses authored order: the latest overlapping site wins and earlier ones are ignored once later is active', () => {
    const sites = checkpointSites(level), [hall, stairs, landing] = sites;
    expect(checkpointDecision(sites, -1, at(4, 1.3125))).toEqual({ kind: 'activate', site: landing });
    expect(checkpointDecision(sites, landing!.order, at(4, 1.3125))).toEqual({ kind: 'none' });
    expect(checkpointDecision(sites, stairs!.order, at(1, 1))).toEqual({ kind: 'none' });
    expect(checkpointDecision(sites, hall!.order, at(3.8125, 1.3125), new Set(['landing']))).toEqual({ kind: 'activate', site: stairs });
  });

  it('keeps the previous checkpoint after a failure, skips the failed site this run and resets on a full restart', () => {
    const progress = new CheckpointProgress<string>(checkpointSites(level)), [hall, stairs, landing] = progress.sites;
    expect(progress.active).toBeUndefined();
    progress.activate(hall!, 14, 'a'); expect(progress.active).toEqual({ site: hall, step: 14, value: 'a' });
    expect(() => progress.activate(hall!, 28, 'again')).toThrow(); expect(progress.decide(at(1, 1))).toEqual({ kind: 'none' });
    progress.fail(landing!, 42, new Error('readback failed'));
    expect(progress.active?.site).toBe(hall); expect(progress.failures).toEqual([{ id: 'landing', step: 42, error: 'Error: readback failed' }]);
    expect(progress.decide(at(4.1875, 1.3125))).toEqual({ kind: 'activate', site: stairs });
    expect(() => progress.activate(landing!, 56, 'x')).toThrow();
    progress.activate(stairs!, 56, 'b'); expect(progress.zone(at(1, 1).player)).toBeUndefined();
    progress.reset(); expect(progress.active).toBeUndefined(); expect(progress.failures).toHaveLength(1);
    expect(progress.decide(at(4.1875, 1.3125))).toEqual({ kind: 'activate', site: landing });
  });

  it('waits for a real player hum to be released and fully ramped down', async () => {
    // Ordinary PlayerSimulation state from ordinary hum commands, with a
    // recording backend in place of the field: only the player's sources matter.
    const world = listeningRoom(), spawn = quietRoomData.spawn;
    const backend = { stepIndex: 0, async advance(steps: readonly unknown[]) {
      const firstStep = this.stepIndex + 1; this.stepIndex += steps.length;
      return { firstStep, count: steps.length, sensorCount: 1, pressure: new Float32Array(steps.length) };
    } };
    const ticks = new AcousticTicks(backend, 1), player = new PlayerSimulation(world.map, spawn, world.floors, {});
    const size = world.map.cellSizeMeters;
    const room = { map: { cellSizeMeters: size }, checkpoints: [{ id: 'entry', position: { x: 0, y: 0 } }, { id: 'here', position: { x: Math.floor(spawn.x / size), y: Math.floor(spawn.y / size) } }] };
    const progress = new CheckpointProgress<null>(checkpointSites(room));
    const decide = () => progress.decide({ player: player.snapshot(), tickInFlight: ticks.inFlight || player.inFlight, creatureMode: 'sleep' });
    expect(decide()).toMatchObject({ kind: 'activate' });
    const seen: { hum: boolean; humGain: number; kind: string; blocked?: readonly string[] }[] = [];
    for (let tick = 0; tick < 8; tick++) {
      await player.advance(ticks, tick === 0 ? [{ kind: 'hum', held: true, pitch: 0.3 }] : tick === 3 ? [{ kind: 'hum', held: false, pitch: 0.3 }] : []);
      const p = player.snapshot(), decision = decide();
      seen.push({ hum: p.hum, humGain: p.humGain, kind: decision.kind, ...(decision.kind === 'pending' ? { blocked: decision.blocked } : {}) });
    }
    // Held for three ticks (gain reaches 1), released, then ramped down. The
    // player emits its hum source while humGain > 0, including a floating-point
    // residue of the ramp, and the rule follows exactly that condition.
    expect(seen.slice(0, 3).every((s) => s.hum && s.kind === 'pending' && s.blocked!.join() === 'hum')).toBe(true);
    expect(seen[3]).toMatchObject({ hum: false, kind: 'pending', blocked: ['hum'] }); expect(seen[3]!.humGain).toBeGreaterThan(0);
    for (const s of seen) expect(s.kind).toBe(!s.hum && s.humGain === 0 ? 'activate' : 'pending');
    expect(seen.at(-1)).toMatchObject({ hum: false, humGain: 0, kind: 'activate' });
  });

  it('shares one checkpoint format per room and authored drafts carry meaningful clear sites', () => {
    expect(roomCheckpointVersion({ handBell: true, cloak: false, doors: 1, glass: 1, monster: true })).toBe(6);
    expect(roomCheckpointVersion({ handBell: false, cloak: true, doors: 0, glass: 0, monster: true })).toBe(5);
    expect(roomCheckpointVersion({ handBell: false, cloak: false, doors: 1, glass: 1, monster: true })).toBe(4);
    expect(roomCheckpointVersion({ handBell: false, cloak: false, doors: 0, glass: 2, monster: false })).toBe(3);
    expect(roomCheckpointVersion({ handBell: false, cloak: false, doors: 0, glass: 0, monster: true })).toBe(2);
    expect(roomCheckpointVersion({ handBell: false, cloak: false, doors: 0, glass: 0, monster: false })).toBe(1);
    expect(checkpointSites(loadChapterDraft(7).level).map((s) => s.id)).toEqual(['gallery-approach']);
    expect(checkpointSites(loadChapterDraft(4).level).map((s) => s.id)).toEqual(['passage-end']);
    for (const chapter of [1, 2, 3]) expect(checkpointSites(loadChapter(chapter).level)).toEqual([]);
    // Clearance is validated by the shared loader for every authored checkpoint.
    const c7 = structuredClone(loadChapterDraft(7).content) as { level: { checkpoints: { id: string; position: { x: number; y: number } }[] } };
    c7.level.checkpoints[1]!.position = { x: 103, y: 71 };
    expect(() => parseChapter(c7)).toThrow(/clearance/);
  });
});

/** Same shape as the browser runtime: the entry is captured from fresh actors. */
async function draftSeven(checkpoint?: RoomCheckpoint) {
  const world = loadChapterDraft(7), config = { width: world.width, height: world.height, halo: world.halo, components: 3 as const, debug: false };
  const room = { handBell: true, carriedStone: false, exit: world.roomData.exit }, hash = await hashJson(world.content);
  const levelInfo = { hash, config, map: world.map, floors: world.floors, room, glass: world.glass, doors: world.doors, sourceCells: world.ambient.cells, monster: world.monster! };
  const version = roomCheckpointVersion({ handBell: true, cloak: false, doors: world.doors.length, glass: world.glass.length, monster: true });
  const entry = captureRoomCheckpoint(version, hash, new CpuAcoustics(config, world.materials).snapshot(), { player: new PlayerSimulation(world.map, world.roomData.spawn, world.floors, room),
    monster: new MonsterBody(world.map, world.monster!, world.floors), glass: new GlassMechanisms(world.glass, world.map, world.halo), doors: new SoundDoors(world.doors, world.map, world.halo), bell: freshHandBell(), rattleEnergy: 0 });
  let state = restoreRoomCheckpoint(checkpoint ?? entry, levelInfo);
  const cpu = CpuAcoustics.restore(state.acoustic);
  const sensors = [...world.sensors(state.player.snapshot()), ...state.monster!.ears(), ...state.glass!.sensors, ...state.doors!.sensors];
  const backend = new CpuAcousticBackend(cpu, sensors), ticks = new AcousticTicks(new AmbientBackend(backend, world.ambient), sensors.length);
  const geometry = { floors: world.floors, room, monster: world.monster!, map: world.map, config, sourceCells: world.ambient.cells };
  return { world, levelInfo, ticks, version, get state() { return state; },
    async advance(commands: PlayerCommand[]) {
      const result = await advanceRoomTick(state, ticks, backend, commands, world.sensors, geometry);
      state = { ...state, ...result, map: result.map ?? state.map }; state.rattle.update(result.samples.pressure, result.samples.sensorCount, 2);
      return result;
    },
    snapshot: (acoustic: AcousticSnapshot = cpu.snapshot()) => captureRoomCheckpoint(version, hash, acoustic, { ...state, rattleEnergy: state.rattle.energy }),
    acoustic: () => cpu.snapshot() };
}
const plain = (c: RoomCheckpoint) => ({ ...c, acoustic: { ...c.acoustic, materials: [...c.acoustic.materials], state: Object.fromEntries(Object.entries(c.acoustic.state).map(([k, v]) => [k, [...v]])) } });

describe('mid-level checkpoint capture on an ordinary chapter-seven route', () => {
  it('activates while waiting after the gallery, restores coherently and continues identically', async () => {
    const replay = parseReplay(solution), a = await draftSeven();
    const progress = new CheckpointProgress<RoomCheckpoint>(checkpointSites(a.world.level));
    const commandsAt = (tick: number) => replay.commands.filter((entry) => entry.tick === tick).map((entry) => entry.command);
    const blocked = new Set<string>();
    let activatedAt: number | undefined;
    // The authored route up to its idle wait at the bell (ticks < 850), then
    // ordinary stillness: no command is issued until the zone activates.
    for (let tick = 0; tick < 1150 && activatedAt === undefined; tick++) {
      const result = await a.advance(tick < 850 ? commandsAt(tick) : []);
      expect(result.caught).toBe(false);
      const p = a.state.player.snapshot(), mode = a.state.monster!.snapshot().state.mode;
      const decision = progress.decide({ player: p, tickInFlight: a.ticks.inFlight || a.state.player.inFlight, creatureMode: mode });
      if (decision.kind === 'pending') decision.blocked.forEach((reason) => blocked.add(`${reason}:${mode}`));
      if (decision.kind !== 'activate') continue;
      const before = a.snapshot(), checkpoint = a.snapshot();
      expect(() => restoreRoomCheckpoint(checkpoint, a.levelInfo)).not.toThrow();
      expect(a.snapshot()).toEqual(before);
      progress.activate(decision.site, p.step, checkpoint); activatedAt = tick;
      expect(calmCreature(mode)).toBe(true); expect(p.hum).toBe(false); expect(p.humGain).toBe(0);
    }
    expect(activatedAt).toBeGreaterThanOrEqual(850);
    expect([...blocked].some((reason) => reason.startsWith('creature:'))).toBe(true);
    const checkpoint = progress.active!.value;
    // An independent deep copy: the retained value is compared against it, never against itself.
    const frozen = structuredClone(checkpoint), frozenHash = await hashJson(plain(frozen));
    expect(progress.active!.site.id).toBe('gallery-approach');
    expect(checkpoint.version).toBe(6); expect(checkpoint.acoustic.step).toBe((activatedAt! + 1) * 14);
    expect(checkpoint.doors!.doors[0]!.openedAt).not.toBeNull(); expect(checkpoint.bell!.placed).not.toBeNull();
    expect(checkpoint.glass!.panes[0]!.brokenAt).not.toBeNull(); expect(checkpoint.player.pulses).toEqual([]);
    // Restore directly from the retained value, as the runtime does on every respawn.
    const b = await draftSeven(progress.active!.value);
    expect(b.snapshot()).toEqual(frozen);
    // Ordinary continuation: the authored exit walk, shifted to the activation.
    const shift = activatedAt! + 1 - 850;
    let completed = false;
    const early: { commands: PlayerCommand[]; samples: unknown }[] = [];
    for (let tick = activatedAt! + 1; tick <= activatedAt! + 1 + 70 && !completed; tick++) {
      const commands = commandsAt(tick - shift);
      const [ra, rb] = [await a.advance(commands), await b.advance(commands)];
      expect(rb.samples).toEqual(ra.samples); expect(rb.caught).toBe(ra.caught);
      if (early.length < 12) early.push({ commands, samples: rb.samples });
      completed = a.state.player.snapshot().completed;
    }
    expect(completed).toBe(true); expect(b.state.player.snapshot().completed).toBe(true);
    expect(b.snapshot()).toEqual(a.snapshot());
    expect(await hashJson(plain(b.snapshot()))).toBe(await hashJson(plain(a.snapshot())));
    // The retained checkpoint was not mutated by restoration or by the play
    // that followed: it still equals the independent copy taken at activation.
    expect(progress.active!.value).toBe(checkpoint);
    expect(plain(progress.active!.value)).toEqual(plain(frozen)); expect(await hashJson(plain(progress.active!.value))).toBe(frozenHash);
    // A second respawn from the same retained value restores the same world and
    // replays the same opening sensor blocks.
    const c = await draftSeven(progress.active!.value);
    expect(c.snapshot()).toEqual(frozen);
    for (const { commands, samples } of early) expect((await c.advance(commands)).samples).toEqual(samples);
    expect(plain(progress.active!.value)).toEqual(plain(frozen));
  }, 180000);
});
