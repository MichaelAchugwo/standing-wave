/* global window, document */
import { setTimeout as sleep } from 'node:timers/promises';

/** WebDriver clicks may be provider atoms; report their trust separately.
 * Concurrent input requires actual trusted W3C touch events. */
export async function checkRoom(command, execute, evidence, platform, capture) {
  const snapshot = () => execute(() => window.roomPrototype.snapshot());
  const wait = async (predicate, label) => {
    const deadline = Date.now() + 20000;
    do { const state = await snapshot(); evidence.lastState = state; if (state.failure) throw new Error(state.failure); if (predicate(state)) return state; await sleep(250); } while (Date.now() < deadline);
    throw new Error(`Room check timed out: ${label}`);
  };
  const click = async (selector) => {
    if (platform === 'iOS') {
      const label = await execute((selector) => {
        const element = document.querySelector(selector);
        element.scrollIntoView({ block: 'center' });
        return element.getAttribute('aria-label') ?? element.textContent.trim();
      }, [selector]);
      const context = await command('GET', '/context');
      await command('POST', '/context', { name: 'NATIVE_APP' });
      try {
        const element = await command('POST', '/element', { using: 'accessibility id', value: label });
        const id = element['element-6066-11e4-a52e-4f735466cecf'] ?? element.ELEMENT;
        if (!id) throw new Error('Missing native room control.');
        await command('POST', `/element/${encodeURIComponent(id)}/click`, {});
      } finally { await command('POST', '/context', { name: context }); }
      return;
    }
    const element = await command('POST', '/element', { using: 'css selector', value: selector });
    const id = element['element-6066-11e4-a52e-4f735466cecf'] ?? element.ELEMENT;
    if (!id) throw new Error('Missing room control element.');
    await command('POST', `/element/${encodeURIComponent(id)}/click`, {});
  };
  const touchHold = async (controls, duration) => {
    const targets = await execute((selectors) => {
      document.querySelector('.controls').scrollIntoView({ block: 'center' });
      return selectors.map((selector) => {
        const element = document.querySelector(selector), r = element.getBoundingClientRect();
        const fraction = element.type === 'range' ? (Number(element.value) - Number(element.min)) / (Number(element.max) - Number(element.min)) : null;
        return { rect: { x: r.x, y: r.y, width: r.width, height: r.height }, fraction };
      });
    }, [controls.map((control) => control.selector)]);
    // Drag a range from its current thumb. A track-centre press is not the
    // same gesture on every browser; do not set the value through script.
    const pointAt = (rect, fraction) => ({ x: Math.round(rect.x + (fraction === null ? rect.width / 2 : 16 + (rect.width - 32) * fraction)), y: Math.round(rect.y + rect.height / 2) });
    let points = targets.map(({ rect, fraction }) => pointAt(rect, fraction));
    const context = platform === 'iOS' ? await command('GET', '/context') : undefined;
    try {
      if (context) {
        await command('POST', '/context', { name: 'NATIVE_APP' }); points = [];
        for (const [index, { label }] of controls.entries()) {
          const element = await command('POST', '/element', { using: 'accessibility id', value: label });
          const id = element['element-6066-11e4-a52e-4f735466cecf'] ?? element.ELEMENT;
          const rect = await command('GET', `/element/${encodeURIComponent(id)}/rect`);
          points.push(pointAt(rect, targets[index].fraction));
        }
      }
      (evidence.gestures ??= []).push({ controls: controls.map(({ label }) => label), points, fractions: targets.map(({ fraction }) => fraction), duration });
      await command('POST', '/actions', { actions: points.map((point, index) => ({ type: 'pointer', id: `room-extra-${index}`, parameters: { pointerType: 'touch' }, actions: [
        { type: 'pointerMove', duration: 0, origin: 'viewport', ...point }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 100 },
        ...(controls[index].tap ? [{ type: 'pointerUp', button: 0 }, { type: 'pause', duration }] : [
          ...(controls[index].dx ? [{ type: 'pointerMove', duration, origin: 'viewport', x: point.x + controls[index].dx, y: point.y }] : [{ type: 'pause', duration }]), { type: 'pointerUp', button: 0 },
        ]),
      ] })) });
    } finally { try { await command('DELETE', '/actions'); } finally { if (context) await command('POST', '/context', { name: context }); } }
  };
  evidence.checks = [];
  await click('#start');
  const initial = await wait((s) => s.active && s.player.step > 0, 'initialization');
  evidence.checks.push({ name: 'initialization', passed: true });
  evidence.buildInfo = await execute(() => window.roomPrototype.buildInfo());
  if (initial.audio?.state !== 'running') throw new Error('Audio did not start from the real gesture.');
  await click('#interact'); await wait((s) => s.player.hiding, 'hide');
  await click('#interact'); await wait((s) => !s.player.hiding, 'unhide');
  evidence.checks.push({ name: 'hide-and-unhide', passed: true });
  await click('#clap');
  await wait((s) => s.measuredPeak > 0, 'clap reaches sensors');
  evidence.checks.push({ name: 'clap-field-response', passed: true });
  const audible = await wait((s) => s.audio?.stats?.nonzero > 0 && s.audio.stats.peak > 0, 'field audio output');
  evidence.audioAfterClap = audible.audio;
  evidence.checks.push({ name: 'gesture-started-field-audio', passed: true });
  await touchHold([{ selector: '#throw', label: 'Throw' }], 350);
  await wait((s) => s.player.impacts === 1 && !s.player.carrying, 'thrown stone impact');
  evidence.checks.push({ name: 'touch-throw-impact', passed: true });
  let points = await execute(() => {
    document.querySelector('.controls').scrollIntoView({ block: 'center' });
    return ['right', 'hum'].map((name) => { const r = document.querySelector(`[data-held="${name}"]`).getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; });
  });
  evidence.cssPoints = points;
  const webContext = platform === 'iOS' ? await command('GET', '/context') : undefined;
  if (webContext) {
    // Native accessibility rectangles already include Safari chrome and viewport
    // scaling. Do not treat CSS viewport coordinates as native screen points.
    await command('POST', '/context', { name: 'NATIVE_APP' });
    try {
      points = [];
      evidence.nativeControls = [];
      for (const label of ['Move right', 'Hum']) {
        const element = await command('POST', '/element', { using: 'accessibility id', value: label });
        const id = element['element-6066-11e4-a52e-4f735466cecf'] ?? element.ELEMENT;
        if (!id) throw new Error(`Native control unavailable: ${label}`);
        const rect = await command('GET', `/element/${encodeURIComponent(id)}/rect`);
        evidence.nativeControls.push({ label, rect });
        if (!(rect.width > 0 && rect.height > 0)) throw new Error('Invalid native control rectangle.');
        points.push({ x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) });
      }
    } finally { await command('POST', '/context', { name: webContext }); }
  }
  evidence.actionPoints = points;
  // Observe page state during the native action: providers need not retain a
  // physical contact across separate HTTP commands.
  await execute(() => {
    window.__roomTouchObservations = [];
    window.__roomTouchTimer = window.setInterval(() => { if (window.__roomTouchObservations.length < 100) window.__roomTouchObservations.push(window.roomPrototype.snapshot()); }, 50);
  });
  try {
    if (webContext) await command('POST', '/context', { name: 'NATIVE_APP' });
    await command('POST', '/actions', { actions: points.map((point, index) => ({ type: 'pointer', id: `room-touch-${index}`, parameters: { pointerType: 'touch' }, actions: [
      { type: 'pointerMove', duration: 0, origin: 'viewport', ...point }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 1200 }, { type: 'pointerUp', button: 0 },
    ] })) });
    if (webContext) await command('POST', '/context', { name: webContext });
    const observations = await execute(() => window.__roomTouchObservations);
    evidence.touchObservations = observations;
    const held = observations.find((s) => s.player.hum && s.player.x > initial.player.x + 0.02);
    if (!held) throw new Error('Concurrent movement and hum were not observed during native touches.');
    evidence.heldState = held;
    const realTouches = held.inputEvents.filter((event) => event.type === 'pointerdown' && event.pointerType === 'touch' && event.trusted);
    if (!['right', 'hum'].every((action) => realTouches.some((event) => event.action === action))) throw new Error('Provider did not deliver both trusted touch contacts.');
    evidence.checks.push({ name: 'concurrent-trusted-touch', passed: true });
  } finally {
    try { await command('DELETE', '/actions'); }
    finally { if (webContext) await command('POST', '/context', { name: webContext }); await execute(() => window.clearInterval(window.__roomTouchTimer)); }
  }
  await wait((s) => !s.player.hum && s.player.humGain === 0 && s.player.moveX === 0 && s.player.moveY === 0, 'release');
  evidence.checks.push({ name: 'release-clears-held-controls', passed: true });
  await click('#interact'); await wait((s) => s.player.carrying && !s.player.stone, 'recover thrown stone');
  evidence.checks.push({ name: 'touch-pickup', passed: true });
  const pitchBefore = (await snapshot()).player.pitch;
  await execute(() => { window.__roomPitch = []; window.__roomPitchTimer = window.setInterval(() => { if (window.__roomPitch.length < 100) window.__roomPitch.push(window.roomPrototype.snapshot()); }, 50); });
  try { await touchHold([{ selector: '[data-held="hum"]', label: 'Hum' }, { selector: '#pitch', label: 'Deep or sharp', dx: 32 }], 700); }
  finally { await execute(() => window.clearInterval(window.__roomPitchTimer)); }
  const pitchObservations = await execute(() => window.__roomPitch); evidence.pitchObservations = pitchObservations;
  if (!pitchObservations.some((s) => s.player.hum && s.player.pitch > pitchBefore && s.inputEvents.some((e) => e.action === 'pitch' && e.trusted))) throw new Error('Trusted pitch adjustment while humming was not observed.');
  evidence.checks.push({ name: 'concurrent-hum-pitch', passed: true });
  const beforeFine = (await snapshot()).player.pitch;
  await execute(() => {
    window.__roomFine = [];
    window.__roomFineTimer = window.setInterval(() => window.__roomFine.push(window.roomPrototype.snapshot()), 100);
  });
  try { await touchHold([{ selector: '[data-held="hum"]', label: 'Hum' }, { selector: '#pitch-sharper', label: 'A little sharper', tap: true }], 600); }
  finally { await execute(() => window.clearInterval(window.__roomFineTimer)); }
  evidence.finePitchObservations = await execute(() => window.__roomFine);
  const finer = Math.min(1, Math.round((beforeFine + 0.001) * 1000) / 1000);
  if (!evidence.finePitchObservations.some((s) => s.player.hum && s.player.pitch === finer && s.inputEvents.some((e) => e.action === 'pitch' && ['click', 'pointerdown'].includes(e.type) && e.trusted))) throw new Error('Fine adjustment while holding Hum was not observed.');
  await click('#pitch-deeper'); await wait((s) => s.player.pitch === beforeFine, 'fine pitch reversal');
  evidence.checks.push({ name: 'fine-pitch-while-humming', passed: true });
  // Touch stick: one native finger drags on the play area. A fuller push walks
  // left, then right; a light push sneaks; lifting stops. Net travel stays small
  // so the later exit check is unaffected.
  await execute(() => { document.querySelector('#stage').scrollIntoView({ block: 'center' }); });
  let stagePoint = await execute(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return { x: Math.round(r.x + r.width * 0.4), y: Math.round(r.y + r.height * 0.5) }; });
  const stickContext = platform === 'iOS' ? await command('GET', '/context') : undefined;
  if (stickContext) {
    await command('POST', '/context', { name: 'NATIVE_APP' });
    try {
      const element = await command('POST', '/element', { using: 'accessibility id', value: 'The room' });
      const id = element['element-6066-11e4-a52e-4f735466cecf'] ?? element.ELEMENT;
      if (!id) throw new Error('Native play area unavailable.');
      const rect = await command('GET', `/element/${encodeURIComponent(id)}/rect`);
      stagePoint = { x: Math.round(rect.x + rect.width * 0.4), y: Math.round(rect.y + rect.height * 0.5) };
    } finally { await command('POST', '/context', { name: stickContext }); }
  }
  evidence.stickPoint = stagePoint;
  await execute(() => { window.__roomStick = []; window.__roomStickTimer = window.setInterval(() => { if (window.__roomStick.length < 120) window.__roomStick.push(window.roomPrototype.snapshot()); }, 50); });
  try {
    if (stickContext) await command('POST', '/context', { name: 'NATIVE_APP' });
    const at = (dx) => ({ type: 'pointerMove', duration: 150, origin: 'viewport', x: stagePoint.x + dx, y: stagePoint.y });
    await command('POST', '/actions', { actions: [{ type: 'pointer', id: 'room-stick', parameters: { pointerType: 'touch' }, actions: [
      { type: 'pointerMove', duration: 0, origin: 'viewport', ...stagePoint }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 100 },
      at(-45), { type: 'pause', duration: 900 }, at(45), { type: 'pause', duration: 900 }, at(20), { type: 'pause', duration: 700 }, { type: 'pointerUp', button: 0 },
    ] }] });
  } finally {
    try { await command('DELETE', '/actions'); }
    finally { if (stickContext) await command('POST', '/context', { name: stickContext }); await execute(() => window.clearInterval(window.__roomStickTimer)); }
  }
  const stick = await execute(() => window.__roomStick); evidence.stickObservations = stick;
  const walkedLeft = stick.some((s) => s.player.moveX === -1 && !s.player.sneak && !s.player.run);
  const walkedRight = stick.some((s) => s.player.moveX === 1 && !s.player.sneak && !s.player.run);
  const sneaked = stick.some((s) => s.player.moveX === 1 && s.player.sneak);
  const trustedStick = stick.some((s) => s.inputEvents.some((e) => e.action === 'move-stick' && e.trusted && e.pointerType === 'touch'));
  if (!walkedLeft || !walkedRight || !sneaked || !trustedStick) throw new Error(`Touch stick gaits were not observed (left ${walkedLeft}, right ${walkedRight}, sneak ${sneaked}, trusted ${trustedStick}).`);
  await wait((s) => s.player.moveX === 0 && s.player.moveY === 0 && !s.player.sneak, 'stick release');
  evidence.checks.push({ name: 'touch-stick-gaits-and-release', passed: true });
  await click('#pause'); const paused = await wait((s) => !s.active && !s.inFlight, 'pause');
  await sleep(500); if ((await snapshot()).player.step !== paused.player.step) throw new Error('Player advanced while paused.');
  evidence.checks.push({ name: 'coherent-pause', passed: true });
  await wait((s) => s.audio.state === 'suspended', 'audio pause');
  evidence.layouts = [];
  const originalOrientation = await command('GET', '/orientation');
  try {
    for (const orientation of ['PORTRAIT', 'LANDSCAPE']) {
      await command('POST', '/orientation', { orientation }); await sleep(750);
      const layout = await execute(() => {
        window.scrollTo(0, 0);
        return { width: window.innerWidth, height: window.innerHeight, scrollWidth: document.documentElement.scrollWidth,
          controls: [...document.querySelectorAll('.controls button, #pitch')].map((element) => { const r = element.getBoundingClientRect(); return { label: element.getAttribute('aria-label') ?? element.textContent, x: r.x, y: r.y, width: r.width, height: r.height }; }) };
      });
      evidence.layouts.push({ orientation, ...layout });
      if ((orientation === 'LANDSCAPE') !== (layout.width > layout.height)) throw new Error('Requested phone orientation did not reach the web viewport.');
      if (layout.scrollWidth > layout.width || layout.controls.some((r) => r.width < 44 || r.height < 44 || r.x < 0 || r.y < 0 || r.x + r.width > layout.width + 1 || r.y + r.height > layout.height + 1)) throw new Error('Room controls do not fit the physical viewport.');
      if (capture) await capture(orientation.toLowerCase());
    }
    evidence.checks.push({ name: 'physical-orientation-layout', passed: true });
  } finally { await command('POST', '/orientation', { orientation: originalOrientation }); }
  await click('#pause'); await wait((s) => s.active && s.player.step > paused.player.step, 'resume');
  evidence.checks.push({ name: 'resume', passed: true });
  await wait((s) => s.audio.state === 'running', 'gesture audio resume');
  await touchHold([{ selector: '[data-held="right"]', label: 'Move right' }, { selector: '[data-held="run"]', label: 'Run' }], 3500);
  await wait((s) => s.player.x > 5.85, 'reach exit');
  await click('#interact'); await wait((s) => s.player.completed && !s.active && !s.inFlight, 'ordinary exit');
  evidence.checks.push({ name: 'touch-room-completion', passed: true });
  const final = await snapshot();
  // Touch presses on Clap act on pointerdown; mouse-like provider clicks remain clicks.
  evidence.trustedClicks = ['start', 'clap', 'pause'].every((action) => final.inputEvents.some((event) => (event.type === 'click' || (action === 'clap' && event.type === 'pointerdown')) && event.trusted && event.action === action));
  if (!evidence.trustedClicks) throw new Error('Provider did not deliver trusted start/clap/pause clicks.');
  evidence.passed = true;
  evidence.scope = 'Small Listening Room input/physics, AudioWorklet digital output and ordinary exit. No subjective device listening, lock/background, campaign or full-size performance acceptance.';
}
