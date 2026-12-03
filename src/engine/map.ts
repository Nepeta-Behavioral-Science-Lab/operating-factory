// Map format shared by the game, the future map editor and competition rooms.

import { withExpansion, type ExpansionLayout } from './expansion';

/** The layout of one factory floor: its size, deposits, blocked cells and areas for sale. */
export interface FloorPlan {
  width: number;
  height: number;
  /** Raw-material deposits; an extractor placed on one produces that item. */
  deposits: { x: number; y: number; item: string }[];
  blocked: { x: number; y: number; kind?: BlockKind }[];
  zones?: ZoneDef[];
}

export interface MapDef {
  id: string;
  name: string;
  width: number;
  height: number;
  startCash: number;
  /** Plans of the floors above the ground floor (floor 2 first). The map itself is floor 1. */
  floors?: FloorPlan[];
  /** Raw-material deposits; an extractor placed on one produces that item. */
  deposits: { x: number; y: number; item: string }[];
  /** Cells where nothing can be built. `kind` sets how the cell looks: a wall, a pillar,
   *  or a void that is not part of the factory floor (for L-shaped and other floor plans).
   *  The default is a wall. */
  blocked: { x: number; y: number; kind?: BlockKind }[];
  /** Areas that start locked and can be bought during play (expansion). */
  zones?: ZoneDef[];
  /** How free play divides the floors into a starting area and areas for sale. */
  expansion?: ExpansionLayout;
}

/** A part of the floor a player can buy to expand the factory. */
export interface ZoneDef {
  id: string;
  name: { en: string; zh: string };
  /** Rectangles [x, y, w, h] that make up the area. */
  rects: [number, number, number, number][];
  /** Base price; each area already bought adds a quarter of it. */
  price: number;
  /** Research needed before the area can be bought. */
  research?: string;
}

export type BlockKind = 'wall' | 'pillar' | 'void';

/** All cells of a w x h rectangle, for writing maps. */
export function cells(x0: number, y0: number, w: number, h: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) out.push({ x, y });
  return out;
}

/** Blocked cells of one kind covering a rectangle. */
export function block(kind: BlockKind, x0: number, y0: number, w: number, h: number) {
  return cells(x0, y0, w, h).map((c) => ({ ...c, kind }));
}

function rect(x0: number, y0: number, w: number, h: number, item: string) {
  return cells(x0, y0, w, h).map((c) => ({ ...c, item }));
}

/** Floor 2, electronics: a wide hall with a stair core and a pillar grid. Sand and copper come in
 *  on the west side, polymer pellets on the east side. */
export const ELECTRONICS_FLOOR: FloorPlan = {
  width: 36,
  height: 24,
  deposits: [
    ...rect(1, 2, 3, 3, 'silica_sand'),
    ...rect(1, 9, 3, 3, 'copper_ore'),
    ...rect(1, 16, 3, 3, 'copper_ore'),
    ...rect(32, 2, 3, 3, 'polymer_pellets'),
    ...rect(1, 20, 3, 3, 'polymer_pellets'),
  ],
  blocked: [
    ...block('wall', 16, 0, 4, 3),
    ...block('pillar', 10, 8, 1, 1),
    ...block('pillar', 25, 8, 1, 1),
    ...block('pillar', 10, 16, 1, 1),
    ...block('pillar', 25, 16, 1, 1),
  ],
};

/** Floor 3, e-mobility and robots: the largest hall, for the big assembly machines. Bauxite and
 *  lithium brine come in on the west side, latex on the east side. */
export const MOBILITY_FLOOR: FloorPlan = {
  width: 44,
  height: 30,
  deposits: [
    ...rect(1, 2, 3, 3, 'bauxite'),
    ...rect(1, 8, 3, 3, 'bauxite'),
    ...rect(1, 14, 3, 3, 'latex'),
    ...rect(1, 19, 3, 3, 'lithium_brine'),
    ...rect(1, 25, 3, 3, 'lithium_brine'),
    ...rect(40, 2, 3, 3, 'latex'),
  ],
  blocked: [
    ...block('wall', 20, 0, 4, 3),
    ...block('pillar', 11, 10, 1, 1),
    ...block('pillar', 22, 10, 1, 1),
    ...block('pillar', 33, 10, 1, 1),
    ...block('pillar', 11, 20, 1, 1),
    ...block('pillar', 22, 20, 1, 1),
    ...block('pillar', 33, 20, 1, 1),
  ],
};

/** The floors above floor 1 that every free-play and competition map shares for now. */
export const UPPER_FLOORS: FloorPlan[] = [ELECTRONICS_FLOOR, MOBILITY_FLOOR];

/** An irregular workshop: the office and the loading yard cut two corners out of the floor,
 *  a partition wall splits the metal shop from the wood shop, and four pillars hold up the roof. */
export const STARTER_MAP: MapDef = withExpansion({
  id: 'starter-workshop',
  name: 'Starter workshop',
  width: 30,
  height: 20,
  startCash: 800,
  floors: UPPER_FLOORS,
  expansion: { areas: 4, startShare: 0.5, sizes: 'graduated' },
  deposits: [
    ...rect(1, 2, 3, 3, 'steel_scrap'),
    ...rect(1, 10, 3, 3, 'steel_scrap'),
    ...rect(26, 7, 3, 2, 'timber'),
    ...rect(26, 15, 3, 2, 'pine_resin'),
  ],
  blocked: [
    ...block('void', 25, 0, 5, 5),
    ...block('void', 0, 16, 5, 4),
    ...block('wall', 15, 0, 1, 5),
    ...block('wall', 15, 15, 1, 5),
    ...block('pillar', 9, 7, 1, 1),
    ...block('pillar', 9, 12, 1, 1),
    ...block('pillar', 21, 7, 1, 1),
    ...block('pillar', 21, 12, 1, 1),
  ],
});

export function validateMap(map: MapDef, knownItems: string[]): string[] {
  const errors = validatePlan(map, knownItems);
  for (const [i, f] of (map.floors ?? []).entries()) errors.push(...validatePlan(f, knownItems).map((e) => `Floor ${i + 2}: ${e}`));
  const ids = [map, ...(map.floors ?? [])].flatMap((p) => (p.zones ?? []).map((z) => z.id));
  if (new Set(ids).size !== ids.length) errors.push('Area ids must be unique across floors.');
  return errors;
}

function validatePlan(map: FloorPlan, knownItems: string[]): string[] {
  const errors: string[] = [];
  if (map.width < 4 || map.height < 4 || map.width > 80 || map.height > 60) errors.push('Map size must be between 4x4 and 80x60.');
  const inside = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x < map.width && p.y < map.height;
  for (const d of map.deposits) {
    if (!inside(d)) errors.push(`Deposit at ${d.x},${d.y} is outside the map.`);
    if (!knownItems.includes(d.item)) errors.push(`Unknown deposit item ${d.item}.`);
  }
  for (const b of map.blocked) if (!inside(b)) errors.push(`Blocked cell ${b.x},${b.y} is outside the map.`);
  const isBlocked = new Set(map.blocked.map((b) => `${b.x},${b.y}`));
  for (const d of map.deposits) if (isBlocked.has(`${d.x},${d.y}`)) errors.push(`Deposit at ${d.x},${d.y} is on a blocked cell.`);
  const zoned = new Set<string>();
  for (const z of map.zones ?? []) {
    if (!(z.price > 0)) errors.push(`Area ${z.id} needs a price.`);
    for (const [x, y, w, h] of z.rects) {
      for (const c of cells(x, y, w, h)) {
        if (!inside(c)) errors.push(`Area ${z.id} reaches outside the map.`);
        const k = `${c.x},${c.y}`;
        if (zoned.has(k)) errors.push(`Areas overlap at ${k}.`);
        zoned.add(k);
      }
    }
  }
  return errors;
}

/** A narrow plant along a river: ten rows of floor, a loading jetty, and inputs at both ends. */
export const RIVERSIDE_MAP: MapDef = withExpansion({
  id: 'riverside-plant',
  name: 'Riverside plant',
  width: 44,
  height: 14,
  startCash: 900,
  floors: UPPER_FLOORS,
  expansion: { areas: 5, startShare: 0.4, sizes: 'equal' },
  deposits: [
    ...rect(1, 1, 3, 3, 'steel_scrap'),
    ...rect(1, 6, 3, 3, 'steel_scrap'),
    ...rect(40, 1, 3, 3, 'timber'),
    ...rect(40, 6, 3, 2, 'pine_resin'),
  ],
  blocked: [
    // The river runs along the bottom; only the jetty reaches into it.
    ...block('void', 0, 10, 30, 4),
    ...block('void', 36, 10, 8, 4),
    ...block('void', 30, 13, 6, 1),
    ...block('pillar', 8, 5, 1, 1),
    ...block('pillar', 16, 5, 1, 1),
    ...block('pillar', 24, 5, 1, 1),
    ...block('pillar', 32, 5, 1, 1),
  ],
});

const pillarGrid: { x: number; y: number; kind: BlockKind }[] = [];
for (let x = 4; x < 32; x += 4) for (let y = 4; y < 24; y += 4) pillarGrid.push({ x, y, kind: 'pillar' });

/** An old warehouse with a pillar every four cells: machines must fit between them. */
export const WAREHOUSE_MAP: MapDef = withExpansion({
  id: 'pillar-warehouse',
  name: 'Pillar warehouse',
  width: 32,
  height: 24,
  startCash: 1000,
  floors: UPPER_FLOORS,
  expansion: { areas: 6, startShare: 0.4, sizes: 'graduated' },
  deposits: [
    ...rect(1, 1, 3, 3, 'steel_scrap'),
    ...rect(13, 9, 3, 2, 'steel_scrap'),
    ...rect(29, 1, 2, 2, 'timber'),
    ...rect(25, 21, 3, 2, 'pine_resin'),
  ],
  blocked: pillarGrid,
});

/** A large site of four halls joined by doorways, with an office block in one corner. */
export const CAMPUS_MAP: MapDef = withExpansion({
  id: 'four-hall-site',
  name: 'Four-hall site',
  width: 56,
  height: 36,
  startCash: 1500,
  floors: UPPER_FLOORS,
  expansion: { areas: 8, startShare: 0.3, sizes: 'graduated' },
  deposits: [
    ...rect(2, 2, 4, 3, 'steel_scrap'),
    ...rect(2, 30, 3, 3, 'steel_scrap'),
    ...rect(51, 10, 3, 3, 'timber'),
    ...rect(51, 30, 3, 3, 'pine_resin'),
    ...rect(35, 32, 3, 2, 'steel_scrap'),
  ],
  blocked: [
    ...block('void', 48, 0, 8, 6),
    // The wall between the west and east halls, with two doorways.
    ...block('wall', 28, 0, 1, 8),
    ...block('wall', 28, 11, 1, 14),
    ...block('wall', 28, 28, 1, 8),
    // The walls between the north and south halls, each with a doorway.
    ...block('wall', 0, 18, 12, 1),
    ...block('wall', 15, 18, 13, 1),
    ...block('wall', 29, 18, 12, 1),
    ...block('wall', 44, 18, 12, 1),
    ...block('pillar', 10, 9, 1, 1),
    ...block('pillar', 19, 9, 1, 1),
    ...block('pillar', 10, 27, 1, 1),
    ...block('pillar', 19, 27, 1, 1),
    ...block('pillar', 37, 9, 1, 1),
    ...block('pillar', 37, 27, 1, 1),
    ...block('pillar', 46, 27, 1, 1),
  ],
});

/** A small lot with a partition wall: little room and little cash, so every cell counts. */
export const SMALL_LOT_MAP: MapDef = withExpansion({
  id: 'small-lot',
  name: 'Small lot',
  width: 20,
  height: 14,
  startCash: 600,
  floors: UPPER_FLOORS,
  expansion: { areas: 3, startShare: 0.5, sizes: 'graduated' },
  deposits: [
    ...rect(1, 1, 2, 2, 'steel_scrap'),
    ...rect(1, 4, 2, 2, 'steel_scrap'),
    ...rect(17, 1, 2, 2, 'pine_resin'),
    ...rect(16, 11, 3, 2, 'timber'),
  ],
  blocked: [
    ...block('wall', 10, 0, 1, 9),
    ...block('void', 0, 11, 5, 3),
    ...block('pillar', 6, 6, 1, 1),
    ...block('pillar', 14, 6, 1, 1),
  ],
});

/** Maps offered for free play, easiest first. */
export const FREE_MAPS: { map: MapDef; difficulty: 1 | 2 | 3; name: { en: string; zh: string }; about: { en: string; zh: string } }[] = [
  {
    map: STARTER_MAP, difficulty: 1,
    name: { en: 'Starter workshop', zh: '入門工坊' },
    about: { en: 'A medium floor with a metal shop and a wood shop. Room to learn.', zh: '中型廠房，分為金屬區與木工區，空間充裕，適合入門。' },
  },
  {
    map: RIVERSIDE_MAP, difficulty: 2,
    name: { en: 'Riverside plant', zh: '河畔工廠' },
    about: { en: 'Long and narrow, with metal at one end and wood at the other. Plan straight lines and short moves.', zh: '狹長廠房，金屬原料在一端、木材在另一端。需規劃直線產線並縮短搬運。' },
  },
  {
    map: WAREHOUSE_MAP, difficulty: 2,
    name: { en: 'Pillar warehouse', zh: '柱列倉庫' },
    about: { en: 'A pillar every four cells. Large machines must fit between them.', zh: '每四格一根柱子，大型機台必須安排在柱子之間。' },
  },
  {
    map: SMALL_LOT_MAP, difficulty: 3,
    name: { en: 'Small lot', zh: '狹小廠區' },
    about: { en: 'Little room and little cash. Every cell and every dollar counts.', zh: '空間小、資金少，每一格與每一塊錢都要精打細算。' },
  },
  {
    map: CAMPUS_MAP, difficulty: 3,
    name: { en: 'Four-hall site', zh: '四廠區園區' },
    about: { en: 'A large site of four halls joined by doorways. Materials start far apart.', zh: '由門道相連的四個大型廠房，原料彼此相距甚遠。' },
  },
];
