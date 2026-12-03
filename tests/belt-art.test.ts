import { describe, expect, it } from 'vitest';
import { DX, DY, type Dir } from '../src/engine';
import { beltTurn, beltItemPosition, cornerSide, DIAGONAL_IN, DIAGONAL_OUT, roundedBelt, machineBeltTurn, quarterBeltTurn } from '../src/client/belt-art';

const directions: Dir[] = [0, 1, 2, 3];

describe('connected belt geometry', () => {
  it('recognizes only single side inputs as corners', () => {
    for (const output of directions) {
      expect(cornerSide(0, output)).toBeNull();
      expect(cornerSide(1 << ((output + 2) % 4), output)).toBeNull();
      for (const input of [(output + 1) % 4, (output + 3) % 4]) {
        expect(cornerSide(1 << input, output)).toBe(input);
        expect(cornerSide((1 << input) | (1 << ((output + 2) % 4)), output)).toBeNull();
      }
      expect(cornerSide(15 ^ (1 << output), output)).toBeNull();
    }
  });

  it('joins alternating turns into one straight diagonal across grid edges', () => {
    for (const cell of [1, 6, 12, 26, 72]) for (const output of directions) {
      for (const input of [(output + 1) % 4, (output + 3) % 4] as Dir[]) {
        const turn = beltTurn(input, output, cell, DIAGONAL_OUT);
        const a = turn.at(0), b = turn.at(1);
        expect(a.x).toBeCloseTo(cell / 2 + DX[input] * cell / 2);
        expect(a.y).toBeCloseTo(cell / 2 + DY[input] * cell / 2);
        expect(b.x).toBeCloseTo(cell / 2 + DX[output] * cell / 2);
        expect(b.y).toBeCloseTo(cell / 2 + DY[output] * cell / 2);
        expect(Math.abs(Math.cos(turn.angle))).toBeCloseTo(Math.SQRT1_2);
        expect(Math.abs(Math.sin(turn.angle))).toBeCloseTo(Math.SQRT1_2);
        const next = ((input + 2) % 4) as Dir;
        const following = beltTurn(((output + 2) % 4) as Dir, next, cell, DIAGONAL_IN);
        const entry = following.at(0);
        expect(entry.x + DX[output] * cell).toBeCloseTo(b.x);
        expect(entry.y + DY[output] * cell).toBeCloseTo(b.y);
        expect(Math.cos(entry.a)).toBeCloseTo(Math.cos(b.a));
        expect(Math.sin(entry.a)).toBeCloseTo(Math.sin(b.a));

        const middle = beltTurn(input, output, cell, DIAGONAL_IN | DIAGONAL_OUT);
        const mid = middle.at(0.5);
        expect(mid.x).toBeCloseTo((a.x + b.x) / 2);
        expect(mid.y).toBeCloseTo((a.y + b.y) / 2);
      }
    }
  });

  it('rounds the entry and exit toward their straight belts', () => {
    for (const output of directions) {
      for (const input of [(output + 1) % 4, (output + 3) % 4] as Dir[]) {
        const entry = beltTurn(input, output, 26, DIAGONAL_OUT);
        const exit = beltTurn(input, output, 26, DIAGONAL_IN);
        expect(Math.cos(entry.at(0).a)).toBeCloseTo(-DX[input]);
        expect(Math.sin(entry.at(0).a)).toBeCloseTo(-DY[input]);
        expect(Math.cos(exit.at(1).a)).toBeCloseTo(DX[output]);
        expect(Math.sin(exit.at(1).a)).toBeCloseTo(DY[output]);
        const mid = entry.at(0.5);
        expect(Math.hypot(mid.x - (entry.startX + entry.endX) / 2, mid.y - (entry.startY + entry.endY) / 2))
          .toBeGreaterThan(1);
      }
    }
  });

  it('keeps the complete waiting item inside straight and turning belt cells', () => {
    for (const cell of [1, 6, 12, 26, 72]) for (const direction of directions) {
      const turns = [null, ...[(direction + 1) % 4, (direction + 3) % 4]
        .map((input) => beltTurn(input as Dir, direction, cell))];
      for (const turn of turns) for (const fraction of [0, 0.5, 1]) {
        const p = beltItemPosition(fraction, direction, cell, turn, true);
        const halfItem = cell * 0.36;
        expect(p.x - halfItem).toBeGreaterThanOrEqual(0);
        expect(p.y - halfItem).toBeGreaterThanOrEqual(0);
        expect(p.x + halfItem).toBeLessThanOrEqual(cell);
        expect(p.y + halfItem).toBeLessThanOrEqual(cell);
      }
    }
  });

  it('shares positions and tangents across both rounded ends of a slope', () => {
    const cell = 26;
    for (const travel of directions) {
      const back = ((travel + 2) % 4) as Dir;
      for (const bend of [-1, 1] as const) {
        const turnDirection = ((travel + bend + 4) % 4) as Dir;
        const approach = roundedBelt(back, travel, cell, [0, bend]).turn;
        const rise = roundedBelt(back, turnDirection, cell, [bend, 0]).turn;
        const descent = roundedBelt(back, turnDirection, cell, [0, bend]).turn;
        const departure = roundedBelt(((turnDirection + 2) % 4) as Dir, turnDirection, cell, [bend, 0]).turn;

        for (const [first, second, edge] of [[approach, rise, travel], [descent, departure, turnDirection]] as const) {
          const exit = first.at(1), entry = second.at(0);
          expect(exit.x).toBeCloseTo(entry.x + DX[edge] * cell);
          expect(exit.y).toBeCloseTo(entry.y + DY[edge] * cell);
          expect(Math.cos(exit.a)).toBeCloseTo(Math.cos(entry.a));
          expect(Math.sin(exit.a)).toBeCloseTo(Math.sin(entry.a));
          const before = first.at(0.9), after = second.at(0.1);
          expect(Math.sin(exit.a - before.a) * bend).toBeGreaterThan(0);
          expect(Math.sin(after.a - entry.a) * bend).toBeGreaterThan(0);
        }
      }
    }
  });

  it('matches the seams of both machine approaches in every orientation', () => {
    for (const cell of [12, 18, 26, 72]) for (const output of directions) {
      for (const input of [(output + 1) % 4, (output + 3) % 4] as Dir[]) {
        const travel = ((input + 2) % 4) as Dir;
        const rear = ((output + 2) % 4) as Dir;
        const diagonal = beltTurn(input, output, cell, DIAGONAL_IN | DIAGONAL_OUT).at(1);
        for (const [approach, terminal] of [
          [machineBeltTurn(cell, input, output, true).turn, machineBeltTurn(cell, input, output, false).turn],
          [quarterBeltTurn(cell, rear, travel).turn, quarterBeltTurn(cell, input, output).turn],
        ]) {
          const seam = approach.at(1), entry = terminal.at(0);
          const mouth = terminal.at(1);
          expect(seam.x).toBeCloseTo(entry.x + DX[travel] * cell);
          expect(seam.y).toBeCloseTo(entry.y + DY[travel] * cell);
          expect(Math.sin(seam.a - entry.a)).toBeCloseTo(0);
          expect(Math.cos(seam.a - entry.a)).toBeCloseTo(1);
          expect(mouth.x).toBeCloseTo((1 + DX[output]) * cell / 2);
          expect(mouth.y).toBeCloseTo((1 + DY[output]) * cell / 2);
          expect(Math.cos(mouth.a)).toBeCloseTo(DX[output]);
          expect(Math.sin(mouth.a)).toBeCloseTo(DY[output]);
        }
        const approach = machineBeltTurn(cell, input, output, true).turn;
        const start = approach.at(0);
        expect(diagonal.x).toBeCloseTo(start.x + DX[output] * cell);
        expect(diagonal.y).toBeCloseTo(start.y + DY[output] * cell);
        expect(Math.cos(diagonal.a - start.a)).toBeCloseTo(1);
        expect(Math.sin(diagonal.a - start.a)).toBeCloseTo(0);
        const compact = quarterBeltTurn(cell, rear, travel).turn.at(0);
        expect(Math.cos(compact.a)).toBeCloseTo(DX[output]);
        expect(Math.sin(compact.a)).toBeCloseTo(DY[output]);
      }
    }
  });

  it('parks stopped diagonal cargo over its rail band', () => {
    for (const cell of [1, 6, 12, 26, 72]) for (const direction of directions) {
      for (const input of [(direction + 1) % 4, (direction + 3) % 4] as Dir[]) {
        for (let joins = 0; joins < 4; joins++) {
          const turn = beltTurn(input, direction, cell, joins);
          const p = beltItemPosition(1, direction, cell, turn, true);
          const mid = turn.at(0.5);
          const distance = Math.hypot(p.x - mid.x, p.y - mid.y);
          expect(distance).toBeLessThanOrEqual(cell * 0.32);
        }
      }
    }
  });

  it('keeps side-only junction cargo on the outgoing arm', () => {
    for (const direction of directions) for (const fraction of [0, 0.2, 0.5, 0.8, 1]) {
      const p = beltItemPosition(fraction, direction, 26, null, false, true);
      const distance = Math.max(0, fraction - 0.5) * 26;
      expect(p.x).toBeCloseTo(13 + DX[direction] * distance);
      expect(p.y).toBeCloseTo(13 + DY[direction] * distance);
    }
  });

  it('preserves moving cargo positions through connected edges', () => {
    for (const direction of directions) {
      const p = beltItemPosition(1, direction, 26, null, false);
      expect(p.x).toBeCloseTo(13 + DX[direction] * 13);
      expect(p.y).toBeCloseTo(13 + DY[direction] * 13);
      for (const input of [(direction + 1) % 4, (direction + 3) % 4] as Dir[]) {
        const turn = beltTurn(input, direction, 26);
        expect(beltItemPosition(0.4, direction, 26, turn, false)).toEqual(turn.at(0.4));
      }
    }
  });
});
