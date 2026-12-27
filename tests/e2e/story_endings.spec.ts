import { expect, test } from '@playwright/test';

interface StoryDebugSnapshot {
  chapter: number;
  objective: string;
  dialogueOpen: boolean;
  dialogueNodeId: string | null;
  playing: boolean;
  storyFlags: {
    lit_L5: boolean;
    met_hari: boolean;
    soul_freed: boolean;
    sunrise_complete: boolean;
    ending_chosen: 'none' | 'dawn';
  };
  interactTarget: string | null;
}

test('completes Chapter 5 Lighthouse farewell flow to unified Dawn sunrise and persists free roam on reload', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto('/');
  const introSkip = page.locator('#intro-skip');
  await expect(introSkip).toBeVisible({ timeout: 25_000 });
  await introSkip.click();

  await expect(page.locator('#play-button')).toBeVisible({ timeout: 30_000 });
  await page.click('#play-button');
  await expect(page.locator('#play-overlay')).toBeHidden();

  // Unlock hidden dev mode (triple-press backquote), jump to Chapter 5, and toggle lit_L5 so Hari Dada appears.
  await page.keyboard.press('Backquote');
  await page.keyboard.press('Backquote');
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
  await page.waitForFunction(() => window.__GAME_DEBUG__?.().interactTarget === 'npc-elian', null, {
    timeout: 15_000,
  });
  await page.keyboard.up('KeyW');

  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__GAME_DEBUG__?.().dialogueOpen === true, null, {
    timeout: 5_000,
  });

  // Deterministically step through Hari Dada's farewell & choice until dialogue closes (starts finale!).
  for (let i = 0; i < 20; i += 1) {
    const d = await page.evaluate(() => window.__GAME_DEBUG__?.() as StoryDebugSnapshot);
    if (!d.dialogueOpen) break;
    if (d.dialogueNodeId === 'dlg_hari_farewell_3') {
      await page.keyboard.press('KeyE'); // finish typing
      await page.waitForTimeout(100);
      await page.keyboard.press('Digit1'); // pick choice 1
    } else {
      await page.keyboard.press('KeyE');
    }
    await page.waitForTimeout(180);
  }
  await expect.poll(() => page.evaluate(() => window.__GAME_DEBUG__?.().dialogueOpen)).toBe(false);

  // Beat 1 (5 s ascension) + Beat 2 (9.5 s sunrise) in CPU SwiftShader; wait up to 65 s wall time.
  await page.waitForFunction(
    () => window.__GAME_DEBUG__?.().storyFlags.sunrise_complete === true,
    null,
    { timeout: 65_000 },
  );
  const snap = await page.evaluate(() => window.__GAME_DEBUG__?.() as StoryDebugSnapshot);
  expect(snap.playing).toBe(true);
  expect(snap.storyFlags.met_hari).toBe(true);
  expect(snap.storyFlags.soul_freed).toBe(true);
  expect(snap.storyFlags.sunrise_complete).toBe(true);
  expect(snap.storyFlags.ending_chosen).toBe('dawn');

  // Verify returning player reload skips opening story and resumes cleanly in morning free roam.
  await page.reload();
  await expect(page.locator('#continue-button')).toBeVisible({ timeout: 25_000 });
  await expect(page.locator('#intro-overlay')).toBeHidden();
  await page.click('#continue-button');
  await page.waitForTimeout(500);
  const reloaded = await page.evaluate(() => window.__GAME_DEBUG__?.() as StoryDebugSnapshot);
  expect(reloaded.playing).toBe(true);
  expect(reloaded.storyFlags.sunrise_complete).toBe(true);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
