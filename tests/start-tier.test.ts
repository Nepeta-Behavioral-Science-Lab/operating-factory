import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DATA as data, STARTER_MAP, applyAction, createGame, deserialize, floorOpen,
  maxStartTier, serialize, startAtTier, stepMany,
} from '../src/engine';

describe('start tiers', () => {
  it('keeps tier 1 as a normal game', () => {
    const s = startAtTier(createGame(STARTER_MAP), data, 1);
    expect(s.cash).toBe(STARTER_MAP.startCash);
    expect(s.researched).toEqual([]);
    expect(s.rules.startTier).toBeUndefined();
  });

  it('starts tier 2 with $6,000, tier-1 research done and floor 2 open', () => {
    const s = startAtTier(createGame(STARTER_MAP), data, 2);
    expect(s.cash).toBe(6000);
    expect(s.rules.startTier).toBe(2);
    expect(s.researched).toContain('woodworking');
    expect(s.researched).toContain('electronics');
    expect(s.researched).not.toContain('semiconductors');
    expect(s.milestones).toEqual(['first_customers', 'regional_supplier']);
    // Floor 1's areas for sale are already bought; floor 2's are still for sale.
    expect(s.zones.filter((z) => z.id.startsWith('f1-')).every((z) => z.bought)).toBe(true);
    expect(s.zones.filter((z) => z.id.startsWith('f2-')).some((z) => z.bought)).toBe(false);
    expect(s.locked.slice(0, s.floors[0].height * s.width).some((l) => l)).toBe(false);
    const y = s.floors[1].y0 + 6;
    expect(applyAction(s, data, { type: 'place', machine: 'electronics_bench', x: 6, y, dir: 0 }).ok).toBe(true);
    expect(applyAction(s, data, { type: 'place', machine: 'chip_fab', x: 12, y, dir: 0 })).toEqual({ ok: false, error: 'Not available yet.' });
    expect(applyAction(s, data, { type: 'place', machine: 'conveyor', x: 6, y: s.floors[2].y0 + 6, dir: 0 }).ok).toBe(false);
  });

  it('starts tier 3 with $20,000 and floor 3 open', () => {
    const s = startAtTier(createGame(STARTER_MAP), data, 3);
    expect(s.cash).toBe(20000);
    expect(s.researched).toContain('batteries');
    expect(s.researched).not.toContain('automation');
    expect(s.milestones).toContain('national_brand');
    const y = s.floors[2].y0 + 4;
    expect(applyAction(s, data, { type: 'place', machine: 'final_line', x: 6, y, dir: 0 }).ok).toBe(true);
  });

  it.each([
    [1, 1, false, false],
    [1, 2, true, false],
    [2, 2, true, false],
    [2, 3, true, true],
    [3, 3, true, true],
  ])('preserves the tier %i to %i range through a save and milestone progression', (start, maxTier, floor2, floor3) => {
    const original = startAtTier(createGame(STARTER_MAP, 1, { maxTier }), data, start);
    const s = deserialize(serialize(original));
    expect(s.rules.maxTier).toBe(maxTier);
    expect(s.rules.startTier ?? 1).toBe(start);
    s.stats.revenue = 60000;
    stepMany(s, data, data.tickRate);
    expect(s.milestones.includes('regional_supplier')).toBe(floor2);
    expect(s.milestones.includes('national_brand')).toBe(floor3);
    expect(floorOpen(s, data, 1)).toBe(true);
    expect(floorOpen(s, data, 2)).toBe(floor2);
    expect(floorOpen(s, data, 3)).toBe(floor3);
  });

  it('keeps research, building, elevators and expansion within a Tier 2 cap', () => {
    const s = startAtTier(createGame(STARTER_MAP, 1, { maxTier: 2, openFloors: true }), data, 2);
    s.rp = 10000;
    expect(applyAction(s, data, { type: 'research', node: 'semiconductors' }).ok).toBe(true);
    expect(applyAction(s, data, { type: 'research', node: 'computing' }).ok).toBe(true);
    expect(applyAction(s, data, { type: 'research', node: 'batteries' })).toEqual({
      ok: false, error: 'This research is above the maximum tier.',
    });
    expect(applyAction(s, data, { type: 'research', node: 'automation' }).ok).toBe(false);
    expect(startAtTier(s, data, 3).rules.startTier).toBe(2);
    const y = s.floors[1].y0 + 6;
    expect(applyAction(s, data, { type: 'place', machine: 'electronics_bench', x: 6, y, dir: 0 }).ok).toBe(true);
    expect(applyAction(s, data, { type: 'place', machine: 'lift_up', x: 12, y, dir: 0 }).ok).toBe(false);
    expect(applyAction(s, data, { type: 'place', machine: 'conveyor', x: 6, y: s.floors[2].y0 + 6, dir: 0 }).ok).toBe(false);
    const zone = s.zones.find((z) => z.id.startsWith('f3-'))!;
    expect(applyAction(s, data, { type: 'buyZone', zone: zone.id }).ok).toBe(false);
    expect(zone.bought).toBe(false);
  });

  it('offers as many tiers as a map has floors', () => {
    expect(maxStartTier(STARTER_MAP, data)).toBe(3);
    expect(maxStartTier({ ...STARTER_MAP, floors: undefined }, data)).toBe(1);
  });
});
