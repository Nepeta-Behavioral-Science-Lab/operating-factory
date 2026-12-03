import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DATA, DEFAULT_DEFECT_RATE, DEFECT_RATE_CHOICES, applyAction, createGame, defectRateOf, deserialize, getEntity, productionRates, serialize, stepMany,
  type Action, type GameState, type MapDef, type Rules,
} from '../src/engine';
import { RoomCore, resultsCsv, type RoomMeta } from '../server/room-core';

const data = DEFAULT_DATA;
const OPEN: MapDef = {
  id: 'quality-test', name: 'Quality test', width: 20, height: 8, startCash: 100000,
  deposits: [0, 1].flatMap((dx) => [0, 1].map((dy) => ({ x: 1 + dx, y: 2 + dy, item: 'steel_scrap' }))),
  blocked: [],
};

/** Extractor, melter, roller, (inspection station,) sales dock, touching in a row. */
function line(rules: Rules, inspect = false): GameState {
  const s = createGame(OPEN, 11, { allowed: ['extractor', 'melter', 'roller', 'inspector', 'sales_dock'], ...rules });
  const acts: Action[] = [
    { type: 'place', machine: 'extractor', x: 1, y: 2, dir: 0 },
    { type: 'place', machine: 'melter', x: 3, y: 2, dir: 0 },
    { type: 'place', machine: 'roller', x: 5, y: 2, dir: 0 },
    ...(inspect ? [{ type: 'place', machine: 'inspector', x: 7, y: 2, dir: 0 } as Action] : []),
    { type: 'place', machine: 'sales_dock', x: inspect ? 8 : 7, y: 2, dir: 0 },
  ];
  for (const a of acts) {
    const r = applyAction(s, data, a);
    if (!r.ok) throw new Error(`${a.type} ${'machine' in a ? a.machine : ''} failed: ${r.error}`);
  }
  stepMany(s, data, 6000);
  return s;
}

describe('quality defects', () => {
  it('makes no defects when the rate is off', () => {
    const s = line({ defectRate: 0 });
    expect(s.stats.made).toBeGreaterThan(50);
    expect(s.stats.defectsMade + s.stats.defectsShipped + s.stats.defectsScrapped).toBe(0);
  });

  it('makes defects at every processing machine; the next machine scraps defective parts and customers return the rest', () => {
    const s = line({ defectRate: 0.1 });
    const st = s.stats;
    expect(st.made).toBeGreaterThan(50);
    const share = st.defectsMade / st.made;
    expect(share).toBeGreaterThan(0.04);
    expect(share).toBeLessThan(0.2);
    // Defective billets from the melter are found by the roller and do not become defective sheets.
    expect(st.defectsScrapped).toBeGreaterThan(0);
    expect(st.defectsShipped).toBeGreaterThan(0);
    expect(st.returnsCost).toBeCloseTo(st.defectsShipped * data.items.steel_sheet.price * 1.5);
    // Every sheet sold or returned: the defective ones are about a tenth, not compounded.
    const sheets = (st.sold.steel_sheet ?? 0) + st.defectsShipped;
    expect(st.defectsShipped / sheets).toBeLessThan(0.2);
  });

  it('an inspection station before the sales dock stops returns', () => {
    const s = line({ defectRate: 0.1 }, true);
    expect(s.stats.defectsShipped).toBe(0);
    expect(s.stats.defectsCaught).toBeGreaterThan(0);
    expect(s.stats.returnsCost).toBe(0);
  });

  it('a per-machine rate of a practice level overrides the game rate', () => {
    const s = line({ defectRate: 0, defects: { roller: 0.2 } });
    expect(s.stats.defectsShipped).toBeGreaterThan(0);
    expect(s.stats.defectsScrapped).toBe(0);
  });

  it('applies the upgraded rate to the next output and preserves it when reloaded', () => {
    // Seed 87 gives a first draw of 4.63%, between the level 1 and level 2 risks.
    const s = createGame(OPEN, 87, { defectRate: 0.1, defects: { roller: 0.05 } });
    const cell = { x: 5, y: 2 };
    expect(applyAction(s, data, { type: 'place', machine: 'roller', dir: 0, ...cell }).ok).toBe(true);
    getEntity(s, cell.x, cell.y)!.inBuf.steel_billet = [{ item: 'steel_billet', birth: 0 }];
    const upgraded = deserialize(serialize(s));
    expect(applyAction(upgraded, data, { type: 'upgrade', ...cell }).ok).toBe(true);
    const restored = deserialize(serialize(upgraded));
    stepMany(s, data, 30);
    stepMany(restored, data, 24);
    expect(s.stats.made).toBe(1);
    expect(s.stats.defectsMade).toBe(1);
    expect(restored.stats.made).toBe(1);
    expect(restored.stats.defectsMade).toBe(0);
    expect(defectRateOf(restored, 'roller', 2)).toBeCloseTo(0.04);
    expect(defectRateOf(restored, 'melter', 1)).toBe(0.1);
  });

  it('counts every unit in a batch and rounds tuned cycles to simulation ticks', () => {
    const s = createGame(OPEN, 1, { defectRate: 0.05 });
    s.researched.push('tuning_1');
    const rate = productionRates(s, data, 'bolt_header', 3, data.recipes.head_bolts);
    expect(rate.seconds).toBe(1.1);
    expect(rate.gross).toBeCloseTo(4 * 600 / 11);
    expect(rate.good).toBeCloseTo(rate.gross * 0.974);
    s.rules.defectRate = 0;
    expect(productionRates(s, data, 'bolt_header', 5, data.recipes.head_bolts).good).toBe(300);
  });

  it('makes later upgrades progressively more effective at every base rate', () => {
    const reductions = [0.2, 0.35, 0.5, 0.7];
    expect(reductions).toHaveLength(data.maxLevel - 1);
    for (const base of DEFECT_RATE_CHOICES) {
      const state = createGame(OPEN, 1, { defectRate: base });
      let expected = base;
      for (const [index, reduction] of reductions.entries()) {
        expected *= 1 - reduction;
        expect(defectRateOf(state, 'roller', index + 2)).toBeCloseTo(expected, 10);
      }
    }
  });

  it('applies Six Sigma only to the purchased machine, including after reload and sale undo', () => {
    const state = createGame(OPEN, 307, { defectRate: 0.05 });
    const cell = { x: 1, y: 2 };
    const project: Action = { type: 'sixSigma', ...cell };
    expect(applyAction(state, data, { type: 'place', machine: 'roller', dir: 0, ...cell }).ok).toBe(true);
    expect(applyAction(state, data, { type: 'place', machine: 'roller', x: 6, y: 2, dir: 0 }).ok).toBe(true);
    expect(applyAction(state, data, project).ok).toBe(false);
    for (let i = 1; i < data.maxLevel; i++) expect(applyAction(state, data, { type: 'upgrade', ...cell }).ok).toBe(true);
    const roller = getEntity(state, cell.x, cell.y)!;
    roller.inBuf.steel_billet = [{ item: 'steel_billet', birth: 0 }];
    const baseline = deserialize(serialize(state));
    state.rp = 249;
    const cash = state.cash;
    expect(applyAction(state, data, project).ok).toBe(false);
    expect(state.cash).toBe(cash);
    state.rp = 250;
    state.cash = 749;
    expect(applyAction(state, data, project).ok).toBe(false);
    expect(state.rp).toBe(250);
    state.cash = cash;
    expect(applyAction(state, data, project).ok).toBe(true);
    expect(state.cash).toBe(cash - 750);
    expect(state.rp).toBe(0);
    expect(getEntity(state, 6, 2)!.sixSigma).toBeUndefined();
    const purchased = serialize(state);
    expect(applyAction(state, data, project).ok).toBe(false);
    expect(serialize(state)).toBe(purchased);
    const restored = deserialize(purchased);
    stepMany(baseline, data, 15);
    stepMany(restored, data, 15);
    expect(baseline.stats.defectsMade).toBe(1);
    expect(restored.stats.made).toBe(1);
    expect(restored.stats.defectsMade).toBe(0);
    const rare = deserialize(purchased);
    rare.rng = 879806; // Its first draw falls below 3.4 per million.
    stepMany(rare, data, 15);
    expect(rare.stats.defectsMade).toBe(1);
    expect(applyAction(restored, data, { type: 'remove', ...cell }).ok).toBe(true);
    expect(applyAction(restored, data, { type: 'undoSell' }).ok).toBe(true);
    expect(getEntity(restored, cell.x, cell.y)!.sixSigma).toBe(true);
    baseline.rules.defectRate = 0;
    baseline.rp = 250;
    expect(applyAction(baseline, data, project).ok).toBe(false);
    expect(defectRateOf(baseline, 'roller', 5, true)).toBe(0);
  });

  it('loads a save made before the quality statistics', () => {
    const s = createGame(OPEN, 1);
    const old = JSON.parse(serialize(s));
    delete old.stats.made;
    delete old.stats.defectsMade;
    delete old.stats.defectsScrapped;
    const back = deserialize(JSON.stringify(old));
    expect(back.stats.made).toBe(0);
    expect(back.stats.defectsMade).toBe(0);
    expect(back.stats.defectsScrapped).toBe(0);
  });

  it('offers off and a default among the choices', () => {
    expect(DEFECT_RATE_CHOICES).toContain(0);
    expect(DEFECT_RATE_CHOICES).toContain(DEFAULT_DEFECT_RATE);
  });
});

describe('competition defect rate', () => {
  const T0 = 1_000_000;
  const meta = (over: Partial<RoomMeta> = {}): RoomMeta => ({
    code: 'ABC234', title: 'Class test', hostKey: 'k', mapId: 'starter-workshop', durationSec: 600,
    status: 'lobby', createdAt: T0, startedAt: 0, endedAt: 0, seed: 7, ...over,
  });

  it('gives every factory the host rate and reports it', () => {
    const r = new RoomCore(meta({ defectRate: 0.05 }));
    const a = r.join('Amy', T0);
    if (!a.ok) throw new Error();
    r.start(T0);
    expect(r.info(true).defectRate).toBe(0.05);
    expect(r.states.get(a.player.id)!.rules.defectRate).toBe(0.05);
    const csv = resultsCsv(r, r.leaderboard());
    expect(csv).toContain('defect rate 5%');
    expect(csv).toContain('defects_returned,defects_caught');
  });

  it('applies the personal Six Sigma purchase through the authoritative room action', () => {
    const room = new RoomCore(meta({ defectRate: 0.05 }));
    const seat = room.join('Amy', T0);
    if (!seat.ok) throw new Error();
    room.start(T0);
    const factory = createGame(OPEN, 7, { defectRate: 0.05 });
    room.states.set(seat.player.id, factory);
    factory.rp = 250;
    const cell = { x: 1, y: 2 };
    const act = (action: Action) => room.act(seat.player.id, action, 0, T0).ok;
    expect(act({ type: 'place', machine: 'roller', dir: 0, ...cell })).toBe(true);
    for (let i = 1; i < 5; i++) expect(act({ type: 'upgrade', ...cell })).toBe(true);
    expect(act({ type: 'sixSigma', ...cell })).toBe(true);
    expect(factory.rp).toBe(0);
    expect(getEntity(factory, cell.x, cell.y)!.sixSigma).toBe(true);
  });

  it('treats rooms made before the setting as having no defects', () => {
    const r = new RoomCore(meta());
    expect(r.info(true).defectRate).toBe(0);
  });
});
