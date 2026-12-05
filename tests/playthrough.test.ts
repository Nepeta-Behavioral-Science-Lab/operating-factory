// Plays the scripted full playthrough (e2e/plan.ts) on the engine alone. The browser test
// (e2e/full-playthrough.spec.ts) plays the same plan through the game's controls; this test keeps
// the plan itself honest whenever game data or rules change: every machine type is built, every
// product is sold and every research item is done, with no step stuck for lack of cash or points.

import { describe, expect, it } from 'vitest';
import { DEFAULT_DATA } from '../src/engine';
import { PLAN } from '../e2e/plan';
import { layouts, runPlan } from '../e2e/engine-runner';

describe('full playthrough plan (engine)', () => {
  const { state, log } = runPlan(PLAN);
  const built = new Set(Object.values(state.entities).map((e) => e.type));

  it('builds every machine type', () => {
    const missing = Object.keys(DEFAULT_DATA.machines).filter((m) => !built.has(m));
    expect(missing, layouts(state)).toEqual([]);
  });

  it('sells every product', () => {
    const products = Object.values(DEFAULT_DATA.items).filter((i) => i.kind === 'product').map((i) => i.id);
    expect(products.filter((p) => !(state.stats.sold[p] > 0))).toEqual([]);
  });

  it('finishes the research tree and reaches every milestone', () => {
    expect(Object.keys(DEFAULT_DATA.research).filter((r) => !state.researched.includes(r))).toEqual([]);
    expect(Object.keys(DEFAULT_DATA.milestones).filter((m) => !state.milestones.includes(m))).toEqual([]);
  });

  it('finishes within three game hours', () => {
    expect(log.minutes).toBeLessThan(180);
  });

  // The browser run never acts on the same tick as the engine run, and a person is slower still.
  // A plan that only works with perfect timing would make the browser test flaky.
  it.each([
    [3, 100],
    [25, 10],
    [150, 100],
  ])('still finishes when every step comes up to %i ticks later (checks every %i ticks)', (jitter, poll) => {
    const r = runPlan(PLAN, { jitter, poll });
    expect(r.log.minutes).toBeLessThan(180);
  }, 30_000);

  it('still finishes in a game without credit', () => {
    expect(runPlan(PLAN, { creditLimit: 0 }).log.minutes).toBeLessThan(180);
  }, 30_000);
});
