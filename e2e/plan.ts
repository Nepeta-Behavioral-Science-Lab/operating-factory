// Scripted full playthrough of free play on the Starter workshop map, from a fresh tier 1 start
// to the last research item. The same plan is played twice:
//   - tests/playthrough.test.ts applies it to the engine directly (fast, checks the economy and
//     the layout: every machine type built, every product sold, every research done);
//   - e2e/full-playthrough.spec.ts plays it in a real browser through the game's own controls.
// Coordinates are local to a floor (x, y from the floor's top-left cell). A machine is given by
// its top-left cell and facing; square machines always face right (dir 0).
// A purchasing dock starts buying as soon as it is given a part and delivers to every open side,
// so its output ports are always chosen before the part.

import type { Dir } from '../src/engine';

export type Cell = [number, number];

export type Step =
  | { do: 'place'; m: string; floor: number; at: Cell; dir?: Dir; note?: string }
  /** A conveyor drag through these cells, each next to the last. */
  | { do: 'belt'; floor: number; path: Cell[]; note?: string }
  /** Output ports of a machine as the engine's bit mask (see portSlots). */
  | { do: 'ports'; floor: number; at: Cell; ports: number }
  | { do: 'recipe'; floor: number; at: Cell; recipe: string }
  | { do: 'purchase'; floor: number; at: Cell; item: string }
  | { do: 'route'; floor: number; at: Cell; mode: 'even' | 'priority' | 'filter'; filter?: string }
  | { do: 'upgrade'; floor: number; at: Cell; times: number }
  /** Release limit of an extractor or purchasing dock in units a minute; null is full capacity. */
  | { do: 'rate'; floor: number; at: Cell; perMin: number | null }
  | { do: 'sell'; floor: number; at: Cell }
  /** Turn a placed conveyor, splitter, merger or elevator to face this way. */
  | { do: 'turn'; floor: number; at: Cell; dir: Dir }
  | { do: 'research'; node: string }
  | { do: 'zone'; id: string }
  | { do: 'wait'; until: Until; maxMin: number; note?: string };

export interface Until {
  revenue?: number;
  rp?: number;
  /** Cash in hand over and above the reserve the runner keeps (see reserve in engine-runner.ts). */
  cash?: number;
  milestone?: string;
  /** Units sold of an item. */
  sold?: [string, number];
}

/** Bits of output port slots (see portSlots in the engine): side s (0 front, 1 right, 2 back, 3 left), slot i. */
export const port = (side: number, i: number) => 1 << (side * 4 + i);

const R: Dir = 0, D: Dir = 1, L: Dir = 2, U: Dir = 3;
void R; void L; void U; void D;

export const PLAN: Step[] = [
  // ---------- Tier 1, floor 1: metal shop ----------
  // Two sheet lines from the two scrap deposits.
  { do: 'place', m: 'extractor', floor: 1, at: [1, 10], note: 'scrap extractor B' },
  { do: 'place', m: 'melter', floor: 1, at: [3, 10] },
  { do: 'place', m: 'roller', floor: 1, at: [5, 10] },
  { do: 'place', m: 'sales_dock', floor: 1, at: [7, 10] },
  { do: 'place', m: 'extractor', floor: 1, at: [1, 2], note: 'scrap extractor A' },
  { do: 'place', m: 'melter', floor: 1, at: [3, 2] },
  { do: 'place', m: 'splitter', floor: 1, at: [5, 2], dir: 0 },
  // The roller in front comes first; the sides (lab, rod drawer) get what it cannot take.
  { do: 'route', floor: 1, at: [5, 2], mode: 'priority' },
  { do: 'place', m: 'roller', floor: 1, at: [6, 2] },
  { do: 'place', m: 'sales_dock', floor: 1, at: [8, 2], note: 'temporary dock, replaced by the welder' },
  { do: 'wait', until: { milestone: 'first_customers' }, maxMin: 10, note: 'First customers ($300)' },
  // The lab takes the billets the roller cannot use (the splitter's upper side).
  { do: 'place', m: 'research_lab', floor: 1, at: [4, 0] },
  { do: 'research', node: 'rods_bolts' },
  { do: 'research', node: 'welding' },
  { do: 'research', node: 'quality_control' },
  // Storage shelves. Bolts: rod drawer under the splitter, bolt header, belt into the welder.
  { do: 'place', m: 'rod_drawer', floor: 1, at: [5, 3], dir: 1 },
  { do: 'place', m: 'bolt_header', floor: 1, at: [5, 6] },
  { do: 'belt', floor: 1, path: [[6, 6], [7, 6], [8, 6], [8, 5]] },
  // Sheets for the bench: line B's dock gives way to a splitter that also feeds a belt up to the bench.
  { do: 'wait', until: { cash: 350 }, maxMin: 20, note: 'cash for the line B splitter' },
  { do: 'sell', floor: 1, at: [7, 10] },
  { do: 'place', m: 'splitter', floor: 1, at: [7, 10], dir: 0 },
  { do: 'place', m: 'sales_dock', floor: 1, at: [8, 10] },
  { do: 'belt', floor: 1, path: [[7, 9], [7, 8], [8, 8], [9, 8], [10, 8], [10, 7], [10, 6], [10, 5]] },
  // The temporary dock gives way to the welder; shelves pass an inspection station before the dock.
  { do: 'wait', until: { cash: 950 }, maxMin: 30, note: 'cash for the shelf line' },
  { do: 'sell', floor: 1, at: [8, 2] },
  { do: 'place', m: 'welder', floor: 1, at: [8, 2], dir: 0 },
  { do: 'place', m: 'assembly_bench', floor: 1, at: [10, 2] },
  { do: 'place', m: 'inspector', floor: 1, at: [13, 3] },
  { do: 'ports', floor: 1, at: [13, 3], ports: port(1, 0) },
  { do: 'place', m: 'sales_dock', floor: 1, at: [13, 4] },
  { do: 'wait', until: { sold: ['storage_shelf', 1] }, maxMin: 10, note: 'first storage shelf sold' },
  { do: 'research', node: 'fast_belts' },
  { do: 'research', node: 'tuning_1' },
  { do: 'research', node: 'woodworking' },
  { do: 'wait', until: { milestone: 'regional_supplier' }, maxMin: 60, note: 'Regional supplier ($10,000): floor 2 opens' },

  // ---------- Floor 2 opens. Tier 1 wood shop, floor 1 east (areas C and D) ----------
  { do: 'zone', id: 'f1-c' },
  { do: 'zone', id: 'f1-d' },
  // Only once both areas are paid for, half the shelves go up a freight elevator to a second lab
  // on floor 2 (sooner, the shop earns too little to pay for the areas).
  { do: 'place', m: 'research_lab', floor: 2, at: [14, 1] },
  { do: 'place', m: 'lift_up', floor: 1, at: [14, 3], dir: U },
  { do: 'ports', floor: 1, at: [13, 3], ports: port(1, 0) | port(0, 0) },
  { do: 'place', m: 'extractor', floor: 1, at: [26, 7], note: 'timber' },
  { do: 'ports', floor: 1, at: [26, 7], ports: port(1, 1) },
  { do: 'place', m: 'sawmill', floor: 1, at: [26, 9], dir: D },
  { do: 'place', m: 'extractor', floor: 1, at: [26, 15], note: 'pine resin' },
  { do: 'ports', floor: 1, at: [26, 15], ports: port(2, 1) },
  { do: 'place', m: 'glue_cooker', floor: 1, at: [19, 15], dir: D },
  // Glue goes to the board press (side) and the bench (front).
  { do: 'ports', floor: 1, at: [19, 15], ports: port(0, 1) | port(1, 0) },
  { do: 'belt', floor: 1, path: [[25, 15], [24, 15], [23, 15], [22, 15], [21, 15], [21, 16], [20, 16]], note: 'resin' },
  { do: 'turn', floor: 1, at: [20, 16], dir: U },
  { do: 'place', m: 'board_press', floor: 1, at: [17, 14] },
  { do: 'ports', floor: 1, at: [17, 14], ports: port(1, 1) },
  { do: 'place', m: 'assembly_bench', floor: 1, at: [17, 16] },
  { do: 'recipe', floor: 1, at: [17, 16], recipe: 'assemble_chair' },
  { do: 'belt', floor: 1, path: [[26, 12], [26, 13], [25, 13], [24, 13], [23, 13], [22, 13], [21, 13], [20, 13], [19, 13], [18, 13]], note: 'planks to the board press' },
  { do: 'turn', floor: 1, at: [18, 13], dir: D },
  { do: 'belt', floor: 1, path: [[27, 12], [27, 13], [28, 13], [28, 14], [28, 15], [28, 16], [28, 17], [28, 18], [28, 19], [27, 19], [26, 19], [25, 19], [24, 19], [23, 19], [22, 19], [21, 19], [20, 19], [19, 19]], note: 'planks to the bench' },
  { do: 'turn', floor: 1, at: [19, 19], dir: U },
  { do: 'place', m: 'merger', floor: 1, at: [20, 17], dir: R },
  { do: 'place', m: 'sales_dock', floor: 1, at: [21, 17] },
  // Bolts and frames for chairs and desks are bought on floor 2 and sent down.
  { do: 'place', m: 'lift_down', floor: 2, at: [16, 16], dir: R },
  { do: 'place', m: 'purchasing_dock', floor: 2, at: [14, 16] },
  { do: 'purchase', floor: 2, at: [14, 16], item: 'bolt' },
  { do: 'wait', until: { sold: ['chair', 1] }, maxMin: 20, note: 'first chair sold' },
  { do: 'place', m: 'lift_down', floor: 2, at: [16, 18], dir: R },
  { do: 'place', m: 'purchasing_dock', floor: 2, at: [14, 18] },
  // Frames cost $60 each: buy only as many as the market takes desks.
  { do: 'rate', floor: 2, at: [14, 18], perMin: 4 },
  { do: 'purchase', floor: 2, at: [14, 18], item: 'frame' },
  { do: 'recipe', floor: 1, at: [17, 16], recipe: 'assemble_desk' },
  { do: 'wait', until: { sold: ['desk', 2] }, maxMin: 20, note: 'two desks sold' },
  // Desks sell four a minute at full price; chairs six. Back to chairs, the better seller.
  { do: 'recipe', floor: 1, at: [17, 16], recipe: 'assemble_chair' },
  { do: 'wait', until: { rp: 4000 }, maxMin: 40, note: '4,000 RP banked' },
  // Enough research points for tier 2: all shelves go to customers again.
  { do: 'ports', floor: 1, at: [13, 3], ports: port(1, 0) },

  // ---------- Tier 2, floor 2: desk fans ----------
  // Users first, sources last, so that nothing piles up on the belts while the line is built.
  { do: 'research', node: 'electronics' },
  { do: 'place', m: 'electronics_bench', floor: 2, at: [11, 10], dir: R },
  { do: 'place', m: 'sales_dock', floor: 2, at: [15, 11] },
  { do: 'place', m: 'motor_winder', floor: 2, at: [12, 13] },
  { do: 'ports', floor: 2, at: [12, 13], ports: port(3, 0) },
  { do: 'place', m: 'purchasing_dock', floor: 2, at: [12, 15] },
  { do: 'ports', floor: 2, at: [12, 15], ports: port(3, 0) },
  { do: 'purchase', floor: 2, at: [12, 15], item: 'steel_rod' },
  { do: 'place', m: 'purchasing_dock', floor: 2, at: [14, 14] },
  { do: 'ports', floor: 2, at: [14, 14], ports: port(2, 1) },
  { do: 'purchase', floor: 2, at: [14, 14], item: 'bolt' },
  { do: 'place', m: 'purchasing_dock', floor: 2, at: [15, 9] },
  { do: 'ports', floor: 2, at: [15, 9], ports: port(2, 0) },
  { do: 'purchase', floor: 2, at: [15, 9], item: 'bolt' },
  { do: 'place', m: 'splitter', floor: 2, at: [14, 13], dir: L },
  { do: 'belt', floor: 2, path: [
    [7, 16], [7, 17], [7, 18], [6, 18], [5, 18], [4, 18], [3, 18], [2, 18], [1, 18], [0, 18], [0, 19], [0, 20], [0, 21], [0, 22], [0, 23],
    [1, 23], [2, 23], [3, 23], [4, 23], [5, 23], [6, 23], [7, 23], [8, 23], [9, 23], [10, 23], [11, 23], [12, 23], [13, 23], [14, 23], [15, 23], [16, 23], [17, 23],
    [17, 22], [17, 21], [17, 20], [17, 19], [17, 18], [17, 17], [17, 16], [17, 15], [17, 14], [17, 13], [16, 13], [15, 13]], note: 'wire round the south side' },
  { do: 'place', m: 'wire_drawer', floor: 2, at: [3, 16], dir: R },
  { do: 'place', m: 'extractor', floor: 2, at: [1, 16], note: 'copper B' },
  { do: 'place', m: 'splitter', floor: 2, at: [11, 14], dir: U },
  { do: 'place', m: 'conveyor', floor: 2, at: [11, 13], dir: U },
  { do: 'place', m: 'conveyor', floor: 2, at: [10, 14], dir: U },
  { do: 'belt', floor: 2, path: [[5, 21], [6, 21], [7, 21], [8, 21], [9, 21], [10, 21], [11, 21], [11, 20], [11, 19], [11, 18], [11, 17], [11, 16], [11, 15]], note: 'casing' },
  { do: 'place', m: 'injection_molder', floor: 2, at: [3, 20], dir: R },
  { do: 'place', m: 'extractor', floor: 2, at: [1, 20], note: 'polymer pellets' },
  { do: 'wait', until: { sold: ['desk_fan', 1] }, maxMin: 20, note: 'first desk fan sold' },

  // ---------- Tier 2: chips, circuit boards and radios ----------
  { do: 'research', node: 'semiconductors' },
  { do: 'place', m: 'extractor', floor: 2, at: [1, 9], note: 'copper A' },
  { do: 'place', m: 'wire_drawer', floor: 2, at: [3, 9], dir: R },
  { do: 'place', m: 'splitter', floor: 2, at: [7, 9], dir: U },
  { do: 'belt', floor: 2, path: [[7, 8], [7, 7], [7, 6], [7, 5], [7, 4]], note: 'wire to the chip fab' },
  { do: 'belt', floor: 2, path: [[8, 9], [8, 10]], note: 'wire to the board printer' },
  { do: 'turn', floor: 2, at: [8, 10], dir: R },
  { do: 'place', m: 'extractor', floor: 2, at: [1, 2], note: 'silica sand' },
  { do: 'place', m: 'crystal_furnace', floor: 2, at: [3, 2] },
  { do: 'place', m: 'chip_fab', floor: 2, at: [6, 2], dir: R },
  { do: 'belt', floor: 2, path: [[10, 2], [10, 3], [10, 4], [10, 5], [10, 6], [10, 7], [9, 7], [9, 8], [9, 9]], note: 'chips' },
  { do: 'turn', floor: 2, at: [9, 9], dir: R },
  { do: 'place', m: 'splitter', floor: 2, at: [10, 9], dir: D },
  { do: 'place', m: 'conveyor', floor: 2, at: [11, 9], dir: D },
  { do: 'place', m: 'board_printer', floor: 2, at: [9, 10], dir: R },
  { do: 'recipe', floor: 2, at: [11, 10], recipe: 'assemble_radio' },
  { do: 'wait', until: { sold: ['radio', 1] }, maxMin: 20, note: 'first radio sold' },
  { do: 'research', node: 'computing' },
  { do: 'place', m: 'purchasing_dock', floor: 2, at: [12, 8] },
  { do: 'ports', floor: 2, at: [12, 8], ports: port(1, 1) },
  { do: 'purchase', floor: 2, at: [12, 8], item: 'steel_sheet' },
  { do: 'recipe', floor: 2, at: [11, 10], recipe: 'assemble_laptop' },
  { do: 'wait', until: { sold: ['laptop', 1] }, maxMin: 20, note: 'first laptop sold' },
  { do: 'wait', until: { milestone: 'national_brand' }, maxMin: 90, note: 'National brand ($60,000): floor 3 opens' },

  // ---------- Tier 3, floor 3: e-scooters ----------
  { do: 'research', node: 'batteries' },
  { do: 'place', m: 'extractor', floor: 3, at: [1, 8], note: 'bauxite B' },
  { do: 'place', m: 'smelter', floor: 3, at: [3, 8] },
  { do: 'ports', floor: 3, at: [3, 8], ports: port(0, 1) | port(1, 0) },
  { do: 'belt', floor: 3, path: [[5, 11], [5, 12], [5, 13], [5, 14], [5, 15], [6, 15], [7, 15], [8, 15], [9, 15], [10, 15], [11, 15]], note: 'aluminium to the final line' },
  { do: 'place', m: 'final_line', floor: 3, at: [12, 13], dir: R },
  { do: 'place', m: 'splitter', floor: 3, at: [18, 14], dir: R },
  { do: 'place', m: 'sales_dock', floor: 3, at: [19, 14] },
  { do: 'place', m: 'conveyor', floor: 3, at: [18, 15], dir: D },
  { do: 'place', m: 'research_lab', floor: 3, at: [18, 16] },
  { do: 'place', m: 'purchasing_dock', floor: 3, at: [16, 11] },
  { do: 'ports', floor: 3, at: [16, 11], ports: port(1, 1) },
  { do: 'purchase', floor: 3, at: [16, 11], item: 'electric_motor' },
  { do: 'place', m: 'purchasing_dock', floor: 3, at: [16, 16] },
  { do: 'ports', floor: 3, at: [16, 16], ports: port(3, 0) },
  { do: 'purchase', floor: 3, at: [16, 16], item: 'frame' },
  { do: 'place', m: 'purchasing_dock', floor: 3, at: [18, 12] },
  { do: 'ports', floor: 3, at: [18, 12], ports: port(2, 0) },
  { do: 'purchase', floor: 3, at: [18, 12], item: 'circuit_board' },
  // Tires from latex, round the south side.
  { do: 'place', m: 'extractor', floor: 3, at: [1, 14], note: 'latex' },
  { do: 'ports', floor: 3, at: [1, 14], ports: port(2, 1) },
  { do: 'belt', floor: 3, path: [
    [0, 14], [0, 15], [0, 16], [0, 17], [0, 18], [0, 19], [0, 20], [0, 21], [0, 22], [0, 23],
    [1, 23], [2, 23], [3, 23], [4, 23], [5, 23], [6, 23], [7, 23], [8, 23], [9, 23], [10, 23], [11, 23], [12, 23], [13, 23], [14, 23], [15, 23], [16, 23],
    [16, 22], [16, 21], [16, 20]], note: 'latex' },
  { do: 'place', m: 'tire_press', floor: 3, at: [15, 18] },
  { do: 'ports', floor: 3, at: [15, 18], ports: port(3, 0) },
  { do: 'belt', floor: 3, path: [[15, 17], [15, 16]], note: 'tires' },
  // Battery packs: cells from lithium brine and bought wire.
  { do: 'place', m: 'extractor', floor: 3, at: [1, 19], note: 'lithium brine' },
  { do: 'place', m: 'cell_line', floor: 3, at: [3, 19], dir: R },
  { do: 'place', m: 'purchasing_dock', floor: 3, at: [4, 21] },
  { do: 'ports', floor: 3, at: [4, 21], ports: port(3, 0) },
  { do: 'purchase', floor: 3, at: [4, 21], item: 'copper_wire' },
  { do: 'belt', floor: 3, path: [[8, 19], [8, 20], [8, 21], [9, 21], [10, 21], [11, 21], [12, 21], [13, 21], [14, 21], [14, 20], [14, 19], [14, 18]], note: 'battery cells' },
  { do: 'place', m: 'pack_assembler', floor: 3, at: [12, 16], dir: R },
  { do: 'ports', floor: 3, at: [12, 16], ports: port(3, 1) },
  { do: 'place', m: 'purchasing_dock', floor: 3, at: [12, 18] },
  { do: 'ports', floor: 3, at: [12, 18], ports: port(3, 0) },
  { do: 'purchase', floor: 3, at: [12, 18], item: 'circuit_board' },
  { do: 'place', m: 'purchasing_dock', floor: 3, at: [10, 16] },
  { do: 'purchase', floor: 3, at: [10, 16], item: 'plastic_casing' },
  { do: 'wait', until: { sold: ['e_scooter', 1] }, maxMin: 30, note: 'first e-scooter sold' },

  // ---------- Tier 3: servos and robot arms ----------
  { do: 'research', node: 'automation' },
  { do: 'place', m: 'servo_bench', floor: 3, at: [6, 8], dir: R },
  { do: 'place', m: 'purchasing_dock', floor: 3, at: [6, 6] },
  { do: 'ports', floor: 3, at: [6, 6], ports: port(1, 1) },
  { do: 'purchase', floor: 3, at: [6, 6], item: 'chip' },
  { do: 'place', m: 'purchasing_dock', floor: 3, at: [6, 11] },
  { do: 'ports', floor: 3, at: [6, 11], ports: port(3, 0) },
  { do: 'purchase', floor: 3, at: [6, 11], item: 'electric_motor' },
  { do: 'belt', floor: 3, path: [[8, 9], [9, 9], [10, 9], [10, 10], [10, 11], [10, 12], [10, 13], [11, 13]], note: 'servos' },
  { do: 'recipe', floor: 3, at: [12, 13], recipe: 'assemble_arm' },
  { do: 'wait', until: { sold: ['robot_arm', 1] }, maxMin: 30, note: 'first robot arm sold' },

  // ---------- Tier 3: chassis and e-cars ----------
  { do: 'research', node: 'e_vehicles' },
  { do: 'place', m: 'extractor', floor: 3, at: [1, 2], note: 'bauxite A' },
  { do: 'place', m: 'smelter', floor: 3, at: [3, 2] },
  { do: 'belt', floor: 3, path: [[6, 3], [7, 3], [8, 3], [9, 3], [10, 3], [11, 3], [12, 3], [12, 4], [12, 5], [12, 6], [12, 7], [12, 8]], note: 'aluminium to the chassis jig' },
  { do: 'place', m: 'chassis_jig', floor: 3, at: [12, 9] },
  { do: 'ports', floor: 3, at: [12, 9], ports: port(1, 2) },
  { do: 'place', m: 'purchasing_dock', floor: 3, at: [13, 7] },
  { do: 'ports', floor: 3, at: [13, 7], ports: port(1, 1) },
  { do: 'purchase', floor: 3, at: [13, 7], item: 'frame' },
  { do: 'recipe', floor: 3, at: [12, 13], recipe: 'assemble_car' },
  { do: 'wait', until: { sold: ['e_car', 1] }, maxMin: 30, note: 'first e-car sold' },
];

/** Every machine, product and research item the plan must cover. */
export const MUST_BUILD_ALL = true;
