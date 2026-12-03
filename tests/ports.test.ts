import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DATA, applyAction, createGame, getEntity, outputPorts, portMask, portSlots, stepMany,
  type Action, type GameState, type MapDef,
} from '../src/engine';

const data = DEFAULT_DATA;
const MAP: MapDef = { id: 'ports-test', name: 'Ports test', width: 20, height: 14, startCash: 100000, deposits: [], blocked: [] };

function game(actions: Action[]): GameState {
  const s = createGame(MAP, 1, { allowed: Object.keys(data.machines) });
  for (const a of actions) {
    const r = applyAction(s, data, a);
    if (!r.ok) throw new Error(`${a.type} failed: ${r.error}`);
  }
  return s;
}
const key = (p: { x: number; y: number }) => `${p.x},${p.y}`;

describe('output port slots', () => {
  // 1x1, 2x2, 1x2, 3x1, 3x2, 2x3 and 3x3 footprints.
  const types = ['bolt_header', 'melter', 'glue_cooker', 'rod_drawer', 'sawmill', 'welder', 'assembly_bench'];
  it.each(types)('%s has one slot per cell around it, in every direction', (type) => {
    for (const dir of [0, 1, 2, 3] as const) {
      const s = game([{ type: 'place', machine: type, x: 6, y: 5, dir }]);
      const e = getEntity(s, 6, 5)!;
      const slots = portSlots(data, e);
      const w = Math.max(...slots.map((p) => p.x)) - Math.min(...slots.map((p) => p.x)) - 1;
      const h = Math.max(...slots.map((p) => p.y)) - Math.min(...slots.map((p) => p.y)) - 1;
      expect(slots).toHaveLength(2 * (w + h));
      expect(new Set(slots.map(key)).size).toBe(slots.length);
      for (const p of slots) expect(getEntity(s, p.x, p.y)).toBeUndefined();
      // Each slot is next to the machine on the side it faces.
      for (const p of slots) expect(getEntity(s, p.x - [1, 0, -1, 0][p.dir], p.y - [0, 1, 0, -1][p.dir])).toBe(e);
    }
  });

  it('automatic mode uses the middle of the front side', () => {
    const s = game([{ type: 'place', machine: 'melter', x: 6, y: 5, dir: 0 }]);
    const e = getEntity(s, 6, 5)!;
    expect(e.outPorts).toBeNull();
    expect(outputPorts(s, data, e).map(key)).toEqual(['8,5']);
    expect(portMask(data, e)).toBe(1);
  });
});

describe('choosing output ports', () => {
  it('uses exactly the chosen cells, including both cells of one side', () => {
    const s = game([{ type: 'place', machine: 'melter', x: 6, y: 5, dir: 0 }]);
    const e = getEntity(s, 6, 5)!;
    // Front side slots 0 and 1 (east side, top to bottom), and right side slot 0.
    expect(applyAction(s, data, { type: 'setPorts', x: 6, y: 5, ports: 0b1 | 0b10 | (1 << 4) }).ok).toBe(true);
    expect(outputPorts(s, data, e).map(key).sort()).toEqual(['7,7', '8,5', '8,6']);
    expect(e.outSides).toBe(0b11);
  });

  it('does not turn a placed machine, so its cells and ports stay as chosen', () => {
    const s = game([{ type: 'place', machine: 'sawmill', x: 6, y: 5, dir: 0 }]);
    const e = getEntity(s, 6, 5)!;
    const front = portSlots(data, e).filter((p) => p.side === 0);
    applyAction(s, data, { type: 'setPorts', x: 6, y: 5, ports: front[front.length - 1].bit });
    const before = outputPorts(s, data, e).map(key);
    expect(applyAction(s, data, { type: 'rotate', x: 6, y: 5 }).ok).toBe(false);
    expect(e.dir).toBe(0);
    expect(outputPorts(s, data, e).map(key)).toEqual(before);
  });

  it('places a machine facing the chosen way with the turned footprint', () => {
    const s = game([{ type: 'place', machine: 'sawmill', x: 6, y: 5, dir: 1 }]);
    expect(getEntity(s, 7, 7)?.type).toBe('sawmill');
    expect(getEntity(s, 8, 5)).toBeUndefined();
  });

  it('refuses no ports or slots the machine does not have, and returns to automatic', () => {
    const s = game([{ type: 'place', machine: 'bolt_header', x: 6, y: 5, dir: 0 }]);
    expect(applyAction(s, data, { type: 'setPorts', x: 6, y: 5, ports: 0 }).ok).toBe(false);
    expect(applyAction(s, data, { type: 'setPorts', x: 6, y: 5, ports: 0b10 }).ok).toBe(false); // 1x1 has one slot per side
    expect(applyAction(s, data, { type: 'setPorts', x: 6, y: 5, ports: 1 << 8 }).ok).toBe(true);
    expect(applyAction(s, data, { type: 'setPorts', x: 6, y: 5, ports: null }).ok).toBe(true);
    expect(getEntity(s, 6, 5)!.outPorts).toBeNull();
    // Choosing sides with the old action also returns to automatic.
    applyAction(s, data, { type: 'setPorts', x: 6, y: 5, ports: 1 });
    applyAction(s, data, { type: 'setOutputs', x: 6, y: 5, sides: 3 });
    expect(getEntity(s, 6, 5)!.outPorts).toBeNull();
  });

  it('delivers through a chosen side cell that automatic mode would not use', () => {
    // A 2x2 melter fed by nothing: put billets in its output and see which belt receives them.
    const s = game([
      { type: 'place', machine: 'melter', x: 6, y: 5, dir: 0 },
      { type: 'place', machine: 'conveyor', x: 8, y: 6, dir: 1 }, // bottom-right cell, pointing down (not straight away)
    ]);
    const e = getEntity(s, 6, 5)!;
    e.outBuf.push({ item: 'steel_billet', birth: 0 });
    applyAction(s, data, { type: 'setPorts', x: 6, y: 5, ports: 0b10 });
    expect(outputPorts(s, data, e).map(key)).toEqual(['8,6']);
    stepMany(s, data, 3);
    expect(e.outBuf).toHaveLength(0);
    expect(getEntity(s, 8, 6)!.belt?.item).toBe('steel_billet');
  });
});
