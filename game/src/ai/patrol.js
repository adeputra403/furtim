// PATROL_SPEED = 56 — waypoint patrols the thief can learn: dotted routes, next-position ghosts, clear-window prediction
import { TILE } from '../world/districts.js';
import { bfsPath } from '../world/generator.js';

export const PATROL_SPEED = 56;
export const INVESTIGATE_SPEED = 98;
export const CHASE_SPEED = 132;

const center = t => ({ x: t.x * TILE + TILE / 2, y: t.y * TILE + TILE / 2 });

// A guard's route state: tile path to the current waypoint, pause-and-scan at each stop.
export function makePatrol(grid, waypoints, startPhase = 0) {
  const start = center(waypoints[0]);
  return {
    waypoints, wpIndex: 1 % waypoints.length,
    path: [], pathIndex: 0, pause: 0, scanBase: 0,
    x: start.x, y: start.y, facing: 0, speed: PATROL_SPEED,
    phase: startPhase,
  };
}

function routeTo(grid, guard, tile) {
  const from = { x: Math.floor(guard.x / TILE), y: Math.floor(guard.y / TILE) };
  const path = bfsPath(grid, from.x, from.y, tile.x, tile.y);
  guard.path = path ? path.slice(1).map(center) : [];
  guard.pathIndex = 0;
}

export function sendTo(grid, guard, tile, speed) {
  guard.speed = speed;
  routeTo(grid, guard, tile);
}

// Advance along the path; returns true when the destination is reached.
export function followPath(guard, dt) {
  if (guard.pathIndex >= guard.path.length) return true;
  const target = guard.path[guard.pathIndex];
  const dx = target.x - guard.x, dy = target.y - guard.y;
  const dist = Math.hypot(dx, dy);
  const step = guard.speed * dt;
  if (dist <= step) {
    guard.x = target.x; guard.y = target.y; guard.pathIndex++;
  } else {
    guard.x += (dx / dist) * step; guard.y += (dy / dist) * step;
    guard.facing = Math.atan2(dy, dx);
  }
  return guard.pathIndex >= guard.path.length;
}

// Seconds until this guard reaches its next waypoint (the ghost countdown).
export function ghostETA(grid, guard) {
  const wp = guard.waypoints[guard.wpIndex];
  const from = { x: Math.floor(guard.x / TILE), y: Math.floor(guard.y / TILE) };
  const path = bfsPath(grid, from.x, from.y, wp.x, wp.y);
  if (!path) return 0;
  return Math.max(0, (path.length - 1) * TILE / PATROL_SPEED + guard.pause);
}

// Predict where the guard will be facing over the next seconds, so the HUD
// can promise a "clear" window on the thief's route. Returns the first
// second at which (px,py) would be inside the cone, or Infinity.
export function clearWindow(grid, guard, px, py, exposureFn) {
  const sim = { x: guard.x, y: guard.y, facing: guard.facing, waypoints: guard.waypoints,
    wpIndex: guard.wpIndex, path: [...guard.path], pathIndex: guard.pathIndex,
    pause: guard.pause, scanBase: guard.scanBase, speed: PATROL_SPEED, phase: guard.phase };
  for (let t = 0; t < 8; t += 0.25) {
    if (exposureFn(grid, sim, px, py, {}) > 0) return t;
    stepPatrol(grid, sim, 0.25);
  }
  return Infinity;
}

// One patrol step: walk the loop, pause and scan at each waypoint.
export function stepPatrol(grid, guard, dt) {
  if (guard.pause > 0) {
    guard.pause -= dt;
    guard.facing = guard.scanBase + Math.sin(guard.pause * 2.2) * 0.55;
    return;
  }
  if (guard.pathIndex >= guard.path.length) {
    guard.scanBase = guard.facing;
    guard.pause = 1.1;
    guard.wpIndex = (guard.wpIndex + 1) % guard.waypoints.length;
    routeTo(grid, guard, guard.waypoints[guard.wpIndex]);
    return;
  }
  followPath(guard, dt);
}
