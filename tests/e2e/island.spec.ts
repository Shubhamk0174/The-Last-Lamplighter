import { expect, test } from '@playwright/test';

interface IslandDebugSnapshot {
  worldMode: string;
  currentZone: string | null;
  player: {
    position: { x: number; y: number; z: number };
    grounded: boolean;
    respawnCount: number;
  };
  litLamps: string[];
  openBarriers: string[];
  openShortcuts: string[];
  progressionStep: number;
  drawCalls: number;
  triangles: number;
}

const EXPECTED_ZONES: { key: string; id: string; name: string }[] = [
  { key: 'Digit1', id: 'dock', name: 'Harbour Dock' },
  { key: 'Digit2', id: 'village', name: 'Village Square' },
  { key: 'Digit3', id: 'orchard', name: 'Orchard & Windmill' },
  { key: 'Digit4', id: 'marsh', name: 'Sagar Taal Marsh' },
  { key: 'Digit5', id: 'chapel', name: 'Aastha Chapel Ruins' },
  { key: 'Digit6', id: 'lighthouse', name: 'Lighthouse Hill' },
];

test('hides dev tools by default, unlocks via secret chord, teleports 6 zones, opens map, and checks budgets', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const consoleWarnings: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
    if (msg.type() === 'warning') consoleWarnings.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto('/');
  const introSkip = page.locator('#intro-skip');
  await expect(introSkip).toBeVisible({ timeout: 25_000 });
  await introSkip.click();

  await expect(page.locator('#play-button')).toBeVisible({ timeout: 20_000 });
  // Asset Studio link must be hidden from players before dev mode is unlocked.
  await expect(page.locator('.title-studio-link')).toBeHidden();

  await page.click('#play-button');
  await expect(page.locator('#play-overlay')).toBeHidden();

  // Verify dev hotkeys (1-6, `) are disabled before unlocking developer mode.
  await page.keyboard.press('Digit2');
  await page.waitForTimeout(250);
  const stillAtDock = await page.evaluate(() => window.__GAME_DEBUG__?.() as IslandDebugSnapshot);
  expect(stillAtDock.worldMode).toBe('island');
  expect(stillAtDock.currentZone).toBe('dock');
  expect(stillAtDock.openBarriers).toEqual(['dock']);
  expect(stillAtDock.drawCalls).toBeLessThan(200);
  expect(stillAtDock.triangles).toBeLessThan(300_000);

  // Single backquote stays locked; triple-press backquote (`) unlocks dev mode & opens Debug Panel.
  await page.keyboard.press('Backquote');
  await expect(page.locator('#debug-panel')).toBeHidden();
  await page.keyboard.press('Backquote');
  await page.keyboard.press('Backquote');
  await expect(page.locator('#zone-banner-title')).toHaveText('Developer mode ON');
  await expect(page.locator('#debug-panel')).toBeVisible();
  await page.keyboard.press('Backquote');

  // Teleport to each zone 1..6 and confirm solid grounded landing & zone banner.
  for (const z of EXPECTED_ZONES) {
    await page.keyboard.press(z.key);
    await page.waitForTimeout(700);
    const snap = await page.evaluate(() => window.__GAME_DEBUG__?.() as IslandDebugSnapshot);
    expect(snap.currentZone).toBe(z.id);
    expect(snap.player.grounded).toBe(true);
    expect(snap.player.position.y).toBeGreaterThan(-0.35);
    await expect(page.locator('#zone-banner-title')).toHaveText(z.name);
  }

  // Toggle coastal chart map with M and close cleanly with Escape (must not pause).
  await page.keyboard.press('KeyM');
  await expect(page.locator('#map-overlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#map-overlay')).toBeHidden();
  await expect(page.locator('#pause-overlay')).toBeHidden();

  // Open debug panel and advance progression step to open Village barrier + light L1.
  await page.keyboard.press('Backquote');
  await expect(page.locator('#debug-panel')).toBeVisible();
  await page.getByRole('button', { name: 'Next Step' }).click();
  await page.getByRole('button', { name: 'Next Step' }).click();
  const progressed = await page.evaluate(() => window.__GAME_DEBUG__?.() as IslandDebugSnapshot);
  expect(progressed.progressionStep).toBe(2);
  expect(progressed.litLamps).toContain('L1');
  expect(progressed.openBarriers).toContain('village');
  expect(progressed.openBarriers).toContain('orchard');

  // Locking developer mode via Hide Dev button hides debug panel immediately.
  await page.getByRole('button', { name: 'Hide Dev' }).click();
  await expect(page.locator('#debug-panel')).toBeHidden();

  const appWarnings = consoleWarnings.filter((w) => !w.includes('GL Driver Message'));
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(appWarnings).toEqual([]);
});
