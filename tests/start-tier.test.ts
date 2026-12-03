import { describe, expect, it } from 'vitest';
import { DEFAULT_DATA as data, STARTER_MAP, applyAction, createGame, maxStartTier, startAtTier } from '../src/engine';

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

  it('offers as many tiers as a map has floors', () => {
    expect(maxStartTier(STARTER_MAP, data)).toBe(3);
    expect(maxStartTier({ ...STARTER_MAP, floors: undefined }, data)).toBe(1);
  });
});
