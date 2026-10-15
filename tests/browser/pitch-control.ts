import { expect, type Page } from '@playwright/test';

/** Real coarse pointer input followed by the same fine buttons available to players. */
export async function tunePitch(page: Page, target: number, touch: boolean) {
  const slider = page.locator('#pitch'); await slider.scrollIntoViewIfNeeded();
  const box = (await slider.boundingBox())!;
  const x = box.x + 8 + (box.width - 16) * target, y = box.y + box.height / 2;
  if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  for (let i = 0; i < 20; i++) {
    const value = Number(await slider.inputValue()); if (value === target) break;
    const button = page.locator(value < target ? '#pitch-sharper' : '#pitch-deeper');
    if (touch) await button.tap(); else await button.click();
  }
  await expect(slider).toHaveValue(String(target));
  if (!touch) await slider.blur();
}
