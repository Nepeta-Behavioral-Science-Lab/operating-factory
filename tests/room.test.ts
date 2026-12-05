import { describe, expect, it } from 'vitest';
import { RoomCore, resultsCsv, type RoomMeta } from '../server/room-core';
import { DEFAULT_DATA, getEntity, type Action, type GameState } from '../src/engine';

const T0 = 1_000_000;
const meta = (over: Partial<RoomMeta> = {}): RoomMeta => ({
  code: 'ABC234', title: 'Class test', hostKey: 'k', mapId: 'starter-workshop', durationSec: 600,
  status: 'lobby', createdAt: T0, startedAt: 0, endedAt: 0, seed: 7, ...over,
});

const line: Action[] = [
  { type: 'place', machine: 'extractor', x: 1, y: 2, dir: 0 },
  { type: 'place', machine: 'melter', x: 3, y: 2, dir: 0 },
  { type: 'place', machine: 'roller', x: 5, y: 2, dir: 0 },
  { type: 'place', machine: 'sales_dock', x: 7, y: 2, dir: 0 },
];

describe('competition room', () => {
  it('joins players with unique names and checks tokens', () => {
    const r = new RoomCore(meta());
    const a = r.join('Amy', T0);
    const b = r.join(' amy ', T0);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(b.player.name).toBe('amy (2)');
    expect(r.join('   ', T0).ok).toBe(false);
    expect(r.auth(a.player.id, a.player.token)).not.toBeNull();
    expect(r.auth(a.player.id, 'wrong')).toBeNull();
  });

  it('starts every factory at the start tier set by the host', () => {
    const r = new RoomCore(meta({ startTier: 2 }));
    const a = r.join('Amy', T0);
    if (!a.ok) throw new Error();
    r.start(T0);
    expect(r.info(true).startTier).toBe(2);
    const s = r.states.get(a.player.id)!;
    expect(s.cash).toBe(6000);
    expect(s.researched).toContain('electronics');
    expect(new RoomCore(meta()).info(true).startTier).toBe(1);
  });

  it('applies the host cap to all factories, including late joiners', () => {
    const r = new RoomCore(meta({ startTier: 2, maxTier: 2 }));
    const first = r.join('Amy', T0);
    r.start(T0);
    const late = r.join('Bo', T0 + 1000);
    expect(first.ok && late.ok).toBe(true);
    expect(r.info(false)).toMatchObject({ startTier: 2, maxTier: 2 });
    expect(r.states.size).toBe(2);
    for (const s of r.states.values()) {
      expect(s.rules).toMatchObject({ startTier: 2, maxTier: 2 });
      expect(s.researched).toContain('electronics');
    }
  });

  it('refuses actions before the start and after the end', () => {
    const r = new RoomCore(meta());
    const a = r.join('Amy', T0);
    if (!a.ok) throw new Error();
    expect(r.act(a.player.id, line[0], 0, T0).ok).toBe(false);
    r.start(T0);
    expect(r.act(a.player.id, line[0], 0, T0).ok).toBe(true);
    r.end(T0 + 5000);
    expect(r.act(a.player.id, line[1], 50, T0 + 5000).ok).toBe(false);
    expect(r.meta.status).toBe('ended');
  });

  it('applies an action at the tick the client proposed, or at the clock if that is in the past', () => {
    const r = new RoomCore(meta());
    const a = r.join('Amy', T0);
    if (!a.ok) throw new Error();
    r.start(T0);
    const id = a.player.id;
    expect(r.act(id, line[0], 30, T0 + 3050)).toMatchObject({ ok: true, tick: 30 });
    // A tick earlier than the factory's own time lands at the clock instead.
    expect(r.act(id, line[1], 10, T0 + 4000).tick).toBe(40);
    // A tick far in the future is not trusted either.
    expect(r.act(id, line[2], 9999, T0 + 5000).tick).toBe(50);
  });

  it('ranks players by net worth and gives a late joiner an empty factory at the current time', () => {
    const r = new RoomCore(meta({ durationSec: 300 }));
    const a = r.join('Builder', T0);
    const b = r.join('Idle', T0);
    if (!a.ok || !b.ok) throw new Error();
    r.start(T0);
    for (const act of line) expect(r.act(a.player.id, act, 0, T0).ok).toBe(true);
    const late = r.join('Late', T0 + 60_000);
    if (!late.ok) throw new Error();
    expect(r.states.get(late.player.id)!.tick).toBe(600);
    r.end(T0 + 400_000); // after the 5-minute limit: everything stops at 300 s
    for (const s of r.states.values()) expect(s.tick).toBe(3000);
    const rows = r.leaderboard();
    expect(rows.map((x) => x.name)[0]).toBe('Builder');
    expect(rows[0].revenue).toBeGreaterThan(0);
    // Two untouched factories tie on net worth and share a rank.
    expect(rows[1].rank).toBe(rows[2].rank);
    const csv = resultsCsv(r, rows);
    expect(csv.split('\n')[1]).toMatch(/^rank,name,net_worth/);
    expect(csv).toContain('Builder');
  });

  it('keeps typed names as plain text in the results CSV', () => {
    const r = new RoomCore(meta({ title: 'Line one\nLine two' }));
    for (const name of ['=1+2', '@SUM(A1)', '+Amy', '-Ben', 'Chen, "Lee"']) {
      if (!r.join(name, T0).ok) throw new Error(name);
    }
    r.start(T0);
    const csv = resultsCsv(r, r.leaderboard()).trimEnd().split('\n');
    expect(csv[0]).toMatch(/^# Line one Line two \(/);
    const names = csv.slice(2).map((line) => line.split(',')[1]);
    expect(names).toEqual(expect.arrayContaining(["'=1+2", "'@SUM(A1)", "'+Amy", "'-Ben"]));
    expect(csv.join('\n')).toContain('"Chen, ""Lee"""');
    // Numbers, including losses, stay numbers.
    for (const line of csv.slice(2)) expect(line).not.toMatch(/,'-?\d/);
  });

  it('gives the same result as a single-player game, so the browser and the server agree', async () => {
    const { DEFAULT_DATA, STARTER_MAP, applyAction, createGame, checksum, step } = await import('../src/engine');
    const r = new RoomCore(meta());
    const a = r.join('Amy', T0);
    if (!a.ok) throw new Error();
    r.start(T0);
    const local = createGame(STARTER_MAP, 7, { openMap: true, defectRate: 0, creditLimit: 0 });
    const ticks = [0, 12, 40, 41];
    line.forEach((act, i) => {
      while (local.tick < ticks[i]) step(local, DEFAULT_DATA);
      applyAction(local, DEFAULT_DATA, act);
      r.act(a.player.id, act, ticks[i], T0 + ticks[i] * 100);
    });
    while (local.tick < 2000) step(local, DEFAULT_DATA);
    r.advance(a.player.id, 2000);
    expect(checksum(r.states.get(a.player.id)!)).toBe(checksum(local));
  });
});

describe('delivery mission standings', () => {
  const item = 'steel_sheet';
  const prepareBelt = (state: GameState, product = item, defect = false) => {
    getEntity(state, 3, 2)!.belt = { item: product, birth: state.tick, progress: DEFAULT_DATA.beltTicks, defect };
  };

  function setup(names: string[], quantity: number, durationSec = 600) {
    const room = new RoomCore(meta({ durationSec, mission: { item, quantity } }));
    const ids = names.map(name => {
      const joined = room.join(name, T0);
      if (!joined.ok) throw new Error(joined.error);
      return joined.player.id;
    });
    room.start(T0);
    for (const id of ids) {
      for (const [machine, x] of [['conveyor', 3], ['sales_dock', 4]] as const) {
        expect(room.act(id, { type: 'place', machine, x, y: 2, dir: 0 }, 0, T0).ok).toBe(true);
      }
    }
    return { room, ids };
  }

  it('records the first exact tick of a good target delivery, including a discounted sale', () => {
    const { room, ids: [id] } = setup(['Amy'], 2);
    const s = room.states.get(id)!;
    s.rules.demand = { [item]: 1 };
    const score = () => room.leaderboard()[0].mission;
    expect(room.infoFor(id).mission).toEqual({ item, quantity: 2 });
    prepareBelt(s, 'steel_billet');
    room.advance(id, 1);
    prepareBelt(s, item, true);
    room.advance(id, 2);
    expect(score()).toEqual({ delivered: 0, finishTick: null });
    prepareBelt(s);
    room.advance(id, 5);
    expect(score()).toEqual({ delivered: 1, finishTick: null });
    prepareBelt(s);
    room.advance(id, 70);
    expect(s.stats.recentSales.at(-1)?.full).toBe(false);
    expect(score()).toEqual({ delivered: 2, finishTick: 6 });
    prepareBelt(s);
    room.end(T0 + 20000);
    expect(s.stats.sold[item]).toBe(3);
    expect(score()).toEqual({ delivered: 2, finishTick: 6 });
  });

  it('ranks by elapsed ticks, then unfinished progress, sharing ranks on equal scores', () => {
    const { room, ids } = setup(['Amy', 'Ben', 'Kai', 'Jo', 'Ali', 'Zed'], 2);
    const ship = (id: string, when: number) => {
      room.advance(id, when - 1);
      prepareBelt(room.states.get(id)!);
      room.advance(id, when);
    };
    for (const id of ids.slice(0, 5)) ship(id, 1);
    ship(ids[0], 101);
    ship(ids[1], 101);
    ship(ids[2], 102);
    // A rich unfinished factory cannot outrank a finished one.
    room.states.get(ids[3])!.cash += 1_000_000;
    room.end(T0 + 30000);
    const board = room.leaderboard();
    expect(board.map(row => [row.name, row.rank])).toEqual([
      ['Amy', 1], ['Ben', 1], ['Kai', 3], ['Ali', 4], ['Jo', 4], ['Zed', 6],
    ]);
    const csv = resultsCsv(room, board).trimEnd().split('\n');
    expect(csv[1]).toContain('mission_item,mission_target,delivered,finish_seconds');
    expect(csv[2]).toMatch(/,steel_sheet,2,2,10\.1$/);
    expect(csv.at(-1)).toMatch(/,steel_sheet,2,0,$/);
  });

  it('scores the last tick, stops at an early end, and ignores proposed clock skew', () => {
    const { room, ids: [id] } = setup(['Amy'], 1, 3);
    room.advance(id, 29);
    prepareBelt(room.states.get(id)!);
    room.end(T0 + 5000);
    expect(room.leaderboard()[0].mission).toEqual({ delivered: 1, finishTick: 30 });

    const early = setup(['Ben'], 1);
    const other = early.ids[0];
    const move: Action = { type: 'place', machine: 'conveyor', x: 7, y: 2, dir: 0 };
    expect(early.room.act(other, move, 0, T0 + 500).tick).toBe(5);
    expect(early.room.act(other, move, 20, T0 + 500).tick).toBe(5);
    prepareBelt(early.room.states.get(other)!);
    early.room.end(T0 + 500);
    early.room.advance(other, 100); // a reconnect after the host stopped the room
    expect(early.room.leaderboard()[0].mission).toEqual({ delivered: 0, finishTick: null });
  });
});
