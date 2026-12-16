// NOISE_RADIUS = 104 — footsteps ring out from the thief's feet: running
// rings loud and far, sneaking rings small and faint, stones ring widest
export const NOISE_RADIUS = 104;
export const SNEAK_NOISE_RADIUS = 40;
export const STONE_NOISE_RADIUS = 150;

export function makeNoise() {
  return { rings: [], stepTimer: 0 };
}

export function emitRing(noise, x, y, radius, kind) {
  noise.rings.push({ x, y, r: 6, maxR: radius, kind, heard: new Set() });
}

// Grow rings; guards the ring washes over gain meter and turn toward the sound.
export function updateNoise(world, dt) {
  const { noise, guards, player } = world;
  if (player.moving && !player.caught) {
    noise.stepTimer -= dt;
    if (noise.stepTimer <= 0) {
      if (player.sneaking) {
        noise.stepTimer = 0.52;
        emitRing(noise, player.x, player.y, SNEAK_NOISE_RADIUS, 'sneak');
      } else {
        noise.stepTimer = 0.34;
        emitRing(noise, player.x, player.y, NOISE_RADIUS, 'step');
      }
    }
  }
  for (const ring of noise.rings) {
    ring.r += 260 * dt;
    for (const g of guards) {
      if (ring.heard.has(g.id)) continue;
      if (Math.hypot(g.x - ring.x, g.y - ring.y) <= ring.r) {
        ring.heard.add(g.id);
        if (ring.kind === 'stone') {
          g.lastSeen = { x: ring.x, y: ring.y };
          if (g.state === 'CALM') { g.state = 'SUSPICIOUS'; g.meter = Math.max(g.meter, 45); }
          world.investigate(g, ring.x, ring.y);
        } else if (g.state !== 'ALERT') {
          // A sneak ring only reaches a guard standing almost on top of
          // you, and it barely moves his meter; a running ring is heard.
          g.meter = Math.min(92, g.meter + (ring.kind === 'sneak' ? 5 : 16));
          g.facing = Math.atan2(ring.y - g.y, ring.x - g.x);
          if (g.meter >= 35 && g.state === 'CALM') { g.state = 'SUSPICIOUS'; g.lastSeen = { x: ring.x, y: ring.y }; }
        }
      }
    }
  }
  noise.rings = noise.rings.filter(r => r.r < r.maxR + 30);
}
