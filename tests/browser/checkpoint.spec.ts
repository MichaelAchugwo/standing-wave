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
  checkpoint: { id: string; step: number; x: number; y: number } | null; checkpointPending: string | null; checkpointFailures: unknown[]; runOrigin: string; respawnPending: boolean;
};
const state = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { snapshot(): Snapshot } }).roomPrototype.snapshot());
const replay = (page: Page) => page.evaluate(() => (window as unknown as { roomPrototype: { replay(): Promise<{ levelId: string; commands: unknown[] }> } }).roomPrototype.replay());

test('the chapter-seven draft activates its gallery checkpoint on the ordinary route and a capture respawns there', async ({ page }, info) => {
  test.setTimeout(300000);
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
  // Standing still in the zone: it activates on the first settled tick with a
  // sleeping or homeward creature, never while the creature is still alert.
  const seen = new Set<string>();
  await expect.poll(async () => { const s = await state(page); if (s.checkpointPending) seen.add(`${s.checkpointPending}:${s.monster.state.mode}`); return s.checkpoint?.id ?? null; },
    { timeout: 150000, intervals: [100] }).toBe('gallery-approach');
  const active = await state(page), checkpoint = active.checkpoint!;
  expect(active.checkpointFailures).toEqual([]); expect(active.catches).toBe(0);
  expect(['sleep', 'return']).toContain(active.monster.state.mode);
  expect(Math.hypot(checkpoint.x - 99.5 * 0.078125, checkpoint.y - 71.5 * 0.078125)).toBeLessThanOrEqual(0.6);
  // The run so far began at the entry, so its ordinary replay is still exportable.
  expect((await replay(page)).levelId).toBe('chapter-7-draft');

  // Ordinary noisy play: run back toward the creature and clap until caught.
  const held = new Set<string>(); let nextClap = 0, caughtAt = 0;
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    const s = await state(page); expect(s.failure).toBeUndefined();
    if (s.catches > 0) { caughtAt = Date.now(); break; }
    const dx = s.monster.state.pose.x - s.player.x, dy = s.monster.state.pose.y - s.player.y, desired = new Set<string>();
    if (Math.hypot(dx, dy) > 0.45) { if (Math.abs(dx) > 0.1) desired.add(dx > 0 ? 'd' : 'a'); if (Math.abs(dy) > 0.1) desired.add(dy > 0 ? 's' : 'w'); if (Math.hypot(dx, dy) > 1.5) desired.add('Space'); }
    for (const key of held) if (!desired.has(key)) { await page.keyboard.up(key); held.delete(key); }
    for (const key of desired) if (!held.has(key)) { await page.keyboard.down(key); held.add(key); }
    if (s.player.step >= nextClap) { await page.locator('#clap').click(); nextClap = s.player.step + 840; }
    await page.waitForTimeout(40);
  }
  for (const key of held) await page.keyboard.up(key);
  expect(caughtAt).toBeGreaterThan(0);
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

  // Restart remains a full chapter restart from the entry.
  await page.locator('#restart').click(); await expect.poll(async () => (await state(page)).run).toBe(respawned.run + 1);
  const restarted = await state(page);
  expect(restarted.runOrigin).toBe('entry'); expect(restarted.checkpoint).toBeNull(); expect(restarted.doors.doors[0]!.openedAt).toBeNull();
  expect(restarted.player.x).toBe(37.5 * 0.078125); expect(restarted.player.y).toBe(30.5 * 0.078125);
  expect((await replay(page)).levelId).toBe('chapter-7-draft');
  expect(errors).toEqual([]);
  await info.attach('chapter-seven-checkpoint', { body: JSON.stringify({ checkpoint, pendingSeen: [...seen], activationMode: active.monster.state.mode, observedRespawnMs, rebuildMs: respawned.restartMs,
    audioOutput: info.config.metadata.audioOutput, scope: 'Desktop Chrome / SwiftShader, keyboard route and ordinary noisy capture. Not phone, GPU-hardware or human-timing evidence.' }), contentType: 'application/json' });
});
