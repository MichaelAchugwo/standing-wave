import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CpuAcoustics } from '../../src/acoustics/cpu/solver';
import { CpuAcousticBackend } from '../../src/acoustics/cpu/backend';
import { AcousticTicks } from '../../src/acoustics/tick';
import { AmbientBackend } from '../../src/world/ambient';
import { parseChapter } from '../../src/game/campaign';
import { PLAYER, PlayerSimulation, type PlayerCommand } from '../../src/game/player';
import { MONSTER_BODY, MonsterBody, advanceEncounter } from '../../src/world/encounter';
import { normalizeMovement } from '../../src/core/commands';
import { hashJson } from '../../src/core/hash';
import { chapelContent, type PerimeterMaterial } from './chapel-fixture';
import { CHAPEL_PLANS, CHAPEL_ROUTES, type ChapelRoute } from './chapel-plans';
import { DRAFT4_PLANS, DRAFT4_ROUTES, draft4Content } from './draft4-plans';
import { BOT_PROTOCOL, botCorpus, RecklessBot } from './bots';

/** Development probe for chapel layouts. Every arm runs the production player,
 * moving creature, all three source classes and the unchanged solver. Ordinary
 * commands come from a deterministic waypoint script or the frozen reckless bot.
 * Exit 0 means the probe ran, not that a layout qualifies. */
const args = process.argv.slice(2);
const option = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const planName = option('plan'), arms = (option('arms') ?? 'claps,quiet,moss').split(','), output = option('out'), timeout = Number(option('ticks') ?? 900);
const routeName = option('route') ?? planName, family = option('family') ?? 'chapel';
// Two layout families share the probe: the chapter-five chapel and chapter-four candidates.
const plans: Record<string, unknown> = family === 'draft4' ? DRAFT4_PLANS : CHAPEL_PLANS, routes = family === 'draft4' ? DRAFT4_ROUTES : CHAPEL_ROUTES;
if (!['chapel', 'draft4'].includes(family) || !planName || !plans[planName] || !routeName || !routes[routeName] || !output) throw Error(`Usage: chapel-probe.ts [--family=chapel|draft4] --plan=${Object.keys(plans).join('|')} [--route=name] [--arms=claps,hum,quiet,sneak,moss,stone,reckless:0,frozen] --out=unused.json [--ticks=900]`);
const route: ChapelRoute = routes[routeName]!;
const build = (perimeter: PerimeterMaterial) => family === 'draft4' ? draft4Content(DRAFT4_PLANS[planName]!) : chapelContent(CHAPEL_PLANS[planName]!, perimeter);
const cell = (x: number, y: number) => ({ x: (x + 0.5) * 5 / 64, y: (y + 0.5) * 5 / 64 });

class Script {
  private cursor = 0;
  constructor(private readonly route: ChapelRoute, private readonly claps: boolean, private readonly gait = route.gait, private readonly stone = false, private readonly hum = false) {}
  commands(tick: number, p: { x: number; y: number }, exit: { x: number; y: number; radius: number }): PlayerCommand[] {
    const out: PlayerCommand[] = [];
    if (tick === 0) out.push({ kind: 'sneak', held: this.gait === 'sneak' });
    if (this.claps && this.route.claps.includes(tick)) out.push({ kind: 'clap' });
    if (this.hum && this.route.hum && (tick === this.route.hum.start || tick === this.route.hum.end)) out.push({ kind: 'hum', held: tick === this.route.hum.start, pitch: this.route.hum.pitch });
    // The stone arm replaces the first clap with an aimed throw of the carried stone.
    if (this.stone && this.route.throw && tick === this.route.claps[0]) {
      const aim = cell(this.route.throw[0], this.route.throw[1]);
      out.push({ kind: 'throw', phase: 'hold', aim }, { kind: 'throw', phase: 'release', aim });
    }
    if (tick < this.route.start) return out;
    if (Math.hypot(p.x - exit.x, p.y - exit.y) <= exit.radius * 0.6) return [...out, { kind: 'move', x: 0, y: 0 }, { kind: 'interact' }];
    let waypoint = this.route.waypoints[this.cursor];
    while (waypoint) {
      const target = cell(waypoint[0], waypoint[1]);
      if (Math.hypot(target.x - p.x, target.y - p.y) > 0.05) break;
      if (waypoint[2] !== undefined && tick < waypoint[2]) return [...out, { kind: 'move', x: 0, y: 0 }];
      waypoint = this.route.waypoints[++this.cursor];
    }
    const target = waypoint ? cell(waypoint[0], waypoint[1]) : exit, dx = target.x - p.x, dy = target.y - p.y, d = Math.hypot(dx, dy) || 1;
    return [...out, normalizeMovement(dx / d, dy / d)];
  }
}

async function arm(name: string) {
  const perimeter: PerimeterMaterial = name === 'moss' ? 'moss' : 'stone';
  const content = build(perimeter), world = parseChapter(content), corpus = botCorpus();
  const reckless = name.startsWith('reckless:') ? corpus[Number(name.slice(9))]! : undefined;
  const definition = reckless ? { ...world.monster!, seed: reckless.monsterSeed } : world.monster!;
  const player = new PlayerSimulation(world.map, world.roomData.spawn, world.floors, { carriedStone: world.carriedStone, exit: world.roomData.exit });
  const monster = new MonsterBody(world.map, definition, world.floors);
  const cpu = new CpuAcoustics({ width: world.width, height: world.height, halo: world.halo, components: 3, debug: false }, world.materials);
  const ticks = new AcousticTicks(new AmbientBackend(new CpuAcousticBackend(cpu, [...world.sensors(player.snapshot()), ...monster.ears()]), world.ambient), 5);
  const bot = reckless ? new RecklessBot(world.map, world.roomData.spawn, world.roomData.exit, reckless.routeSeed) : undefined;
  const script = name === 'frozen' ? undefined : new Script(route, !['quiet', 'sneak', 'stone', 'hum'].includes(name), name === 'sneak' ? 'sneak' : route.gait, name === 'stone', name === 'hum');
  const replay: { tick: number; sequence: number; command: PlayerCommand }[] = [], samples: unknown[] = [], modes: { tick: number; mode: string }[] = [];
  let huntTicks = 0, huntEntries = 0, caughtAt: number | null = null, completedAt: number | null = null, minimum = Infinity, maxAlert = 0, lastMode = 'sleep';
  const limit = reckless ? BOT_PROTOCOL.timeoutTicks : timeout;
  for (let tick = 0; tick < limit; tick++) {
    const p = player.snapshot();
    const input = bot ? bot.commands(tick, p) : script ? script.commands(tick, p, world.roomData.exit) : [];
    input.forEach((command, sequence) => replay.push({ tick, sequence, command }));
    const result = await advanceEncounter(player, monster, ticks, input, world.sensors), q = player.snapshot(), m = monster.snapshot();
    const mode = m.state.mode; if (mode === 'hunt') huntTicks++;
    if (mode !== lastMode) { modes.push({ tick, mode }); if (mode === 'hunt') huntEntries++; lastMode = mode; }
    maxAlert = Math.max(maxAlert, m.listener.brain.alert);
    minimum = Math.min(minimum, Math.hypot(q.x - m.state.pose.x, q.y - m.state.pose.y) - PLAYER.radius - MONSTER_BODY.radius);
    if (tick % 30 === 0) samples.push({ tick, player: [+(q.x / (5 / 64)).toFixed(1), +(q.y / (5 / 64)).toFixed(1)], creature: [+(m.state.pose.x / (5 / 64)).toFixed(1), +(m.state.pose.y / (5 / 64)).toFixed(1)], mode, alert: m.listener.brain.alert,
      memory: m.listener.brain.memory ? [+(m.listener.brain.memory.x / (5 / 64)).toFixed(1), +(m.listener.brain.memory.y / (5 / 64)).toFixed(1)] : null });
    if (result.caught) { caughtAt = tick; break; }
    if (q.completed) { completedAt = tick; break; }
  }
  cpu.assertFinite();
  return { arm: name, perimeter, levelHash: await hashJson(content), completedAt, caughtAt, huntTicks, huntEntries, maxAlert, minimumGap: +minimum.toFixed(4), modes, samples, replay };
}

const results = [];
for (const name of arms) {
  const started = performance.now(), result = await arm(name);
  results.push({ ...result, durationMs: Math.round(performance.now() - started) });
  console.log(JSON.stringify({ plan: planName, route: routeName, arm: result.arm, perimeter: result.perimeter, completedAt: result.completedAt, caughtAt: result.caughtAt, huntTicks: result.huntTicks,
    huntEntries: result.huntEntries, maxAlert: result.maxAlert, minimumGap: result.minimumGap, modes: result.modes.map((m) => `${m.tick}:${m.mode}`).join(' ') }));
}
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify({ family, plan: planName, route: routeName, planData: plans[planName], routeData: route, scope: 'Development probe; not chapter qualification.', results }), { flag: 'wx' });
