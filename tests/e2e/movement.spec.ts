import { expect, test } from '@playwright/test';

interface DebugSnapshot {
  player: {
    position: { x: number; y: number; z: number };
    horizontalSpeed: number;
    grounded: boolean;
    sliding: boolean;
    slopeAngleDeg: number;
    respawnCount: number;
  };
  cameraDistance: number;
  drawCalls: number;
  triangles: number;
  stepCount: number;
}

test('loads the test course, enters play, moves the character, jumps, and toggles dev debug panel', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const consoleWarnings: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
    if (msg.type() === 'warning') consoleWarnings.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  await page.goto('/');

  // First-time players see the skippable opening story before the title screen.
  const introSkip = page.locator('#intro-skip');
  await expect(introSkip).toBeVisible({ timeout: 25_000 });
  await introSkip.click();

  // Wait for loading overlay to clear and play button to appear.
  const playButton = page.locator('#play-button');
  await expect(playButton).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#loading-overlay')).toBeHidden();

  // Wait for debug hook to be ready, enter play, then unlock hidden dev mode with Ctrl+Shift+Alt+D.
  await page.waitForFunction(() => typeof window.__GAME_DEBUG__ === 'function');
  await playButton.click();
  await expect(page.locator('#play-overlay')).toBeHidden();

  // Debug panel must stay locked on a single backquote press.
  await page.keyboard.press('Backquote');
  await expect(page.locator('#debug-panel')).toBeHidden();

  // Triple-press backquote (`) unlocks hidden dev mode and opens Debug Panel.
  await page.keyboard.press('Backquote');
  await page.keyboard.press('Backquote');
  await expect(page.locator('#debug-panel')).toBeVisible();
  await page.getByRole('button', { name: 'Switch to Test Course' }).click();
  await page.waitForTimeout(500);
  await page.keyboard.press('Backquote');
  await page.waitForTimeout(200);

  const before = await page.evaluate(() => window.__GAME_DEBUG__?.() as DebugSnapshot);
  expect(before.stepCount).toBeGreaterThanOrEqual(0);

  // Move forward (W) for ~900 ms.
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(900);
  await page.keyboard.up('KeyW');

  const afterWalk = await page.evaluate(() => window.__GAME_DEBUG__?.() as DebugSnapshot);
  const movedZ = before.player.position.z - afterWalk.player.position.z;
  expect(movedZ).toBeGreaterThan(0.5);

  // Jump on Space and confirm player gains height.
  await page.keyboard.down('Space');
  await page.waitForTimeout(220);
  const midJump = await page.evaluate(() => window.__GAME_DEBUG__?.() as DebugSnapshot);
  await page.keyboard.up('Space');
  expect(midJump.player.position.y).toBeGreaterThan(afterWalk.player.position.y + 0.15);

  // Toggle debug panel with backquote key.
  await page.keyboard.press('Backquote');
  await expect(page.locator('#debug-panel')).toBeVisible();
  await expect(page.locator('#debug-panel')).toContainText('Player Speed');

  // Ignore software-renderer GL driver stall notices emitted by headless SwiftShader.
  const appWarnings = consoleWarnings.filter((w) => !w.includes('GL Driver Message'));

  // Verify no unexpected errors or warnings from our app.
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(appWarnings).toEqual([]);
});
