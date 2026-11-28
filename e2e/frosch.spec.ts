import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, register } from './helpers.ts';

/*
 * Frosch-Konzert is drawn in 3D; over every frog lies a button that carries `data-lit` while the frog sings.
 * The test listens like a player: it notes which frogs light up while the melody is sung, then taps them.
 * As few pixels as a simple phone keep the pictures coming without a graphics card.
 */
test.use({ deviceScaleFactor: 1 });

const stage = (page: Page) => page.locator('.frosch-stage');
const status = (page: Page) => page.locator('.frosch-status');
const frog = (page: Page, index: number) => page.locator(`.frosch-pad[data-pad="${index}"]`);
const points = (page: Page) => page.locator('.solo-hud strong');

/** From now on, every frog that lights up while the frogs sing is written down. */
async function openEars(page: Page): Promise<void> {
  await page.evaluate(() => {
    const ears = window as unknown as { heard: number[] };
    ears.heard = [];
    new MutationObserver((records) => {
      if (!document.querySelector('.frosch-stage')!.classList.contains('is-show')) return;
      for (const record of records) {
        const pad = record.target as HTMLElement;
        if (pad.dataset.lit === 'true') ears.heard.push(Number(pad.dataset.pad));
      }
    }).observe(document.querySelector('.frosch-pads')!, { subtree: true, attributes: true, attributeFilter: ['data-lit'] });
  });
}

/** Waits until the frogs have sung and it is my turn; returns the melody. */
async function listen(page: Page): Promise<number[]> {
  await expect(stage(page)).not.toHaveClass(/is-input/);
  await expect(stage(page)).toHaveClass(/is-input/, { timeout: 60_000 });
  return page.evaluate(() => (window as unknown as { heard: number[] }).heard.splice(0));
}

test('Frosch-Konzert: zuhören und nachtippen, die Melodie wächst, Fehler kosten Herzen – bis zum Ergebnis', async ({ page }) => {
  test.setTimeout(240_000);
  await register(page, 'Lea');
  await page.goto('/allein');
  await page.locator('.solo-tile', { hasText: 'Frosch-Konzert' }).click();
  await expect(page).toHaveURL('/allein/frosch');
  await page.locator('.fold summary', { hasText: 'Regeln' }).click();
  await expect(page.getByText('Vier Frösche singen eine Melodie vor: Schau und hör gut zu.')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Spielen', exact: true }).click();

  // Four frogs, each with a button and a name; three hearts, no star yet.
  await expect(stage(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('group', { name: 'Frösche' }).getByRole('button')).toHaveCount(4);
  await expect(frog(page, 0)).toHaveAccessibleName('Frosch 1: Pink');
  await expect(page.getByLabel('3 von 3 Herzen')).toBeVisible();
  await expect(page.getByLabel('0 von 3 Sternen')).toBeVisible();
  await openEars(page);

  // The first melody has two notes. Only when they are sung, the frogs can be played.
  await expect(status(page)).toHaveText('Hör gut zu: 2 Töne', { timeout: 30_000 });
  const first = await listen(page);
  expect(first).toHaveLength(2);
  await expect(status(page)).toHaveText('Du bist dran!');
  await expect(frog(page, 0)).toHaveAttribute('aria-disabled', 'false');
  await expect(page.getByLabel('0 von 2 Tönen gespielt')).toBeVisible();
  await expectAccessible(page);
  await frog(page, first[0]!).click();
  await expect(page.getByLabel('1 von 2 Tönen gespielt')).toBeVisible();
  await frog(page, first[1]!).click();
  // Right at the first try: 15 points per note.
  await expect(status(page)).toHaveText('Richtig!');
  await expect(points(page)).toHaveText('30');

  // The melody keeps its notes and gets one more. The digits play the frogs too.
  const second = await listen(page);
  expect(second).toHaveLength(3);
  expect(second.slice(0, 2)).toEqual(first);
  for (const note of second) await page.keyboard.press(String(note + 1));
  await expect(points(page)).toHaveText('75');

  // A wrong frog costs a heart; the frogs sing the same melody once more. Then it only brings 10 points per note.
  const third = await listen(page);
  expect(third).toHaveLength(4);
  await frog(page, third[0]!).click();
  await frog(page, (third[1]! + 1) % 4).click();
  await expect(status(page)).toHaveText('Falscher Frosch!');
  await expect(page.getByLabel('2 von 3 Herzen')).toBeVisible();
  expect(await listen(page)).toEqual(third);
  // With the keyboard: Tab to a frog and Enter.
  await frog(page, third[0]!).focus();
  await page.keyboard.press('Enter');
  for (const note of third.slice(1)) await frog(page, note).click();
  await expect(points(page)).toHaveText('115');

  // Two more mistakes: the concert is over.
  for (const hearts of [1, 0]) {
    const melody = await listen(page);
    await frog(page, (melody[0]! + 1) % 4).click();
    await expect(page.getByLabel(`${hearts} von 3 Herzen`)).toBeVisible();
  }
  await expect(status(page)).toHaveText('Das Konzert ist aus.', { timeout: 20_000 });
  await expect(page.locator('.solo-result__score')).toHaveText('115 Punkte', { timeout: 30_000 });
  await expect(page.locator('.solo-result__summary')).toHaveText('Längste Melodie: 4 Töne');
  await expect(page.locator('.solo-result__stars .is-on')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Rangliste der Familie' }).locator('.ranking__row')).toContainText('Lea');
  await expectAccessible(page);
});

test('Frosch-Konzert für die Älteren: sechs Frösche, auf kleinen Handys und quer', async ({ page }) => {
  test.setTimeout(180_000);
  await register(page, 'Lea');
  await page.goto('/allein/frosch');
  await page.getByRole('radiogroup', { name: 'Alter' }).getByRole('radio', { name: '8–12 Jahre' }).click();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole('button', { name: 'Spielen', exact: true }).click();
  await expect(stage(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('group', { name: 'Frösche' }).getByRole('button')).toHaveCount(6);
  await openEars(page);
  await expect(status(page)).toHaveText('Hör gut zu: 3 Töne', { timeout: 30_000 });
  const melody = await listen(page);
  expect(melody).toHaveLength(3);

  // Every frog can be hit: its button lies inside the pond, is big enough and none covers the middle of another.
  const hittable = async () => {
    const pond = (await stage(page).boundingBox())!;
    const boxes = await Promise.all([0, 1, 2, 3, 4, 5].map(async (i) => (await frog(page, i).boundingBox())!));
    for (const [i, box] of boxes.entries()) {
      expect(box.width, `Frosch ${i + 1}`).toBeGreaterThanOrEqual(48);
      expect(box.height, `Frosch ${i + 1}`).toBeGreaterThanOrEqual(44);
      expect(box.x, `Frosch ${i + 1}`).toBeGreaterThanOrEqual(pond.x - 1);
      expect(box.y, `Frosch ${i + 1}`).toBeGreaterThanOrEqual(pond.y + 40);
      expect(box.x + box.width, `Frosch ${i + 1}`).toBeLessThanOrEqual(pond.x + pond.width + 1);
      expect(box.y + box.height, `Frosch ${i + 1}`).toBeLessThanOrEqual(pond.y + pond.height + 1);
      for (const [j, other] of boxes.entries()) {
        if (i === j) continue;
        const [cx, cy] = [other.x + other.width / 2, other.y + other.height / 2];
        expect(cx > box.x && cx < box.x + box.width && cy > box.y && cy < box.y + box.height, `Frosch ${j + 1} unter Frosch ${i + 1}`).toBe(false);
      }
    }
  };
  await hittable();
  await expectAccessible(page);
  // Held sideways the frogs sit three by three; the melody is still played on the same frogs.
  await page.setViewportSize({ width: 740, height: 360 });
  await hittable();
  for (const note of melody) await frog(page, note).click();
  await expect(points(page)).toHaveText('45');

  // Leaving asks first and leads back to the start page.
  await page.getByRole('button', { name: 'Spiel beenden' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Beenden' }).click();
  await expect(page.getByRole('button', { name: 'Spielen', exact: true })).toBeVisible();
});
