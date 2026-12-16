// METER_FILL = 62 — guard brain: CALM / SUSPICIOUS / ALERT, a detection meter that fills in the cone and drains behind cover
import { TILE, T_SHADOW } from '../world/districts.js';
import { exposure } from '../vision/occlusion.js';
import { stepPatrol, followPath, sendTo, INVESTIGATE_SPEED, CHASE_SPEED, PATROL_SPEED } from './patrol.js';

export const METER_FILL = 62;      // per second at full exposure
export const METER_DRAIN = 16;     // per second while unseen (recovery)
export const SUSPICIOUS_AT = 35;
export const INVESTIGATE_AT = 62;

export function makeGuard(grid, waypoints, id) {
  const start = waypoints[0];
  return {
    id, x: start.x * TILE + 16, y: start.y * TILE + 16, facing: 0,
    waypoints, wpIndex: 1 % waypoints.length, path: [], pathIndex: 0,
    pause: 0, scanBase: 0, speed: PATROL_SPEED, phase: id * 1.7,
    state: 'CALM', meter: 0, peak: 0, lastSeen: null, seenAgo: 99,
    searchTimer: 0, stepTimer: Math.random() * 0.4, reinforcement: false,
    nearMissArmed: false,
  };
}

const tileOf = (x, y) => ({ x: Math.floor(x / TILE), y: Math.floor(y / TILE) });

// Update one guard. Returns events: 'suspicious' | 'alert' | 'near-miss' | 'caught'
export function updateGuard(world, guard, dt) {
  const { grid, player, smoke } = world;
  const events = [];
  const exp = exposure(grid, guard, player.x, player.y, { sneaking: player.sneaking, smoke });
  const pt = tileOf(player.x, player.y);
  const inShadow = grid[pt.y * 31 + pt.x] === T_SHADOW;

  if (exp > 0 && !player.caught) {
    let rate = METER_FILL * exp;
    if (player.sneaking) rate *= 0.45;
    if (inShadow) rate *= 0.35;
    if (!player.moving) rate *= 0.75;
    guard.meter = Math.min(100, guard.meter + rate * dt);
    guard.lastSeen = { x: player.x, y: player.y };
    guard.seenAgo = 0;
    if (guard.meter >= 80) guard.nearMissArmed = true;
  } else {
    guard.seenAgo += dt;
    const before = guard.meter;
    guard.meter = Math.max(0, guard.meter - METER_DRAIN * dt);
    if (guard.nearMissArmed && guard.meter < 40 && guard.state !== 'ALERT') {
      guard.nearMissArmed = false;
      events.push('near-miss');
    }
    void before;
  }
  guard.peak = Math.max(guard.peak, guard.meter);

  if (guard.meter >= 100 && guard.state !== 'ALERT') {
    guard.state = 'ALERT';
    events.push('alert');
  } else if (guard.meter >= SUSPICIOUS_AT && guard.state === 'CALM') {
    guard.state = 'SUSPICIOUS';
    events.push('suspicious');
    if (guard.lastSeen) sendTo(grid, guard, tileOf(guard.lastSeen.x, guard.lastSeen.y), INVESTIGATE_SPEED);
  }

  if (guard.state === 'ALERT') {
    const target = exp > 0 ? tileOf(player.x, player.y) : (guard.lastSeen ? tileOf(guard.lastSeen.x, guard.lastSeen.y) : null);
    if (target) {
      if (guard.pathIndex >= guard.path.length || exp > 0) sendTo(grid, guard, target, CHASE_SPEED);
      followPath(guard, dt);
    }
    if (Math.hypot(player.x - guard.x, player.y - guard.y) < 24 && exp > 0) events.push('caught');
    if (guard.seenAgo > 5) { guard.state = 'SUSPICIOUS'; guard.meter = 55; guard.searchTimer = 3; }
  } else if (guard.state === 'SUSPICIOUS') {
    if (guard.meter >= INVESTIGATE_AT && guard.lastSeen && guard.pathIndex >= guard.path.length)
      sendTo(grid, guard, tileOf(guard.lastSeen.x, guard.lastSeen.y), INVESTIGATE_SPEED);
    if (followPath(guard, dt)) {
      guard.facing += dt * 1.8; // look around the last seen spot
      guard.searchTimer -= dt;
    }
    if (guard.meter < 12 && guard.seenAgo > 2) {
      guard.state = 'CALM';
      guard.speed = PATROL_SPEED;
      guard.path = []; guard.pathIndex = 0;
    }
  } else {
    stepPatrol(grid, guard, dt);
  }

  guard.stepTimer -= dt;
  if (guard.stepTimer <= 0) {
    guard.stepTimer = guard.state === 'ALERT' ? 0.26 : 0.42;
    events.push('footstep');
  }
  return events;
}
