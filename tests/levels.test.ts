import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DATA as data, LEVELS, applyAction, beltPath, createLevelGame, goalStatus, newProgress, run, step,
  updateLevel, validateMap, type Action, type GameState, type LevelDef, type LevelProgress,
} from '../src/engine';

function level(id: string): LevelDef {
  const l = LEVELS.find((x) => x.id === id);
  if (!l) throw new Error(id);
  return l;
}

function apply(state: GameState, actions: Action[]) {
  for (const a of actions) {
    const r = applyAction(state, data, a);
    if (!r.ok) throw new Error(`${JSON.stringify(a)}: ${r.error}`);
  }
}

/** Run a level until it is won or lost. */
function play(l: LevelDef, actions: Action[]): { state: GameState; p: LevelProgress } {
  const state = createLevelGame(l, data);
  apply(state, actions);
  let p = newProgress();
  while (!p.done && !p.failed) {
    step(state, data);
    p = updateLevel(state, data, l, p);
  }
  return { state, p };
}

const sheetLine: Action[] = [
  { type: 'place', machine: 'extractor', x: 1, y: 2, dir: 0 },
  ...beltPath(run(3, 2, 4, 2), 0),
  { type: 'place', machine: 'melter', x: 5, y: 2, dir: 0 },
  ...beltPath(run(7, 2, 8, 2), 0),
  { type: 'place', machine: 'roller', x: 9, y: 2, dir: 0 },
  ...beltPath(run(11, 2, 12, 2), 0),
  { type: 'place', machine: 'sales_dock', x: 13, y: 2, dir: 0 },
];

describe('practice path', () => {
  it('has seven levels with valid maps and setups', () => {
    expect(LEVELS.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const l of LEVELS) {
      expect(validateMap(l.map, Object.keys(data.items))).toEqual([]);
      const s = createLevelGame(l, data);
      expect(s.cash).toBe(l.map.startCash);
      expect(s.stats.buildCost).toBe(0);
    }
  });

  it('level 1: a straight line earns three stars', () => {
    const { p, state } = play(level('first-line'), sheetLine);
    expect(p.done).toBe(true);
    expect(state.stats.buildCost).toBe(430);
    expect(p.stars).toBe(3);
  });

  it('level 1: machines outside the allowed list are refused', () => {
    const s = createLevelGame(level('first-line'), data);
    expect(applyAction(s, data, { type: 'place', machine: 'splitter', x: 10, y: 8, dir: 0 }).ok).toBe(false);
  });

  it('level 2: doing nothing fails, upgrading the bottleneck wins', () => {
    const lesson = level('slow-machine');
    const timeout = play(lesson, []);
    expect(timeout.p.failed).toBe(true);
    expect(goalStatus(timeout.state, data, lesson)[0].value).toBe('20.0 / ≥28 /min');
    const { state, p } = play(lesson, [
      { type: 'upgrade', x: 9, y: 2 },
      { type: 'upgrade', x: 9, y: 2 },
    ]);
    expect(p.done).toBe(true);
    expect(p.stars).toBe(3);
    expect(goalStatus(state, data, lesson)[0].value).toBe('28.0 / ≥28 /min');
  });

  it('level 3: upgrades alone cannot reach the target within the budget', () => {
    const s = createLevelGame(level('meeting-demand'), data);
    apply(s, [{ type: 'upgrade', x: 9, y: 2 }, { type: 'upgrade', x: 9, y: 2 }, { type: 'upgrade', x: 9, y: 2 }]);
    // Roller at level 4 makes 35 per minute, still below 36, and the budget is spent.
    expect(s.cash).toBeLessThan(150);
  });

  it('level 2: upgrading the melter first wastes the budget', () => {
    const s = createLevelGame(level('slow-machine'), data);
    apply(s, [{ type: 'upgrade', x: 5, y: 2 }, { type: 'upgrade', x: 9, y: 2 }]);
    expect(applyAction(s, data, { type: 'upgrade', x: 9, y: 2 }).ok).toBe(false);
  });

  it('level 3: a second roller fed by a splitter reaches 36 per minute', () => {
    const { p, state } = play(level('meeting-demand'), [
      { type: 'upgrade', x: 5, y: 2 },
      { type: 'remove', x: 8, y: 2 },
      { type: 'place', machine: 'splitter', x: 8, y: 2, dir: 0 },
      ...beltPath(run(8, 3, 8, 4), 0),
      { type: 'place', machine: 'roller', x: 9, y: 4, dir: 0 },
      ...beltPath(run(11, 4, 11, 3), 3),
    ]);
    expect(p.done).toBe(true);
    expect(state.stats.buildCost).toBeLessThanOrEqual(350);
    expect(p.stars).toBe(3);
  });

  it('shows an unavailable lead time before the first sale', () => {
    const lesson = level('crowded-belts');
    const state = createLevelGame(lesson, data);
    expect(goalStatus(state, data, lesson)[1].value).toBe('— / ≤12 s');
  });

  it('level 4: doing nothing fails, a release limit and small buffer win', () => {
    expect(play(level('crowded-belts'), []).p.failed).toBe(true);
    const { p } = play(level('crowded-belts'), [
      { type: 'setRate', x: 1, y: 2, perMin: 20 },
      { type: 'setBufferCap', x: 13, y: 2, cap: 1 },
    ]);
    expect(p.done).toBe(true);
    expect(p.stars).toBeGreaterThanOrEqual(2);
  });

  it('level 5: a release limit alone cannot fix a scattered layout', () => {
    expect(play(level('rearrange-floor'), [{ type: 'setRate', x: 1, y: 1, perMin: 40 }]).p.failed).toBe(true);
  });

  it('level 5: the scattered layout fails, a compact layout wins with few conveyors', () => {
    expect(play(level('rearrange-floor'), []).p.failed).toBe(true);
    const l = level('rearrange-floor');
    const s = createLevelGame(l, data);
    const clear: Action[] = Object.values(s.entities)
      .filter((e) => e.type !== 'extractor')
      .map((e) => ({ type: 'remove', x: e.x, y: e.y }) as Action);
    const { p, state } = play(l, [
      ...clear,
      { type: 'place', machine: 'melter', x: 3, y: 1, dir: 0 },
      { type: 'place', machine: 'roller', x: 5, y: 1, dir: 0 },
      { type: 'place', machine: 'sales_dock', x: 7, y: 1, dir: 0 },
      { type: 'setRate', x: 1, y: 1, perMin: 40 },
    ]);
    expect(p.done).toBe(true);
    expect(Object.values(state.entities).filter((e) => e.type === 'conveyor').length).toBe(0);
    expect(p.stars).toBe(3);
  });

  it('zero returns: inspection catches rejects on the way to 100 good sheets, a bypass fails on the first return', () => {
    const lesson = level('zero-returns');
    const bridge = { type: 'place' as const, x: 12, y: 2, dir: 0 as const };
    const bypass = play(lesson, [{ ...bridge, machine: 'conveyor' }]);
    expect(bypass.p.failed).toBe(true);
    expect(bypass.state.stats.defectsShipped).toBe(1);
    const { p, state } = play(lesson, [{ ...bridge, machine: 'inspector' }]);
    expect(p.stars).toBe(3);
    expect(state.stats.sold.steel_sheet).toBe(100);
    expect(state.stats.defectsCaught).toBeGreaterThan(0);
    expect(state.stats.defectsShipped).toBe(0);
  });

  it('level 6: without inspection defects reach customers; with it the level is won', () => {
    expect(play(level('breakdowns-defects'), []).p.failed).toBe(true);
    const { p, state } = play(level('breakdowns-defects'), [
      { type: 'remove', x: 12, y: 2 },
      { type: 'place', machine: 'inspector', x: 12, y: 2, dir: 0 },
      { type: 'setBufferCap', x: 9, y: 2, cap: 10 },
    ]);
    expect(p.done).toBe(true);
    expect(state.stats.defectsShipped).toBe(0);
    expect(state.stats.defectsCaught).toBeGreaterThan(0);
    expect(p.stars).toBeGreaterThanOrEqual(2);
  });
});
