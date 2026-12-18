// LOCKDOWN_SECONDS = 12 — a full spot seals the exit and sends a reinforcement guard to the last known position
import { TILE } from '../world/districts.js';
import { makeGuard } from './guard.js';
import { sendTo, INVESTIGATE_SPEED } from './patrol.js';

export const LOCKDOWN_SECONDS = 12;
export const MAX_GUARDS = 6;

export function makeAlarm() {
  return { tier: 0, lockdown: 0, quietFor: 0, alerts: 0, nearMisses: 0, pendingGuard: 0 };
}

export const TIER_NAMES = ['CALM', 'SUSPICIOUS', 'HUNTING', 'LOCKDOWN'];
export const SUSPICIOUS_TIER_AT = 60; // any guard meter at or past this raises the house tier to SUSPICIOUS

// An alert fired: seal the exit, queue a reinforcement to the last known spot.
export function raiseAlert(world) {
  const a = world.alarm;
  a.alerts++;
  a.tier = 3;
  a.lockdown = LOCKDOWN_SECONDS;
  a.quietFor = 0;
  if (world.guards.length < MAX_GUARDS) a.pendingGuard = 1.4; // seconds until the door opens
  world.log.push('SPOTTED — lockdown!');
}

// A near miss (meter peaked, then drained) still raises the house alarm.
export function raiseNearMiss(world) {
  const a = world.alarm;
  a.nearMisses++;
  if (a.tier < 2) a.tier = Math.min(2, a.tier + 1);
  world.log.push('Near miss — alarm raised');
}

export function updateAlarm(world, dt) {
  const a = world.alarm;
  if (a.lockdown > 0) {
    a.lockdown = Math.max(0, a.lockdown - dt);
    if (a.lockdown === 0) { a.tier = 2; world.log.push('Lockdown lifted — exit open'); }
  }
  if (a.pendingGuard > 0) {
    a.pendingGuard -= dt;
    if (a.pendingGuard <= 0) {
      const door = world.contract.start;
      const g = makeGuard(world.grid, [door, world.contract.exit], world.guards.length + 1);
      g.reinforcement = true;
      g.state = 'SUSPICIOUS';
      g.meter = 60;
      const spot = world.lastKnown || { x: world.player.x, y: world.player.y };
      g.lastSeen = { ...spot };
      sendTo(world.grid, g, { x: Math.floor(spot.x / TILE), y: Math.floor(spot.y / TILE) }, INVESTIGATE_SPEED);
      world.guards.push(g);
      world.log.push('Reinforcement guard inbound');
    }
  }
  // A guard — or a camera lens — close to spotting you is a house-level
  // event, not a private one: meter at or past 60% lifts the tier to
  // SUSPICIOUS right away.
  const maxMeter = Math.max(0, ...world.guards.map(g => g.meter), ...(world.cameras || []).map(c => c.meter));
  if (a.lockdown === 0 && maxMeter >= SUSPICIOUS_TIER_AT && a.tier < 1) {
    a.tier = 1;
    world.log.push('Guard suspicious — alarm raised');
  }
  const anyHot = world.guards.some(g => g.meter > 25 || g.state === 'ALERT') || (world.cameras || []).some(c => c.meter > 25);
  if (!anyHot && a.lockdown === 0) {
    a.quietFor += dt;
    if (a.quietFor > 8 && a.tier > 0) { a.tier--; a.quietFor = 0; world.log.push('Alarm easing: ' + TIER_NAMES[a.tier]); }
  } else a.quietFor = 0;
}
