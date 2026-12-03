// Bill of materials: how each item is made, and what one unit of a product needs in total.
// Used by the Production tree window so students can plan capacity before they build.

import type { GameData, MachineDef, RecipeDef } from './data';

/** The recipe that makes an item, or undefined for raw materials. */
export function recipeFor(data: GameData, item: string): RecipeDef | undefined {
  return Object.values(data.recipes).find((r) => item in r.outputs);
}

/** The machine that runs a recipe. */
export function machineFor(data: GameData, recipe: string): MachineDef | undefined {
  return Object.values(data.machines).find((m) => m.recipes?.includes(recipe));
}

/** Seconds one cycle of a recipe takes at base speed (level 1, before tuning research). */
export function cycleSeconds(data: GameData, recipe: RecipeDef): number {
  return recipe.ticks / data.tickRate;
}

export interface BomLine {
  item: string;
  /** Units of this item that go into one unit of the product. */
  qty: number;
  /** Made items: the machine that makes it and the machine-seconds that quantity takes at base speed. */
  machine?: string;
  recipe?: string;
  machineSec?: number;
}

export interface BomTotals {
  /** Made parts, deepest last, then raw materials. The product itself is not listed. */
  parts: BomLine[];
  raws: BomLine[];
  /** Purchase cost of the raw materials in one unit of the product. */
  rawCost: number;
  /** Machine-seconds per unit for each machine type, at base speed. */
  machineSec: Record<string, number>;
}

/** Explode one unit of a product (or part) into the quantities of every part and raw material
 *  it needs, the raw material cost, and the base machine time each machine type spends on it. */
export function bomTotals(data: GameData, product: string): BomTotals {
  const need = new Map<string, number>();
  const order: string[] = [];
  const add = (item: string, qty: number, depth: number) => {
    if (depth > 0) {
      if (!need.has(item)) order.push(item);
      need.set(item, (need.get(item) ?? 0) + qty);
    }
    const rec = recipeFor(data, item);
    if (!rec || depth > 20) return;
    const cycles = qty / rec.outputs[item];
    for (const [inp, n] of Object.entries(rec.inputs)) add(inp, n * cycles, depth + 1);
  };
  add(product, 1, 0);
  const parts: BomLine[] = [];
  const raws: BomLine[] = [];
  const machineSec: Record<string, number> = {};
  const mainRec = recipeFor(data, product);
  if (mainRec) {
    const m = machineFor(data, mainRec.id)?.id;
    if (m) machineSec[m] = cycleSeconds(data, mainRec) / mainRec.outputs[product];
  }
  let rawCost = 0;
  for (const item of order) {
    const qty = need.get(item)!;
    const rec = recipeFor(data, item);
    if (!rec) {
      raws.push({ item, qty });
      rawCost += qty * (data.items[item]?.buyPrice ?? 0);
      continue;
    }
    const machine = machineFor(data, rec.id)?.id;
    const sec = (qty / rec.outputs[item]) * cycleSeconds(data, rec);
    parts.push({ item, qty, machine, recipe: rec.id, machineSec: sec });
    if (machine) machineSec[machine] = (machineSec[machine] ?? 0) + sec;
  }
  return { parts, raws, rawCost, machineSec };
}
