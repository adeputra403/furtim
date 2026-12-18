// STONES = 3, SMOKE = 2, CAM_LOOPS = 1 — thrown stones pull guards off route; smoke breaks line of sight; the cam loop freezes every CCTV cone for 5 seconds
import { emitRing, STONE_NOISE_RADIUS } from './noise.js';

export const STONES = 3;
export const SMOKE = 2;
export const CAM_LOOPS = 1;
export const SMOKE_SECONDS = 4.5;

export function makeTools() {
  return { stones: STONES, smoke: SMOKE, camLoops: CAM_LOOPS, flying: [], clouds: [] };
}

export function throwStone(world, tx, ty) {
  const t = world.tools;
  if (t.stones <= 0) return false;
  t.stones--;
  t.flying.push({ x: world.player.x, y: world.player.y, tx, ty, t: 0 });
  return true;
}

export function dropSmoke(world) {
  const t = world.tools;
  if (t.smoke <= 0) return false;
  t.smoke--;
  t.clouds.push({ x: world.player.x, y: world.player.y, r: 84, left: SMOKE_SECONDS });
  world.log.push('Smoke dropped');
  return true;
}

export function updateTools(world, dt) {
  const t = world.tools;
  for (const s of t.flying) {
    s.t += dt * 2.4;
    s.x += (s.tx - s.x) * Math.min(1, dt * 7);
    s.y += (s.ty - s.y) * Math.min(1, dt * 7);
    if (s.t >= 1 && !s.landed) {
      s.landed = true;
      emitRing(world.noise, s.tx, s.ty, STONE_NOISE_RADIUS, 'stone');
      world.log.push('Stone clatters');
      world.audio.stone();
    }
  }
  t.flying = t.flying.filter(s => !s.landed);
  for (const c of t.clouds) c.left -= dt;
  t.clouds = t.clouds.filter(c => c.left > 0);
}
