import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks, type TickBackend } from '../../src/acoustics/tick';
import { toneBurst } from '../../src/acoustics/sources';
import { loadChapter } from '../../src/game/campaign';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { PLAYER, PlayerSimulation } from '../../src/game/player';
import { MonsterBody, MONSTER_BODY, CONTACT_TOLERANCE, advanceEncounter } from '../../src/world/encounter';
import { circleFits } from '../../src/world/collision';
import { hashJson } from '../../src/core/hash';
import { AmbientBackend } from '../../src/world/ambient';
import { BOT_PROTOCOL, botCorpus, RecklessBot } from './bots';

const [chapterArg, indexArg, mode] = process.argv.slice(2), draft = chapterArg === 'draft4' || chapterArg === 'draft5', chapter = draft ? Number(chapterArg!.slice(5)) : Number(chapterArg), index = Number(indexArg);
if (process.argv.length !== 5 || (!draft && ![2, 3].includes(chapter)) || !Number.isInteger(index) || index < 0 || index >= 100 || !['reckless', 'frozen-entry', 'frozen-world'].includes(mode ?? '')) throw new Error('Usage: bot-trial.ts 2|3|draft4|draft5 index=0..99 reckless|frozen-entry|frozen-world');
const corpus = botCorpus(), trial = corpus[index]!, c = draft ? loadChapterDraft(chapter) : loadChapter(chapter), definition = { ...c.monster!, seed: trial.monsterSeed };
// This runner uses advanceEncounter. Mechanism-bearing drafts need the full
// room-tick path before they can be admitted to this diagnostic.
if (c.glass.length || c.doors.length || c.handBell) throw Error('Bot encounter runner does not support chapter mechanisms.');
let spawn = c.roomData.spawn;
if (mode === 'frozen-world') {
  // Choose the nearest legal cell outside contact, away from the safe alcove.
  // This is a test start, never a runtime teleport or AI target injection.
  const candidates = c.map.walkable.map((_, cell) => ({ x: (cell % c.width + 0.5) * c.map.cellSizeMeters, y: (Math.floor(cell / c.width) + 0.5) * c.map.cellSizeMeters }))
    .filter((p) => circleFits(c.map, p.x, p.y, PLAYER.radius) && Math.hypot(p.x - definition.home.x, p.y - definition.home.y) >= PLAYER.radius + MONSTER_BODY.radius);
  candidates.sort((a, b) => Math.hypot(a.x - definition.home.x, a.y - definition.home.y) - Math.hypot(b.x - definition.home.x, b.y - definition.home.y));
  if (!candidates.length) throw new Error('No legal frozen world challenge location.');
  spawn = candidates[0]!;
}
const cpu = new CpuAcoustics({ width: c.width, height: c.height, halo: c.halo, components: 3, debug: false }, c.materials);
const player = new PlayerSimulation(c.map, spawn, c.floors, { carriedStone: c.carriedStone, exit: c.roomData.exit });
const monster = new MonsterBody(c.map, definition, c.floors), native = new CpuAcousticBackend(cpu, [...c.sensors(spawn), ...monster.ears()]);
const worldPulse = toneBurst(30, 0.12, 0.12), sourceCell = Math.floor(spawn.y / c.map.cellSizeMeters) * c.width + Math.floor(spawn.x / c.map.cellSizeMeters);
const backend: TickBackend = { get stepIndex() { return native.stepIndex; }, advance(steps, positions) {
  const first = native.stepIndex;
  return native.advance(steps.map((sources, k) => {
    const value = worldPulse[(first + k) % 840];
    return mode === 'frozen-world' && value !== undefined ? [...sources, { cell: sourceCell, component: 2, value }] : sources;
  }), positions);
} };
const ticks = new AcousticTicks(new AmbientBackend(backend, c.ambient), 5), bot = new RecklessBot(c.map, spawn, c.roomData.exit, trial.routeSeed);
const commandsLog = [], trace = []; let catchTick: number | null = null, completionTick: number | null = null, huntTicks = 0, contactTicks = 0, playerEarPeak = 0, playerDisplacement = 0, receiptTicks = 0;
const started = performance.now();
for (let tick = 0; tick < BOT_PROTOCOL.timeoutTicks; tick++) {
  const commands = mode === 'reckless' ? bot.commands(tick, player.snapshot()) : [];
  if (commands.length) commandsLog.push({ tick, commands });
  const result = await advanceEncounter(player, monster, ticks, commands, c.sensors), p = player.snapshot(), m = monster.snapshot();
  const distance = Math.hypot(p.x - m.state.pose.x, p.y - m.state.pose.y);
  if (distance <= PLAYER.radius + MONSTER_BODY.radius + CONTACT_TOLERANCE) contactTicks++;
  if (m.state.mode === 'hunt') huntTicks++;
  if (m.listener.capture.lastAudiblePlayer !== null) receiptTicks++;
  playerDisplacement = Math.max(playerDisplacement, Math.hypot(p.x - spawn.x, p.y - spawn.y));
  for (let k = 0; k < 14; k++) for (const ear of [3, 4]) playerEarPeak = Math.max(playerEarPeak, Math.abs(result.samples.attribution!.pressure[(k * 5 + ear) * 3]!));
  if (result.caught) catchTick = tick;
  if (p.completed) completionTick = tick;
  if (tick % 15 === 0 || catchTick !== null || completionTick !== null) trace.push({ tick, player: { x: p.x, y: p.y }, pose: m.state.pose, mode: m.state.mode,
    alert: m.listener.brain.alert, lastHeard: m.listener.brain.lastHeard, memory: m.listener.brain.memory, ownSoundUntil: m.state.ownSoundUntil,
    lastAudiblePlayer: m.listener.capture.lastAudiblePlayer, distance });
  if (catchTick !== null || completionTick !== null) break;
}
cpu.assertFinite();
const acoustic = cpu.snapshot(), finalHash = await hashJson({ content: c.content, trial, mode, spawn, player: player.snapshot(), monster: monster.snapshot(),
  acoustic: { ...acoustic, materials: [...acoustic.materials], state: Object.fromEntries(Object.entries(acoustic.state).map(([name, data]) => [name, [...data]])) } });
console.log(JSON.stringify({ chapter, ...(draft ? { draft: true } : {}), ...trial, mode, spawn, contentHash: await hashJson(c.content), route: bot.route, commandsLog, trace, finalHash,
  ticks: cpu.stepIndex / 14, durationMs: performance.now() - started, catchTick, completionTick, huntTicks, contactTicks, receiptTicks, playerEarPeak, playerDisplacement,
  result: catchTick !== null ? 'caught' : completionTick !== null ? 'escaped' : 'timeout', frozenInvariant: mode === 'reckless' ? null : commandsLog.length === 0 && catchTick === null && receiptTicks === 0 && playerEarPeak === 0 && playerDisplacement === 0 }));
