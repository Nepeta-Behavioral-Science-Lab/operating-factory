import { describe, expect, it } from 'vitest';
import { DEFAULT_DATA, dimsOf } from '../src/engine';
import { machineIconBox } from '../src/client/icons';

describe('rectangular machine artwork', () => {
  const rectangles = Object.keys(DEFAULT_DATA.machines).filter((id) => {
    const { w, h } = dimsOf(DEFAULT_DATA, id, 0);
    return w !== h;
  });

  it('uses the full footprint ratio for every rectangle and both placement orientations', () => {
    expect(rectangles).toHaveLength(13);
    for (const id of rectangles) for (const dir of [0, 1] as const) {
      const { w, h } = dimsOf(DEFAULT_DATA, id, dir);
      const box = machineIconBox(w, h, 26);
      expect(box.width / box.height, id).toBeCloseTo(w / h);
      expect(box.width, id).toBeGreaterThan(0.8 * w * 26);
      expect(box.height, id).toBeGreaterThan(0.8 * h * 26);
      expect(box.orientation, id).toBe(w > h ? 'horizontal' : 'vertical');
    }
  });

  it('keeps square glyphs square and gives placement previews the same aspect ratio', () => {
    const single = machineIconBox(1, 1, 26);
    expect(single.width).toBeCloseTo(24.44);
    expect(single.height).toBeCloseTo(24.44);
    expect(single.orientation).toBeUndefined();
    for (const id of rectangles) {
      const { w, h } = dimsOf(DEFAULT_DATA, id, 0);
      const normal = machineIconBox(w, h, 26);
      const preview = machineIconBox(w, h, 26, 0.65);
      expect(preview.width / preview.height).toBeCloseTo(normal.width / normal.height);
      expect(preview.orientation).toBe(normal.orientation);
    }
  });
});
