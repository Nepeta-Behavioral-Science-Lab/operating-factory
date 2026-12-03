// Factory expansion: splits every floor of a map into a starting area and areas for sale,
// and prices each area from its size and the floor's tier.
//
// Pricing (see tests/area-pricing.test.ts for the derivation from the game data):
//   base price   = cell price of the floor's tier x (buildable cells + FIT_OUT_CELLS)
//   price to pay = base price x (1 + ESCALATION x areas already bought on the same floor)
// The cell price of a tier is what one cell of floor earns in AREA_PAYBACK_MIN minutes when a
// typical production line of that tier fills it (net profit per cell per minute x payback time).
// The fixed fit-out part makes small areas dearer per cell than large ones (economies of scale).

import type { FloorPlan, MapDef, ZoneDef } from './map';

/** How the floors of a map are divided for expansion. */
export interface ExpansionLayout {
  /** Areas for sale on each floor, 1 to MAX_AREAS. */
  areas: number;
  /** Share of each floor's buildable cells that is open at the start, 0.2 to 0.8. */
  startShare: number;
  /** 'equal': areas of about the same size. 'graduated': small areas next to the starting area,
   *  growing to three times that size at the far side. */
  sizes: 'equal' | 'graduated';
}

export const MAX_AREAS = 8;
export const MIN_START_SHARE = 0.2;
export const MAX_START_SHARE = 0.8;

/** Minutes of full use in which an area pays for itself. The tier design simulation gives
 *  machine paybacks of 3 to 6 minutes, so floor space is priced at the same scale. */
export const AREA_PAYBACK_MIN = 4;
/** Game dollars per buildable cell by floor tier (net profit per cell-minute x AREA_PAYBACK_MIN, rounded). */
export const CELL_PRICE: Record<number, number> = { 1: 20, 2: 50, 3: 72 };
/** Fixed part of every area's price, in cells of that floor (walls, power and permits). */
export const FIT_OUT_CELLS = 20;
/** Each area already bought on a floor raises the price of the others on that floor by this share. */
export const ESCALATION = 0.1;

/** Ready-made layouts a competition host can pick. */
export const EXPANSION_PRESETS: Record<'few' | 'standard' | 'many', ExpansionLayout> = {
  few: { areas: 2, startShare: 0.5, sizes: 'equal' },
  standard: { areas: 4, startShare: 0.45, sizes: 'graduated' },
  many: { areas: 8, startShare: 0.35, sizes: 'equal' },
};

export function expansionLayoutError(l: unknown): string | null {
  const o = l as Partial<ExpansionLayout> | null;
  if (!o || typeof o !== 'object') return 'Invalid expansion layout.';
  if (!Number.isInteger(o.areas) || o.areas! < 1 || o.areas! > MAX_AREAS) return `Areas per floor must be 1 to ${MAX_AREAS}.`;
  if (typeof o.startShare !== 'number' || !(o.startShare >= MIN_START_SHARE && o.startShare <= MAX_START_SHARE)) return 'Starting area must be 20% to 80% of the floor.';
  if (o.sizes !== 'equal' && o.sizes !== 'graduated') return 'Area sizes must be equal or graduated.';
  return null;
}

/** Base price of an area with this many buildable cells on a floor of this tier. */
export function areaBasePrice(cells: number, tier: number): number {
  const perCell = CELL_PRICE[tier] ?? CELL_PRICE[Math.max(...Object.keys(CELL_PRICE).map(Number))];
  return Math.round((perCell * (cells + FIT_OUT_CELLS)) / 10) * 10;
}

type Rect = [number, number, number, number];

const LETTERS = 'ABCDEFGHIJKLMNOP';

/** Areas for sale on one floor (floor numbers start at 1). */
export function planZones(plan: FloorPlan, floor: number, layout: ExpansionLayout): ZoneDef[] {
  const blocked = new Set(plan.blocked.map((b) => `${b.x},${b.y}`));
  const open = ([x0, y0, w, h]: Rect) => {
    let n = 0;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (!blocked.has(`${x},${y}`)) n++;
    return n;
  };
  const whole: Rect = [0, 0, plan.width, plan.height];
  // The starting area is a strip on the west side, where every floor has its first raw materials.
  const startCols = cutAt(whole, true, layout.startShare, open);
  const rest: Rect = [startCols, 0, plan.width - startCols, plan.height];
  const n = layout.areas;
  const weights = Array.from({ length: n }, (_, i) => (layout.sizes === 'graduated' && n > 1 ? 1 + (2 * i) / (n - 1) : 1));
  const rects = split(rest, weights, open);
  return rects
    .map((r) => ({ r, cells: open(r) }))
    .filter((z) => z.cells > 0)
    .map((z, i) => ({
      id: `f${floor}-${LETTERS[i].toLowerCase()}`,
      name: { en: `Area ${floor}${LETTERS[i]}`, zh: `${floor}${LETTERS[i]} 擴建區` },
      rects: [z.r],
      price: areaBasePrice(z.cells, floor),
    }));
}

/** A copy of the map whose floors are all divided by the layout (replacing any areas it had).
 *  Without a layout the map's own `expansion` is used; a map with neither is returned as it is. */
export function withExpansion(map: MapDef, layout: ExpansionLayout | undefined = map.expansion): MapDef {
  if (!layout) return map;
  return {
    ...map,
    zones: planZones(map, 1, layout),
    floors: map.floors?.map((f, i) => ({ ...f, zones: planZones(f, i + 2, layout) })),
  };
}

/** Width (vertical cut) or height of the first part when a rectangle is cut so that the first
 *  part holds about `share` of its buildable cells. Both parts keep at least one line. */
function cutAt(r: Rect, vertical: boolean, share: number, open: (r: Rect) => number): number {
  const [x0, y0, w, h] = r;
  const len = vertical ? w : h;
  const total = open(r);
  let best = 1, bestErr = Infinity;
  for (let k = 1; k < len; k++) {
    const part: Rect = vertical ? [x0, y0, k, h] : [x0, y0, w, k];
    const err = Math.abs(open(part) - share * total);
    if (err < bestErr) { bestErr = err; best = k; }
  }
  return best;
}

/** Divide a rectangle into one rectangle per weight, each holding about its weight's share of the
 *  buildable cells. Cuts run across the longer side, so the parts stay close to square. */
function split(r: Rect, weights: number[], open: (r: Rect) => number): Rect[] {
  if (weights.length === 1) return [r];
  const [x0, y0, w, h] = r;
  const vertical = w >= h;
  if ((vertical ? w : h) < 2) return [r];
  const total = weights.reduce((a, b) => a + b, 0);
  // Split the weights into two runs whose sums are as even as possible.
  let k = 1, acc = weights[0], bestK = 1, bestErr = Math.abs(total - 2 * acc);
  for (k = 2; k < weights.length; k++) {
    acc += weights[k - 1];
    const err = Math.abs(total - 2 * acc);
    if (err < bestErr) { bestErr = err; bestK = k; }
  }
  const first = weights.slice(0, bestK), second = weights.slice(bestK);
  const share = first.reduce((a, b) => a + b, 0) / total;
  const c = cutAt(r, vertical, share, open);
  const a: Rect = vertical ? [x0, y0, c, h] : [x0, y0, w, c];
  const b: Rect = vertical ? [x0 + c, y0, w - c, h] : [x0, y0 + c, w, h - c];
  return [...split(a, first, open), ...split(b, second, open)];
}
