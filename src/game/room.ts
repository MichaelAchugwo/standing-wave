import { ACOUSTICS } from '../acoustics/config';
import { CpuAcoustics } from '../acoustics/cpu/solver';
import { WebGlAcoustics } from '../acoustics/gpu/webgl';
import { WebGpuAcoustics } from '../acoustics/gpu/webgpu';
import { AcousticTicks } from '../acoustics/tick';
import { normalizeMovement } from '../core/commands';
import { PlayerSimulation, PLAYER } from './player';
import type { PlayerCommand } from './player';
import './room.css';
import { FieldAudio } from '../audio/output';
import { listeningRoom, roomData, roomSensors as earPositions } from './listening-room';
import { Rattle } from './rattle';
import { hashJson } from '../core/hash';
import { parseReplay } from '../core/replay';

const { width, height, halo, materials, floors, map } = listeningRoom();
const player = new PlayerSimulation(map, roomData.spawn, floors, { carriedStone: true, exit: roomData.exit });
const rattle = new Rattle();
const status = document.querySelector<HTMLParagraphElement>('#status')!, start = document.querySelector<HTMLButtonElement>('#start')!, pause = document.querySelector<HTMLButtonElement>('#pause')!;
const selector = document.querySelector<HTMLSelectElement>('#backend')!, pitch = document.querySelector<HTMLInputElement>('#pitch')!;
let field = document.querySelector<HTMLCanvasElement>('#field')!;
const actors = document.querySelector<HTMLCanvasElement>('#actors')!; actors.width = 960; actors.height = 640;
const context = actors.getContext('2d')!;
const surfaces = document.querySelector<HTMLCanvasElement>('#surfaces')!; surfaces.width = 960; surfaces.height = 640;
const surfaceContext = surfaces.getContext('2d')!;
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  const i = y * width + x;
  surfaceContext.fillStyle = materials[i] === 1 ? '#ccd1c7' : floors[i] === 3 ? '#285438' : floors[i] === 5 ? '#233d57' : floors[i] === 2 ? '#425052' : '#313438';
  surfaceContext.fillRect(x * 10, y * 10, 10, 10);
  if (materials[i] === 1) { surfaceContext.strokeStyle = '#6b7970'; surfaceContext.strokeRect(x * 10, y * 10, 10, 10); }
}
let solver: WebGlAcoustics | WebGpuAcoustics | undefined, device: GPUDevice | undefined, ticks: AcousticTicks | undefined;
let active = false, inFlight = false, failure: string | undefined, selected = '', frameId = 0;
let lifecycleEpoch = 0;
let nextTickAt = 0;
function scheduleTick(reset = false) {
  const now = performance.now();
  if (reset) nextTickAt = now;
  else nextTickAt = Math.max(nextTickAt + 1000 / 60, now - 1000 / 60);
  frameId = window.setTimeout(() => { void frame(); }, Math.max(0, nextTickAt - now));
}
let commands: PlayerCommand[] = [], measuredPeak = 0;
let buildInfo: unknown;
const audio = new FieldAudio();
let aim = { x: roomData.spawn.x + 2, y: roomData.spawn.y };
let throwPointer: { id: number; x: number; y: number } | undefined;
const inputLog: { tick: number; sequence: number; command: PlayerCommand }[] = [];
let replayOverflow = false;
async function replay() {
  if (replayOverflow) throw new Error('Recording capacity exceeded; this run cannot be exported as complete.');
  const commands = structuredClone(inputLog), durationTicks = player.snapshot().step / 14;
  return parseReplay({ version: 1, levelId: roomData.id, levelHash: await hashJson(roomData), seed: 1, durationTicks, commands });
}
const inputEvents: { type: string; trusted: boolean; pointerType?: string; action: string }[] = [];
function record(event: Event, action: string) { inputEvents.push({ type: event.type, trusted: event.isTrusted, ...(event instanceof PointerEvent ? { pointerType: event.pointerType } : {}), action }); if (inputEvents.length > 64) inputEvents.shift(); }
const pointers = new Map<number, string>(), keys = new Set<string>();
const keyActions: Record<string, string> = { KeyW: 'up', ArrowUp: 'up', KeyA: 'left', ArrowLeft: 'left', KeyS: 'down', ArrowDown: 'down', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'sneak', ShiftRight: 'sneak', Space: 'run', KeyH: 'hum' };
function controls() {
  const held = new Set([...pointers.values(), ...[...keys].map((code) => keyActions[code])]);
  commands.push(normalizeMovement(Number(held.has('right')) - Number(held.has('left')), Number(held.has('down')) - Number(held.has('up'))),
    { kind: 'run', held: held.has('run') }, { kind: 'sneak', held: held.has('sneak') }, { kind: 'hum', held: held.has('hum'), pitch: Number(pitch.value) });
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-held]')) button.setAttribute('aria-pressed', String(held.has(button.dataset.held!)));
}
function release() { pointers.clear(); keys.clear(); throwPointer = undefined; commands = [{ kind: 'throw', phase: 'cancel' }]; controls(); }
function draw() {
  context.clearRect(0, 0, 960, 640);
  const state = player.snapshot(); context.fillStyle = '#f2f0cf'; context.beginPath(); context.arc(state.x / ACOUSTICS.cellSize * 10, state.y / ACOUSTICS.cellSize * 10, PLAYER.radius / ACOUSTICS.cellSize * 10, 0, 2 * Math.PI); context.fill();
  if (state.stone) { context.fillStyle = '#d9c6a0'; context.beginPath(); context.arc(state.stone.x / ACOUSTICS.cellSize * 10, state.stone.y / ACOUSTICS.cellSize * 10, 4, 0, 2 * Math.PI); context.fill(); }
  if (state.throwHeld) { context.strokeStyle = '#b2d7c0'; context.beginPath(); context.moveTo(state.x / ACOUSTICS.cellSize * 10, state.y / ACOUSTICS.cellSize * 10); context.lineTo(aim.x / ACOUSTICS.cellSize * 10, aim.y / ACOUSTICS.cellSize * 10); context.stroke(); }
  context.fillStyle = '#a4cbb0'; context.font = '24px system-ui'; context.fillText('↗', roomData.exit.x / ACOUSTICS.cellSize * 10, roomData.exit.y / ACOUSTICS.cellSize * 10);
  document.querySelector('#inventory')!.textContent = state.completed ? 'You found the way out.' : `${state.carrying ? 'Stone carried' : state.stone?.remaining ? 'Stone in flight' : 'Stone on the ground'}${state.hiding ? ' · Hidden in the moss or water' : ''}`;
  const needle = document.querySelector<HTMLElement>('#needle')!;
  needle.style.transform = `rotate(${-55 + rattle.needle * 110}deg)`; needle.parentElement!.hidden = !state.hum || Math.hypot(state.x / ACOUSTICS.cellSize - roomData.rattle.x, state.y / ACOUSTICS.cellSize - roomData.rattle.y) > 30;
  document.querySelector('#diagnostics')!.textContent = `${selected || 'Not started'} · tick ${state.step / 14} · completed sensor peak ${measuredPeak.toExponential(3)}\n96 × 64 authored cells at the common cell size; 840 acoustic updates/second of simulation time. No real-time performance claim.`;
}
function suspend() {
  lifecycleEpoch++;
  audio.pause();
  active = false; release(); ticks?.pause(); clearTimeout(frameId); pause.textContent = 'Resume'; status.textContent = failure ?? 'Paused. Held controls released.';
}
async function frame() {
  if (!active || inFlight || !ticks) return;
  inFlight = true; const input = commands; commands = [];
  try {
    if (audio.snapshot().state !== 'running') { suspend(); return; }
    const samples = await player.advance(ticks, input, earPositions);
    input.forEach((command, sequence) => { if (inputLog.length < 100000) inputLog.push({ tick: samples.firstStep / 14 | 0, sequence, command }); else replayOverflow = true; });
    rattle.update(samples.pressure, samples.sensorCount, 2);
    if (active) audio.push(samples);
    if (active && input.some((command) => command.kind === 'clap')) audio.foley('clap');
    if (active && player.snapshot().pulses.some((pulse) => pulse.kind === 'foot' && pulse.index <= 14)) audio.foley('foot');
    for (const value of samples.pressure) measuredPeak = Math.max(measuredPeak, Math.abs(value));
    draw();
    if (player.snapshot().completed) { suspend(); status.textContent = 'You found the way out. Refresh to explore again.'; pause.disabled = true; }
  } catch (error) { failure = String(error); suspend(); pause.disabled = true; }
  finally { inFlight = false; if (active) scheduleTick(); }
}
start.addEventListener('click', (event) => { record(event, 'start'); void (async () => {
  const epoch = ++lifecycleEpoch;
  start.disabled = true; selector.disabled = true; status.textContent = 'Preparing room…';
  try {
    const audioReady = audio.start(player.snapshot().step + 1);
    await audioReady;
    const manifest = await fetch('./build-info.json'); if (!manifest.ok) throw new Error('Build the prototype before starting.'); buildInfo = await manifest.json();
    // Replacing the canvas allows a failed initialization to retry a different API.
    const fresh = field.cloneNode(false) as HTMLCanvasElement; field.replaceWith(fresh); field = fresh;
    const initial = new CpuAcoustics({ width, height, components: 3, halo }, materials);
    const sensors = earPositions(player.snapshot());
    const adapter = selector.value !== 'webgl2' ? await navigator.gpu?.requestAdapter() : null;
    if (adapter) { device = await adapter.requestDevice(); solver = await WebGpuAcoustics.create(device, initial.snapshot(), sensors); selected = 'WebGPU'; }
    else { if (selector.value === 'webgpu') throw new Error('WebGPU adapter unavailable.'); solver = new WebGlAcoustics(field, initial.snapshot(), sensors); selected = 'WebGL2'; }
    await solver.presentOn(field, 960, 640, false, true); ticks = new AcousticTicks(solver, sensors.length);
    document.body.dataset.started = 'true';
    pause.disabled = false;
    if (epoch !== lifecycleEpoch || document.visibilityState !== 'visible') { suspend(); return; }
    release(); active = true; status.textContent = 'Room running. Headphones recommended.';
    scheduleTick(true);
  } catch (error) { await audio.destroy(); solver?.destroy(); device?.destroy(); solver = undefined; device = undefined; status.textContent = String(error); start.disabled = false; selector.disabled = false; }
})(); });
pause.addEventListener('click', (event) => { record(event, 'pause');
  if (active) suspend();
  else if (ticks && !failure && !inFlight && document.visibilityState === 'visible') {
    const epoch = ++lifecycleEpoch;
    pause.disabled = true;
    void audio.start(player.snapshot().step + 1).then(() => {
      if (epoch !== lifecycleEpoch || document.visibilityState !== 'visible') { suspend(); return; }
      ticks!.resume(); release(); active = true; pause.textContent = 'Pause'; status.textContent = 'Room running. Headphones recommended.'; scheduleTick(true);
    }).catch((error: unknown) => { failure = String(error); suspend(); }).finally(() => { pause.disabled = false; });
  }
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-held]')) {
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('pointerdown', (event) => { if (!active) return; record(event, button.dataset.held!); event.preventDefault(); button.setPointerCapture(event.pointerId); pointers.set(event.pointerId, button.dataset.held!); controls(); });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, (event) => { if (pointers.delete((event as PointerEvent).pointerId)) { record(event, button.dataset.held!); controls(); } });
}
document.querySelector('#clap')!.addEventListener('click', (event) => { record(event, 'clap'); if (active) commands.push({ kind: 'clap' }); });
pitch.addEventListener('input', (event) => { record(event, 'pitch'); controls(); });
document.querySelector('#interact')!.addEventListener('click', (event) => { record(event, 'interact'); if (active) commands.push({ kind: 'interact' }); });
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
for (const selector of ['#brightness', '#soft', '#palette']) document.querySelector(selector)!.addEventListener('input', () => {
  const bright = Number(document.querySelector<HTMLInputElement>('#brightness')!.value), soft = document.querySelector<HTMLInputElement>('#soft')!.checked, alternate = document.querySelector<HTMLInputElement>('#palette')!.checked;
  field.style.filter = `brightness(${bright * (soft ? 0.55 : 1)}) hue-rotate(${alternate ? 65 : 0}deg)`;
});
const stage = document.querySelector<HTMLDivElement>('#stage')!;
stage.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  const rect = stage.getBoundingClientRect(); aim = { x: Math.max(0, Math.min(width - 1, (event.clientX - rect.left) / rect.width * width)) * ACOUSTICS.cellSize, y: Math.max(0, Math.min(height - 1, (event.clientY - rect.top) / rect.height * height)) * ACOUSTICS.cellSize };
});
stage.addEventListener('contextmenu', (event) => event.preventDefault());
stage.addEventListener('pointerdown', (event) => {
  if (!active || event.pointerType !== 'mouse') return;
  if (event.button === 0) { record(event, 'clap'); commands.push({ kind: 'clap' }); }
  if (event.button === 2) { event.preventDefault(); stage.setPointerCapture(event.pointerId); pointers.set(event.pointerId, 'hum'); record(event, 'hum'); controls(); }
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(name, (event) => { if (pointers.delete((event as PointerEvent).pointerId)) controls(); });
stage.addEventListener('wheel', (event) => { if (!active) return; event.preventDefault(); pitch.value = String(Math.max(0, Math.min(1, Number(pitch.value) - event.deltaY * 0.001))); controls(); }, { passive: false });
window.addEventListener('keydown', (event) => {
  if (!active || (event.target instanceof HTMLElement && ['INPUT', 'SELECT'].includes(event.target.tagName))) return;
  if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
  if (event.code === 'KeyE' && !event.repeat) { event.preventDefault(); commands.push({ kind: 'interact' }); }
  if (event.code === 'KeyQ' && !event.repeat) { event.preventDefault(); keys.add('KeyQ'); commands.push({ kind: 'throw', phase: 'hold', aim: { ...aim } }); }
  if (event.code === 'Backquote' && !event.repeat) document.querySelector<HTMLButtonElement>('#lab-toggle')!.click();
  if (keyActions[event.code]) { event.preventDefault(); keys.add(event.code); controls(); }
});
window.addEventListener('keyup', (event) => { if (keys.delete(event.code)) { event.preventDefault(); if (event.code === 'KeyQ' && active) commands.push({ kind: 'throw', phase: 'release', aim: { ...aim } }); controls(); } });
window.addEventListener('blur', suspend);
screen.orientation?.addEventListener('change', () => { if (ticks) suspend(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') suspend(); });
window.addEventListener('pagehide', () => { suspend(); });
Object.assign(window, { roomPrototype: { snapshot: () => ({ player: player.snapshot(), audio: audio.snapshot(), needle: rattle.needle, active, inFlight, failure, selected, measuredPeak, inputEvents: inputEvents.slice() }), buildInfo: () => buildInfo, replay } });
draw();
