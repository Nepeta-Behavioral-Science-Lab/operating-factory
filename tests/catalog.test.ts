import { describe, expect, it } from 'vitest';
import { DEFAULT_DATA } from '../src/engine';

describe('Build panel catalog', () => {
  const machines = Object.values(DEFAULT_DATA.machines);

  it('lists every machine under a known category and floor', () => {
    const cats = new Set(DEFAULT_DATA.categories.map((c) => c.id));
    const floors = new Set(DEFAULT_DATA.floors.map((f) => f.id));
    for (const m of machines) {
      expect(cats.has(m.category), `${m.id} category`).toBe(true);
      expect(floors.has(m.floor ?? 1), `${m.id} floor`).toBe(true);
    }
  });

  it('keeps every tab within the 1-9 number keys', () => {
    for (const c of DEFAULT_DATA.categories) {
      for (const f of DEFAULT_DATA.floors) {
        const n = machines.filter((m) => m.category === c.id && (m.floor ?? 1) === f.id).length;
        expect(n, `${c.id} on floor ${f.id}`).toBeLessThanOrEqual(9);
      }
    }
  });
});
