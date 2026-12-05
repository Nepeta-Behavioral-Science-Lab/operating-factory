// Plays e2e/plan.ts on the engine alone. Used by tests/playthrough.test.ts.

import {
  DEFAULT_CREDIT_LIMIT, DEFAULT_DATA, DEFAULT_DEFECT_RATE, STARTER_MAP, applyAction, createGame, getEntity, step, upgradeCost, zonePrice,
  type Action, type Dir, type GameData, type GameState,
} from '../src/engine';
import type { Cell, Step, Until } from './plan';

const TPS = DEFAULT_DATA.tickRate;
/**
 * Cash the player keeps in hand after a purchase: at least $150, and enough for a few minutes of
 * running costs. Below zero, extractors and docks cannot buy materials, so nothing is made or sold
 * again while running costs go on (see the out-of-cash notice); a thin reserve ends the game.
 */
export function reserve(s: GameState, data: GameData = DEFAULT_DATA): number {
  let perMin = 0;
  for (const k in s.entities) perMin += data.machines[s.entities[k].type].runCostPerMin ?? 0;
  return Math.max(150, RESERVE_MINUTES * perMin);
}
export const RESERVE_MINUTES = 5;

export interface RunLog {
  lines: string[];
  /** Game minutes at the end of the run. */
  minutes: number;
}

/** Grid cell of a floor-local cell. */
export function abs(s: GameState, floor: number, [x, y]: Cell) {
  const f = s.floors.find((q) => q.id === floor)!;
  return { x, y: f.y0 + y };
}

export function untilMet(s: GameState, u: Until): boolean {
  if (u.revenue !== undefined && s.stats.revenue < u.revenue) return false;
  if (u.rp !== undefined && s.rp < u.rp) return false;
  if (u.cash !== undefined && s.cash < u.cash + reserve(s)) return false;
  if (u.milestone && !s.milestones.includes(u.milestone)) return false;
  if (u.sold && (s.stats.sold[u.sold[0]] ?? 0) < u.sold[1]) return false;
  return true;
}

/** Cash a step needs before it can be done, or 0. */
export function stepCost(s: GameState, data: GameData, st: Step): number {
  switch (st.do) {
    case 'place': return data.machines[st.m].cost;
    case 'belt': return data.machines.conveyor.cost * st.path.length;
    case 'zone': return zonePrice(s, s.zones.find((z) => z.id === st.id)!);
    case 'upgrade': {
      const p = abs(s, st.floor, st.at);
      const e = getEntity(s, p.x, p.y)!;
      let c = 0;
      for (let l = e.level; l < e.level + st.times; l++) c += upgradeCost(data.machines[e.type], l);
      return c;
    }
    default: return 0;
  }
}

export function stepRp(data: GameData, st: Step): number {
  return st.do === 'research' ? data.research[st.node].cost : 0;
}

/** Direction from one cell to the next. */
export function dirTo(a: Cell, b: Cell): Dir {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (Math.abs(dx) + Math.abs(dy) !== 1) throw new Error(`Belt cells ${a} and ${b} are not neighbours.`);
  return (dx === 1 ? 0 : dy === 1 ? 1 : dx === -1 ? 2 : 3) as Dir;
}

/** The engine actions one step stands for. */
export function actionsOf(s: GameState, st: Step): Action[] {
  switch (st.do) {
    case 'place': {
      const p = abs(s, st.floor, st.at);
      return [{ type: 'place', machine: st.m, x: p.x, y: p.y, dir: st.dir ?? 0 }];
    }
    case 'belt': return st.path.map((c, i) => {
      const p = abs(s, st.floor, c);
      const dir = i < st.path.length - 1 ? dirTo(c, st.path[i + 1]) : dirTo(st.path[i - 1], c);
      return { type: 'place', machine: 'conveyor', x: p.x, y: p.y, dir } as Action;
    });
    case 'ports': { const p = abs(s, st.floor, st.at); return [{ type: 'setPorts', ...p, ports: st.ports }]; }
    case 'recipe': { const p = abs(s, st.floor, st.at); return [{ type: 'setRecipe', ...p, recipe: st.recipe }]; }
    case 'purchase': { const p = abs(s, st.floor, st.at); return [{ type: 'setPurchase', ...p, item: st.item }]; }
    case 'route': { const p = abs(s, st.floor, st.at); return [{ type: 'setRoute', ...p, mode: st.mode, filter: st.filter ?? null }]; }
    case 'upgrade': { const p = abs(s, st.floor, st.at); return Array.from({ length: st.times }, () => ({ type: 'upgrade', ...p }) as Action); }
    case 'sell': { const p = abs(s, st.floor, st.at); return [{ type: 'remove', ...p }]; }
    case 'rate': { const p = abs(s, st.floor, st.at); return [{ type: 'setRate', ...p, perMin: st.perMin }]; }
    case 'turn': {
      const p = abs(s, st.floor, st.at);
      const e = getEntity(s, p.x, p.y);
      const n = e ? (st.dir - e.dir + 4) % 4 : 1;
      return Array.from({ length: n }, () => ({ type: 'rotate', ...p }) as Action);
    }
    case 'research': return [{ type: 'research', node: st.node }];
    case 'zone': return [{ type: 'buyZone', zone: st.id }];
    case 'wait': return [];
  }
}

export function describeStep(st: Step): string {
  switch (st.do) {
    case 'place': return `place ${st.m} F${st.floor} (${st.at})${st.dir ? ` dir ${st.dir}` : ''}`;
    case 'belt': return `belt F${st.floor} ${st.path.map((c) => `(${c})`).join('>')}`;
    case 'research': return `research ${st.node}`;
    case 'zone': return `buy area ${st.id}`;
    case 'wait': return `wait for ${st.note ?? JSON.stringify(st.until)}`;
    case 'ports': return `ports F${st.floor} (${st.at}) ${st.ports}`;
    case 'recipe': return `recipe F${st.floor} (${st.at}) ${st.recipe}`;
    case 'purchase': return `purchase F${st.floor} (${st.at}) ${st.item}`;
    case 'route': return `route F${st.floor} (${st.at}) ${st.mode} ${st.filter ?? ''}`;
    case 'upgrade': return `upgrade F${st.floor} (${st.at}) x${st.times}`;
    case 'sell': return `sell F${st.floor} (${st.at})`;
    case 'turn': return `turn F${st.floor} (${st.at}) to ${st.dir}`;
    case 'rate': return `release limit F${st.floor} (${st.at}) ${st.perMin ?? 'full'}`;
  }
}

/** One character per cell of a floor, for reading layouts in failures: the label letters of each
 *  machine, arrows for belts, U/D for elevators, * deposits, : areas not bought, # walls. */
export function ascii(s: GameState, floor: number): string {
  const f = s.floors.find((q) => q.id === floor)!;
  const arrows = '>v<^';
  const rows: string[] = [];
  rows.push('   ' + Array.from({ length: f.width }, (_, x) => String(x % 10)).join(''));
  for (let y = f.y0; y < f.y0 + f.height; y++) {
    let r = String(y - f.y0).padStart(2) + ' ';
    for (let x = 0; x < f.width; x++) {
      const i = y * s.width + x;
      const k = s.occ[i];
      if (k >= 0) {
        const e = s.entities[k];
        const d = DEFAULT_DATA.machines[e.type];
        if (d.kind === 'conveyor') r += arrows[e.dir];
        else if (d.kind === 'elevator') r += d.lift === 1 ? 'U' : 'D';
        else r += k === i ? d.label[0] : (d.label[1] ?? d.label[0]).toLowerCase();
      } else r += s.terrain[i] === 'void' ? ' ' : s.terrain[i] ? '#' : s.locked[i] ? ':' : s.deposits[i] ? '*' : '.';
    }
    rows.push(r);
  }
  return rows.join('\n');
}

export interface RunOptions {
  data?: GameData;
  /** Called with a line for each step as it is done. */
  log?: (line: string) => void;
  defectRate?: number;
  /** Credit for materials below zero cash (default: the new-game default, as in the browser run). */
  creditLimit?: number;
  /** Up to this many extra ticks before each step, varying from step to step. A player (or the
   *  browser run) never acts on the exact tick the engine runner does, so the plan must hold up
   *  when every step comes a little later. */
  jitter?: number;
  /** Ticks between checks while waiting (default one game second). */
  poll?: number;
}

/** Cash, research points and where the money went, for the run log. */
export function statusLine(s: GameState): string {
  const t = s.stats;
  const n = (v: number) => Math.round(v).toLocaleString('en-US');
  return `cash $${n(s.cash)}, ${n(s.rp)} RP, revenue $${n(t.revenue)}; spent on building ${n(t.buildCost)}, running ${n(t.runningCost)}, `
    + `materials ${n(t.materialCost)}, bought parts ${n(t.purchaseCost)}, holding ${n(t.holdingCost)}, returns ${n(t.returnsCost)}`;
}

export function layouts(s: GameState): string {
  return s.floors.map((f) => `Floor ${f.id}\n${ascii(s, f.id)}`).join('\n');
}

/** Play the whole plan on the engine. Throws with the layout when a step cannot be done in time. */
export function runPlan(plan: Step[], opts: RunOptions = {}): { state: GameState; log: RunLog } {
  const data = opts.data ?? DEFAULT_DATA;
  const s = createGame(STARTER_MAP, 1, { defectRate: opts.defectRate ?? DEFAULT_DEFECT_RATE, creditLimit: opts.creditLimit ?? DEFAULT_CREDIT_LIMIT });
  const lines: string[] = [];
  const say = (l: string) => { lines.push(l); opts.log?.(l); };
  const mins = () => (s.tick / (60 * TPS)).toFixed(1);
  const status = () => statusLine(s);
  const waitFor = (ok: () => boolean, maxMin: number, what: string) => {
    const limit = s.tick + maxMin * 60 * TPS;
    while (!ok()) {
      if (s.tick >= limit) {
        throw new Error(`Timed out after ${maxMin} game min waiting for ${what} at ${mins()} min (${status()}).\n${layouts(s)}`);
      }
      for (let i = 0; i < poll; i++) step(s, data);
    }
  };
  const poll = opts.poll ?? TPS;
  for (const [n, st] of plan.entries()) {
    if (opts.jitter) for (let i = (n * 7919) % (opts.jitter + 1); i > 0; i--) step(s, data);
    const cost = stepCost(s, data, st);
    const rp = stepRp(data, st);
    if (cost > 0) waitFor(() => s.cash >= cost + reserve(s, data), 30, `$${cost} for ${describeStep(st)}`);
    if (rp > 0) waitFor(() => s.rp >= rp, 60, `${rp} RP for ${describeStep(st)}`);
    if (st.do === 'wait') {
      waitFor(() => untilMet(s, st.until), st.maxMin, describeStep(st));
      say(`${mins()} min  ${describeStep(st)}: reached (${status()})`);
      continue;
    }
    for (const a of actionsOf(s, st)) {
      const r = applyAction(s, data, a);
      if (!r.ok) throw new Error(`${describeStep(st)} failed at ${mins()} min: ${r.error}\n${layouts(s)}`);
    }
    say(`${mins()} min  ${describeStep(st)}`);
  }
  return { state: s, log: { lines, minutes: s.tick / (60 * TPS) } };
}
