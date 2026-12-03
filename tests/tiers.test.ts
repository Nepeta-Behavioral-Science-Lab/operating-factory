import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DATA as data, FREE_MAPS, STARTER_MAP, UPPER_FLOORS, applyAction, createGame, getEntity, stepMany, validateMap,
  type Action, type GameState,
} from '../src/engine';

function run(s: GameState, acts: Action[]) {
  for (const a of acts) {
    const r = applyAction(s, data, a);
    if (!r.ok) throw new Error(`${a.type} ${'machine' in a ? a.machine : ''} failed: ${r.error}`);
  }
}

/** The starter map with every floor open and the given research done. */
function opened(research: string[]): GameState {
  const s = createGame(STARTER_MAP, 1, { openFloors: true, openMap: true });
  s.cash = 1e6;
  s.researched.push(...research);
  return s;
}

const floorY0 = (s: GameState, id: number) => s.floors.find((f) => f.id === id)!.y0;

describe('tier content', () => {
  it('refers only to known items, recipes, research and milestones', () => {
    for (const r of Object.values(data.recipes)) {
      for (const it of [...Object.keys(r.inputs), ...Object.keys(r.outputs)]) expect(data.items[it], `${r.id}: ${it}`).toBeDefined();
      if (r.research) expect(data.research[r.research], r.id).toBeDefined();
    }
    for (const m of Object.values(data.machines)) {
      for (const r of m.recipes ?? []) expect(data.recipes[r], `${m.id}: ${r}`).toBeDefined();
      if (m.research) expect(data.research[m.research], m.id).toBeDefined();
    }
    for (const r of Object.values(data.research)) {
      for (const q of r.requires) expect(data.research[q], `${r.id}: ${q}`).toBeDefined();
      if (r.milestone) expect(data.milestones[r.milestone], r.id).toBeDefined();
    }
    for (const f of data.floors) if (f.milestone) expect(data.milestones[f.milestone], `floor ${f.id}`).toBeDefined();
  });

  it('makes every part and product from something', () => {
    const made = new Set(Object.values(data.recipes).flatMap((r) => Object.keys(r.outputs)));
    for (const it of Object.values(data.items)) if (it.kind !== 'raw') expect(made.has(it.id), it.id).toBe(true);
  });

  it('mines every raw material of a floor on that floor', () => {
    for (const [i, f] of UPPER_FLOORS.entries()) {
      const id = i + 2;
      const raws = new Set(f.deposits.map((d) => d.item));
      const needed = Object.values(data.recipes)
        .filter((r) => Object.values(data.machines).some((m) => m.floor === id && m.recipes?.includes(r.id)))
        .flatMap((r) => Object.keys(r.inputs)).filter((it) => data.items[it].kind === 'raw');
      for (const it of needed) expect(raws.has(it), `floor ${id}: ${it}`).toBe(true);
    }
  });

  it('gives every free map valid upper floors', () => {
    for (const { map } of FREE_MAPS) {
      expect(map.floors?.length, map.id).toBe(2);
      expect(validateMap(map, Object.keys(data.items))).toEqual([]);
    }
  });

  it('opens floor 2 and electronics research with the Regional supplier milestone', () => {
    const s = createGame(STARTER_MAP, 1, { openMap: true });
    s.cash = 1e6;
    s.rp = 1e4;
    run(s, [{ type: 'research', node: 'rods_bolts' }, { type: 'research', node: 'welding' }, { type: 'research', node: 'woodworking' }]);
    expect(applyAction(s, data, { type: 'research', node: 'electronics' })).toEqual({ ok: false, error: 'Reach the milestone first.' });
    const y2 = floorY0(s, 2);
    expect(applyAction(s, data, { type: 'place', machine: 'sales_dock', x: 6, y: y2 + 6, dir: 0 })).toEqual({ ok: false, error: 'This floor is not open yet.' });
    s.stats.revenue = 10000;
    stepMany(s, data, 10);
    expect(s.milestones).toContain('regional_supplier');
    run(s, [{ type: 'research', node: 'electronics' }, { type: 'place', machine: 'wire_drawer', x: 6, y: y2 + 6, dir: 0 }]);
    // Floor 3 stays shut until the National brand milestone.
    expect(applyAction(s, data, { type: 'place', machine: 'conveyor', x: 6, y: floorY0(s, 3) + 6, dir: 0 }).ok).toBe(false);
  });

  it('runs a copper wire line on floor 2', () => {
    const s = opened(['rods_bolts', 'welding', 'woodworking', 'electronics']);
    const y = floorY0(s, 2) + 9;
    // Copper ore deposit at (1..3, 9..11) of floor 2.
    run(s, [
      { type: 'place', machine: 'extractor', x: 1, y, dir: 0 },
      { type: 'place', machine: 'wire_drawer', x: 3, y, dir: 0 },
      { type: 'place', machine: 'sales_dock', x: 7, y, dir: 0 },
    ]);
    stepMany(s, data, 60 * 10);
    expect(s.stats.sold.copper_wire ?? 0).toBeGreaterThan(40);
  });

  it('assembles radios, laptops and e-cars from their parts', () => {
    const s = opened(Object.keys(data.research));
    const y2 = floorY0(s, 2), y3 = floorY0(s, 3);
    run(s, [
      { type: 'place', machine: 'electronics_bench', x: 6, y: y2 + 6, dir: 0 },
      { type: 'place', machine: 'sales_dock', x: 10, y: y2 + 6, dir: 0 },
      { type: 'setRecipe', x: 6, y: y2 + 6, recipe: 'assemble_radio' },
      { type: 'place', machine: 'final_line', x: 26, y: y3 + 4, dir: 0 },
      { type: 'place', machine: 'sales_dock', x: 32, y: y3 + 5, dir: 0 },
      { type: 'setRecipe', x: 26, y: y3 + 4, recipe: 'assemble_car' },
    ]);
    const fill = (e: ReturnType<typeof getEntity>, inputs: Record<string, number>) => {
      for (const [item, n] of Object.entries(inputs)) e!.inBuf[item] = Array.from({ length: n }, () => ({ item, birth: 0 }));
    };
    fill(getEntity(s, 6, y2 + 6), data.recipes.assemble_radio.inputs);
    fill(getEntity(s, 26, y3 + 4), data.recipes.assemble_car.inputs);
    stepMany(s, data, 30 * 10);
    expect(s.stats.sold.radio).toBe(1);
    expect(s.stats.sold.e_car).toBe(1);
    expect(s.stats.revenue).toBe(260 + 4800);
  });

  it('keeps tier machines on their own floor', () => {
    const s = opened(Object.keys(data.research));
    expect(applyAction(s, data, { type: 'place', machine: 'chip_fab', x: 6, y: 6, dir: 0 }).ok).toBe(false);
    expect(applyAction(s, data, { type: 'place', machine: 'smelter', x: 6, y: floorY0(s, 2) + 6, dir: 0 }).ok).toBe(false);
    expect(applyAction(s, data, { type: 'place', machine: 'smelter', x: 6, y: floorY0(s, 3) + 6, dir: 0 }).ok).toBe(true);
  });
});
