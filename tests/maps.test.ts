import { describe, expect, it } from 'vitest';
import { DEFAULT_DATA as data, FREE_MAPS, applyAction, createGame, validateMap } from '../src/engine';

describe('free-play maps', () => {
  it('have unique ids', () => {
    expect(new Set(FREE_MAPS.map((m) => m.map.id)).size).toBe(FREE_MAPS.length);
  });

  describe.each(FREE_MAPS.map((m) => [m.map.id, m.map] as const))('%s', (_id, map) => {
    const blocked = new Set(map.blocked.map((b) => `${b.x},${b.y}`));
    const open = (x: number, y: number) => x >= 0 && y >= 0 && x < map.width && y < map.height && !blocked.has(`${x},${y}`);

    it('is valid', () => {
      expect(validateMap(map, Object.keys(data.items))).toEqual([]);
    });

    it('has one connected floor', () => {
      const all: string[] = [];
      for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (open(x, y)) all.push(`${x},${y}`);
      const seen = new Set([all[0]]);
      const queue = [all[0]];
      while (queue.length) {
        const [x, y] = queue.pop()!.split(',').map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = `${x + dx},${y + dy}`;
          if (open(x + dx, y + dy) && !seen.has(k)) {
            seen.add(k);
            queue.push(k);
          }
        }
      }
      expect(seen.size).toBe(all.length);
    });

    it('lets an extractor sit fully on every raw material', () => {
      for (const item of new Set(map.deposits.map((d) => d.item))) {
        const s = createGame(map, 1, { openMap: true });
        s.cash = 1e6;
        const ok = map.deposits.filter((d) => d.item === item).some((d) => applyAction(s, data, { type: 'place', machine: 'extractor', x: d.x, y: d.y, dir: 0 }).ok);
        expect(ok, item).toBe(true);
      }
    });

    it('starts with steel scrap on the floor that is open before any area is bought', () => {
      const s = createGame(map, 1, {});
      s.cash = 1e6;
      const ok = map.deposits.filter((d) => d.item === 'steel_scrap')
        .some((d) => applyAction(s, data, { type: 'place', machine: 'extractor', x: d.x, y: d.y, dir: 0 }).ok);
      expect(ok).toBe(true);
    });

    it('can afford a first metal line', () => {
      const m = data.machines;
      const line = m.extractor.cost + m.melter.cost + m.roller.cost + m.sales_dock.cost + 12 * m.conveyor.cost;
      expect(map.startCash).toBeGreaterThanOrEqual(line);
    });
  });
});
