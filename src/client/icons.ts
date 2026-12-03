// Approved illustrations are shipped as small external raster variants.
// Canvas callers select a cached variant suited to the actual drawing size.
type IconGroup = 'machines' | 'items';

const MACHINES = new Set([
  "extractor",
  "sales_dock",
  "melter",
  "roller",
  "rod_drawer",
  "bolt_header",
  "welder",
  "assembly_bench",
  "sawmill",
  "glue_cooker",
  "board_press",
  "splitter",
  "merger",
  "inspector",
  "lift_up",
  "lift_down",
  "research_lab",
  "purchasing_dock",
  "wire_drawer",
  "injection_molder",
  "motor_winder",
  "crystal_furnace",
  "chip_fab",
  "board_printer",
  "electronics_bench",
  "smelter",
  "cell_line",
  "tire_press",
  "pack_assembler",
  "servo_bench",
  "chassis_jig",
  "final_line",
]);
const ITEMS = new Set([
  "steel_scrap",
  "steel_billet",
  "steel_sheet",
  "steel_rod",
  "bolt",
  "frame",
  "storage_shelf",
  "timber",
  "pine_resin",
  "plank",
  "glue",
  "board",
  "chair",
  "desk",
  "silica_sand",
  "copper_ore",
  "polymer_pellets",
  "copper_wire",
  "silicon_wafer",
  "plastic_casing",
  "chip",
  "circuit_board",
  "electric_motor",
  "desk_fan",
  "radio",
  "laptop",
  "bauxite",
  "lithium_brine",
  "latex",
  "aluminium_ingot",
  "battery_cell",
  "tire",
  "battery_pack",
  "servo",
  "chassis",
  "robot_arm",
  "e_scooter",
  "e_car",
]);

// These six footprints can draw wider than 128 CSS pixels at maximum zoom.
const LARGE_MACHINES = new Set([
  "assembly_bench",
  "crystal_furnace",
  "electronics_bench",
  "smelter",
  "chassis_jig",
  "final_line",
]);

export type MachineOrientation = 'horizontal' | 'vertical';

const RECTANGULAR_MACHINES = new Set([
  'rod_drawer', 'welder', 'sawmill', 'glue_cooker', 'wire_drawer',
  'injection_molder', 'chip_fab', 'board_printer', 'electronics_bench',
  'cell_line', 'pack_assembler', 'servo_bench', 'final_line',
]);

export function machineIconBox(w: number, h: number, cell: number, scale = w !== h ? 0.84 : w === 1 ? 0.94 : 0.74) {
  return {
    width: w * cell * scale,
    height: h * cell * scale,
    orientation: w === h ? undefined : w > h ? 'horizontal' as const : 'vertical' as const,
  };
}

function iconUrl(group: IconGroup, id: string, size: number): string {
  return new URL(`./assets/icons/${group}/${id}-${size}.webp?no-inline`, import.meta.url).href;
}

function rasterSize(cssSize: number, maximum: number): number {
  const pixels = cssSize * (window.devicePixelRatio || 1);
  if (pixels <= 32) return 32;
  if (pixels <= 64) return 64;
  if (pixels <= 128) return 128;
  return maximum;
}

// Each source/resolution is decoded once. Rectangular views use their long edge for sizing.
const cache = new Map<string, HTMLImageElement>();

function image(group: IconGroup, id: string, cssSize: number, maximum: number): HTMLImageElement {
  const size = rasterSize(cssSize, maximum);
  const key = `${group}:${id}:${size}`;
  let img = cache.get(key);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = iconUrl(group, id, size);
    cache.set(key, img);
  }
  return img;
}

export function machineIcon(type: string, size = 32, orientation?: MachineOrientation): HTMLImageElement | null {
  if (!MACHINES.has(type)) return null;
  if (orientation && RECTANGULAR_MACHINES.has(type)) return image('machines', type + '-' + orientation, size, 256);
  return image('machines', type, size, LARGE_MACHINES.has(type) ? 256 : 128);
}

export function itemIcon(item: string, size = 16): HTMLImageElement | null {
  return ITEMS.has(item) ? image('items', item, size, 128) : null;
}

function iconHtml(group: IconGroup, id: string, size: number, maximum: number): string {
  const sizes = maximum === 256 ? [32, 64, 128, 256] : [32, 64, 128];
  const srcset = sizes.map((pixels) => `${iconUrl(group, id, pixels)} ${pixels}w`).join(', ');
  return `<img class="icon" src="${iconUrl(group, id, rasterSize(size, maximum))}" srcset="${srcset}" sizes="${size}px" width="${size}" height="${size}" decoding="async" alt="">`;
}

export function machineIconHtml(type: string, size = 18): string {
  return MACHINES.has(type) ? iconHtml('machines', type, size, LARGE_MACHINES.has(type) ? 256 : 128) : '';
}

export function itemIconHtml(item: string, size = 16): string {
  return ITEMS.has(item) ? iconHtml('items', item, size, 128) : '';
}
