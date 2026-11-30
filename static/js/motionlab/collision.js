// Contact detection for circles and boxes. Pure functions, no state.
// Bodies here are the engine's internal records: { shape: 'circle'|'box', x, y, radius, width, height, angle }.
// angle is in radians, counterclockwise; a missing or zero angle means an axis-aligned box. Untilted pairs use the
// original axis-aligned code paths below, so scenes without rotation give exactly the same results as before.
//
// Convention for every contact: { nx, ny, depth }
//   - (nx, ny) is a unit normal pointing FROM the first body TO the second (for the floor: from the floor up, (0, 1)).
//   - depth > 0 is the penetration along that normal. Touching (depth exactly 0) is NOT a contact.
//   - Swapping the bodies negates the normal and keeps the depth.
// Degenerate cases (documented in docs/CONTRACT.md):
//   - Coincident circle centers: normal (0, 1), depth rA + rB.
//   - Box-box: separate along the axis of least overlap; an exact tie picks y. A zero center offset on the
//     chosen axis points +x / +y.
//   - Circle center inside a box: push out through the nearest face, depth = radius + distance to that face;
//     a tie between x and y faces picks y; a zero offset points +x / +y.

import { DT, FLOOR_Y } from './contract.js';

/** True for a box whose angle is not zero (circles look the same at every angle). */
export const isTilted = (b) => b.shape === 'box' && Boolean(b.angle);

/** Half extents { hx, hy } of a body's axis-aligned bounding box (radius for circles). */
export function halfExtents(b) {
  if (b.shape === 'circle') return { hx: b.radius, hy: b.radius };
  const hw = b.width / 2;
  const hh = b.height / 2;
  if (!b.angle) return { hx: hw, hy: hh };
  const c = Math.abs(Math.cos(b.angle));
  const s = Math.abs(Math.sin(b.angle));
  return { hx: hw * c + hh * s, hy: hw * s + hh * c };
}

const sign = (v) => (v < 0 ? -1 : 1); // zero counts as positive

function circleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const r = a.radius + b.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  const d = Math.sqrt(d2);
  return d === 0 ? { nx: 0, ny: 1, depth: r } : { nx: dx / d, ny: dy / d, depth: r - d };
}

function boxBox(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const ox = a.width / 2 + b.width / 2 - Math.abs(dx);
  const oy = a.height / 2 + b.height / 2 - Math.abs(dy);
  if (ox <= 0 || oy <= 0) return null;
  return ox < oy ? { nx: sign(dx), ny: 0, depth: ox } : { nx: 0, ny: sign(dy), depth: oy };
}

/** a is a box, b is a circle. */
function boxCircle(a, b) {
  const hw = a.width / 2;
  const hh = a.height / 2;
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  if (Math.abs(rx) <= hw && Math.abs(ry) <= hh) {
    const fx = hw - Math.abs(rx); // distance from the center to the nearest x face
    const fy = hh - Math.abs(ry);
    return fx < fy ? { nx: sign(rx), ny: 0, depth: b.radius + fx } : { nx: 0, ny: sign(ry), depth: b.radius + fy };
  }
  // Center outside: vector from the closest point on the box to the center (never zero here).
  const dx = rx - Math.max(-hw, Math.min(hw, rx));
  const dy = ry - Math.max(-hh, Math.min(hh, ry));
  const d2 = dx * dx + dy * dy;
  if (d2 >= b.radius * b.radius) return null;
  const d = Math.sqrt(d2);
  return { nx: dx / d, ny: dy / d, depth: b.radius - d };
}

/** Contact from body a to body b, or null if they do not overlap. */
export function contactBetween(a, b) {
  if (isTilted(a) || isTilted(b)) {
    const m = contactManifold(a, b);
    return m && { nx: m.nx, ny: m.ny, depth: m.depth };
  }
  if (a.shape === 'circle' && b.shape === 'circle') return circleCircle(a, b);
  if (a.shape === 'box' && b.shape === 'box') return boxBox(a, b);
  if (a.shape === 'box') return boxCircle(a, b);
  const c = boxCircle(b, a);
  return c && { nx: -c.nx, ny: -c.ny, depth: c.depth };
}

/** Contact from the floor (y = FLOOR_Y, infinitely thick below) up to body b, or null. */
export function floorContact(b) {
  const depth = FLOOR_Y - (b.y - halfExtents(b).hy);
  return depth > 0 ? { nx: 0, ny: 1, depth } : null;
}

/**
 * Largest relative speed (m/s) at which a and b are guaranteed not to tunnel through each other or resolve the
 * wrong way: per step, the relative displacement must stay below the smallest half extent of either body.
 * The floor is an infinite half-plane and cannot be tunneled through.
 */
export function maxSafeRelativeSpeed(a, b) {
  const ea = halfExtents(a);
  const eb = halfExtents(b);
  return Math.min(ea.hx, ea.hy, eb.hx, eb.hy) / DT;
}

// ---------- Contact manifolds (rotation) ----------
// A manifold is { nx, ny, depth, points: [{ x, y, depth }] }: the same normal and depth convention as above, plus one
// or two world contact points, which the solver needs to turn a push into a spin. Boxes may be tilted.

/** The two local axes of a box as unit vectors, each with its half extent h. */
function boxAxes(b) {
  const c = Math.cos(b.angle || 0);
  const s = Math.sin(b.angle || 0);
  return [{ x: c, y: s, h: b.width / 2 }, { x: -s, y: c, h: b.height / 2 }];
}

/** Half the length of box b's shadow on a unit axis. */
function shadow(b, ax) {
  const [u, v] = boxAxes(b);
  return u.h * Math.abs(u.x * ax.x + u.y * ax.y) + v.h * Math.abs(v.x * ax.x + v.y * ax.y);
}

/** Corners of a box in world coordinates, counterclockwise. */
export function boxCorners(b) {
  const [u, v] = boxAxes(b);
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => ({
    x: b.x + i * u.x * u.h + j * v.x * v.h,
    y: b.y + i * u.y * u.h + j * v.y * v.h,
  }));
}

/** Keep the part of segment p1-p2 where (p - origin)·t <= limit. */
function clipSegment(points, origin, t, limit) {
  const [p1, p2] = points;
  const d1 = (p1.x - origin.x) * t.x + (p1.y - origin.y) * t.y - limit;
  const d2 = (p2.x - origin.x) * t.x + (p2.y - origin.y) * t.y - limit;
  const out = [];
  if (d1 <= 0) out.push(p1);
  if (d2 <= 0) out.push(p2);
  if (d1 * d2 < 0) {
    const k = d1 / (d1 - d2);
    out.push({ x: p1.x + k * (p2.x - p1.x), y: p1.y + k * (p2.y - p1.y) });
  }
  return out;
}

/** Box-box with either box tilted: separating axis test, then clip the incident face against the reference face. */
function boxBoxManifold(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let best = null;
  for (const [ref, inc] of [[a, b], [b, a]]) {
    const axes = boxAxes(ref);
    for (let k = 0; k < 2; k++) {
      const ax = axes[k];
      const d = dx * ax.x + dy * ax.y;
      const depth = ax.h + shadow(inc, ax) - Math.abs(d);
      if (depth <= 0) return null;
      if (!best || depth < best.depth - 1e-9) {
        const sgn = sign(d);
        best = { depth, nx: ax.x * sgn, ny: ax.y * sgn, ref, inc, ax, side: axes[1 - k] };
      }
    }
  }
  const { ref, inc, ax, side } = best;
  // Reference normal points from the reference box towards the incident box.
  const flip = ref === a ? 1 : -1;
  const n = { x: best.nx * flip, y: best.ny * flip };
  // Incident face: the face of the other box that faces the reference normal most directly.
  const incAxes = boxAxes(inc);
  let face = null;
  for (let k = 0; k < 2; k++) {
    for (const sg of [1, -1]) {
      const fx = incAxes[k].x * sg;
      const fy = incAxes[k].y * sg;
      const dot = fx * n.x + fy * n.y;
      if (!face || dot < face.dot) face = { dot, fx, fy, h: incAxes[k].h, k };
    }
  }
  const other = incAxes[1 - face.k];
  const cx = inc.x + face.fx * face.h;
  const cy = inc.y + face.fy * face.h;
  let pts = [
    { x: cx + other.x * other.h, y: cy + other.y * other.h },
    { x: cx - other.x * other.h, y: cy - other.y * other.h },
  ];
  const origin = { x: ref.x, y: ref.y };
  pts = clipSegment(pts, origin, side, side.h);
  if (pts.length === 2) pts = clipSegment(pts, origin, { x: -side.x, y: -side.y }, side.h);
  const points = [];
  for (const p of pts) {
    const sep = (p.x - ref.x) * n.x + (p.y - ref.y) * n.y - ax.h;
    if (sep < 0) points.push({ x: p.x, y: p.y, depth: -sep });
  }
  if (points.length === 0) points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, depth: best.depth });
  return { nx: best.nx, ny: best.ny, depth: best.depth, points };
}

/** a is a box (maybe tilted), b is a circle: solve in the box's own frame, then rotate the normal back. */
function boxCircleManifold(a, b) {
  const c = Math.cos(a.angle || 0);
  const s = Math.sin(a.angle || 0);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const local = boxCircle({ x: 0, y: 0, width: a.width, height: a.height }, { x: dx * c + dy * s, y: -dx * s + dy * c, radius: b.radius });
  if (!local) return null;
  const nx = local.nx * c - local.ny * s;
  const ny = local.nx * s + local.ny * c;
  return { nx, ny, depth: local.depth, points: [{ x: b.x - nx * b.radius, y: b.y - ny * b.radius, depth: local.depth }] };
}

/** Manifold from body a to body b, or null if they do not overlap. */
export function contactManifold(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const c = circleCircle(a, b);
    return c && { ...c, points: [{ x: a.x + c.nx * a.radius, y: a.y + c.ny * a.radius, depth: c.depth }] };
  }
  if (a.shape === 'box' && b.shape === 'box') return boxBoxManifold(a, b);
  if (a.shape === 'box') return boxCircleManifold(a, b);
  const m = boxCircleManifold(b, a);
  return m && { nx: -m.nx, ny: -m.ny, depth: m.depth, points: m.points.map((p) => ({ x: a.x + m.nx * a.radius, y: a.y + m.ny * a.radius, depth: p.depth })) };
}

/**
 * Manifold from the floor up to body b: the lowest point of a circle, or every box corner below the floor.
 * Each point carries a stable `feature` (the corner number) so the solver can warm start it next step.
 */
export function floorManifold(b) {
  if (b.shape === 'circle') {
    const depth = FLOOR_Y - (b.y - b.radius);
    return depth > 0 ? { nx: 0, ny: 1, depth, points: [{ x: b.x, y: b.y - b.radius, depth, feature: 0 }] } : null;
  }
  const points = [];
  boxCorners(b).forEach((p, feature) => {
    if (p.y < FLOOR_Y) points.push({ x: p.x, y: p.y, depth: FLOOR_Y - p.y, feature });
  });
  if (points.length === 0) return null;
  return { nx: 0, ny: 1, depth: Math.max(...points.map((p) => p.depth)), points };
}
