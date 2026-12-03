// Where the floor-area prices come from. For every product of a tier this sizes a production line
// that meets the product's market demand (the method of the tier design simulation), then takes
// the line's net profit per cell of floor per minute. The tier's cell price is the average of
// those, times AREA_PAYBACK_MIN minutes.
import { describe, expect, it } from 'vitest';
import {
  AREA_PAYBACK_MIN, CELL_PRICE, DEFAULT_DATA as data, ESCALATION, FIT_OUT_CELLS, FREE_MAPS, EXPANSION_PRESETS, STARTER_MAP,
  applyAction, areaBasePrice, createGame, startAtTier, validateMap, withExpansion, zonePrice,
} from '../src/engine';

/** Share of the theoretical rate a line reaches in the engine (calibrated on the shelf line). */
const EFF = 0.85;
/** Conveyor cells per machine in a typical layout. */
const BELT_CELLS = 6;

function lineEconomics(product: string) {
  const rate = data.items[product].demandPerMin;
  const producer: Record<string, { recipe: string; machine: string }> = {};
  for (const m of Object.values(data.machines)) for (const r of m.recipes ?? []) for (const o of Object.keys(data.recipes[r].outputs)) producer[o] ??= { recipe: r, machine: m.id };
  const crafts: Record<string, number> = {};
  const raw: Record<string, number> = {};
  const add = (item: string, n: number) => {
    const it = data.items[item];
    if (it.kind === 'raw') { raw[item] = (raw[item] ?? 0) + n; return; }
    const p = producer[item];
    const r = data.recipes[p.recipe];
    const c = n / r.outputs[item];
    crafts[p.recipe] = (crafts[p.recipe] ?? 0) + c;
    for (const [i, k] of Object.entries(r.inputs)) add(i, k * c);
  };
  add(product, rate);
  let run = 0, machines = 0, area = 4; // a sales dock
  for (const [rid, c] of Object.entries(crafts)) {
    const def = data.machines[producer[Object.keys(data.recipes[rid].outputs)[0]].machine];
    const perMin = (60 * data.tickRate) / data.recipes[rid].ticks;
    const n = Math.ceil(c / perMin / EFF - 1e-9);
    run += n * def.runCostPerMin; machines += n; area += n * (def.w ?? def.size ?? 1) * (def.h ?? def.size ?? 1);
  }
  let rawCost = 0;
  for (const [item, n] of Object.entries(raw)) {
    const ex = Math.ceil(n / 120);
    run += ex; machines += ex; area += ex * 4; rawCost += n * data.items[item].buyPrice!;
  }
  area += machines * BELT_CELLS;
  const net = rate * data.items[product].price - run - rawCost;
  return { product, net, area, perCell: net / area };
}

function derivedCellPrice(tier: number) {
  const lines = Object.values(data.items).filter((i) => i.kind === 'product' && (i.tier ?? 1) === tier).map((i) => lineEconomics(i.id));
  const avg = lines.reduce((a, l) => a + l.perCell, 0) / lines.length;
  return { lines, avg, price: avg * AREA_PAYBACK_MIN };
}

describe('floor area prices', () => {
  it.each([1, 2, 3])('tier %i cell price matches the production economics', (tier) => {
    const d = derivedCellPrice(tier);
    // Printed for the record: net $/min, cells, $/cell/min per line.
    console.log(`tier ${tier}: ${d.lines.map((l) => `${l.product} ${l.net.toFixed(0)}/${l.area}=${l.perCell.toFixed(2)}`).join(', ')}; avg ${d.avg.toFixed(2)} x ${AREA_PAYBACK_MIN} min = ${d.price.toFixed(1)} -> ${CELL_PRICE[tier]}`);
    expect(Math.abs(CELL_PRICE[tier] - d.price) / d.price).toBeLessThan(0.1);
  });

  it('prices an area from its cells and its floor', () => {
    expect(areaBasePrice(100, 1)).toBe(Math.round((CELL_PRICE[1] * (100 + FIT_OUT_CELLS)) / 10) * 10);
    // Smaller areas cost more per cell.
    expect(areaBasePrice(30, 1) / 30).toBeGreaterThan(areaBasePrice(120, 1) / 120);
    expect(areaBasePrice(100, 3)).toBeGreaterThan(areaBasePrice(100, 2));
  });

  it('raises prices only for areas bought on the same floor', () => {
    const s = createGame(STARTER_MAP, 1);
    s.cash = 1e6;
    const f1 = s.zones.filter((z) => z.id.startsWith('f1-'));
    const f2 = s.zones.find((z) => z.id.startsWith('f2-'))!;
    const before2 = zonePrice(s, f2);
    expect(zonePrice(s, f1[1])).toBe(f1[1].price);
    expect(applyAction(s, data, { type: 'buyZone', zone: f1[0].id }).ok).toBe(true);
    expect(zonePrice(s, f1[1])).toBe(Math.round((f1[1].price * (1 + ESCALATION)) / 10) * 10);
    expect(zonePrice(s, f2)).toBe(before2);
  });
});

describe('expansion layouts', () => {
  it.each(FREE_MAPS.map((f) => [f.map.id, f.map] as const))('%s: valid areas on every floor, raw materials to start with', (_id, map) => {
    expect(validateMap(map, Object.keys(data.items))).toEqual([]);
    const s = createGame(map, 1);
    for (const f of s.floors) {
      const zones = s.zones.filter((z) => z.id.startsWith(`f${f.id}-`));
      expect(zones.length).toBe(map.expansion!.areas);
      // Each floor's starting area holds a deposit, so play can begin there.
      let startDeposit = false;
      for (let y = f.y0; y < f.y0 + f.height; y++) for (let x = 0; x < f.width; x++) {
        const i = y * s.width + x;
        if (s.deposits[i] && !s.locked[i]) startDeposit = true;
      }
      expect(startDeposit).toBe(true);
    }
    // Different sizes give different prices.
    expect(new Set(s.zones.map((z) => z.price)).size).toBeGreaterThan(s.floors.length);
  });

  it.each(Object.entries(EXPANSION_PRESETS))('host preset %s divides every floor', (_name, layout) => {
    const map = withExpansion(STARTER_MAP, layout);
    expect(validateMap(map, Object.keys(data.items))).toEqual([]);
    expect(map.zones!.length + map.floors!.reduce((a, p) => a + (p.zones?.length ?? 0), 0)).toBe(3 * layout.areas);
  });

  it('opens the starting area share the layout asks for', () => {
    for (const share of [0.25, 0.5, 0.75]) {
      const s = createGame(withExpansion(STARTER_MAP, { areas: 3, startShare: share, sizes: 'equal' }), 1);
      const f = s.floors[0];
      let open = 0, all = 0;
      for (let y = f.y0; y < f.y0 + f.height; y++) for (let x = 0; x < f.width; x++) {
        const i = y * s.width + x;
        if (s.blocked[i]) continue;
        all++;
        if (!s.locked[i]) open++;
      }
      expect(Math.abs(open / all - share)).toBeLessThan(0.06);
    }
  });

  it('a higher start tier owns the lower floors but not its own', () => {
    const s = startAtTier(createGame(STARTER_MAP, 1), data, 2);
    expect(s.zones.filter((z) => z.id.startsWith('f1-')).every((z) => z.bought)).toBe(true);
    expect(s.zones.filter((z) => !z.id.startsWith('f1-')).some((z) => z.bought)).toBe(false);
  });
});
