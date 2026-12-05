// Every machine name fits its Build list tile without breaking inside a word, in English and in
// Chinese, on a desktop window and on a phone.

import { expect, test } from '@playwright/test';
import { DEFAULT_DATA } from '../src/engine';

for (const lang of ['en', 'zh'] as const) {
  for (const [label, viewport] of [['desktop', { width: 1600, height: 1000 }], ['phone', { width: 390, height: 844 }]] as const) {
    test(`machine names fit their tiles (${lang}, ${label})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.addInitScript((l) => localStorage.setItem('factory-ops-lang', l), lang);
      await page.goto('/');
      await page.locator('#overlay [data-menu="new"]').click();
      await page.locator('#overlay [data-map="starter-workshop"]').click();
      // Every tile the palette renders, on every floor and tab.
      const problems: string[] = [];
      const seen = new Set<string>();
      const floors = await page.locator('#palette [data-floor]').count();
      for (let f = 0; f < Math.max(1, floors); f++) {
        if (floors) await page.locator('#palette [data-floor]').nth(f).click();
        const tabs = await page.locator('#palette [data-tab]').count();
        for (let i = 0; i < Math.max(1, tabs); i++) {
          if (tabs) await page.locator('#palette [data-tab]').nth(i).click();
          problems.push(...await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#palette .tile')].flatMap((tile) => {
            (window as unknown as { seenTools: string[] }).seenTools ??= [];
            (window as unknown as { seenTools: string[] }).seenTools.push(tile.dataset.tool!);
            const name = tile.querySelector<HTMLElement>('.tile-name')!;
            const issues: string[] = [];
            // A word broken across lines leaves a line that starts or ends inside it.
            const range = document.createRange();
            range.selectNodeContents(name);
            const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
            const words = (name.textContent ?? '').trim().split(/\s+/);
            const latin = /^[A-Za-z]/.test(words[0] ?? '');
            if (latin && lines.size > words.length) issues.push(`${name.textContent}: a word breaks across lines`);
            const t = tile.getBoundingClientRect();
            const n = name.getBoundingClientRect();
            if (name.scrollWidth > name.clientWidth + 1 || n.left < t.left + 2 || n.right > t.right - 2) issues.push(`${name.textContent}: wider than its tile`);
            return issues;
          })));
        }
      }
      for (const id of await page.evaluate(() => (window as unknown as { seenTools: string[] }).seenTools)) seen.add(id);
      expect(Object.keys(DEFAULT_DATA.machines).filter((m) => !seen.has(m)), 'machines not shown').toEqual([]);
      expect([...new Set(problems)]).toEqual([]);
    });
  }
}
