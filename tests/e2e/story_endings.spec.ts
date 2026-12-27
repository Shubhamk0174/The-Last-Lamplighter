import { expect, test } from '@playwright/test';

interface StoryDebugSnapshot {
  chapter: number;
  objective: string;
  dialogueOpen: boolean;
  storyFlags: {
    lit_L5: boolean;
    met_elian: boolean;
    ending_chosen: 'none' | 'home' | 'rest';
  };
  interactTarget: string | null;
}

test('completes Chapter 5 Lighthouse ending flow to both endings via debug chapter jump', async ({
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

  // Open Debug Panel, jump to Chapter 5, and toggle L5 so Elian appears.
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

  // Walk slightly north toward Elian (-4.2, 12, -43.5) and trigger Ending A ("home").
  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    () => window.__GAME_DEBUG__?.().interactTarget === 'npc-elian',
    null,
    { timeout: 10_000 },
  );
  await page.keyboard.up('KeyW');

  await page.keyboard.press('KeyE');
  await page.waitForTimeout(200);
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(120);
  }
  await page.keyboard.press('Digit1'); // "I knew you didn't leave me."
  await page.waitForTimeout(120);
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(120);
  }
  await page.keyboard.press('Digit1'); // "Come home with me."
  await page.waitForTimeout(120);
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(120);
  }

  await expect(page.locator('#ending-overlay')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('#ending-title')).toHaveText('The Light Kept Home');
  const homeSnap = await page.evaluate(() => window.__GAME_DEBUG__?.() as StoryDebugSnapshot);
  expect(homeSnap.storyFlags.ending_chosen).toBe('home');

  // Return via Play Again, jump back to C5 + lit_L5, and reach Ending B ("rest").
  await page.click('#ending-play-again');
  await expect(page.locator('#ending-overlay')).toBeHidden();

  await page.keyboard.press('Backquote');
  await page.getByRole('button', { name: 'C5' }).click();
  await page.locator('#debug-panel label', { hasText: 'lit_L5' }).locator('input').check();
  await page.keyboard.press('Backquote');

  await page.keyboard.down('KeyW');
  await page.waitForFunction(
    () => window.__GAME_DEBUG__?.().interactTarget === 'npc-elian',
    null,
    { timeout: 10_000 },
  );
  await page.keyboard.up('KeyW');

  await page.keyboard.press('KeyE');
  await page.waitForTimeout(200);
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(120);
  }
  await page.keyboard.press('Digit2'); // "Why didn't you call for help?"
  await page.waitForTimeout(120);
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(120);
  }
  await page.keyboard.press('Digit2'); // "You can rest now."
  await page.waitForTimeout(120);
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(120);
  }

  await expect(page.locator('#ending-overlay')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('#ending-title')).toHaveText('The Quiet Morning');
  const restSnap = await page.evaluate(() => window.__GAME_DEBUG__?.() as StoryDebugSnapshot);
  expect(restSnap.storyFlags.ending_chosen).toBe('rest');

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
