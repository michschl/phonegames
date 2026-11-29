import { expect, test, type Page } from '@playwright/test';
import { addMember, createStack, endGame, expectAccessible, expectNoSidewaysScroll, lockSettings, register, startGame, startLearning, undo } from './helpers.ts';

const PORT = Number(process.env.E2E_PORT ?? 3100);

test('Familie: in den Einstellungen erfassen, bei einem Spiel als Gruppe oder einzeln wählen', async ({ page }) => {
  await register(page, 'Mama');
  await page.locator('.tabbar a', { hasText: 'Konto' }).click();
  await expect(page.locator('h1')).toHaveText('Einstellungen');

  // The account holder is already known – a tap instead of typing.
  await page.getByRole('button', { name: 'Person hinzufügen' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Mama', exact: true }).click();
  await expect(page.locator('.sheet').getByLabel('Name', { exact: true })).toHaveValue('Mama');
  await page.locator('.sheet').getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await addMember(page, 'Lena', '🦊');
  await addMember(page, 'Tim');
  await expect(page.locator('.family-row')).toHaveCount(3);
  // Nobody twice.
  await page.getByRole('button', { name: 'Person hinzufügen' }).click();
  await page.locator('.sheet').getByLabel('Name', { exact: true }).fill('lena');
  await page.locator('.sheet').getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await expect(page.getByText('«lena» ist schon in der Familie.')).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await expectAccessible(page);

  // As a group: «Familie» is there for every game, a tap lets someone sit this one out.
  await page.goto('/spiel/bombe');
  await expect(page.getByRole('radio', { name: /Familie/ })).toHaveAttribute('aria-checked', 'true');
  const start = page.locator('.start-bar .btn');
  await expect(start).toHaveText(/Spiel starten · 3 Personen/);
  await page.getByRole('button', { name: 'Mama spielt mit' }).click();
  await expect(page.getByRole('button', { name: 'Mama spielt mit' })).toHaveAttribute('aria-pressed', 'false');
  await expect(start).toHaveText(/Spiel starten · 2 Personen/);
  await expectAccessible(page);
  await startGame(page);
  await endGame(page);

  // Too few of the family at the table: the button leads to a group that starts with the family.
  await page.getByRole('button', { name: 'Tim spielt mit' }).click();
  await page.getByRole('button', { name: 'Noch 1 Person hinzufügen' }).click();
  await expect(page.getByRole('radio', { name: /Familie & Gäste/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.player-chip__name')).toHaveText(['Lena']);
  // Lena's picture goes with her name – in every group and game.
  await expect(page.locator('.player-chip .avatar')).toHaveText('🦊');
  await expect(page.getByLabel('Name des Spielers')).toBeFocused();

  // One by one: the people of the family are offered in any other group.
  await page.getByRole('button', { name: 'Tim hinzufügen' }).click();
  await expect(page.locator('.player-chip', { hasText: 'Tim' })).toBeVisible();
  await page.getByLabel('Name des Spielers').fill('Oma');
  await page.getByLabel('Name des Spielers').press('Enter');
  await expect(start).toHaveText(/Spiel starten · 3 Personen/);
  await page.getByRole('button', { name: 'Neue Gruppe' }).click();
  await page.locator('.family-add').getByRole('button', { name: 'Alle' }).click();
  await expect(page.locator('.player-chip')).toHaveCount(3);
  await expect(page.locator('.family-add')).toHaveCount(0);
  await expectAccessible(page);

  // «Gruppen» shows the family and leads to where it is kept.
  await page.goto('/gruppen');
  await expect(page.locator('.family-card')).toContainText('3 Personen');
  await expectNoSidewaysScroll(page);
});

test('Gruppen lassen sich beim Spielstart löschen – die Familie nicht', async ({ page }) => {
  await register(page, 'Mama');
  await page.goto('/konto');
  await addMember(page, 'Lena');

  // «Familie» is kept in the settings: nothing to delete here.
  await page.goto('/spiel/bombe');
  const pick = page.getByRole('radiogroup', { name: 'Spielgruppe wählen' });
  await expect(pick.getByRole('radio', { name: /Familie/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: /löschen$/ })).toHaveCount(0);

  // A group made by mistake goes again – with a way back.
  await page.getByRole('button', { name: 'Neue Gruppe' }).click();
  await expect(pick.getByRole('radio', { name: /Spielgruppe 1/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByLabel('Name des Spielers').fill('Oma');
  await page.getByLabel('Name des Spielers').press('Enter');
  await page.getByRole('button', { name: '«Spielgruppe 1» löschen' }).click();
  await expect(page.getByText('«Spielgruppe 1» gelöscht.')).toBeVisible();
  await expect(pick.getByRole('radio', { name: /Spielgruppe 1/ })).toHaveCount(0);
  await expect(pick.getByRole('radio', { name: /Familie/ })).toHaveAttribute('aria-checked', 'true');
  await undo(page);
  await expect(pick.getByRole('radio', { name: /Spielgruppe 1/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.player-chip', { hasText: 'Oma' })).toBeVisible();
  await expectAccessible(page);

  // Deleted for good: gone in «Gruppen», too.
  await page.getByRole('button', { name: '«Spielgruppe 1» löschen' }).click();
  await expect(pick.getByRole('radio', { name: /Spielgruppe 1/ })).toHaveCount(0);
  await page.goto('/gruppen');
  await expect(page.getByText('Noch keine Gruppe')).toBeVisible();
});

test('Familie: die Seite einer Person zeigt Aktivität, Lernfortschritt, Erfolge und Münzen', async ({ page }) => {
  await register(page, 'Mama');
  await page.goto('/konto');
  await addMember(page, 'Lena', '🦊');
  await expect(page.locator('.family-row', { hasText: 'Lena' })).toContainText('Diese Woche noch nichts');

  // Lena learns: she is offered in «Wer lernt?» – the account holder is not, the family says who learns.
  await createStack(page, 'Unité 1', ['le chien = der Hund', 'le chat = die Katze', 'la maison = das Haus', 'la pomme = der Apfel']);
  await expect(page.getByRole('radio', { name: /^Lena/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^Mama/ })).toHaveCount(0);
  await page.getByRole('radio', { name: /^Lena/ }).click();
  await startLearning(page);
  for (const known of [true, true, true, false]) {
    await page.getByRole('button', { name: 'Antwort zeigen' }).click();
    await page.getByRole('button', { name: known ? 'Gewusst' : 'Nicht gewusst', exact: true }).click();
  }

  await page.goto('/konto');
  const row = page.locator('.family-row', { hasText: 'Lena' });
  await expect(row).toContainText('Diese Woche an 1 von 7 Tagen aktiv');
  await row.click();
  await expect(page).toHaveURL(/\/familie\/[^/]+$/);
  await expect(page.locator('h1')).toHaveText('Lena');
  const tile = (label: string) => page.locator('.stat-tile', { hasText: label });
  await expect(tile('Karten gelernt').locator('.stat-tile__value')).toHaveText('4');
  await expect(tile('Davon gewusst').locator('.stat-tile__value')).toHaveText('75 %');
  await expect(tile('Lernserie').locator('.stat-tile__value')).toHaveText('1 Tag');
  await expect(page.locator('.act-chart__detail')).toHaveText('Heute: 4 Karten (3 gewusst)');
  // An empty day in words.
  await page.locator('.act-chart__col').first().click();
  await expect(page.locator('.act-chart__detail')).toContainText('nichts gelernt oder gespielt');
  await expect(page.locator('.insight-stack')).toContainText('Unité 1');
  await expect(page.locator('.insight-stack')).toContainText('0 von 4 Karten sitzen');
  await expect(page.getByRole('list', { name: '0 von 9 Abzeichen' })).toBeVisible();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  // Coins: any amount, and a limit of her own.
  await page.getByRole('button', { name: 'Münzen geben oder abziehen' }).click();
  await page.locator('.sheet').getByLabel('Anderer Betrag').fill('15');
  await page.locator('.sheet').getByRole('button', { name: 'Geben', exact: true }).click();
  await expect(page.getByText('Lena hat 15 Münzen')).toBeVisible();
  await page.getByRole('button', { name: 'Münzen geben oder abziehen' }).click();
  await page.locator('.sheet').getByRole('button', { name: '−5', exact: true }).click();
  await expect(page.getByText('Lena hat 10 Münzen')).toBeVisible();
  await page.getByLabel('Eigene Tagesgrenze').check();
  const limit = page.getByRole('group', { name: 'Höchstens pro Tag' });
  await expect(limit).toContainText('60 Münzen');
  await page.getByRole('button', { name: 'Höchstens pro Tag: weniger' }).click();
  await expect(limit).toContainText('50 Münzen');

  // «Belohnungen» shows the same balance.
  await page.goto('/belohnungen');
  await page.getByLabel('Münzen fürs Lernen').check();
  await expect(page.locator('.wallet-row', { hasText: 'Lena' }).locator('.coin-pill')).toHaveText('🪙 10');

  // Another look, another colour – and out of the family, with a way back.
  await page.goto('/konto');
  await page.locator('.family-row', { hasText: 'Lena' }).click();
  await page.getByRole('button', { name: 'Lena bearbeiten' }).click();
  await page.locator('.sheet').getByRole('radio', { name: '🐼' }).click();
  await expect(page.locator('.member-hero .avatar')).toHaveText('🐼');
  await page.locator('.sheet').getByRole('button', { name: 'Aus der Familie entfernen' }).click();
  await expect(page).toHaveURL('/konto');
  await expect(page.locator('.family-row')).toHaveCount(0);
  await undo(page);
  await expect(page.locator('.family-row', { hasText: 'Lena' })).toBeVisible();
});

test('Einstellungen sind geschützt: mit PIN oder dem Passwort des Kontos, auch Familie und Belohnungen', async ({ page }) => {
  await register(page, 'Mama');
  // Just signed in: open.
  await page.goto('/konto');
  await addMember(page, 'Lena');
  await page.locator('.family-row', { hasText: 'Lena' }).click();
  const memberUrl = page.url();

  // The app was closed: neither PIN nor passkey yet, so the password of the account opens.
  await lockSettings(page);
  await expect(page.locator('h1')).toHaveText('Familie');
  await expect(page.getByText('Geschützt', { exact: true })).toBeVisible();
  await expect(page.locator('.member-hero')).toHaveCount(0);
  await expectAccessible(page);
  await page.getByLabel('Passwort des Kontos').fill('falsch-falsch');
  await page.getByRole('button', { name: 'Öffnen' }).click();
  await expect(page.getByText('Das Passwort ist falsch.')).toBeVisible();
  await page.getByLabel('Passwort des Kontos').fill('passwort123');
  await page.getByRole('button', { name: 'Öffnen' }).click();
  await expect(page.locator('.member-hero')).toBeVisible();
  // Loading the page again does not lock.
  await page.reload();
  await expect(page.locator('.member-hero')).toBeVisible();

  // A PIN: from now on it is asked first.
  await page.goto('/konto');
  await page.getByRole('button', { name: /PIN festlegen/ }).click();
  await page.getByLabel('Neuer PIN').fill('13579');
  await page.getByLabel('PIN wiederholen').fill('1357');
  await page.getByRole('button', { name: 'PIN speichern' }).click();
  await expect(page.getByText('Die beiden PINs sind nicht gleich.')).toBeVisible();
  await page.getByLabel('PIN wiederholen').fill('13579');
  await page.getByRole('button', { name: 'PIN speichern' }).click();
  await expect(page.getByRole('button', { name: /PIN ändern/ })).toBeVisible();
  await page.getByRole('button', { name: /Jetzt sperren/ }).click();
  await expect(page.getByText('Geschützt', { exact: true })).toBeVisible();
  await expect(page.locator('.family-row')).toHaveCount(0);
  await expectAccessible(page);

  // Every page of the settings is behind the lock – the rest of the app is not.
  for (const path of ['/belohnungen', memberUrl]) {
    await page.goto(path);
    await expect(page.getByLabel('PIN', { exact: true })).toBeVisible();
  }
  await page.goto('/gruppen');
  await expect(page.locator('.family-card')).toContainText('1 Person');

  // Five wrong PINs: wait – the password still opens.
  await page.goto('/konto');
  for (let i = 0; i < 5; i++) {
    await page.getByLabel('PIN', { exact: true }).fill('0000');
    await page.getByRole('button', { name: 'Öffnen' }).click();
  }
  await expect(page.getByText(/Zu viele Versuche\. Warte \d+ Sekunden/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Öffnen' })).toBeDisabled();
  await page.getByRole('button', { name: 'Passwort des Kontos verwenden' }).click();
  await page.getByLabel('Passwort des Kontos').fill('passwort123');
  await page.getByRole('button', { name: 'Öffnen' }).click();
  await expect(page.locator('.family-row', { hasText: 'Lena' })).toBeVisible();

  // The right PIN opens (the wait is over once the settings were opened another way … after a new PIN).
  await page.getByRole('button', { name: /PIN ändern/ }).click();
  await page.getByLabel('Neuer PIN').fill('2468');
  await page.getByLabel('PIN wiederholen').fill('2468');
  await page.getByRole('button', { name: 'PIN speichern' }).click();
  await page.getByRole('button', { name: /Jetzt sperren/ }).click();
  await page.getByLabel('PIN', { exact: true }).fill('2468');
  await page.getByRole('button', { name: 'Öffnen' }).click();
  await expect(page.locator('.family-row', { hasText: 'Lena' })).toBeVisible();
});

/** A passkey lives in the browser's virtual authenticator: Face ID that always says yes. */
async function virtualAuthenticator(page: Page): Promise<void> {
  const client = await page.context().newCDPSession(page);
  await client.send('WebAuthn.enable');
  await client.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
}

test.describe('mit Passkey', () => {
  // Passkeys are bound to a domain – «localhost», not the IP address the other tests use.
  test.use({ baseURL: `http://localhost:${PORT}` });

  test('Einstellungen: mit einem Passkey öffnen sie sich von selbst, PIN und Passwort bleiben als Ausweg', async ({ page }) => {
    await virtualAuthenticator(page);
    await register(page, 'Papa');
    await page.goto('/konto');
    await page.getByRole('button', { name: 'Passkey hinzufügen' }).click();
    await expect(page.getByText('Passkey eingerichtet! 🔑')).toBeVisible();
    await expect(page.getByText(/Die Einstellungen öffnen sich mit deinem Passkey/)).toBeVisible();

    // Locked by hand: no dialog pops up by itself, the passkey is the way offered.
    await page.getByRole('button', { name: /Jetzt sperren/ }).click();
    await expect(page.getByText('Geschützt', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Passwort des Kontos verwenden' })).toBeVisible();
    await page.getByRole('button', { name: 'Mit Passkey öffnen' }).click();
    await expect(page.getByRole('heading', { name: 'Familie' })).toBeVisible();

    // Coming back later: the passkey is asked right away – nothing to tap.
    await lockSettings(page);
    await expect(page.getByRole('heading', { name: 'Familie' })).toBeVisible();

    // Without internet the device alone confirms the passkey.
    await page.evaluate(() => window.sessionStorage.removeItem('phonegames-settings-open'));
    await page.context().setOffline(true);
    await page.locator('.tabbar a', { hasText: 'Spiele' }).click();
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.locator('.tabbar a', { hasText: 'Konto' }).click();
    await expect(page.getByRole('heading', { name: 'Familie' })).toBeVisible();
    await page.context().setOffline(false);
  });
});
