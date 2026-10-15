import { describe, expect, it } from 'vitest';
import { EXIT_REVEAL, ExitReveal, exitGlyphAlpha, exitRevealChapter, exitRevealMeasured } from '../../src/game/exit-reveal';
import { loadChapter } from '../../src/game/campaign';
import { loadChapterDraft } from '../../src/game/chapter-drafts';
import { roomData as listeningRoomData } from '../../src/game/listening-room';

const full = EXIT_REVEAL.fullRms ** 2, tick = 14;

describe('exit glyph revealed by the measured field', () => {
  it('rises at once with the exit level and fades over about two seconds of simulated time', () => {
    const reveal = new ExitReveal(true);
    expect(reveal.observe(0, 0)).toBe(0);
    expect(reveal.observe(tick, full / 4)).toBeCloseTo(0.5, 12);
    expect(reveal.observe(2 * tick, full * 9)).toBe(1);
    // Extra draws of the same tick do not age the glyph.
    expect(reveal.observe(2 * tick, 0)).toBe(1);
    expect(reveal.observe(2 * tick + EXIT_REVEAL.decayTicks * tick, 0)).toBeCloseTo(Math.exp(-1), 12);
    const twoSeconds = new ExitReveal(true); twoSeconds.observe(0, full);
    expect(twoSeconds.observe(120 * tick, 0)).toBeLessThan(0.06);
    // A louder later sound wins over the fading trace, a quieter one does not.
    expect(twoSeconds.observe(121 * tick, full / 100)).toBeCloseTo(0.1, 12);
    expect(twoSeconds.observe(122 * tick, 0)).toBeCloseTo(0.1 * Math.exp(-1 / EXIT_REVEAL.decayTicks), 12);
    // A restart returns the room clock to zero and starts from darkness.
    expect(twoSeconds.observe(0, 0)).toBe(0);
    expect(() => twoSeconds.observe(tick, Number.NaN)).toThrow(/Invalid/);
    expect(() => twoSeconds.observe(tick, -1)).toThrow(/Invalid/);
  });

  it('applies only to campaign chapters whose rattle sensor is the exit cell; other exits stay visible', () => {
    for (const number of [1, 2, 3]) { expect(exitRevealMeasured(loadChapter(number).roomData)).toBe(true); expect(exitRevealChapter(number)).toBe(true); }
    // Drafts 4 and 5 could measure their exit, but their owners have not opted
    // in: the page passes no campaign chapter for ?draft=N, so the glyph stays.
    for (const number of [4, 5]) {
      const draft = loadChapterDraft(number).roomData;
      expect(exitRevealMeasured(draft)).toBe(true);
      for (const step of [0, tick, 100 * tick]) expect(exitGlyphAlpha(undefined, draft, step, 0)).toBe(1);
      expect(exitGlyphAlpha(number, draft, 0, 0)).toBe(1);
    }
    for (const number of [undefined, 0, 4, 5, 7, 9]) expect(exitRevealChapter(number)).toBe(false);
    expect(exitRevealMeasured(loadChapterDraft(7).roomData)).toBe(false);
    expect(exitRevealMeasured(listeningRoomData)).toBe(false);
    expect(new ExitReveal(false).observe(0, 0)).toBe(1);
    expect(exitGlyphAlpha(undefined, undefined, 0, 0)).toBe(1);
    const room = loadChapter(1).roomData, custom = { ...room, rattle: { x: room.rattle.x + 1, y: room.rattle.y } };
    expect(exitGlyphAlpha(1, custom, 0, 0)).toBe(1);
    expect(exitGlyphAlpha(1, room, 0, 0)).toBe(0);
    expect(exitGlyphAlpha(1, room, tick, full)).toBe(1);
    expect(exitGlyphAlpha(1, room, 2 * tick, 0)).toBeCloseTo(Math.exp(-1 / EXIT_REVEAL.decayTicks), 12);
  });
});
