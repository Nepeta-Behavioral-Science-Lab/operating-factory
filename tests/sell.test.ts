import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DATA, UNDO_SELL_TICKS, applyAction, createGame, deserialize, getEntity, serialize, stepMany,
  type Action, type GameState, type MapDef,
} from '../src/engine';
import { RoomCore, type RoomMeta } from '../server/room-core';

const data = DEFAULT_DATA;
const OPEN: MapDef = {
  id: 'sell-test', name: 'Sell test', width: 20, height: 14, startCash: 10000,
  deposits: [0, 1].flatMap((dx) => [0, 1].map((dy) => ({ x: 1 + dx, y: 1 + dy, item: 'steel_scrap' }))),
  blocked: [],
};

function game(actions: Action[]): GameState {
  const s = createGame(OPEN, 3, {});
  for (const a of actions) {
    const r = applyAction(s, data, a);
    if (!r.ok) throw new Error(`${a.type} failed: ${r.error}`);
  }
  return s;
}
const belt = (x: number, y: number): Action => ({ type: 'place', machine: 'conveyor', x, y, dir: 0 });
const beltCost = data.machines.conveyor.cost;
const refund = (cost: number) => Math.floor(cost * data.refundRate);

describe('selling an area', () => {
  it('sells every machine touching the rectangle once, including a partly covered one', () => {
    const s = game([
      { type: 'place', machine: 'extractor', x: 1, y: 1, dir: 0 },
      belt(5, 5), belt(6, 5), belt(7, 5), belt(12, 12),
    ]);
    const before = s.cash;
    // The rectangle covers one cell of the 2x2 extractor and all three belts, not (12,12).
    expect(applyAction(s, data, { type: 'sell', x: 2, y: 2, w: 6, h: 4 }).ok).toBe(true);
    expect(getEntity(s, 1, 1)).toBeUndefined();
    expect(getEntity(s, 6, 5)).toBeUndefined();
    expect(getEntity(s, 12, 12)).toBeDefined();
    const expected = refund(data.machines.extractor.cost) + 3 * refund(beltCost);
    expect(s.cash - before).toBe(expected);
    expect(s.lastSold!.entities).toHaveLength(4);
  });

  it('refuses an empty or oversized area', () => {
    const s = game([belt(5, 5)]);
    expect(applyAction(s, data, { type: 'sell', x: 10, y: 10, w: 2, h: 2 }).ok).toBe(false);
    expect(applyAction(s, data, { type: 'sell', x: 0, y: 0, w: 30, h: 30 }).ok).toBe(false);
    expect(applyAction(s, data, { type: 'sell', x: 0, y: 0, w: 0, h: 3 }).ok).toBe(false);
  });
});

describe('undo after selling', () => {
  it('puts the machines back with their settings, empty, and takes the refund back', () => {
    const s = game([
      { type: 'place', machine: 'extractor', x: 1, y: 1, dir: 0 },
      { type: 'setOutputs', x: 1, y: 1, sides: 3 },
      belt(3, 1), belt(4, 1),
    ]);
    stepMany(s, data, 80);
    const cash = s.cash;
    expect(applyAction(s, data, { type: 'sell', x: 1, y: 1, w: 4, h: 1 }).ok).toBe(true);
    expect(applyAction(s, data, { type: 'undoSell' }).ok).toBe(true);
    expect(s.cash).toBe(cash);
    const ex = getEntity(s, 2, 2)!;
    expect(ex.type).toBe('extractor');
    expect(ex.outSides).toBe(3);
    expect(ex.outBuf).toHaveLength(0);
    expect(getEntity(s, 4, 1)!.belt).toBeNull();
    // Only once.
    expect(applyAction(s, data, { type: 'undoSell' }).ok).toBe(false);
    // The restored factory keeps running.
    stepMany(s, data, 50);
  });

  it('also undoes a single remove', () => {
    const s = game([belt(5, 5)]);
    applyAction(s, data, { type: 'remove', x: 5, y: 5 });
    expect(applyAction(s, data, { type: 'undoSell' }).ok).toBe(true);
    expect(getEntity(s, 5, 5)?.type).toBe('conveyor');
  });

  it('expires, and refuses when the space was built on', () => {
    const late = game([belt(5, 5)]);
    applyAction(late, data, { type: 'remove', x: 5, y: 5 });
    stepMany(late, data, UNDO_SELL_TICKS + 1);
    expect(applyAction(late, data, { type: 'undoSell' }).ok).toBe(false);

    const used = game([belt(5, 5)]);
    applyAction(used, data, { type: 'remove', x: 5, y: 5 });
    applyAction(used, data, belt(5, 5));
    const cash = used.cash;
    expect(applyAction(used, data, { type: 'undoSell' }).ok).toBe(false);
    expect(used.cash).toBe(cash);
  });

  it('survives a save and load', () => {
    const s = game([belt(5, 5)]);
    applyAction(s, data, { type: 'remove', x: 5, y: 5 });
    const back = deserialize(serialize(s));
    expect(applyAction(back, data, { type: 'undoSell' }).ok).toBe(true);
  });
});

describe('selling in a competition room', () => {
  it('checks sell and undo on the server', () => {
    const T0 = 3_000_000;
    const meta: RoomMeta = {
      code: 'SELL22', title: 'Sell', hostKey: 'k', mapId: 'starter-workshop', durationSec: 600,
      status: 'lobby', createdAt: T0, startedAt: 0, endedAt: 0, seed: 5,
    };
    const r = new RoomCore(meta);
    const j = r.join('Amy', T0);
    if (!j.ok) throw new Error(j.error);
    const id = j.player.id;
    r.start(T0);
    expect(r.act(id, { type: 'place', machine: 'conveyor', x: 4, y: 4, dir: 0 }, 0, T0 + 100).ok).toBe(true);
    expect(r.act(id, { type: 'undoSell' }, 1, T0 + 200).ok).toBe(false);
    expect(r.act(id, { type: 'sell', x: 4, y: 4, w: 1, h: 1 }, 2, T0 + 300).ok).toBe(true);
    expect(r.act(id, { type: 'undoSell' }, 3, T0 + 400).ok).toBe(true);
    const st = r.states.get(r.factoryOf(id)!)!;
    expect(getEntity(st, 4, 4)?.type).toBe('conveyor');
  });
});
