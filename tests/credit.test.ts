// Credit for materials: below zero cash, extractors and purchasing docks keep buying until the
// game's credit limit, so a factory that runs out of cash can still restart production. Building,
// upgrades and research labs never borrow.

import { describe, expect, it } from 'vitest';
import {
  CREDIT_LIMIT_CHOICES, DEFAULT_CREDIT_LIMIT, DEFAULT_DATA, applyAction, createGame, creditLeft, creditLimitOf, deserialize,
  getEntity, serialize, stepMany, type GameState, type MapDef, type Rules,
} from '../src/engine';
import { RoomCore, type RoomMeta } from '../server/room-core';

const data = DEFAULT_DATA;
const OPEN: MapDef = {
  id: 'credit-test', name: 'Credit test', width: 20, height: 8, startCash: 1000,
  deposits: [0, 1].flatMap((dx) => [0, 1].map((dy) => ({ x: 1 + dx, y: 2 + dy, item: 'steel_scrap' }))),
  blocked: [],
};

/** An extractor with nothing to deliver to, so its output stays put, and cash set to `cash`. */
function extractorAt(rules: Rules, cash: number): GameState {
  const s = createGame(OPEN, 3, { allowed: ['extractor', 'melter', 'sales_dock', 'research_lab'], ...rules });
  expect(applyAction(s, data, { type: 'place', machine: 'extractor', x: 1, y: 2, dir: 0 }).ok).toBe(true);
  s.cash = cash;
  return s;
}

describe('credit for materials', () => {
  it('offers no credit and a default among the choices', () => {
    expect(CREDIT_LIMIT_CHOICES).toContain(0);
    expect(CREDIT_LIMIT_CHOICES).toContain(DEFAULT_CREDIT_LIMIT);
  });

  it('stops buying at zero without credit', () => {
    const s = extractorAt({}, 0);
    stepMany(s, data, 200);
    const e = getEntity(s, 1, 2)!;
    expect(e.outBuf).toHaveLength(0);
    expect(e.status).toBe('noCash');
    expect(creditLimitOf(s)).toBe(0);
    expect(creditLeft(s)).toBe(0);
  });

  it('buys on credit below zero and reports the credit left', () => {
    const s = extractorAt({ creditLimit: 500 }, 0);
    expect(creditLeft(s)).toBe(500);
    stepMany(s, data, 200);
    const e = getEntity(s, 1, 2)!;
    expect(e.outBuf.length).toBeGreaterThan(0);
    expect(s.cash).toBeLessThan(0);
    expect(creditLeft(s)).toBeCloseTo(500 + s.cash);
  });

  it('stops buying once the credit is used up', () => {
    const s = extractorAt({ creditLimit: 500 }, -499.5);
    stepMany(s, data, 200);
    expect(getEntity(s, 1, 2)!.status).toBe('noCash');
    expect(s.cash).toBeGreaterThanOrEqual(-500 - 1);
    expect(creditLeft(s)).toBeLessThan(1);
  });

  it('never lends for building, upgrades or research labs', () => {
    const s = extractorAt({ creditLimit: 5000 }, 0);
    expect(applyAction(s, data, { type: 'place', machine: 'melter', x: 5, y: 2, dir: 0 }).ok).toBe(false);
    expect(applyAction(s, data, { type: 'upgrade', x: 1, y: 2 }).ok).toBe(false);
    s.cash = 150;
    expect(applyAction(s, data, { type: 'place', machine: 'research_lab', x: 10, y: 2, dir: 0 }).ok).toBe(true);
    s.cash = 0;
    const rp = s.rp;
    stepMany(s, data, 50);
    expect(getEntity(s, 10, 2)!.status).toBe('noCash');
    expect(s.rp).toBe(rp);
  });

  it('keeps the limit in a save', () => {
    const s = createGame(OPEN, 1, { creditLimit: 1000 });
    expect(creditLimitOf(deserialize(serialize(s)))).toBe(1000);
  });
});

describe('competition credit limit', () => {
  const T0 = 1_000_000;
  const meta = (over: Partial<RoomMeta> = {}): RoomMeta => ({
    code: 'ABC234', title: 'Class test', hostKey: 'k', mapId: 'starter-workshop', durationSec: 600,
    status: 'lobby', createdAt: T0, startedAt: 0, endedAt: 0, seed: 7, ...over,
  });

  it('gives every factory the host limit and reports it', () => {
    const r = new RoomCore(meta({ creditLimit: 2000 }));
    const a = r.join('Amy', T0);
    if (!a.ok) throw new Error();
    r.start(T0);
    expect(r.info(true).creditLimit).toBe(2000);
    expect(r.states.get(a.player.id)!.rules.creditLimit).toBe(2000);
  });

  it('treats rooms made before the setting as having no credit', () => {
    const r = new RoomCore(meta());
    expect(r.info(true).creditLimit).toBe(0);
  });
});
