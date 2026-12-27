import { expect, test } from '@playwright/test';

interface StoryDebugSnapshot {
  chapter: number;
  objective: string;
  dialogueOpen: boolean;
  storyFlags: {
    lit_L5: boolean;
    met_hari: boolean;
    soul_freed: boolean;
    sunrise_complete: boolean;
    ending_chosen: 'none' | 'dawn';
  };
  interactTarget: string | null;
}

test('completes Chapter 5 Lighthouse farewell flow to the unified Dawn of Sagar Deep ending', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto('/');
  await expect(page.locator('#play-button')).toBeVisible({ timeout: 30_000 });
  await page.click('#play-button');
  await expect(page.locator('#play-overlay')).toBeHidden();

  // Open Debug Panel, jump to Chapter 5, and toggle lit_L5 so Hari Dada appears.
  await page.keyboard.press('Backquote');
  await expect(page.locator('#debug-panel')).toBeVisible();
  await page.getByRole('button', { name: 'C5' }).click();
  await page.locator('#debug-panel label', { hasText: 'lit_L5' }).locator('input').check();
  await page.keyboard.press('Backquote');

  // Verify pause menu opens/closes with Escape & Resume.
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-overlay')).toBeVisible();
  await page.click('#pause-resume');
  await expect(page.locator('#pause-overlay')).toBeHidden();

  // Walk north toward Hari Dada (-4.5, 12, -42.5) and trigger farewell dialogue.
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    () => window.__GAME_DEBUG__?.().interactTarget === 'npc-elian',
    null,
    { timeout: 10_000 },
  );
  await page.keyboard.up('KeyW');

  await page.keyboard.press('KeyE');
  await page.waitForTimeout(200);
  // Advance 3 dialogue boxes (finish typing + next) until choice prompt appears
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(120);
  }
  await page.keyboard.press('Digit1'); // "I'll keep the lamps burning for every ship."
  await page.waitForTimeout(150);
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(120);
  }

  await expect(page.locator('#ending-overlay')).toBeVisible({ timeout: 22_000 });
  await expect(page.locator('#ending-title')).toHaveText('Morning Returns');
  const snap = await page.evaluate(() => window.__GAME_DEBUG__?.() as StoryDebugSnapshot);
  expect(snap.storyFlags.met_hari).toBe(true);
  expect(snap.storyFlags.soul_freed).toBe(true);
  expect(snap.storyFlags.sunrise_complete).toBe(true);
  expect(snap.storyFlags.ending_chosen).toBe('dawn');

  await page.click('#ending-play-again');
  await expect(page.locator('#ending-overlay')).toBeHidden();

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
