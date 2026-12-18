// CAM_RANGE = 6.5 tiles — wall CCTV: blue cones sweep ±60° on a slow sine,
// fill a detection meter slower than a guard's eyes, and feed the same
// lockdown alarm. The cam-loop tool freezes every cone for 5 seconds.
import { TILE, T_SHADOW, COLS } from '../world/districts.js';
import { exposure } from '../vision/occlusion.js';

export const CAM_RANGE = 6.5 * TILE;
export const CAM_HALF = 0.52;        // ~30 degrees each side
export const CAM_SWEEP = 1.05;       // ±60 degrees of sweep
export const CAM_FILL = 34;          // meter per second at full exposure (guard: 62)
export const CAM_DRAIN = 14;
export const CAM_LOOP_SECONDS = 5;

// Runtime cameras from the contract's wall mounts. Each keeps its own
// meter, so the panel can show which lens is hot.
export function makeCameras(contract) {
  return (contract.cameras || []).map((c, i) => ({
    id: i + 1,
    tx: c.tx, ty: c.ty,
    x: c.x, y: c.y,
    baseFacing: c.baseFacing, facing: c.baseFacing,
    phase: c.phase, speed: c.speed,
    meter: 0, peak: 0, seenAgo: 99, state: 'SWEEPING',
  }));
}

export const camOpts = (world, extra = {}) => ({
  range: CAM_RANGE, half: CAM_HALF,
  sneaking: world.player.sneaking, smoke: world.smoke || world.tools.clouds,
  ...extra,
});

// How exposed is the thief to this camera right now (0 while looped)?
export function camExposure(world, cam, px, py) {
  if (world.camLoop > 0) return 0;
  return exposure(world.grid, cam, px, py, camOpts(world));
}

// Advance every camera one step. Returns events:
// 'cam-suspicious' (meter crossed 60) | 'cam-alert' (meter full -> lockdown)
export function updateCameras(world, dt) {
  const events = [];
  if (world.camLoop > 0) world.camLoop = Math.max(0, world.camLoop - dt);
  const p = world.player;
  const pt = { x: Math.floor(p.x / TILE), y: Math.floor(p.y / TILE) };
  const inShadow = world.grid[pt.y * COLS + pt.x] === T_SHADOW;
  for (const cam of world.cameras) {
    if (world.camLoop > 0) {
      cam.state = 'LOOPED';
    } else {
      cam.facing = cam.baseFacing + Math.sin(world.time * cam.speed + cam.phase) * CAM_SWEEP;
      cam.state = cam.meter >= 60 ? 'TRACKING' : 'SWEEPING';
    }
    const exp = camExposure(world, cam, p.x, p.y);
    if (exp > 0 && !p.caught) {
      let rate = CAM_FILL * exp;
      if (p.sneaking) rate *= 0.45;
      if (inShadow) rate *= 0.35;
      if (!p.moving) rate *= 0.75;
      const before = cam.meter;
      cam.meter = Math.min(100, cam.meter + rate * dt);
      cam.seenAgo = 0;
      if (before < 60 && cam.meter >= 60) events.push({ type: 'cam-suspicious', cam });
      if (cam.meter >= 100) {
        events.push({ type: 'cam-alert', cam });
        cam.meter = 55; // the lens keeps watching, but the alarm already fired
      }
    } else {
      cam.seenAgo += dt;
      cam.meter = Math.max(0, cam.meter - CAM_DRAIN * dt);
    }
    cam.peak = Math.max(cam.peak, cam.meter);
  }
  return events;
}

// The cam-loop tool: every cone goes dark for CAM_LOOP_SECONDS.
// Returns false when the charge is spent or a loop is already running.
export function loopCameras(world) {
  if (world.tools.camLoops <= 0 || world.camLoop > 0) return false;
  world.tools.camLoops--;
  world.camLoop = CAM_LOOP_SECONDS;
  world.camsLooped = (world.camsLooped || 0) + 1;
  world.log.push('Cameras looped — cones dark 5s');
  return true;
}

// Seconds until this camera's sweep would light (px,py), or Infinity.
// Feeds the same "clear Ns" promise the guard cones make.
export function camClearWindow(world, cam, px, py) {
  if (world.camLoop > 0) return world.camLoop;
  for (let t = 0; t < 8; t += 0.25) {
    const sim = { ...cam, facing: cam.baseFacing + Math.sin((world.time + t) * cam.speed + cam.phase) * CAM_SWEEP };
    if (exposure(world.grid, sim, px, py, camOpts(world)) > 0) return t;
  }
  return Infinity;
}
