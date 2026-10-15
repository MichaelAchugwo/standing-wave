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
import { restoreRoomCheckpoint, type RoomCheckpoint } from './checkpoint';
import { hashJson } from '../core/hash';
import { parseReplay } from '../core/replay';
import encounterData from '../content/encounter-room.json';
import { MonsterBody, MONSTER_BODY } from '../world/encounter';
import { GlassMechanisms } from '../world/glass';
import { advanceRoomTick } from '../world/room-tick';
import { SoundDoors } from '../world/sound-doors';
import { bellRoom, bellRoomData, bellRoomSensors } from './bell-room';
import { encounterRoom } from './encounter-room';
import { loadChapter, campaignChapters } from './campaign';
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
const playerRoom = { carriedStone, exit: roomData.exit, ...(cloak ? { cloak } : {}), ...(handBellEnabled ? { handBell: true } : {}) };
let handBell: HandBellState | undefined = handBellEnabled ? freshHandBell() : undefined;
const glassDefinitions = 'glass' in world ? world.glass : [];
let glass = glassDefinitions.length ? new GlassMechanisms(glassDefinitions, map, halo) : undefined;
let glassState = glass?.snapshot();
const doorDefinitions = 'doors' in world ? world.doors : [];
let doors = doorDefinitions.length ? new SoundDoors(doorDefinitions, map, halo) : undefined;
let doorState = doors?.snapshot();
let monster = monsterDefinition ? new MonsterBody(map, monsterDefinition, floors) : undefined;
let caught = false, catches = 0, respawnTimer = 0;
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
let throwPointer: { id: number; x: number; y: number } | undefined;
const inputLog: { tick: number; sequence: number; command: PlayerCommand }[] = [];
let replayOverflow = false;
async function replay() {
  if (replayOverflow) throw new Error('Recording capacity exceeded; this run cannot be exported as complete.');
  const commands = structuredClone(inputLog), durationTicks = player.snapshot().step / 14;
  return parseReplay({ version: 1, levelId: roomData.id, levelHash: await hashJson(levelContent), seed: 1, durationTicks, commands });
}
const inputEvents: { type: string; trusted: boolean; pointerType?: string; action: string }[] = [];
function record(event: Event, action: string) { inputEvents.push({ type: event.type, trusted: event.isTrusted, ...(event instanceof PointerEvent ? { pointerType: event.pointerType } : {}), action }); if (inputEvents.length > 64) inputEvents.shift(); }
const pointers = new Map<number, string>(), keys = new Set<string>();
let bindings = bindingPanel((next) => { bindings = next; }, () => { if (active) suspend(); else release(); });
function controls() {
  const held = new Set([...pointers.values(), ...[...keys].map((code) => actionForKey(bindings, code))]);
  // A touch stick, when engaged, owns direction and chooses a gait by how far
  // it is pushed; held Sneak/Run buttons and keys still apply on top of it.
  const stick = touchStick.reading();
  const move = stick.active ? normalizeMovement(stick.x, stick.y) : normalizeMovement(Number(held.has('right')) - Number(held.has('left')), Number(held.has('down')) - Number(held.has('up')));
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
  if (state.stone) { context.fillStyle = '#d9c6a0'; context.beginPath(); context.arc(state.stone.x / ACOUSTICS.cellSize * 10, state.stone.y / ACOUSTICS.cellSize * 10, 4, 0, 2 * Math.PI); context.fill(); }
  if (state.throwHeld || handBell?.held) {
    const anchor = handBell?.held ? handBellAim(state, aim) : undefined;
    const target = anchor ? { x: (anchor.x + 0.5) * ACOUSTICS.cellSize, y: (anchor.y + 0.5) * ACOUSTICS.cellSize } : aim;
    context.strokeStyle = '#b2d7c0'; context.beginPath(); context.moveTo(state.x / ACOUSTICS.cellSize * 10, state.y / ACOUSTICS.cellSize * 10); context.lineTo(target.x / ACOUSTICS.cellSize * 10, target.y / ACOUSTICS.cellSize * 10); context.stroke();
  }
  context.fillStyle = '#a4cbb0'; context.font = '24px system-ui'; context.fillText('↗', roomData.exit.x / ACOUSTICS.cellSize * 10, roomData.exit.y / ACOUSTICS.cellSize * 10);
  if (monster) {
    const m = monster.snapshot(), pose = m.state.pose, x = pose.x / ACOUSTICS.cellSize * 10, y = pose.y / ACOUSTICS.cellSize * 10;
    context.save(); context.translate(x, y); context.rotate(pose.heading); context.globalAlpha = m.state.visibility;
    context.fillStyle = m.state.mode === 'hunt' ? '#f0603b' : '#b6774c'; context.beginPath();
    context.ellipse(0, 0, MONSTER_BODY.radius / ACOUSTICS.cellSize * 10, 28, 0, 0, Math.PI * 2); context.fill();
    context.strokeStyle = '#e8ad7c'; context.lineWidth = 3; context.beginPath(); context.moveTo(5, -28); context.lineTo(20, -45); context.moveTo(5, 28); context.lineTo(20, 45); context.stroke();
    if (m.state.mode === 'hunt' && m.state.step - m.listener.brain.modeStep < 294) { context.strokeStyle = '#ffc5a0'; context.beginPath(); context.arc(0, 0, 62, 0, Math.PI * 2); context.stroke(); }
    context.restore();
  }
  document.querySelector('#inventory')!.textContent = caught ? 'Caught. A fresh start is close.' : state.completed ? 'You found the way out.' : `${state.carrying ? 'Stone carried' : state.stone?.remaining ? 'Stone in flight' : state.stone ? 'Stone on the ground' : 'Hands empty'}${state.hiding ? ' · Hidden in the moss or water' : ''}${state.cloak ? ' · ' + (!state.cloak.used ? strings.cloakReady : state.cloak.remaining || state.cloak.fade ? strings.cloakActive : strings.cloakSpent) : ''}`;
  if (handBell && !caught && !state.completed) document.querySelector('#inventory')!.textContent = handBell.placed ? strings.handBellPlaced : strings.handBellCarried;
  const itemButton = document.querySelector<HTMLButtonElement>('#throw')!;
  if (handBell) { itemButton.textContent = handBell.placed ? strings.handBellPlaced : strings.handBellPlace; itemButton.disabled = !!handBell.placed; }
  const needle = document.querySelector<HTMLElement>('#needle')!;
  const nearby = nearbyNeedle(state);
  needle.style.transform = `rotate(${-55 + nearby.value * 110}deg)`; needle.parentElement!.hidden = (!!chapter && !glassDefinitions.length && !doorDefinitions.length) || !state.hum || nearby.distance > 30;
  document.querySelector('#diagnostics')!.textContent = `${monster ? 'Listener ' + monster.snapshot().state.mode + ' · ' : ''}${selected || 'Not started'} · tick ${state.step / 14} · completed sensor peak ${measuredPeak.toExponential(3)}\n${width} × ${height} authored cells at the common cell size; 840 acoustic updates/second of simulation time. No real-time performance claim.`;
}
function suspend() {
  lifecycleEpoch++;
  clearTimeout(respawnTimer);
  audio.pause();
  active = false; release(); ticks?.pause(); clearTimeout(frameId); pause.textContent = 'Resume'; status.textContent = failure ? 'The room stopped. Restart to try again.' : 'Paused. Held controls released.';
  captions.reset(); drawCaptions();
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
    if (caught && !opening) { catches++; suspend(); status.textContent = 'Caught. Starting again…'; pause.disabled = true; respawnTimer = window.setTimeout(() => { void openRoom(); }, 650); }
    else if (player.snapshot().completed && !opening) {
      saveProgress(true);
      suspend(); status.textContent = chapterNumber === campaignChapters.at(-1) ? strings.openingEnd : 'You found the way out. Restart to explore again.'; pause.disabled = true;
      if (chapterNumber !== undefined && campaignChapters.some((n) => n === chapterNumber + 1)) {
        nextHall.href = `./room.html?chapter=${chapterNumber + 1}&backend=${selected === 'WebGL2' ? 'webgl2' : 'webgpu'}`;
        nextHall.textContent = strings.nextChapter; nextHall.hidden = false;
      }
    }
  } catch (error) { if (!opening) stopped(error); }
  finally { inFlight = false; if (active) scheduleTick(); }
}
function stopped(error: unknown) {
  failure = String(error); failureAudio = audio.snapshot(); suspend(); pause.disabled = true; restart.disabled = !entryCheckpoint;
}
async function openRoom() {
  if (opening) return;
  opening = true;
  const began = performance.now(), previousFrame = framePromise;
  suspend(); const epoch = ++lifecycleEpoch;
  start.disabled = true; selector.disabled = true; pause.disabled = true; restart.disabled = true;
  status.textContent = 'Preparing room…'; nextHall.hidden = true;
  try {
    // Keep activation inside the click handler. An outstanding old tick may
    // finish, but cannot feed audio or change the new run after this barrier.
    const audioReady = audio.start(1);
    await Promise.all([audioReady, previousFrame]);
    if (!buildInfo) {
      const manifest = await fetch('./build-info.json'); if (!manifest.ok) throw new Error('Build the prototype before starting.'); buildInfo = await manifest.json();
    }
    const hash = await hashJson(levelContent), config = { width, height, components: 3 as const, halo };
    const room = playerRoom;
    entryCheckpoint ??= { version: handBellEnabled ? 6 : cloak ? 5 : doorDefinitions.length ? 4 : glassDefinitions.length ? 3 : monsterDefinition ? 2 : 1, ...(handBellEnabled ? { bell: freshHandBell() } : {}), ...(monsterDefinition ? { monster: new MonsterBody(map, monsterDefinition, floors).snapshot() } : {}),
      ...(doorDefinitions.length ? { doors: new SoundDoors(doorDefinitions, map, halo).snapshot() } : {}),
      ...(glassDefinitions.length ? { glass: new GlassMechanisms(glassDefinitions, map, halo).snapshot() } : {}), levelHash: hash, acoustic: new CpuAcoustics(config, materials).snapshot(), player: new PlayerSimulation(map, roomData.spawn, floors, room).snapshot(), rattleEnergy: 0 };
    const restored = restoreRoomCheckpoint(entryCheckpoint, { hash, config, map, floors, room, glass: glassDefinitions, doors: doorDefinitions, sourceCells: world.ambient.cells, ...(monsterDefinition ? { monster: monsterDefinition } : {}) });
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
    measuredClassPeaks.fill(0);
    pitch.value = '0.35'; aim = { x: roomData.spawn.x + 2, y: roomData.spawn.y };
    release(); draw(); run++; restartMs = performance.now() - began;
    saveProgress(false);
    document.body.dataset.started = 'true'; pause.disabled = false; restart.disabled = false;
    if (epoch !== lifecycleEpoch || document.visibilityState !== 'visible') { suspend(); return; }
    active = true; pause.textContent = 'Pause'; status.textContent = 'Room running. Headphones recommended.';
    scheduleTick(true);
  } catch (error) {
    stopped(error); await audio.destroy(); solver?.destroy(); device?.destroy(); solver = undefined; device = undefined; ticks = undefined;
    delete document.body.dataset.started; start.disabled = false; selector.disabled = false;
  } finally { opening = false; }
}
start.addEventListener('click', (event) => { record(event, 'start'); void openRoom(); });
restart.addEventListener('click', (event) => { record(event, 'restart'); void openRoom(); });
pause.addEventListener('click', (event) => { record(event, 'pause');
  if (active) suspend();
  else if (ticks && !failure && !inFlight && document.visibilityState === 'visible') {
    const epoch = ++lifecycleEpoch;
    pause.disabled = true;
    void audio.start(player.snapshot().step + 1).then(() => {
      // A newer restart/resume owns the room now. A stale completion must not
      // suspend that new session or replace its button/error state.
      if (epoch !== lifecycleEpoch) return;
      if (document.visibilityState !== 'visible') { suspend(); return; }
      ticks!.resume(); release(); active = true; pause.textContent = 'Pause'; status.textContent = 'Room running. Headphones recommended.'; scheduleTick(true);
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
  throwPointer = { id: event.pointerId, x: event.clientX, y: event.clientY }; throwButton.setPointerCapture(event.pointerId);
  aim = { x: player.snapshot().x + 2, y: player.snapshot().y }; commands.push({ kind: 'throw', phase: 'hold', aim: { ...aim } });
});
throwButton.addEventListener('pointermove', (event) => {
  if (throwPointer?.id !== event.pointerId) return;
  const dx = event.clientX - throwPointer.x, dy = event.clientY - throwPointer.y;
  if (Math.hypot(dx, dy) > 6) aim = { x: player.snapshot().x + dx / 35, y: player.snapshot().y + dy / 35 };
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) throwButton.addEventListener(name, (event) => {
  if (throwPointer?.id !== (event as PointerEvent).pointerId) return;
  throwPointer = undefined; record(event, name === 'pointerup' ? 'throw-release' : 'throw-cancel');
  commands.push(name === 'pointerup' && active ? { kind: 'throw', phase: 'release', aim: { ...aim } } : { kind: 'throw', phase: 'cancel' });
});
document.querySelector('#lab-toggle')!.addEventListener('click', () => { document.querySelector<HTMLPreElement>('#diagnostics')!.hidden = !document.querySelector<HTMLPreElement>('#diagnostics')!.hidden; });
for (const control of [brightness, softer, alternate, volume, localFeedback, captionToggle]) control.addEventListener('input', () => {
  preferences = { version: 2, brightness: Number(brightness.value), softFlashes: softer.checked, alternateColors: alternate.checked, volume: Number(volume.value), localFeedback: localFeedback.checked, captions: captionToggle.checked };
  applyPreferences();
  const saved = saveSettings(preferences);
  settingsNote.textContent = saved === 'saved' ? strings.settingsSaved : saved === 'newer' ? strings.settingsNewer : strings.settingsUnavailable;
});
const stage = document.querySelector<HTMLDivElement>('#stage')!;
stage.style.aspectRatio = `${width} / ${height}`;
stage.style.setProperty('--room-aspect', String(width / height));
stage.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  const rect = stage.getBoundingClientRect(); aim = { x: Math.max(0, Math.min(width - 1, (event.clientX - rect.left) / rect.width * width)) * ACOUSTICS.cellSize, y: Math.max(0, Math.min(height - 1, (event.clientY - rect.top) / rect.height * height)) * ACOUSTICS.cellSize };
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
  if (action === 'throw' && !alreadyThrowing) commands.push({ kind: 'throw', phase: 'hold', aim: { ...aim } });
  controls();
});
window.addEventListener('keyup', (event) => { if (keys.delete(event.code)) { event.preventDefault(); if (actionForKey(bindings, event.code) === 'throw' && active && ![...keys].some((code) => actionForKey(bindings, code) === 'throw')) commands.push({ kind: 'throw', phase: 'release', aim: { ...aim } }); controls(); } });
window.addEventListener('blur', suspend);
screen.orientation?.addEventListener('change', () => { if (ticks) suspend(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') suspend(); });
window.addEventListener('pagehide', () => { suspend(); });
Object.assign(window, { roomPrototype: { snapshot: () => ({ chapter: chapterNumber, levelId: roomData.id, bell: handBell ? structuredClone(handBell) : undefined, doors: doorState ? structuredClone(doorState) : undefined, glass: glassState ? structuredClone(glassState) : undefined, monster: monster?.snapshot(), caught, catches, player: player.snapshot(), audio: audio.snapshot(), needle: nearbyNeedle().value, active, inFlight, opening, run, restartMs, failure, failureAudio, selected, measuredPeak, measuredClassPeaks: measuredClassPeaks.slice(), inputEvents: inputEvents.slice() }), buildInfo: () => buildInfo, replay } });
draw();
