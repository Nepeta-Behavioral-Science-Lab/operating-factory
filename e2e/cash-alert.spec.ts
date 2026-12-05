// When cash runs out the board says what is happening: materials bought on credit (and how much
// credit is left), or production stopped once credit is gone, with a reminder that the game can be
// paused to think and that selling spare machines raises cash.

import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_DATA, STARTER_MAP, applyAction, createGame, serialize, type GameState, type Rules } from '../src/engine';

/** Open the game on a saved factory: one scrap extractor and the given cash. */
async function openSaved(page: Page, rules: Rules, cash: number): Promise<GameState> {
  const s = createGame(STARTER_MAP, 1, { defectRate: 0.05, ...rules });
  expect(applyAction(s, DEFAULT_DATA, { type: 'place', machine: 'extractor', x: 1, y: 10, dir: 0 }).ok).toBe(true);
  s.cash = cash;
  await page.addInitScript((raw) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('factory-ops-save-v2', raw);
      localStorage.setItem('factory-ops-lang', 'en');
      sessionStorage.setItem('seeded', '1');
    }
  }, serialize(s));
  await page.clock.install();
  await page.goto('/');
  await page.locator('#overlay [data-menu="continue"]').click();
  await page.clock.runFor(2000);
  return s;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

test('without credit: production stops, and selling a machine clears the notice', async ({ page }) => {
  const errors = watchErrors(page);
  const s = await openSaved(page, { creditLimit: 0 }, -20);
  const alert = page.locator('#cash-alert');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Out of cash.');
  await expect(alert).toContainText('(1 waiting)');
  await expect(alert).toContainText('Press Pause (Space)');
  await expect(alert).toContainText('Sell machines you can spare');

  // Sell the extractor with the sell tool: its refund brings cash above zero.
  await page.keyboard.press('x');
  await page.keyboard.press('0');
  const box = (await page.locator('#board').boundingBox())!;
  const f = s.floors[0];
  const cell = Math.max(6, Math.floor(Math.min(box.width / f.width, box.height / f.height)));
  const ox = Math.round(box.width / 2 - (f.width / 2) * cell);
  const oy = Math.round(box.height / 2 - (f.height / 2) * cell);
  await page.mouse.click(box.x + ox + 2 * cell, box.y + oy + 11 * cell);
  await page.locator('#sell-bar [data-sell="confirm"]').click();
  await page.clock.runFor(1000);
  await expect(alert).toBeHidden();
  expect(errors).toEqual([]);
});

test('with credit: materials are bought on credit, the credit left is shown, and pausing is suggested', async ({ page }) => {
  const errors = watchErrors(page);
  await openSaved(page, { creditLimit: 500 }, -20);
  const alert = page.locator('#cash-alert');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Cash has run out.');
  await expect(alert).toContainText(/\$4\d\d of your \$500 credit is left/);
  await expect(alert).toContainText('Press Pause (Space)');
  await expect(page.locator('#kpis')).toContainText('Credit for materials');

  // Space pauses the game; the notice then says no more money is being lost.
  await page.keyboard.press(' ');
  await page.clock.runFor(1000);
  await expect(alert).toContainText('The game is paused');
  expect(errors).toEqual([]);
});

test('with credit used up: the notice says production has stopped', async ({ page }) => {
  const errors = watchErrors(page);
  await openSaved(page, { creditLimit: 500 }, -499);
  const alert = page.locator('#cash-alert');
  await expect(alert).toContainText('Out of cash and credit.');
  await expect(alert).toContainText('(1 waiting)');
  await expect(page.locator('#kpis')).toContainText(/\$\d of \$500 left/);
  expect(errors).toEqual([]);
});

test('the new-game screen sets the credit limit', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('factory-ops-lang', 'en'));
  await page.clock.install();
  await page.goto('/');
  await page.locator('#overlay [data-menu="new"]').click();
  await expect(page.locator('#overlay [data-credit-limit="500"]')).toHaveClass(/active/);
  await page.locator('#overlay [data-credit-limit="2000"]').click();
  await expect(page.locator('#overlay [data-credit-limit="2000"]')).toHaveClass(/active/);
  await page.locator(`#overlay [data-map="${STARTER_MAP.id}"]`).click();
  await page.clock.runFor(500);
  await expect(page.locator('#kpis')).toContainText('$2,000 of $2,000 left');
  const raw = await page.evaluate(() => {
    window.dispatchEvent(new Event('beforeunload'));
    return localStorage.getItem('factory-ops-save-v2');
  });
  expect((JSON.parse(raw!) as GameState).rules.creditLimit).toBe(2000);
  expect(errors).toEqual([]);
});
