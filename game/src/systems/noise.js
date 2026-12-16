// NOISE_RADIUS = 104 — running footsteps ring out and pull guard attention; sneaking is silent
export const NOISE_RADIUS = 104;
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
  if (player.moving && !player.sneaking && !player.caught) {
    noise.stepTimer -= dt;
    if (noise.stepTimer <= 0) {
      noise.stepTimer = 0.34;
      emitRing(noise, player.x, player.y, NOISE_RADIUS, 'step');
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
          g.meter = Math.min(92, g.meter + 16);
          g.facing = Math.atan2(ring.y - g.y, ring.x - g.x);
          if (g.meter >= 35 && g.state === 'CALM') { g.state = 'SUSPICIOUS'; g.lastSeen = { x: ring.x, y: ring.y }; }
        }
      }
    }
  }
  noise.rings = noise.rings.filter(r => r.r < r.maxR + 30);
}
