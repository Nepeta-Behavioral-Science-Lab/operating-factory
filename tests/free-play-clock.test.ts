import { describe, expect, it } from 'vitest';
import { FreePlayClock, decodeFreeSave } from '../src/client/free-play-clock';
import { DEFAULT_DATA, applyAction, createGame, serialize, step, stepMany } from '../src/engine';

function factory() {
  const game = createGame({
    id: 'clock', name: 'Clock', width: 8, height: 6, startCash: 1000, blocked: [],
    deposits: [1, 2].flatMap(x => [1, 2].map(y => ({ x, y, item: 'steel_scrap' }))),
  }, 1, {});
  for (const [machine, x] of [['extractor', 1], ['conveyor', 3]] as const) {
    expect(applyAction(game, DEFAULT_DATA, { type: 'place', machine, x, y: 1, dir: 0 }).ok).toBe(true);
  }
  return game;
}

describe('free-play session time', () => {
  it('accounts for speed changes, fractional ticks and time paused across missed frames', () => {
    let now = 0;
    const clock = new FreePlayClock(() => now);
    clock.setRate(10);
    now = 150;
    clock.setRate(0);
    now += 90000;
    clock.setRate(40);
    now += 500;
    let steps = 0;
    expect(clock.advance(() => { steps++; })).toBe(0.5);
    expect(steps).toBe(21);
    expect(clock.pending()).toBe(0.5);
  });

  it('resumes a closed factory from the last completed tick, even with a backlog', () => {
    let now = 0;
    const game = factory();
    const clock = new FreePlayClock(() => now);
    clock.setRate(40);
    now += 60000;
    const remaining = clock.advance(() => step(game, DEFAULT_DATA));
    expect(remaining).toBe(2200);
    const saved = serialize(game);
    // pagehide also runs when the browser keeps the document in its back/forward cache.
    clock.reset();
    now += 8 * 60 * 60 * 1000;
    const restored = decodeFreeSave(saved);
    for (const resumed of [clock, new FreePlayClock(() => now)]) {
      resumed.setRate(40);
      expect(resumed.advance(() => step(restored, DEFAULT_DATA))).toBe(0);
      expect(restored).toEqual(game);
    }

    now += 100;
    clock.advance(() => step(restored, DEFAULT_DATA));
    stepMany(game, DEFAULT_DATA, 4);
    expect(restored).toEqual(game);
  });

  it('releases a frame when stepping is expensive and preserves work left over', () => {
    let now = 0;
    const clock = new FreePlayClock(() => now);
    clock.setRate(10);
    now += 10000;
    clock.setRate(0);
    expect(clock.advance(() => { now += 5; })).toBe(98);
    clock.reset();
    expect(clock.pending()).toBe(0);
  });

  it('loads the factory from legacy saves and drops any queued production', () => {
    const game = factory();
    expect(decodeFreeSave(serialize(game))).toEqual(game);
    for (const pendingFreeTicks of [2400, -1, '600', 1e30]) {
      const saved = JSON.stringify({ ...game, pendingFreeTicks });
      expect(decodeFreeSave(saved)).toEqual(game);
    }
  });
});
