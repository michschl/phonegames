import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, register } from './helpers.ts';

/*
 * Polar-Curling is drawn in 3D. The test browser has no graphics card: it draws slowly, and the game then
 * runs in slow motion (at most 0.05 s per picture) – so the waits here are long, and the screen has as few
 * pixels as a simple phone, which keeps the pictures coming.
 */
test.use({ deviceScaleFactor: 1 });

const status = (page: Page) => page.locator('.curl-status');
const stage = (page: Page) => page.getByRole('application', { name: /^Eisbahn/ });

/** Where the stone would stop by itself, in metres down the ice – read from the little map of the house. */
const stopAt = (page: Page) => page.locator('.curl-map g').first().locator('circle').first().evaluate((ring) => 20 - Number(ring.getAttribute('cy')));

/** Waits for my turn; while the penguins play, a finger on the ice makes them hurry. */
async function myTurn(page: Page): Promise<void> {
  await expect(status(page)).toContainText(/Du bist dran|Die Pinguine sind dran/, { timeout: 90_000 });
  if ((await status(page).innerText()).startsWith('Die Pinguine')) await letPenguinsPlay(page);
  await expect(status(page)).toContainText('Du bist dran', { timeout: 60_000 });
}

/** Full power with the arrow key, then space: the stone is quickly through. */
async function throwHard(page: Page): Promise<void> {
  await stage(page).focus();
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => stopAt(page)).toBeGreaterThan(22);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('Space');
  await expect(status(page)).not.toContainText('Du bist dran');
}

/** The penguins are on: a finger on the ice makes them hurry. Returns when it is my turn (or the end is scored). */
async function letPenguinsPlay(page: Page): Promise<void> {
  const box = (await stage(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.7);
  await page.mouse.down();
  await expect(status(page)).not.toContainText('Die Pinguine sind dran', { timeout: 90_000 });
  await page.mouse.up();
}

test('Polar-Curling: zielen, werfen, wischen – eine ganze Partie gegen die Pinguine mit Wertung und Rangliste', async ({ page }) => {
  test.setTimeout(420_000);
  await register(page, 'Lea');
  await page.goto('/allein');
  await page.locator('.solo-tile', { hasText: 'Polar-Curling' }).click();
  await expect(page).toHaveURL('/allein/curling');
  await expect(page.locator('h1')).toHaveText('Polar-Curling');
  await page.locator('.fold summary', { hasText: 'Regeln' }).click();
  await expect(page.getByText('2 Ends mit je 3 Steinen. Steine der Pinguine darfst du rauskicken.')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Spielen', exact: true }).click();

  // Two ends, three stones each; the penguins begin, so the last stone is mine.
  await expect(stage(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.gs__label')).toHaveText('🥌 End 1 / 2');
  await expect(page.getByText('Die Pinguine beginnen – du hast den letzten Stein.')).toBeVisible();
  const score = page.getByRole('group', { name: /^Spielstand/ });
  await expect(score).toHaveAccessibleName('Spielstand: du 0, Pinguine 0. Noch 3 Steine für dich, 3 für die Pinguine.');
  await expect(status(page)).toContainText('Die Pinguine sind dran', { timeout: 60_000 });
  await letPenguinsPlay(page);

  // My turn: a line shows the way, a ring on the map where the stone would stop.
  await expect(status(page)).toHaveText('Du bist dran: zurückziehen, zielen, loslassen');
  await expect(score).toHaveAccessibleName(/Noch 3 Steine für dich, 2 für die Pinguine\.$/);
  await expect(page.locator('.curl-power')).toHaveClass(/is-on/);
  await expectAccessible(page);
  const box = (await stage(page).boundingBox())!;
  const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
  const range = Math.min(260, box.height * 0.45);

  // Pulling further throws harder: the ring wanders down the ice. Pulling sideways swings the line the other way.
  await page.mouse.move(cx, cy - 80);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 80 + range * 0.2, { steps: 4 });
  await expect.poll(() => stopAt(page)).toBeGreaterThan(15);
  const gentle = await stopAt(page);
  expect(gentle).toBeLessThan(16.5);
  await page.mouse.move(cx - 60, cy - 80 + range * 0.4, { steps: 4 });
  await expect.poll(() => stopAt(page)).toBeGreaterThan(gentle + 1.5);
  const aside = await page.locator('.curl-map g').first().locator('circle').first().getAttribute('cx');
  expect(Number(aside)).toBeGreaterThan(0.4);
  // Back to a gentle throw straight ahead, and let go.
  await page.mouse.move(cx, cy - 80 + range * 0.2, { steps: 4 });
  await expect.poll(() => stopAt(page)).toBeLessThan(16.5);
  await page.mouse.up();
  await expect(status(page)).toContainText('Reib schnell übers Eis');

  // It would stop before the house: the skip calls. Rubbing the ice carries the stone further.
  await expect(page.locator('.curl-call')).toHaveText('Wischen!', { timeout: 30_000 });
  const before = await stopAt(page);
  await page.mouse.down();
  await expect(async () => {
    for (let i = 0; i < 12; i++) await page.mouse.move(cx + (i % 2 ? 70 : -70), cy + 60, { steps: 2 });
    expect(await stopAt(page)).toBeGreaterThan(before + 0.6);
  }).toPass({ timeout: 30_000 });
  await page.mouse.up();
  await expect(status(page)).toContainText('Die Pinguine sind dran', { timeout: 90_000 });
  await expect(score).toHaveAccessibleName(/Noch 2 Steine für dich/);

  // The keys do the same: arrow left and right aim, up and down set the power, space throws.
  await letPenguinsPlay(page);
  await stage(page).focus();
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => Number(await page.locator('.curl-map g').first().locator('circle').first().getAttribute('cx'))).toBeLessThan(-0.3);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('Space');
  // While the stone glides, the space bar sweeps as long as it is held.
  await expect(status(page)).toContainText('Reib schnell übers Eis');
  const unswept = await stopAt(page);
  await page.keyboard.down('Space');
  await expect.poll(() => stopAt(page), { timeout: 30_000 }).toBeGreaterThan(unswept + 0.5);
  await page.keyboard.up('Space');
  await expect(score).toHaveAccessibleName(/Noch 1 Stein für dich/, { timeout: 90_000 });
  await myTurn(page);
  await throwHard(page);

  // All six stones are thrown: the end is scored, then the second one begins.
  await expect(status(page)).toHaveText('Wertung: Wer liegt näher an der Mitte?', { timeout: 120_000 });
  await expect(page.locator('.curl-banner')).toContainText(/Du holst \d Punkte?!|Die Pinguine holen \d Punkte?\.|niemand punktet/, { timeout: 30_000 });
  await expect(page.locator('.gs__label')).toHaveText('🥌 End 2 / 2', { timeout: 60_000 });
  for (let stone = 0; stone < 3; stone++) {
    await myTurn(page);
    await throwHard(page);
  }
  if ((await status(page).innerText().catch(() => '')).startsWith('Die Pinguine')) await letPenguinsPlay(page).catch(() => undefined);

  // The result: points, the score against the penguins, the family leaderboard.
  await expect(page.locator('.solo-result__score')).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('.solo-result__summary')).toHaveText(/^\d+ : \d+ gegen die Pinguine (gewonnen|– unentschieden|verloren)$/);
  await expect(page.getByRole('list', { name: 'Rangliste der Familie' }).locator('.ranking__row')).toContainText('Lea');
  await expectAccessible(page);
});

test('Polar-Curling für die Älteren: mit Kurve, auf kleinen Handys und quer', async ({ page }) => {
  test.setTimeout(240_000);
  await register(page, 'Lea');
  await page.goto('/allein/curling');
  await page.getByRole('radiogroup', { name: 'Alter' }).getByRole('radio', { name: '8–12 Jahre' }).click();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole('button', { name: 'Spielen', exact: true }).click();
  await expect(page.locator('.gs__label')).toHaveText('🥌 End 1 / 3', { timeout: 30_000 });
  await expect(status(page)).toContainText('Die Pinguine sind dran', { timeout: 60_000 });
  await letPenguinsPlay(page);
  await expect(status(page)).toHaveText('Du bist dran: zurückziehen, zielen, loslassen – und den Dreh wählen');

  // The stone curls: to the right, or – chosen with the switch or the key D – to the left.
  const turn = page.getByRole('radiogroup', { name: 'Dreh' });
  await expect(turn.getByRole('radio', { name: 'Rechtskurve ↻' })).toBeChecked();
  const ringX = async () => Number(await page.locator('.curl-map g').first().locator('circle').first().getAttribute('cx'));
  await expect.poll(ringX).toBeGreaterThan(0.5);
  await turn.getByRole('radio', { name: '↺ Linkskurve' }).click();
  await expect.poll(ringX).toBeLessThan(-0.5);
  await stage(page).focus();
  await page.keyboard.press('d');
  await expect(turn.getByRole('radio', { name: 'Rechtskurve ↻' })).toBeChecked();
  await expectAccessible(page);

  // Everything fits: on a small phone and held sideways.
  const inside = async () => {
    const view = page.viewportSize()!;
    for (const part of ['.curl-score', '.curl-stage', '.curl-bar']) {
      const box = (await page.locator(part).boundingBox())!;
      expect(box.x, part).toBeGreaterThanOrEqual(0);
      expect(box.y, part).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, part).toBeLessThanOrEqual(view.width + 1);
      expect(box.y + box.height, part).toBeLessThanOrEqual(view.height + 1);
    }
    const ice = (await page.locator('.curl-stage').boundingBox())!;
    expect(ice.height).toBeGreaterThan(200);
    expect(ice.width).toBeGreaterThan(200);
  };
  await inside();
  await page.setViewportSize({ width: 740, height: 360 });
  await inside();

  // Leaving asks first and leads back to the start page.
  await page.getByRole('button', { name: 'Spiel beenden' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Beenden' }).click();
  await expect(page.getByRole('button', { name: 'Spielen', exact: true })).toBeVisible();
});
