import { test, expect, type Page } from '@playwright/test';
import { tunePitch } from './pitch-control';
import type { PlayerState } from '../../src/game/player';
import type { HandBellState } from '../../src/game/hand-bell';
import type { GlassSnapshot } from '../../src/world/glass';
import type { SoundDoorSnapshot } from '../../src/world/sound-doors';
import type { MonsterBodySnapshot } from '../../src/world/encounter';
import { strings } from '../../src/ui/strings';

type Snapshot = {
  player: PlayerState; monster: MonsterBodySnapshot; bell: HandBellState; doors: SoundDoorSnapshot; glass: GlassSnapshot; active: boolean; run: number; catches: number; failure?: string; restartMs: number;
  checkpoint: { id: string; step: number; x: number; y: number; mode: string | null } | null; checkpointPending: string | null; checkpointFailures: unknown[]; runOrigin: string;
  respawnPending: boolean; respawnHold: 'return' | 'resume' | null;
};
const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): Snapshot } }).roomPrototype.snapshot());
const replay = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<{ levelId: string; commands: unknown[] }> } }).roomPrototype.replay());
/** What a respawn restores from the retained checkpoint and keeps fixed until the player acts. */
const restoredWorld = (s: Snapshot) => ({ x: s.player.x, y: s.player.y, carrying: s.player.carrying, impacts: s.player.impacts, door: s.doors.doors.map((d) => d.openedAt),
  glass: s.glass.panes.map((p) => p.brokenAt), bell: s.bell, runOrigin: s.runOrigin, checkpoint: s.checkpoint });

/** Ordinary noisy play: run back toward the creature and clap until caught. */
async function provokeCapture(page: Page) {
  const initial = await state(page), held = new Set<string>(), deadline = Date.now() + 120000;
  let nextClap = 0;
  try {
    while (Date.now() < deadline) {
      const s = await state(page); expect(s.failure).toBeUndefined();
      if (s.catches > initial.catches) return Date.now();
      const dx = s.monster.state.pose.x - s.player.x, dy = s.monster.state.pose.y - s.player.y, desired = new Set<string>();
      if (Math.hypot(dx, dy) > 0.45) { if (Math.abs(dx) > 0.1) desired.add(dx > 0 ? 'd' : 'a'); if (Math.abs(dy) > 0.1) desired.add(dy > 0 ? 's' : 'w'); if (Math.hypot(dx, dy) > 1.5) desired.add('Space'); }
      for (const key of held) if (!desired.has(key)) { await page.keyboard.up(key); held.delete(key); }
      for (const key of desired) if (!held.has(key)) { await page.keyboard.down(key); held.add(key); }
      if (s.player.step >= nextClap) { await page.locator('#clap').click(); nextClap = s.player.step + 840; }
      await page.waitForTimeout(40);
    }
    throw new Error('No ordinary capture within 120 s.');
  } finally { for (const key of held) await page.keyboard.up(key); }
}

test('the chapter-seven draft activates its gallery checkpoint while the player waits in the zone after the ordinary route, and repeated captures and a graphics loss respawn there', async ({ page }, info) => {
  test.setTimeout(600000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/room.html?draft=7&backend=webgl2');
  await expect(page.locator('h1')).toHaveText(strings.chapter7Title);
  await page.locator('#start').click(); await expect.poll(async () => (await state(page)).active).toBe(true);
  const walk = async (key: string, done: (p: PlayerState) => boolean, sneak = false) => {
    if (sneak) await page.keyboard.down('Shift'); await page.keyboard.down(key);
    await expect.poll(async () => done((await state(page)).player), { intervals: [10], timeout: 60000 }).toBe(true);
    await page.keyboard.up(key); if (sneak) await page.keyboard.up('Shift');
  };
  // The ordinary route of chapter7-draft.spec.ts as far as the bell position.
  await tunePitch(page, 0.04, false);
  await page.keyboard.down('h');
  await expect.poll(async () => (await state(page)).doors.doors[0]!.openedAt, { timeout: 25000, intervals: [20] }).not.toBeNull();
  await page.keyboard.up('h');
  // The opened latch leaves centres 2.13-2.71 m; correct a slow-poll overshoot.
  await walk('s', (p) => p.y > 2.62, true);
  if ((await state(page)).player.y > 2.69) await walk('w', (p) => p.y < 2.67, true);
  await walk('a', (p) => p.x < 1.30);
  await walk('s', (p) => p.y > 5.58, true); await walk('d', (p) => p.x > 7.94);
  const arrived = await state(page);
  expect(arrived.catches).toBe(0); expect(arrived.runOrigin).toBe('entry');
  // The authored route only passes through the zone (the CPU route tool shows
  // it never activates there). Standing still in the zone, it activates on the
  // first settled tick with a sleeping or homeward creature.
  const seen = new Set<string>();
  await expect.poll(async () => { const s = await state(page); if (s.checkpointPending) seen.add(`${s.checkpointPending}:${s.monster.state.mode}`); return s.checkpoint?.id ?? null; },
    { timeout: 150000, intervals: [100] }).toBe('gallery-approach');
  const active = await state(page), checkpoint = active.checkpoint!;
  expect(active.checkpointFailures).toEqual([]); expect(active.catches).toBe(0);
  // The creature's mode at the activation tick itself, read from the captured checkpoint.
  expect(['sleep', 'return']).toContain(checkpoint.mode);
  expect(Math.hypot(checkpoint.x - 99.5 * 0.078125, checkpoint.y - 71.5 * 0.078125)).toBeLessThanOrEqual(0.6);
  // The run so far began at the entry, so its ordinary replay is still exportable.
  expect((await replay(page)).levelId).toBe('chapter-7-draft');

  // First ordinary capture: respawn at the checkpoint.
  const caughtAt = await provokeCapture(page);
  await expect.poll(async () => (await state(page)).run, { timeout: 5000, intervals: [20] }).toBe(active.run + 1);
  const observedRespawnMs = Date.now() - caughtAt, respawned = await state(page);
  expect(observedRespawnMs).toBeLessThan(2000);
  expect(respawned.runOrigin).toBe('gallery-approach'); expect(respawned.active).toBe(true); expect(respawned.failure).toBeUndefined();
  expect(respawned.checkpoint).toEqual(checkpoint); expect(respawned.catches).toBe(1);
  expect(respawned.player.x).toBe(checkpoint.x); expect(respawned.player.y).toBe(checkpoint.y);
  expect(respawned.player.step).toBeGreaterThanOrEqual(checkpoint.step);
  expect(respawned.doors.doors[0]!.openedAt).toEqual(active.doors.doors[0]!.openedAt);
  expect(respawned.bell).toEqual(active.bell);
  await expect(page.locator('#status')).toHaveText(strings.roomRunning);
  // core/replay has no base state: a checkpoint run must not export a wrong log.
  await expect(replay(page)).rejects.toThrow(/checkpoint "gallery-approach"/);
  const first = restoredWorld(respawned);

  // Second ordinary capture: the same retained checkpoint restores the same world.
  await provokeCapture(page);
  await expect.poll(async () => (await state(page)).run, { timeout: 5000, intervals: [20] }).toBe(respawned.run + 1);
  const second = await state(page);
  expect(second.catches).toBe(2); expect(second.active).toBe(true); expect(second.failure).toBeUndefined();
  expect(second.player.step).toBeGreaterThanOrEqual(checkpoint.step);
  expect(restoredWorld(second)).toEqual(first);

  // Third capture, interrupted during the caught beat, then the graphics
  // context is lost while the respawn is held. The checkpoint survives: Resume
  // reopens it on a fresh context; Restart would still restart the chapter.
  await page.evaluate(({ caught }) => {
    const observer = new MutationObserver(() => {
      if (document.querySelector('#status')!.textContent !== caught) return;
      observer.disconnect(); window.dispatchEvent(new Event('blur'));
    });
    observer.observe(document.querySelector('#status')!, { childList: true, characterData: true, subtree: true });
  }, { caught: strings.caughtStatus });
  await provokeCapture(page);
  await expect(page.locator('#status')).toHaveText(strings.caughtHeld);
  const heldBeforeLoss = await state(page);
  expect(heldBeforeLoss.respawnPending).toBe(true); expect(heldBeforeLoss.respawnHold).toBe('return'); expect(heldBeforeLoss.run).toBe(second.run); expect(heldBeforeLoss.catches).toBe(3);
  await page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#field')!.getContext('webgl2')!;
    const extension = gl.getExtension('WEBGL_lose_context'); if (!extension) throw new Error('Missing context-loss test extension.'); extension.loseContext();
  });
  await expect(page.locator('#status')).toHaveText(strings.roomStoppedCheckpoint);
  const stopped = await state(page);
  expect(stopped.failure).toContain('Graphics context lost'); expect(stopped.respawnPending).toBe(false); expect(stopped.checkpoint).toEqual(checkpoint);
  expect(stopped.active).toBe(false); expect(stopped.catches).toBe(3); expect(stopped.run).toBe(second.run);
  await expect(page.locator('#pause')).toBeEnabled(); await expect(page.locator('#pause')).toHaveText(strings.resumeButton); await expect(page.locator('#restart')).toBeEnabled();
  // Returning to the page does not reopen a stopped room by itself.
  await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(1000);
  expect((await state(page)).run).toBe(second.run);
  await page.locator('#pause').click();
  await expect.poll(async () => (await state(page)).run, { timeout: 10000, intervals: [20] }).toBe(second.run + 1);
  await expect(page.locator('#status')).toHaveText(strings.roomRunning);
  const recovered = await state(page);
  expect(recovered.failure).toBeUndefined(); expect(recovered.active).toBe(true); expect(recovered.catches).toBe(3);
  expect(recovered.player.step).toBeGreaterThanOrEqual(checkpoint.step);
  expect(restoredWorld(recovered)).toEqual(first);

  // Restart remains a full chapter restart from the entry.
  await page.locator('#restart').click(); await expect.poll(async () => (await state(page)).run).toBe(recovered.run + 1);
  const restarted = await state(page);
  expect(restarted.runOrigin).toBe('entry'); expect(restarted.checkpoint).toBeNull(); expect(restarted.doors.doors[0]!.openedAt).toBeNull();
  expect(restarted.player.x).toBe(37.5 * 0.078125); expect(restarted.player.y).toBe(30.5 * 0.078125);
  expect((await replay(page)).levelId).toBe('chapter-7-draft');
  expect(errors).toEqual([]);
  await info.attach('chapter-seven-checkpoint', { body: JSON.stringify({ checkpoint, pendingSeen: [...seen], observedRespawnMs, rebuildMs: [respawned.restartMs, second.restartMs, recovered.restartMs], first,
    stoppedFailure: stopped.failure, audioOutput: info.config.metadata.audioOutput, scope: 'Desktop Chrome / SwiftShader, keyboard route, ordinary noisy captures and a synthetic WebGL context loss. Not phone, GPU-hardware or human-timing evidence.' }), contentType: 'application/json' });
});
