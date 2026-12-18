// CONE_RAYS = 44 — vision cones raycast against cover: the cone polygon is clipped by walls and tall cover, leaving real shadow wedges
import { TILE, COLS, ROWS, T_WALL, T_TALL, T_LOW } from '../world/districts.js';

export const CONE_RANGE = 7 * TILE;
export const CONE_HALF = 0.63; // ~36 degrees each side
const CONE_RAYS = 44;

const tileAt = (grid, px, py) => {
  const x = Math.floor(px / TILE), y = Math.floor(py / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return T_WALL;
  return grid[y * COLS + x];
};
const blocksSight = t => t === T_WALL || t === T_TALL;

// March one ray; returns distance to first sight-blocking tile.
function castRay(grid, x, y, angle, maxDist) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  for (let d = 8; d <= maxDist; d += 6) {
    if (blocksSight(tileAt(grid, x + dx * d, y + dy * d))) return d;
  }
  return maxDist;
}

// The visible cone as a polygon of ray endpoints (for drawing + shadow wedges).
// opts.range / opts.half let the CCTV cameras reuse the same raycast with
// their own wider, shorter cone.
export function conePolygon(grid, x, y, facing, opts = {}) {
  const range = opts.range ?? CONE_RANGE;
  const half = opts.half ?? CONE_HALF;
  const pts = [{ x, y }];
  for (let i = 0; i <= CONE_RAYS; i++) {
    const a = facing - half + (2 * half * i) / CONE_RAYS;
    const d = castRay(grid, x, y, a, range);
    pts.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
  }
  return pts;
}

// Line of sight between two points. Low cover hides a sneaking thief;
// smoke clouds block sight for everyone.
export function hasLOS(grid, x1, y1, x2, y2, opts = {}) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(2, Math.ceil(dist / 7));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
    const tile = tileAt(grid, px, py);
    if (blocksSight(tile)) return false;
    if (opts.sneaking && tile === T_LOW) return false;
    if (opts.smoke) for (const s of opts.smoke) if (Math.hypot(px - s.x, py - s.y) < s.r) return false;
  }
  return true;
}

// Is the thief inside this viewer's cone right now, and how exposed (0..1)?
// Works for guards and cameras alike: anything with x, y, facing.
export function exposure(grid, guard, px, py, opts = {}) {
  const range = opts.range ?? CONE_RANGE;
  const half = opts.half ?? CONE_HALF;
  const dx = px - guard.x, dy = py - guard.y;
  const dist = Math.hypot(dx, dy);
  if (dist > range) return 0;
  let da = Math.atan2(dy, dx) - guard.facing;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  if (Math.abs(da) > half) return 0;
  if (!hasLOS(grid, guard.x, guard.y, px, py, opts)) return 0;
  const edge = 1 - Math.abs(da) / half;
  const near = 1 - dist / range;
  return 0.35 + 0.65 * Math.max(edge * 0.5, near);
}
