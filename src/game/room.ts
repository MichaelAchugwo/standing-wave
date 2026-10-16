import { ACOUSTICS } from '../acoustics/config';
import { CpuAcoustics } from '../acoustics/cpu/solver';
import { WebGlAcoustics } from '../acoustics/gpu/webgl';
import { WebGpuAcoustics } from '../acoustics/gpu/webgpu';
import { AcousticTicks } from '../acoustics/tick';
import { AmbientBackend } from '../world/ambient';
import { normalizeMovement } from '../core/commands';
import { PlayerSimulation, PLAYER } from './player';
import type { PlayerCommand } from './player';
import './room.css';
import { FieldAudio } from '../audio/output';
import { listeningRoom, roomData as quietRoomData, roomSensors as quietEars } from './listening-room';
import { Rattle } from './rattle';
import { exitGlyphAlpha } from './exit-reveal';
import { restoreRoomCheckpoint, type RoomCheckpoint } from './checkpoint';
import { CheckpointProgress, ENTRY_CHECKPOINT, captureRoomCheckpoint, checkpointSites, roomCheckpointVersion, type ActiveCheckpoint } from './checkpoints';
import { hashJson } from '../core/hash';
import { parseReplay } from '../core/replay';
import encounterData from '../content/encounter-room.json';
import { MonsterBody, MONSTER_BODY } from '../world/encounter';
import { GlassMechanisms } from '../world/glass';
import { advanceRoomTick } from '../world/room-tick';
import { SoundDoors } from '../world/sound-doors';
import { bellRoom, bellRoomData, bellRoomSensors } from './bell-room';
import { encounterRoom } from './encounter-room';
import { loadChapter, campaignChapters, chapterPlayerRoom } from './campaign';
import { loadChapterDraft } from './chapter-drafts';
import { strings } from '../ui/strings';
import { saveChapterProgress } from './progress';
import { readSettings, saveSettings } from './settings';
import { actionForKey } from './keybindings';
import { bindingPanel } from './keybindings-panel';
import { cloakRoomData } from './cloak-room';
import { cloakSourceGain } from './cloak';
import { machineRoom, machineRoomData, machineRoomSensors } from './machine-room';
import { startOffline } from '../platform/offline';
import { freshHandBell, handBellAim, type HandBellState } from './hand-bell';
import { handBellRoomData } from './hand-bell-room';
import { SoundCaptions, captionText } from './sound-captions';
import { TouchStick } from './touch-stick';
import { drawCreature } from './creature-tells';
import { StageCamera } from './phone-camera';
import { MovementHeading } from './throw-heading';

startOffline(document.getElementById('offline-note')!);

const params = new URLSearchParams(location.search);
const chapterNumber = params.has('chapter') ? Number(params.get('chapter')) : undefined;
const draftNumber = chapterNumber === undefined && params.has('draft') ? Number(params.get('draft')) : undefined;
const chapter = chapterNumber !== undefined ? loadChapter(chapterNumber) : draftNumber !== undefined ? loadChapterDraft(draftNumber) : undefined;
const handBellEnabled = chapter?.handBell ?? (params.get('handbell') === '1');
const machineEnabled = !chapter && !handBellEnabled && params.get('machine') === '1';
const cloakEnabled = !chapter && !handBellEnabled && !machineEnabled && params.get('cloak') === '1';
const bellEnabled = !chapter && !handBellEnabled && !cloakEnabled && !machineEnabled && params.get('bell') === '1';
const encounterEnabled = !chapter && !handBellEnabled && !bellEnabled && !cloakEnabled && !machineEnabled && params.get('encounter') === '1';
const cloak = machineEnabled ? machineRoomData.cloak : cloakEnabled ? cloakRoomData.cloak : undefined;
const roomData = chapter?.roomData ?? (handBellEnabled ? handBellRoomData : machineEnabled ? machineRoomData : cloakEnabled ? cloakRoomData : bellEnabled ? bellRoomData : encounterEnabled ? { ...quietRoomData, ...encounterData } : quietRoomData);
const levelContent = chapter?.content ?? roomData;
const world = chapter ?? (machineEnabled ? machineRoom() : bellEnabled ? bellRoom() : encounterEnabled ? encounterRoom() : listeningRoom());
const { width, height, halo, materials, floors, map } = world;
const earPositions = chapter?.sensors ?? (machineEnabled ? machineRoomSensors : bellEnabled ? bellRoomSensors : quietEars);
const monsterDefinition = chapter?.monster ?? (machineEnabled ? machineRoomData.monster : encounterEnabled ? encounterData.monster : undefined);
const carriedStone = chapter?.carriedStone ?? (!machineEnabled && !handBellEnabled);
const playerRoom = chapter ? chapterPlayerRoom(chapter) : { carriedStone, exit: roomData.exit, ...(cloak ? { cloak } : {}), ...(handBellEnabled ? { handBell: true } : {}) };
let handBell: HandBellState | undefined = handBellEnabled ? freshHandBell() : undefined;
const glassDefinitions = 'glass' in world ? world.glass : [];
let glass = glassDefinitions.length ? new GlassMechanisms(glassDefinitions, map, halo) : undefined;
let glassState = glass?.snapshot();
const doorDefinitions = 'doors' in world ? world.doors : [];
let doors = doorDefinitions.length ? new SoundDoors(doorDefinitions, map, halo) : undefined;
let doorState = doors?.snapshot();
let monster = monsterDefinition ? new MonsterBody(map, monsterDefinition, floors) : undefined;
let caught = false, catches = 0, respawnTimer = 0;
/** A capture's respawn survives pause/blur/hidden/orientation interruptions.
 * Only a newer open (Start, Restart or this respawn itself) consumes it. A
 * lifecycle hold completes on return to a visible, focused page; a hold made by
 * the key panel, or left by a failed automatic open, waits for Resume. */
type RespawnPlan = { origin: ActiveCheckpoint<RoomCheckpoint> | undefined; dueAt: number; resumeOnly: boolean };
let respawnPending: RespawnPlan | undefined, respawnFailure: string | undefined;
const checkpointVersion = roomCheckpointVersion({ handBell: handBellEnabled, cloak: !!cloak, doors: doorDefinitions.length, glass: glassDefinitions.length, monster: !!monsterDefinition });
const checkpoints = new CheckpointProgress<RoomCheckpoint>(chapter ? checkpointSites(chapter.level) : []);
// The checkpoint the current run was restored from; replays start only at the entry.
let runOrigin = ENTRY_CHECKPOINT, checkpointPending: string | undefined;
let levelHashPromise: Promise<string> | undefined;
/** Authored content is fixed for the document's lifetime; hash it once. */
function levelHash() {
  return levelHashPromise ??= hashJson(levelContent).catch((error: unknown) => { levelHashPromise = undefined; throw error; });
}
const checkpointLevel = (hash: string) => ({ hash, config: { width, height, components: 3 as const, halo }, map, floors, room: playerRoom, glass: glassDefinitions, doors: doorDefinitions,
  sourceCells: world.ambient.cells, ...(monsterDefinition ? { monster: monsterDefinition } : {}) });
if (machineEnabled) {
  document.querySelector('h1')!.textContent = strings.machineTitle;
  document.querySelector('.intro')!.textContent = strings.machineIntro;
}
if (handBellEnabled && !chapter) {
  document.querySelector('h1')!.textContent = strings.handBellTitle;
  document.querySelector('.intro')!.textContent = strings.handBellIntro;
}
if (cloakEnabled) {
  document.querySelector('h1')!.textContent = strings.cloakTitle;
  document.querySelector('.intro')!.textContent = strings.cloakIntro;
}
if (encounterEnabled || bellEnabled) {
  document.querySelector('h1')!.textContent = bellEnabled ? 'The bell room' : 'The listener';
  const link = document.querySelector<HTMLAnchorElement>('#room-link')!; link.href = './room.html'; link.textContent = 'Return to the quiet room';
  if (bellEnabled) { const other = document.querySelector<HTMLAnchorElement>('#bell-link')!; other.href = './room.html?encounter=1'; other.textContent = 'Try the listener room'; }
}
let player = new PlayerSimulation(map, roomData.spawn, floors, playerRoom);
let rattle = new Rattle();
const status = document.querySelector<HTMLParagraphElement>('#status')!, start = document.querySelector<HTMLButtonElement>('#start')!, pause = document.querySelector<HTMLButtonElement>('#pause')!;
const restart = document.querySelector<HTMLButtonElement>('#restart')!;
const nextHall = document.querySelector<HTMLAnchorElement>('#next-hall')!;
const home = document.querySelector<HTMLAnchorElement>('#home')!;
home.textContent = strings.home;
home.href = `./index.html${['webgl2', 'webgpu'].includes(params.get('backend') ?? '') ? '?backend=' + params.get('backend') : ''}`;
function saveProgress(completed: boolean) {
  if (!chapter || chapterNumber === undefined) return;
  document.querySelector('#progress-note')!.textContent = saveChapterProgress(chapterNumber, completed) ? strings.progressSaved : strings.progressUnavailable;
}
const selector = document.querySelector<HTMLSelectElement>('#backend')!, pitch = document.querySelector<HTMLInputElement>('#pitch')!;
if (['webgl2', 'webgpu'].includes(params.get('backend') ?? '')) selector.value = params.get('backend')!;
if (chapter) {
  const copy = { 1: [strings.chapter1Title, strings.chapter1Intro, strings.chapter1Note], 2: [strings.chapter2Title, strings.chapter2Intro, strings.chapter2Note], 3: [strings.chapter3Title, strings.chapter3Intro, strings.chapter3Note], 4: [strings.chapter4Title, strings.chapter4Intro, strings.chapter4Note], 5: [strings.chapter5Title, strings.chapter5Intro, strings.chapter5Note], 7: [strings.chapter7Title, strings.chapter7Intro, strings.chapter7Note] }[(chapterNumber ?? draftNumber) as 1 | 2 | 3 | 4 | 5 | 7];
  document.title = `Standing Wave — ${copy[0]}`;
  document.querySelector('h1')!.textContent = copy[0]!;
  document.querySelector('.intro')!.textContent = copy[1]!;
  document.querySelector('#story')!.textContent = copy[2]!;
}
let field = document.querySelector<HTMLCanvasElement>('#field')!;
const actors = document.querySelector<HTMLCanvasElement>('#actors')!; actors.width = width * 10; actors.height = height * 10;
const context = actors.getContext('2d')!;
const surfaces = document.querySelector<HTMLCanvasElement>('#surfaces')!; surfaces.width = width * 10; surfaces.height = height * 10;
const surfaceContext = surfaces.getContext('2d')!;
function paintSurfaces(current: ArrayLike<number>) {
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  const i = y * width + x;
  surfaceContext.fillStyle = current[i] === 1 ? '#ccd1c7' : current[i] === 2 ? '#8b754b' : current[i] === 6 ? '#93c8c5' : floors[i] === 3 ? '#285438' : floors[i] === 5 ? '#233d57' : floors[i] === 2 ? '#425052' : '#313438';
  surfaceContext.fillRect(x * 10, y * 10, 10, 10);
  if (current[i] === 1) { surfaceContext.strokeStyle = '#6b7970'; surfaceContext.strokeRect(x * 10, y * 10, 10, 10); }
  if (current[i] === 6) { surfaceContext.strokeStyle = '#d0eeee'; surfaceContext.beginPath(); surfaceContext.moveTo(x * 10, (y + 1) * 10); surfaceContext.lineTo((x + 1) * 10, y * 10); surfaceContext.stroke(); }
}
}
paintSurfaces(materials);
let solver: WebGlAcoustics | WebGpuAcoustics | undefined, device: GPUDevice | undefined, ticks: AcousticTicks | undefined;
let active = false, inFlight = false, failure: string | undefined, selected = '', frameId = 0;
let lifecycleEpoch = 0, opening = false, run = 0, restartMs: number | undefined;
/** The lifecycle phase is published as body[data-room-phase] so presentation
 * (src/ui/room-chrome.ts) follows the room's state, never its display text. */
type RoomPhase = 'briefing' | 'preparing' | 'running' | 'paused' | 'caught' | 'completed' | 'stopped';
function roomPhase(): RoomPhase {
  if (opening) return 'preparing';
  if (failure) return 'stopped';
  if (respawnPending) return 'caught';
  if (!document.body.dataset.started) return 'briefing';
  if (player.snapshot().completed) return 'completed';
  return active ? 'running' : 'paused';
}
function publishPhase() { const phase = roomPhase(); if (document.body.dataset.roomPhase !== phase) document.body.dataset.roomPhase = phase; }
/** Every status change goes through here and republishes the phase. While an
 * open settles, the phase stays preparing until the open's finally. */
function setStatus(text: string) { status.textContent = text; publishPhase(); }
let framePromise: Promise<void> | undefined, entryCheckpoint: RoomCheckpoint | undefined;
let failureAudio: ReturnType<FieldAudio['snapshot']> | undefined;
let nextTickAt = 0;
function scheduleTick(reset = false) {
  const now = performance.now();
  if (reset) nextTickAt = now;
  else nextTickAt = Math.max(nextTickAt + 1000 / 60, now - 1000 / 60);
  frameId = window.setTimeout(() => { framePromise = frame(); }, Math.max(0, nextTickAt - now));
}
let commands: PlayerCommand[] = [], measuredPeak = 0;
const measuredClassPeaks = [0, 0, 0];
let buildInfo: unknown;
const audio = new FieldAudio();
const captions = new SoundCaptions(), captionDisplay = document.querySelector<HTMLElement>('#sound-captions')!;
const initialSettings = readSettings();
let preferences = initialSettings.settings;
const settingsNote = document.querySelector<HTMLParagraphElement>('#settings-note')!;
settingsNote.textContent = initialSettings.status === 'newer' ? strings.settingsNewer : initialSettings.status === 'invalid' ? strings.settingsInvalid : initialSettings.status === 'unavailable' ? strings.settingsUnavailable : '';
const brightness = document.querySelector<HTMLInputElement>('#brightness')!, softer = document.querySelector<HTMLInputElement>('#soft')!, alternate = document.querySelector<HTMLInputElement>('#palette')!;
const volume = document.querySelector<HTMLInputElement>('#volume')!, localFeedback = document.querySelector<HTMLInputElement>('#local-feedback')!;
const captionToggle = document.querySelector<HTMLInputElement>('#captions')!;
document.querySelector('#captions-label')!.textContent = strings.captionsLabel;
document.querySelector('#captions-help')!.textContent = strings.captionsHelp;
function drawCaptions() {
  const text = preferences.captions && active ? captionText(captions.snapshot().cues) : '';
  if (captionDisplay.textContent !== text) captionDisplay.textContent = text;
  captionDisplay.hidden = text.length === 0;
}
function applyPreferences() {
  brightness.value = String(preferences.brightness); softer.checked = preferences.softFlashes; alternate.checked = preferences.alternateColors;
  volume.value = String(preferences.volume); volume.setAttribute('aria-valuetext', `${Math.round(preferences.volume * 100)}%`); localFeedback.checked = preferences.localFeedback;
  field.style.filter = `brightness(${preferences.brightness * (preferences.softFlashes ? 0.55 : 1)}) hue-rotate(${preferences.alternateColors ? 65 : 0}deg)`;
  audio.setPreferences(preferences.volume, preferences.localFeedback);
  captionToggle.checked = preferences.captions; drawCaptions();
}
applyPreferences();
let aim = { x: roomData.spawn.x + 2, y: roomData.spawn.y };
let throwPointer: { id: number; x: number; y: number; dragged: boolean } | undefined;
// Adapter-only aim state. Commands still carry an absolute world aim.
// aimFromHeading marks an aim derived from this run's movement heading, which
// does not outlive the run.
let cursorAim = false, aimFromHeading = false;
const heading = new MovementHeading();
const DEFAULT_THROW_REACH = 2.5;
/** Without a fresh cursor or drag aim, aim along this run's last issued nonzero
 * movement. Before any movement in the run, the caller's existing default stays. */
function headingAim(fallback: { x: number; y: number }) {
  const direction = heading.current(performance.now());
  aimFromHeading = !!direction;
  if (!direction) return fallback;
  const p = player.snapshot();
  return { x: p.x + direction.x * DEFAULT_THROW_REACH, y: p.y + direction.y * DEFAULT_THROW_REACH };
}
const keyboardAim = () => cursorAim ? aim : headingAim(aim);
const buttonAim = () => { const p = player.snapshot(); return headingAim({ x: p.x + 2, y: p.y }); };
const keyboardThrowHeld = () => [...keys].some((code) => actionForKey(bindings, code) === 'throw');
const inputLog: { tick: number; sequence: number; command: PlayerCommand }[] = [];
let replayOverflow = false;
async function replay() {
  // core/replay has no base-state field: a log recorded after a checkpoint
  // respawn would replay from the entry and silently describe another run.
  if (runOrigin !== ENTRY_CHECKPOINT) throw new Error(`This run resumed at checkpoint "${runOrigin}". Replays start at the level entry only; Restart to record a complete run.`);
  if (replayOverflow) throw new Error('Recording capacity exceeded; this run cannot be exported as complete.');
  const commands = structuredClone(inputLog), durationTicks = player.snapshot().step / 14;
  return parseReplay({ version: 1, levelId: roomData.id, levelHash: await levelHash(), seed: 1, durationTicks, commands });
}
const inputEvents: { type: string; trusted: boolean; pointerType?: string; action: string }[] = [];
function record(event: Event, action: string) { inputEvents.push({ type: event.type, trusted: event.isTrusted, ...(event instanceof PointerEvent ? { pointerType: event.pointerType } : {}), action }); if (inputEvents.length > 64) inputEvents.shift(); }
const pointers = new Map<number, string>(), keys = new Set<string>();
// Editing keys pauses play; it also holds a pending capture respawn until
// Resume, like an ordinary pause: returning to the page does not complete it.
let bindings = bindingPanel((next) => { bindings = next; }, () => { if (respawnPending) { respawnPending.resumeOnly = true; suspend(); } else if (active) suspend(); else release(); });
function controls() {
  const held = new Set([...pointers.values(), ...[...keys].map((code) => actionForKey(bindings, code))]);
  // A touch stick, when engaged, owns direction and chooses a gait by how far
  // it is pushed; held Sneak/Run buttons and keys still apply on top of it.
  const stick = touchStick.reading();
  const move = stick.active ? normalizeMovement(stick.x, stick.y) : normalizeMovement(Number(held.has('right')) - Number(held.has('left')), Number(held.has('down')) - Number(held.has('up')));
  heading.update(move, performance.now());
  commands.push(move, { kind: 'run', held: held.has('run') || stick.gait === 'run' }, { kind: 'sneak', held: held.has('sneak') || stick.gait === 'sneak' },
    { kind: 'hum', held: held.has('hum'), pitch: Number(pitch.value) });
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-held]')) button.setAttribute('aria-pressed', String(held.has(button.dataset.held!)));
}
function release() { pointers.clear(); keys.clear(); throwPointer = undefined; touchStick.reset(); commands = [{ kind: 'throw', phase: 'cancel' }]; controls(); }
function nearbyNeedle(state = player.snapshot()) {
  const x = state.x / ACOUSTICS.cellSize, y = state.y / ACOUSTICS.cellSize;
  let distance = Math.hypot(x - roomData.rattle.x, y - roomData.rattle.y), value = rattle.needle;
  glassState?.definitions.forEach((pane, index) => {
    if (glassState!.panes[index]!.brokenAt !== null) return;
    const next = Math.hypot(x - pane.sensorCell % width, y - Math.floor(pane.sensorCell / width));
    if (next < distance) { distance = next; value = Math.min(1, Math.sqrt(glassState!.panes[index]!.energy) / pane.thresholdRms); }
  });
  doorState?.definitions.forEach((door, index) => {
    // Stand at the cavity mouth while its sensor measures the far antinode.
    const point = chapter?.doorFeedback.find((hint) => hint.id === door.id) ?? (bellEnabled ? { x: bellRoomData.cavity.left, y: bellRoomData.cavity.mouthY } : { x: door.sensorCell % width, y: Math.floor(door.sensorCell / width) });
    const next = Math.hypot(x - point.x, y - point.y);
    if (next < distance) { distance = next; value = Math.min(1, Math.sqrt(doorState!.doors[index]!.energy) / door.thresholdRms); }
  });
  return { distance, value };
}
function draw() {
  context.clearRect(0, 0, actors.width, actors.height);
  const state = player.snapshot(); context.fillStyle = '#f2f0cf'; context.beginPath(); context.arc(state.x / ACOUSTICS.cellSize * 10, state.y / ACOUSTICS.cellSize * 10, PLAYER.radius / ACOUSTICS.cellSize * 10, 0, 2 * Math.PI); context.fill();
  if (state.cloak?.fade) { context.save(); context.strokeStyle = '#80b99a'; context.lineWidth = 5; context.stroke(); context.restore(); }
  for (const stone of [...(state.stone ? [state.stone] : []), ...(state.groundStones ?? [])]) { context.fillStyle = '#d9c6a0'; context.beginPath(); context.arc(stone.x / ACOUSTICS.cellSize * 10, stone.y / ACOUSTICS.cellSize * 10, 4, 0, 2 * Math.PI); context.fill(); }
  if (state.throwHeld || handBell?.held) {
    // A held keyboard throw follows the player's heading until release.
    if (!throwPointer && keyboardThrowHeld()) aim = keyboardAim();
    const anchor = handBell?.held ? handBellAim(state, aim) : undefined;
    const target = anchor ? { x: (anchor.x + 0.5) * ACOUSTICS.cellSize, y: (anchor.y + 0.5) * ACOUSTICS.cellSize } : aim;
    context.strokeStyle = '#b2d7c0'; context.beginPath(); context.moveTo(state.x / ACOUSTICS.cellSize * 10, state.y / ACOUSTICS.cellSize * 10); context.lineTo(target.x / ACOUSTICS.cellSize * 10, target.y / ACOUSTICS.cellSize * 10); context.stroke();
  }
  context.save(); context.globalAlpha = exitGlyphAlpha(chapterNumber, chapter?.roomData, state.step, rattle.energy); context.fillStyle = '#a4cbb0'; context.font = '24px system-ui'; context.fillText('↗', roomData.exit.x / ACOUSTICS.cellSize * 10, roomData.exit.y / ACOUSTICS.cellSize * 10); context.restore();
  // Each behaviour has its own posture, drawn only where sound lights the creature.
  if (monster) drawCreature(context, monster.snapshot(), 10 / ACOUSTICS.cellSize, MONSTER_BODY.radius);
  const inventory = document.querySelector<HTMLElement>('#inventory')!;
  inventory.textContent = caught ? strings.caughtInventory : state.completed ? strings.exitFound : [state.carrying ? strings.stoneCarried : state.stone?.remaining ? strings.stoneInFlight : state.stone ? strings.stoneOnGround : strings.handsEmpty,
    ...(state.hiding ? [strings.hiddenNote] : []), ...(state.cloak ? [!state.cloak.used ? strings.cloakReady : state.cloak.remaining || state.cloak.fade ? strings.cloakActive : strings.cloakSpent] : [])].join(' · ');
  if (handBell && !caught && !state.completed) inventory.textContent = handBell.placed ? strings.handBellPlaced : strings.handBellCarried;
  // What the player holds, published for presentation so it never parses the text above.
  const item = caught || state.completed ? 'none' : handBell ? (handBell.placed ? 'none' : 'handbell') : state.carrying ? 'stone'
    : state.cloak?.used && (state.cloak.remaining || state.cloak.fade) ? 'cloak' : 'none';
  if (inventory.dataset.item !== item) inventory.dataset.item = item;
  const itemButton = document.querySelector<HTMLButtonElement>('#throw')!;
  if (handBell) { itemButton.textContent = handBell.placed ? strings.handBellPlaced : strings.handBellPlace; itemButton.disabled = !!handBell.placed; }
  const needle = document.querySelector<HTMLElement>('#needle')!;
  const nearby = nearbyNeedle(state);
  needle.style.transform = `rotate(${-55 + nearby.value * 110}deg)`; needle.parentElement!.hidden = (!!chapter && !glassDefinitions.length && !doorDefinitions.length) || !state.hum || nearby.distance > 30;
  document.querySelector('#diagnostics')!.textContent = `${monster ? 'Listener ' + monster.snapshot().state.mode + ' · ' : ''}${selected || 'Not started'} · tick ${state.step / 14} · completed sensor peak ${measuredPeak.toExponential(3)}\n${width} × ${height} authored cells at the common cell size; 840 acoustic updates/second of simulation time. No real-time performance claim.`;
  camera.update({ x: state.x, y: state.y }, cameraSnap); cameraSnap = false;
}
const completionStatus = () => chapterNumber === campaignChapters.at(-1) ? strings.openingEnd : strings.exitFoundStatus;
function suspend() {
  lifecycleEpoch++;
  clearTimeout(respawnTimer);
  audio.pause();
  active = false; release(); ticks?.pause(); clearTimeout(frameId); pause.textContent = strings.resumeButton;
  // A finished room keeps its completion message through a later blur, hidden page or rotation.
  setStatus(failure ? (recoverable() ? strings.roomStoppedCheckpoint : strings.roomStopped) : respawnPending ? strings.caughtHeld
    : player.snapshot().completed ? completionStatus() : strings.roomPaused);
  // A held respawn always keeps a path forward: Resume completes it. So does an
  // ordinary pause, including one that interrupts a Resume still waiting for audio.
  if (respawnPending && !failure && !opening) pause.disabled = false;
  else if (!failure && !opening && ticks && !player.snapshot().completed) pause.disabled = false;
  captions.reset(); drawCaptions();
}
/** Complete a pending capture respawn once the page is visible and focused
 * again, keeping the remainder of the caught beat. Ordinary play never runs in
 * an unfocused window (blur pauses it), and neither does a respawn. A hold that
 * waits for Resume is left alone. A newer open supersedes this plan. */
function armRespawn() {
  clearTimeout(respawnTimer);
  const plan = respawnPending;
  if (!plan || plan.resumeOnly || opening || failure || document.visibilityState !== 'visible' || !document.hasFocus()) return;
  setStatus(strings.caughtStatus); pause.disabled = true;
  respawnTimer = window.setTimeout(() => { if (respawnPending === plan && !opening) void openRoom(plan.origin, plan); }, Math.max(0, plan.dueAt - performance.now()));
}
/** After a failure, Resume can reopen the latest active checkpoint: it is
 * CPU-side data, independent of the lost device, context or audio graph. */
const recoverable = () => !!failure && !!checkpoints.active && !!entryCheckpoint;
/** Read-only capture at a committed tick boundary while this frame still owns
 * the room: no tick runs, and an open awaits this frame before replacing it. */
async function considerCheckpoint() {
  const state = player.snapshot();
  if (!checkpoints.zone(state)) { checkpointPending = undefined; return; }
  const decision = checkpoints.decide({ player: state, tickInFlight: !!ticks?.inFlight || player.inFlight, creatureMode: monster?.snapshot().state.mode });
  checkpointPending = decision.kind === 'pending' ? decision.site.id : undefined;
  if (decision.kind !== 'activate' || !solver) return;
  const { site } = decision, step = state.step, source = solver;
  const actors = { player, monster, glass, doors, bell: handBell, rattleEnergy: rattle.energy };
  try {
    const hash = await levelHash(), acoustic = await source.snapshot();
    const candidate = captureRoomCheckpoint(checkpointVersion, hash, acoustic, actors);
    if (candidate.acoustic.step !== step || candidate.player.step !== step) throw new Error('Checkpoint capture crossed a tick boundary.');
    restoreRoomCheckpoint(candidate, checkpointLevel(hash));
    checkpoints.activate(site, step, candidate);
  } catch (error) { checkpoints.fail(site, step, error); }
}
async function frame() {
  if (!active || inFlight || !ticks) return;
  inFlight = true;
  try {
    if (audio.snapshot().state !== 'running') { suspend(); return; }
    if (!audio.canAcceptBlock()) return;
    const input = commands; commands = [];
    const result = await advanceRoomTick({ player, monster, glass, doors, bell: handBell }, ticks, solver!, input, earPositions, { floors, room: playerRoom, monster: monsterDefinition,
      ...(handBellEnabled ? { map, config: { width, height, halo, components: 3 as const }, sourceCells: world.ambient.cells } : {}) });
    const { samples } = result;
    player = result.player; monster = result.monster; glass = result.glass; glassState = glass?.snapshot();
    doors = result.doors; doorState = doors?.snapshot();
    handBell = result.bell;
    if (result.map) paintSurfaces(result.map.materials);
    caught = result.caught;
    input.forEach((command, sequence) => { if (inputLog.length < 100000) inputLog.push({ tick: samples.firstStep / 14 | 0, sequence, command }); else replayOverflow = true; });
    rattle.update(samples.pressure, samples.sensorCount, 2);
    if (active) { audio.push(samples); captions.advance(samples); drawCaptions(); }
    const localGain = cloakSourceGain(player.snapshot().cloak);
    if (active && input.some((command) => command.kind === 'clap')) audio.foley('clap', localGain);
    if (active && player.snapshot().pulses.some((pulse) => pulse.kind === 'foot' && pulse.index <= 14)) audio.foley('foot', localGain);
    for (const value of samples.pressure) measuredPeak = Math.max(measuredPeak, Math.abs(value));
    samples.attribution?.pressure.forEach((value, i) => { measuredClassPeaks[i % 3] = Math.max(measuredClassPeaks[i % 3]!, Math.abs(value)); });
    draw();
    if (caught && !opening) {
      // Respawn at the latest activated checkpoint, or the entry without one.
      catches++; respawnPending = { origin: checkpoints.active, dueAt: performance.now() + 650, resumeOnly: false };
      suspend(); armRespawn();
    }
    else if (player.snapshot().completed && !opening) {
      saveProgress(true);
      suspend(); pause.disabled = true;
      if (chapterNumber !== undefined && campaignChapters.some((n) => n === chapterNumber + 1)) {
        nextHall.href = `./room.html?chapter=${chapterNumber + 1}&backend=${selected === 'WebGL2' ? 'webgl2' : 'webgpu'}`;
        nextHall.textContent = strings.nextChapter; nextHall.hidden = false;
      }
    }
    else if (!opening && checkpoints.sites.length) await considerCheckpoint();
  } catch (error) { if (!opening) stopped(error); }
  finally { inFlight = false; if (active) scheduleTick(); }
}
/** A failure ends the run. Checkpoint progress is kept: with an active
 * checkpoint, Resume reopens it on a fresh solver, device and audio graph, and
 * Restart remains the full chapter restart. A held respawn's catch is already
 * counted; its origin is the latest active checkpoint or the entry. */
function stopped(error: unknown) {
  respawnPending = undefined; clearTimeout(respawnTimer);
  failure = String(error); failureAudio = audio.snapshot(); suspend(); pause.disabled = !recoverable() || opening; restart.disabled = !entryCheckpoint;
}
/** Start/Restart open the entry and clear checkpoint progress; a capture
 * respawn opens its retained checkpoint (or the entry when none is active).
 * `automatic` is the plan of a respawn opened by its timer, outside a gesture. */
async function openRoom(origin?: ActiveCheckpoint<RoomCheckpoint>, automatic?: RespawnPlan) {
  if (opening) return;
  opening = true;
  const began = performance.now(), previousFrame = framePromise;
  const previous = player.snapshot(), aimOffset = { x: aim.x - previous.x, y: aim.y - previous.y };
  respawnPending = undefined;
  suspend(); const epoch = ++lifecycleEpoch;
  start.disabled = true; selector.disabled = true; pause.disabled = true; restart.disabled = true;
  setStatus(strings.roomPreparing); nextHall.hidden = true;
  try {
    // Keep activation inside the click handler. An outstanding old tick may
    // finish, but cannot feed audio or change the new run after this barrier.
    const audioReady = audio.start((origin?.value.player.step ?? 0) + 1);
    await Promise.all([audioReady, previousFrame]);
    if (!buildInfo) {
      const manifest = await fetch('./build-info.json'); if (!manifest.ok) throw new Error('Build the prototype before starting.'); buildInfo = await manifest.json();
    }
    const hash = await levelHash(), config = { width, height, components: 3 as const, halo };
    entryCheckpoint ??= captureRoomCheckpoint(checkpointVersion, hash, new CpuAcoustics(config, materials).snapshot(), { player: new PlayerSimulation(map, roomData.spawn, floors, playerRoom),
      monster: monsterDefinition ? new MonsterBody(map, monsterDefinition, floors) : undefined, doors: doorDefinitions.length ? new SoundDoors(doorDefinitions, map, halo) : undefined,
      glass: glassDefinitions.length ? new GlassMechanisms(glassDefinitions, map, halo) : undefined, bell: handBellEnabled ? freshHandBell() : undefined, rattleEnergy: 0 });
    // A frame that finished during the barrier may have activated a checkpoint;
    // a full restart from the entry discards it here, after that frame.
    if (!origin) checkpoints.reset();
    const restored = restoreRoomCheckpoint(origin?.value ?? entryCheckpoint, checkpointLevel(hash));
    solver?.destroy(); device?.destroy(); solver = undefined; device = undefined; ticks = undefined;
    // A fresh canvas also replaces lost graphics contexts and visual history.
    const fresh = field.cloneNode(false) as HTMLCanvasElement; field.replaceWith(fresh); field = fresh;
    const sensors = [...earPositions(restored.player.snapshot()), ...(restored.monster?.ears() ?? []), ...(restored.glass?.sensors ?? []), ...(restored.doors?.sensors ?? [])];
    const adapter = selector.value !== 'webgl2' ? await navigator.gpu?.requestAdapter() : null;
    if (adapter) {
      device = await adapter.requestDevice(); const owner = device;
      void owner.lost.then((info) => { if (device === owner && !opening) stopped(`Graphics device lost: ${info.reason}`); });
      solver = await WebGpuAcoustics.create(device, restored.acoustic, sensors); selected = 'WebGPU';
    } else {
      if (selector.value === 'webgpu') throw new Error('WebGPU adapter unavailable.');
      solver = new WebGlAcoustics(field, restored.acoustic, sensors); selected = 'WebGL2';
      fresh.addEventListener('webglcontextlost', () => { if (field === fresh && !opening) stopped('Graphics context lost.'); });
    }
    await solver.presentOn(field, width * 10, height * 10, false, true);
    player = restored.player; monster = restored.monster; glass = restored.glass; glassState = glass?.snapshot(); paintSurfaces(restored.map.materials);
    doors = restored.doors; doorState = doors?.snapshot();
    handBell = restored.bell;
    caught = false; rattle = restored.rattle; ticks = new AcousticTicks(new AmbientBackend(solver, world.ambient), sensors.length);
    failure = undefined; failureAudio = undefined; measuredPeak = 0; inputLog.length = 0; replayOverflow = false;
    measuredClassPeaks.fill(0); runOrigin = origin?.site.id ?? ENTRY_CHECKPOINT; checkpointPending = undefined; respawnFailure = undefined;
    // Keep the chosen pitch. A fresh cursor aim stays at the cursor; another
    // chosen aim keeps its offset from the player. A movement heading belongs
    // to one run: its aim returns to the room default (+2 m in x).
    const placed = player.snapshot();
    if (!cursorAim) aim = aimFromHeading ? { x: placed.x + 2, y: placed.y } : { x: placed.x + aimOffset.x, y: placed.y + aimOffset.y };
    heading.reset(); aimFromHeading = false;
    release(); cameraSnap = true; draw(); run++; restartMs = performance.now() - began;
    saveProgress(false);
    document.body.dataset.started = 'true'; pause.disabled = false; restart.disabled = false;
    if (epoch !== lifecycleEpoch || document.visibilityState !== 'visible') { suspend(); return; }
    active = true; pause.textContent = strings.pauseButton; setStatus(strings.roomRunning);
    scheduleTick(true);
  } catch (error) {
    if (automatic) {
      // The timer opens outside a gesture, where a browser may refuse to resume
      // audio. Return to the held caught state, also after an interruption during
      // the open: Resume is a gesture and retries. Opens are exclusive, so no
      // newer open owns the room here.
      await audio.destroy(); solver?.destroy(); device?.destroy(); solver = undefined; device = undefined; ticks = undefined;
      respawnFailure = String(error); respawnPending = { ...automatic, resumeOnly: true }; suspend();
      pause.disabled = false; restart.disabled = !entryCheckpoint;
    } else {
      stopped(error); await audio.destroy(); solver?.destroy(); device?.destroy(); solver = undefined; device = undefined; ticks = undefined;
      // A failed open returns to the briefing, where the graphics choice and Enter
      // room (a full restart) are the way on; Resume and Restart are hidden there.
      delete document.body.dataset.started; start.disabled = false; selector.disabled = false; setStatus(strings.roomStoppedBriefing);
    }
  } finally { opening = false; if (failure) pause.disabled = !recoverable(); publishPhase(); }
}
start.addEventListener('click', (event) => { record(event, 'start'); void openRoom(); });
restart.addEventListener('click', (event) => { record(event, 'restart'); void openRoom(); });
pause.addEventListener('click', (event) => { record(event, 'pause');
  // Resume after an interrupted caught beat completes that respawn now.
  if (respawnPending) { const plan = respawnPending; if (!opening && document.visibilityState === 'visible') void openRoom(plan.origin); return; }
  // After a failure, Resume reopens the latest active checkpoint (not a catch).
  if (failure) { const origin = checkpoints.active; if (origin && recoverable() && !opening && document.visibilityState === 'visible') void openRoom(origin); return; }
  if (active) suspend();
  else if (ticks && !failure && !inFlight && document.visibilityState === 'visible') {
    const epoch = ++lifecycleEpoch;
    pause.disabled = true;
    void audio.start(player.snapshot().step + 1).then(() => {
      // A newer restart/resume owns the room now. A stale completion must not
      // suspend that new session or replace its button/error state.
      if (epoch !== lifecycleEpoch) return;
      if (document.visibilityState !== 'visible') { suspend(); return; }
      ticks!.resume(); release(); active = true; pause.textContent = strings.pauseButton; setStatus(strings.roomRunning); scheduleTick(true);
    }).catch((error: unknown) => { if (epoch === lifecycleEpoch) stopped(error); }).finally(() => { if (epoch === lifecycleEpoch && !opening) pause.disabled = false; });
  }
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-held]')) {
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('pointerdown', (event) => { if (!active) return; record(event, button.dataset.held!); event.preventDefault(); button.setPointerCapture(event.pointerId); pointers.set(event.pointerId, button.dataset.held!); controls(); });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, (event) => { if (pointers.delete((event as PointerEvent).pointerId)) { record(event, button.dataset.held!); controls(); } });
}
// Touch and pen act on press: a secondary finger (clapping while another finger
// steers) never synthesizes a click. Mouse and keyboard keep the click, and a
// press-generated click is not counted twice.
function pressAction(selector: string, kind: 'clap' | 'interact') {
  const button = document.querySelector<HTMLButtonElement>(selector)!;
  let pressedAt = -Infinity;
  button.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || !active) return;
    event.preventDefault(); pressedAt = event.timeStamp; record(event, kind); commands.push({ kind });
  });
  button.addEventListener('click', (event) => {
    const pointerType = (event as PointerEvent).pointerType;
    if (pointerType === 'touch' || pointerType === 'pen' || (event.detail > 0 && event.timeStamp - pressedAt < 800)) return;
    record(event, kind); if (active) commands.push({ kind });
  });
}
pressAction('#clap', 'clap');
pitch.addEventListener('input', (event) => { record(event, 'pitch'); controls(); });
for (const [id, delta, label] of [['pitch-deeper', -0.001, strings.pitchDeeper], ['pitch-sharper', 0.001, strings.pitchSharper]] as const) {
  const button = document.getElementById(id)!;
  button.setAttribute('aria-label', label); button.setAttribute('title', label);
  const adjust = (event: Event) => {
    record(event, 'pitch');
    pitch.value = String(Math.max(0, Math.min(1, Math.round((Number(pitch.value) + delta) * 1000) / 1000)));
    controls();
  };
  // A secondary touch while Hum is held need not synthesize a click. Accept
  // its pointer directly; keyboard/assistive clicks still have detail zero.
  button.addEventListener('pointerdown', (event) => { event.preventDefault(); adjust(event); });
  button.addEventListener('click', (event) => { if (event.detail === 0) adjust(event); });
}
pressAction('#interact', 'interact');
const throwButton = document.querySelector<HTMLButtonElement>('#throw')!;
throwButton.addEventListener('pointerdown', (event) => {
  if (!active) return; event.preventDefault(); record(event, 'throw-hold');
  throwPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false }; throwButton.setPointerCapture(event.pointerId);
  aim = buttonAim(); commands.push({ kind: 'throw', phase: 'hold', aim: { ...aim } });
});
throwButton.addEventListener('pointermove', (event) => {
  if (throwPointer?.id !== event.pointerId) return;
  const dx = event.clientX - throwPointer.x, dy = event.clientY - throwPointer.y;
  if (Math.hypot(dx, dy) > 6) { throwPointer.dragged = true; aimFromHeading = false; aim = { x: player.snapshot().x + dx / 35, y: player.snapshot().y + dy / 35 }; }
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) throwButton.addEventListener(name, (event) => {
  if (throwPointer?.id !== (event as PointerEvent).pointerId) return;
  const { dragged } = throwPointer; throwPointer = undefined; record(event, name === 'pointerup' ? 'throw-release' : 'throw-cancel');
  if (name === 'pointerup' && active) {
    // A tap without a drag throws along the heading from the release position.
    if (!dragged) aim = buttonAim();
    commands.push({ kind: 'throw', phase: 'release', aim: { ...aim } }); cursorAim = false;
  } else commands.push({ kind: 'throw', phase: 'cancel' });
});
document.querySelector('#lab-toggle')!.addEventListener('click', () => { document.querySelector<HTMLPreElement>('#diagnostics')!.hidden = !document.querySelector<HTMLPreElement>('#diagnostics')!.hidden; });
for (const control of [brightness, softer, alternate, volume, localFeedback, captionToggle]) control.addEventListener('input', () => {
  preferences = { version: 2, brightness: Number(brightness.value), softFlashes: softer.checked, alternateColors: alternate.checked, volume: Number(volume.value), localFeedback: localFeedback.checked, captions: captionToggle.checked };
  applyPreferences();
  const saved = saveSettings(preferences);
  settingsNote.textContent = saved === 'saved' ? strings.settingsSaved : saved === 'newer' ? strings.settingsNewer : strings.settingsUnavailable;
});
const stage = document.querySelector<HTMLDivElement>('#stage')!;
// Phones: follow the player at a readable scale; desktop keeps the whole level.
const camera = new StageCamera(stage, { width: width * ACOUSTICS.cellSize, height: height * ACOUSTICS.cellSize }, (() => {
  // Frame the walkable area with a small margin, not the silent outer halo.
  let left = width, top = height, right = 0, bottom = 0;
  map.walkable.forEach((open, cell) => { if (open) { const x = cell % width, y = Math.floor(cell / width); left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1); } });
  const margin = 0.6, size = ACOUSTICS.cellSize;
  return right > left ? { left: Math.max(0, left * size - margin), top: Math.max(0, top * size - margin), right: Math.min(width * size, right * size + margin), bottom: Math.min(height * size, bottom * size + margin) } : undefined;
})());
let cameraSnap = true;
stage.style.aspectRatio = `${width} / ${height}`;
stage.style.setProperty('--room-aspect', String(width / height));
stage.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  // Map through the field's on-screen box, which includes any phone-camera zoom.
  const rect = field.getBoundingClientRect(); cursorAim = true; aimFromHeading = false; aim = { x: Math.max(0, Math.min(width - 1, (event.clientX - rect.left) / rect.width * width)) * ACOUSTICS.cellSize, y: Math.max(0, Math.min(height - 1, (event.clientY - rect.top) / rect.height * height)) * ACOUSTICS.cellSize };
});
stage.addEventListener('contextmenu', (event) => event.preventDefault());
// Touch movement: a floating stick anywhere on the play area, plus a fixed pad
// where the page provides a [data-move-stick] host. Mouse input keeps its roles.
const touchStick = new TouchStick(stage, (_reading, event) => { if (event) record(event, 'move-stick'); if (active) controls(); }, document.querySelector<HTMLElement>('[data-move-stick]'), () => active);
stage.addEventListener('pointerdown', (event) => {
  if (!active || event.pointerType !== 'mouse') return;
  if (event.button === 0) { record(event, 'clap'); commands.push({ kind: 'clap' }); }
  if (event.button === 2) { event.preventDefault(); stage.setPointerCapture(event.pointerId); pointers.set(event.pointerId, 'hum'); record(event, 'hum'); controls(); }
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(name, (event) => { if (pointers.delete((event as PointerEvent).pointerId)) controls(); });
stage.addEventListener('wheel', (event) => { if (!active) return; event.preventDefault(); pitch.value = String(Math.max(0, Math.min(1, Number(pitch.value) - event.deltaY * 0.001))); controls(); }, { passive: false });
window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey || (event.target instanceof HTMLElement && (['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName) || event.target.isContentEditable || event.target.closest('#keybindings')))) return;
  if (event.code === 'Space' && event.target instanceof HTMLElement && event.target.closest('button, summary, a')) return;
  const action = actionForKey(bindings, event.code);
  if (action === 'pause' && !event.repeat && !pause.disabled) { event.preventDefault(); pause.click(); return; }
  if (!active) return;
  if (event.code === 'Backquote' && !event.repeat) document.querySelector<HTMLButtonElement>('#lab-toggle')!.click();
  if (!action) return; event.preventDefault();
  if (action === 'deeper' || action === 'sharper') { pitch.value = String(Math.max(0, Math.min(1, Number(pitch.value) + (action === 'deeper' ? -0.02 : 0.02)))); controls(); return; }
  if (event.repeat || keys.has(event.code)) return;
  record(event, action);
  if (action === 'interact' || action === 'clap') { commands.push({ kind: action }); return; }
  const alreadyThrowing = [...keys].some((code) => actionForKey(bindings, code) === 'throw');
  keys.add(event.code);
  if (action === 'throw' && !alreadyThrowing) { aim = keyboardAim(); commands.push({ kind: 'throw', phase: 'hold', aim: { ...aim } }); }
  controls();
});
window.addEventListener('keyup', (event) => {
  if (!keys.delete(event.code)) return;
  event.preventDefault();
  if (actionForKey(bindings, event.code) === 'throw' && active && !keyboardThrowHeld()) { aim = keyboardAim(); commands.push({ kind: 'throw', phase: 'release', aim: { ...aim } }); cursorAim = false; }
  controls();
});
// Leaving pauses play and holds a pending capture respawn; returning to a
// visible, focused page completes a lifecycle hold. Ordinary pauses and key-panel
// holds stay explicit.
window.addEventListener('blur', suspend);
window.addEventListener('focus', armRespawn);
screen.orientation?.addEventListener('change', () => { if (ticks) suspend(); armRespawn(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') suspend(); else armRespawn(); });
window.addEventListener('pagehide', () => { suspend(); });
window.addEventListener('pageshow', armRespawn);
Object.assign(window, { roomPrototype: { snapshot: () => ({ chapter: chapterNumber, levelId: roomData.id, bell: handBell ? structuredClone(handBell) : undefined, doors: doorState ? structuredClone(doorState) : undefined, glass: glassState ? structuredClone(glassState) : undefined, monster: monster?.snapshot(), caught, catches, player: player.snapshot(), camera: camera.snapshot(), audio: audio.snapshot(), needle: nearbyNeedle().value, active, inFlight, opening, run, restartMs,
  // Diagnostics only: checkpoint.mode and checkpointPending reflect the creature's hidden mode and must not drive player-facing UI.
  checkpoint: checkpoints.active ? { id: checkpoints.active.site.id, step: checkpoints.active.step, x: checkpoints.active.value.player.x, y: checkpoints.active.value.player.y, mode: checkpoints.active.value.monster?.state.mode ?? null } : null,
  checkpointPending: checkpointPending ?? null, checkpointFailures: checkpoints.failures.map((entry) => ({ ...entry })), runOrigin, respawnPending: !!respawnPending,
  respawnHold: respawnPending ? (respawnPending.resumeOnly ? 'resume' : 'return') : null, respawnFailure: respawnFailure ?? null, failure, failureAudio, selected, measuredPeak, measuredClassPeaks: measuredClassPeaks.slice(), inputEvents: inputEvents.slice() }), buildInfo: () => buildInfo, replay } });
draw(); publishPhase();
