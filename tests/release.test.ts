import { describe, expect, it } from 'vitest';
import { DEFAULT_DATA, applyAction, createGame, extractorCapacity, getEntity, type MapDef } from '../src/engine';

const data = DEFAULT_DATA;
const MAP: MapDef = {
  id: 'release-test', name: 'Release test', width: 12, height: 8, startCash: 10000,
  deposits: [0, 1].flatMap((dx) => [0, 1].map((dy) => ({ x: 1 + dx, y: 1 + dy, item: 'steel_scrap' }))),
  blocked: [],
};

describe('extractor release limit', () => {
  it('has a capacity from its deposit cells and level', () => {
    const s = createGame(MAP, 1, {});
    applyAction(s, data, { type: 'place', machine: 'extractor', x: 1, y: 1, dir: 0 });
    const e = getEntity(s, 1, 1)!;
    const perCell = (60 * data.tickRate) / data.machines.extractor.extractTicks!;
    expect(extractorCapacity(s, data, e)).toBeCloseTo(perCell * 4);
    applyAction(s, data, { type: 'upgrade', x: 1, y: 1 });
    expect(extractorCapacity(s, data, e)).toBeCloseTo(perCell * 4 * 1.25);
  });

  it('accepts whole numbers from 1 to 600 per minute', () => {
    const s = createGame(MAP, 1, {});
    applyAction(s, data, { type: 'place', machine: 'extractor', x: 1, y: 1, dir: 0 });
    const set = (perMin: number | null) => applyAction(s, data, { type: 'setRate', x: 1, y: 1, perMin }).ok;
    expect(set(1)).toBe(true);
    expect(set(20)).toBe(true);
    expect(set(null)).toBe(true);
    expect(set(0)).toBe(false);
    expect(set(2.5)).toBe(false);
    expect(set(601)).toBe(false);
  });
});
