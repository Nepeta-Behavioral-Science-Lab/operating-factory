import { describe, expect, it } from 'vitest';
import { DEFAULT_DATA, bomTotals, machineFor, recipeFor } from '../src/engine';

const data = DEFAULT_DATA;

describe('Production tree (bill of materials)', () => {
  it('finds one recipe and one machine for every made item', () => {
    for (const item of Object.values(data.items)) {
      const makers = Object.values(data.recipes).filter((r) => item.id in r.outputs);
      if (item.kind === 'raw') expect(makers.length, item.id).toBe(0);
      else {
        expect(makers.length, item.id).toBe(1);
        expect(machineFor(data, recipeFor(data, item.id)!.id), item.id).toBeDefined();
      }
    }
  });

  it('explodes a storage shelf into parts, raw materials and machine time', () => {
    const b = bomTotals(data, 'storage_shelf');
    const qty = Object.fromEntries([...b.parts, ...b.raws].map((l) => [l.item, l.qty]));
    // Shelf = frame + 2 sheets; frame = 2 sheets + 4 bolts; 4 bolts = 1 rod; sheet and rod = 1 billet each; billet = 2 scrap.
    expect(qty.frame).toBe(1);
    expect(qty.steel_sheet).toBe(4);
    expect(qty.bolt).toBe(4);
    expect(qty.steel_rod).toBe(1);
    expect(qty.steel_billet).toBe(5);
    expect(qty.steel_scrap).toBe(10);
    expect(b.rawCost).toBe(10);
    // Base machine-seconds per shelf: bench 4 s, welder 5 s, roller 4 x 3 s, header 2 s, drawer 2 s, melter 5 x 2 s.
    expect(b.machineSec).toEqual({ assembly_bench: 4, welder: 5, roller: 12, bolt_header: 2, rod_drawer: 2, melter: 10 });
  });

  it('covers every product down to raw materials', () => {
    for (const item of Object.values(data.items).filter((i) => i.kind === 'product')) {
      const b = bomTotals(data, item.id);
      expect(b.raws.length, item.id).toBeGreaterThan(0);
      expect(b.rawCost, item.id).toBeLessThan(item.price);
    }
  });
});
