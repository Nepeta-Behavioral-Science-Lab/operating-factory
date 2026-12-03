import { DX, DY, type Dir } from '../engine';

export const BELT_RAIL_HALF_WIDTH = 0.32;
export const BELT_PAPER_HALF_WIDTH = 0.24;

export interface BeltTurn {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  angle: number;
  at(t: number): { x: number; y: number; a: number };
}

export function cornerSide(inputs: number, output: Dir): Dir | null {
  for (let side = 0; side < 4; side++) {
    if (inputs === (1 << side) && side !== output && side !== (output + 2) % 4) return side as Dir;
  }
  return null;
}

// A continuing diagonal meets the grid edge obliquely, so its opening on that edge is wider.
export const DIAGONAL_IN = 1;
export const DIAGONAL_OUT = 2;

function turnPath(input: Dir, output: Dir, cell: number, joins: number, offset = 0) {
  const half = cell / 2;
  const inOffset = offset * (joins & DIAGONAL_IN ? Math.SQRT2 : 1);
  const outOffset = offset * (joins & DIAGONAL_OUT ? Math.SQRT2 : 1);
  const sx = half + DX[input] * half + DY[input] * inOffset;
  const sy = half + DY[input] * half - DX[input] * inOffset;
  const ex = half + DX[output] * half - DY[output] * outOffset;
  const ey = half + DY[output] * half + DX[output] * outOffset;
  const angle = Math.atan2(DY[output] - DY[input], DX[output] - DX[input]);
  const startAngle = joins & DIAGONAL_IN ? angle : Math.atan2(-DY[input], -DX[input]);
  const endAngle = joins & DIAGONAL_OUT ? angle : Math.atan2(DY[output], DX[output]);
  const reach = Math.hypot(ex - sx, ey - sy) / 3;
  const ax = Math.cos(startAngle) * reach;
  const ay = Math.sin(startAngle) * reach;
  const bx = Math.cos(endAngle) * reach;
  const by = Math.sin(endAngle) * reach;
  return { sx, sy, ex, ey, ax, ay, bx, by, angle, startAngle, endAngle };
}

function turnBand(input: Dir, output: Dir, cell: number, joins: number, halfWidth: number): Path2D {
  const left = turnPath(input, output, cell, joins, -halfWidth);
  const right = turnPath(input, output, cell, joins, halfWidth);
  const band = new Path2D();
  band.moveTo(left.sx, left.sy);
  band.bezierCurveTo(left.sx + left.ax, left.sy + left.ay, left.ex - left.bx, left.ey - left.by, left.ex, left.ey);
  band.lineTo(right.ex, right.ey);
  band.bezierCurveTo(right.ex - right.bx, right.ey - right.by, right.sx + right.ax, right.sy + right.ay, right.sx, right.sy);
  band.closePath();
  return band;
}

/** Round into cardinal neighbours and continue straight through matching diagonals. */
export function beltTurn(input: Dir, output: Dir, cell: number, joins = 0): BeltTurn {
  const { sx, sy, ex, ey, ax, ay, bx, by, angle, startAngle, endAngle } = turnPath(input, output, cell, joins);
  return {
    startX: sx, startY: sy, endX: ex, endY: ey, angle,
    at(t) {
      if (joins === (DIAGONAL_IN | DIAGONAL_OUT)) {
        return { x: sx + (ex - sx) * t, y: sy + (ey - sy) * t, a: angle };
      }
      // Motion marks can extend past the span. Continue along the endpoint tangent.
      if (t <= 0) return { x: sx + 3 * t * ax, y: sy + 3 * t * ay, a: startAngle };
      if (t >= 1) return { x: ex + 3 * (t - 1) * bx, y: ey + 3 * (t - 1) * by, a: endAngle };
      const u = 1 - t;
      const x = u * u * (u * sx + 3 * t * (sx + ax)) + t * t * (3 * u * (ex - bx) + t * ex);
      const y = u * u * (u * sy + 3 * t * (sy + ay)) + t * t * (3 * u * (ey - by) + t * ey);
      const dx = u * u * ax + 2 * u * t * (ex - bx - sx - ax) + t * t * bx;
      const dy = u * u * ay + 2 * u * t * (ey - by - sy - ay) + t * t * by;
      return { x, y, a: Math.atan2(dy, dx) };
    },
  };
}

type Bend = -1 | 0 | 1;
export type BeltBends = readonly [entry: Bend, exit: Bend];

interface Fillet {
  cx: number;
  cy: number;
  start: number;
  end: number;
  direction: Bend;
}

function fillet(x: number, y: number, heading: number, direction: Bend, radius: number): Fillet {
  const reach = radius * Math.tan(Math.PI / 8);
  return {
    cx: x - reach * Math.cos(heading) - direction * radius * Math.sin(heading),
    cy: y - reach * Math.sin(heading) + direction * radius * Math.cos(heading),
    start: heading - direction * Math.PI / 2,
    end: heading - direction * Math.PI / 4,
    direction,
  };
}

/** Both tiles draw the same circle at their shared edge. Each canvas clips its own half. */
export function roundedBelt(input: Dir, output: Dir, cell: number, [entry, exit]: BeltBends) {
  const half = cell / 2;
  const radius = cell * 0.65;
  const sx = half + DX[input] * half, sy = half + DY[input] * half;
  const ex = half + DX[output] * half, ey = half + DY[output] * half;
  const angle = Math.atan2(ey - sy, ex - sx);
  const start = entry ? fillet(sx, sy, angle - entry * Math.PI / 4, entry, radius) : null;
  const end = exit ? fillet(ex, ey, angle, exit, radius) : null;
  function point(arc: Fillet, a: number) {
    return { x: arc.cx + radius * Math.cos(a), y: arc.cy + radius * Math.sin(a), a: a + arc.direction * Math.PI / 2 };
  }
  const first = start ? point(start, start.end) : { x: sx, y: sy, a: angle };
  const last = end ? point(end, end.start) : { x: ex, y: ey, a: angle };
  const middleLength = Math.hypot(last.x - first.x, last.y - first.y);
  const halfArc = radius * Math.PI / 8;
  const entryLength = start ? halfArc : 0;
  const distance = entryLength + middleLength + (end ? halfArc : 0);
  const dx = Math.cos(angle), dy = Math.sin(angle);

  const turn: BeltTurn = {
    startX: sx, startY: sy, endX: ex, endY: ey, angle,
    at(t) {
      const position = t * distance;
      if (start && position < entryLength) {
        return point(start, (start.start + start.end) / 2 + entry * position / radius);
      }
      if (end && position > entryLength + middleLength) {
        return point(end, end.start + exit * (position - entryLength - middleLength) / radius);
      }
      return { x: first.x + dx * (position - entryLength), y: first.y + dy * (position - entryLength), a: angle };
    },
  };

  function band(halfWidth: number): Path2D {
    const path = new Path2D();
    function edge(width: number, reverse: boolean) {
      const initial = reverse ? end : start;
      const terminal = reverse ? start : end;
      const direction = reverse ? -1 : 1;
      const reach = cell / 2;

      function tip(arc: Fillet | null, x: number, y: number, before: boolean) {
        if (!arc) {
          const extension = (before ? -direction : direction) * reach;
          return { x: x + dx * extension - dy * width, y: y + dy * extension + dx * width };
        }
        const a = before !== reverse ? arc.start : arc.end;
        const tangent = a + arc.direction * Math.PI / 2;
        const extension = (before ? -direction : direction) * reach;
        const railRadius = radius - arc.direction * width;
        return {
          x: arc.cx + railRadius * Math.cos(a) + extension * Math.cos(tangent),
          y: arc.cy + railRadius * Math.sin(a) + extension * Math.sin(tangent),
        };
      }

      const from = tip(initial, reverse ? ex : sx, reverse ? ey : sy, true);
      const to = tip(terminal, reverse ? sx : ex, reverse ? sy : ey, false);
      if (reverse) path.lineTo(from.x, from.y);
      else path.moveTo(from.x, from.y);

      // The rail can enter a neighbouring tile before its centerline does. Extend the
      // tangent at both ends so a shared circle has the same clipped outline on each tile.
      for (const arc of [initial, terminal]) {
        if (!arc) continue;
        path.arc(arc.cx, arc.cy, radius - arc.direction * width,
          reverse ? arc.end : arc.start, reverse ? arc.start : arc.end,
          reverse ? arc.direction > 0 : arc.direction < 0);
      }
      path.lineTo(to.x, to.y);
    }
    edge(halfWidth, false);
    edge(-halfWidth, true);
    path.closePath();
    return path;
  }
  return { turn, band };
}

export type MachineBeltCurve = 'quarter' | 'shared-entry' | 'shared-exit';

/** Round from the straight diagonal to a centered port over the last two tiles. */
export function machineBeltTurn(cell: number, input: Dir, output: Dir, approach: boolean) {
  const { sx: entryX, sy: entryY, ex, ey, angle, endAngle } = turnPath(input, output, cell, DIAGONAL_IN);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const extension = cell * 0.36;
  const sx = entryX - dx * extension, sy = entryY - dy * extension;
  const offsetX = approach ? -DX[input] * cell : 0;
  const offsetY = approach ? -DY[input] * cell : 0;
  const bend = output === (input + 3) % 4 ? 1 : -1;
  const normal = bend * Math.PI / 2;
  const entryTurn = Math.PI / 12;
  const exitTurn = entryTurn + Math.PI / 4;
  const middle = angle - bend * entryTurn;

  // In diagonal coordinates the straight between the arcs cancels their
  // sideways displacement. Both arcs can then use the same full-width rails.
  const tangentRatio = (2 * Math.cos(entryTurn) - 1 - Math.SQRT1_2) / Math.sin(entryTurn);
  const radius = Math.hypot(ex - sx, ey - sy) /
    (2 * Math.sin(entryTurn) + Math.SQRT1_2 + tangentRatio * Math.cos(entryTurn));
  const firstLength = radius * entryTurn;
  const lastStart = firstLength + radius * tangentRatio;
  const length = lastStart + radius * exitTurn;
  const first: Fillet = {
    cx: sx + bend * radius * Math.sin(angle), cy: sy - bend * radius * Math.cos(angle),
    start: angle + normal, end: middle + normal, direction: bend === 1 ? -1 : 1,
  };
  const last: Fillet = {
    cx: ex - bend * radius * Math.sin(endAngle), cy: ey + bend * radius * Math.cos(endAngle),
    start: middle - normal, end: middle - normal + bend * exitTurn, direction: bend,
  };
  const midX = first.cx + radius * Math.cos(first.end), midY = first.cy + radius * Math.sin(first.end);

  function point(s: number) {
    if (s <= 0) return { x: sx + s * dx, y: sy + s * dy, a: angle };
    if (s >= length) return {
      x: ex + (s - length) * DX[output], y: ey + (s - length) * DY[output], a: endAngle,
    };
    if (s >= firstLength && s < lastStart) return {
      x: midX + (s - firstLength) * Math.cos(middle), y: midY + (s - firstLength) * Math.sin(middle), a: middle,
    };
    const arc = s < firstLength ? first : last;
    const a = arc.start + arc.direction * (arc === first ? s : s - lastStart) / radius;
    return { x: arc.cx + radius * Math.cos(a), y: arc.cy + radius * Math.sin(a), a: a + arc.direction * Math.PI / 2 };
  }

  let lo = 0, hi = length;
  for (let i = 0; i < 26; i++) {
    const s = (lo + hi) / 2;
    const p = point(s);
    if ((p.x - entryX) * DX[input] + (p.y - entryY) * DY[input] > 0) lo = s;
    else hi = s;
  }
  const seam = (lo + hi) / 2;
  const start = approach ? extension - cell * Math.SQRT1_2 : seam;
  const end = approach ? seam : length;
  const a = point(start), b = point(end);
  const turn: BeltTurn = {
    startX: a.x + offsetX, startY: a.y + offsetY, endX: b.x + offsetX, endY: b.y + offsetY, angle,
    at(t) {
      const p = point(start + t * (end - start));
      return { x: p.x + offsetX, y: p.y + offsetY, a: p.a };
    },
  };

  function band(halfWidth: number): Path2D {
    const path = new Path2D();
    for (const reverse of [false, true]) {
      const width = reverse ? halfWidth : -halfWidth;
      const from = point(reverse ? length + cell : -cell);
      path.lineTo(from.x + offsetX - width * Math.sin(from.a), from.y + offsetY + width * Math.cos(from.a));
      for (const arc of reverse ? [last, first] : [first, last]) {
        path.arc(arc.cx + offsetX, arc.cy + offsetY, radius - arc.direction * width,
          reverse ? arc.end : arc.start, reverse ? arc.start : arc.end,
          reverse ? arc.direction > 0 : arc.direction < 0);
      }
      const to = point(reverse ? -cell : length + cell);
      path.lineTo(to.x + offsetX - width * Math.sin(to.a), to.y + offsetY + width * Math.cos(to.a));
    }
    path.closePath();
    return path;
  }
  return { turn, band };
}

/** Make a compact turn when the approach enters squarely from a straight belt or port. */
export function quarterBeltTurn(cell: number, input: Dir, output: Dir) {
  const { sx, sy, ex, ey, angle, startAngle, endAngle } = turnPath(input, output, cell, 0);
  const radius = cell / 2;
  const cx = sx + DX[output] * radius, cy = sy + DY[output] * radius;
  const direction = output === (input + 3) % 4 ? 1 : -1;
  const from = startAngle - direction * Math.PI / 2;
  const to = from + direction * Math.PI / 2;
  const length = radius * Math.PI / 2;
  const turn: BeltTurn = {
    startX: sx, startY: sy, endX: ex, endY: ey, angle,
    at(t) {
      if (t <= 0) return { x: sx - DX[input] * t * length, y: sy - DY[input] * t * length, a: startAngle };
      if (t >= 1) return { x: ex + DX[output] * (t - 1) * length, y: ey + DY[output] * (t - 1) * length, a: endAngle };
      const a = from + direction * t * Math.PI / 2;
      return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a), a: a + direction * Math.PI / 2 };
    },
  };
  function band(width: number): Path2D {
    const path = new Path2D();
    path.arc(cx, cy, radius + width, from, to, direction < 0);
    path.arc(cx, cy, radius - width, to, from, direction > 0);
    path.closePath();
    return path;
  }
  return { turn, band };
}

/** Waiting goods stay fully inside their cell, including at the end of a bend. */
export function beltItemPosition(
  fraction: number, direction: Dir, cell: number, turn: BeltTurn | null, waiting: boolean, centerStart = false,
): { x: number; y: number } {
  const travel = waiting && turn ? 0.5 : centerStart ? Math.max(0.5, fraction) : fraction;
  const p = turn ? turn.at(travel) : {
    x: cell / 2 + DX[direction] * (travel - 0.5) * cell,
    y: cell / 2 + DY[direction] * (travel - 0.5) * cell,
  };
  if (!waiting) return p;
  const margin = Math.min(0.5, cell * 0.02);
  const inset = cell * 0.36 + margin;
  return {
    x: Math.max(inset, Math.min(cell - inset, p.x)),
    y: Math.max(inset, Math.min(cell - inset, p.y)),
  };
}

export interface BeltTile {
  canvas: HTMLCanvasElement;
  clip: Path2D;
  turn: BeltTurn | null;
  centerStart: boolean;
  straight: boolean;
}

let cacheStyle = '';
const tiles = new Map<string, BeltTile>();

/** At one zoom/theme, belt shapes and jam states share small cached surfaces. */
export function beltTile(
  cell: number, inputs: number, output: Dir, connected: boolean,
  paper: string, rail: string, jammed: boolean, joins = 0, bends?: BeltBends, machineCurve?: MachineBeltCurve,
): BeltTile {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const style = [cell, scale, paper, rail].join('|');
  if (style !== cacheStyle) {
    tiles.clear();
    cacheStyle = style;
  }
  const key = [inputs, output, Number(connected), Number(jammed), joins, bends?.[0] ?? 0, bends?.[1] ?? 0, machineCurve].join(':');
  const cached = tiles.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.ceil(cell * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width / cell, canvas.height / cell);
  const half = cell / 2;
  const inner = cell * BELT_PAPER_HALF_WIDTH;
  const side = cornerSide(inputs, output);
  const rear = ((output + 2) % 4) as Dir;
  const straight = inputs === 0 || inputs === (1 << rear);
  let curves = bends ? roundedBelt(side ?? rear, output, cell, bends) : null;
  if (side !== null) {
    if (machineCurve === 'quarter') curves = quarterBeltTurn(cell, side, output);
    else if (machineCurve === 'shared-exit') curves = machineBeltTurn(cell, side, output, false);
    else if (machineCurve === 'shared-entry') curves = machineBeltTurn(cell, rear, ((side + 2) % 4) as Dir, true);
  }
  const turn = curves?.turn ?? (side === null ? null : beltTurn(side, output, cell, joins));
  const path = new Path2D();
  const clip = curves?.band(inner) ?? (side === null ? new Path2D() : turnBand(side, output, cell, joins, inner));
  const ports = (inputs || (1 << rear)) | (1 << output);
  if (curves || side !== null) {
    ctx.fillStyle = rail;
    ctx.fill(curves?.band(cell * BELT_RAIL_HALF_WIDTH) ?? turnBand(side!, output, cell, joins, cell * BELT_RAIL_HALF_WIDTH));
    ctx.fillStyle = paper;
    ctx.fill(clip);
    if (jammed) {
      ctx.fillStyle = 'rgba(200,70,61,0.35)';
      ctx.fill(clip);
    }
  } else {
    clip.rect(half - inner, half - inner, inner * 2, inner * 2);
    for (let d = 0; d < 4; d++) {
      if (!(ports & (1 << d))) continue;
      path.moveTo(half, half);
      path.lineTo(half + DX[d] * half, half + DY[d] * half);
      const x = DX[d] < 0 ? 0 : half - (DX[d] === 0 ? inner : 0);
      const y = DY[d] < 0 ? 0 : half - (DY[d] === 0 ? inner : 0);
      clip.rect(x, y, DX[d] === 0 ? inner * 2 : half, DY[d] === 0 ? inner * 2 : half);
    }
    ctx.lineCap = 'butt';
    ctx.strokeStyle = rail;
    ctx.lineWidth = cell * BELT_RAIL_HALF_WIDTH * 2;
    ctx.stroke(path);
    ctx.strokeStyle = paper;
    ctx.lineWidth = inner * 2;
    ctx.stroke(path);
    if (jammed) {
      ctx.strokeStyle = 'rgba(200,70,61,0.35)';
      ctx.stroke(path);
    }
  }
  // A crossbar closes only a disconnected mouth. Joined edges run flush to the next tile.
  const caps = (inputs ? 0 : 1 << rear) | (connected ? 0 : 1 << output);
  const capWidth = Math.max(0.8, cell * 0.045);
  ctx.strokeStyle = rail;
  ctx.lineWidth = capWidth;
  for (let d = 0; d < 4; d++) {
    if (!(caps & (1 << d))) continue;
    const x = half + DX[d] * (half - capWidth / 2);
    const y = half + DY[d] * (half - capWidth / 2);
    ctx.beginPath();
    ctx.moveTo(x - DY[d] * cell * BELT_RAIL_HALF_WIDTH, y + DX[d] * cell * BELT_RAIL_HALF_WIDTH);
    ctx.lineTo(x + DY[d] * cell * BELT_RAIL_HALF_WIDTH, y - DX[d] * cell * BELT_RAIL_HALF_WIDTH);
    ctx.stroke();
  }
  const centerStart = turn === null && inputs !== 0 && !(inputs & (1 << rear));
  const tile = { canvas, clip, turn, centerStart, straight: straight && !curves };
  tiles.set(key, tile);
  return tile;
}
