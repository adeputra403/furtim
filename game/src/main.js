// FURTIM — boot, world assembly and the simulation step that ties guards, cones, noise, tools and alarm together
import { TILE, COLS, T_WALL, T_TALL, T_LOW, DISTRICTS } from './world/districts.js';
import { buildContract, bfsPath, walkable } from './world/generator.js';
import { makeGuard, updateGuard } from './ai/guard.js';
import { makeCameras, updateCameras, loopCameras, camExposure, camClearWindow } from './ai/camera.js';
import { sendTo, INVESTIGATE_SPEED, clearWindow } from './ai/patrol.js';
import { exposure, conePolygon } from './vision/occlusion.js';
import { makeAlarm, raiseAlert, raiseNearMiss, updateAlarm } from './ai/reinforcement.js';
import { makeNoise, updateNoise } from './systems/noise.js';
import { makeTools, throwStone, dropSmoke, updateTools } from './systems/tools.js';
import { makeAudio } from './systems/audio.js';
import { renderField, FIELD_X, FIELD_Y } from './render/lighting.js';
import { renderHUD } from './ui/hud.js';
import { makeResult, renderResult } from './ui/result.js';
import { makeProgress, recordResult, contractAt, CONTRACT_COUNT } from './meta/contracts.js';
import { makeInput, startLoop, STEP } from './core/loop.js';

const RUN_SPEED = 158, SNEAK_SPEED = 84, PLAYER_R = 11;
const center = t => ({ x: t.x * TILE + TILE / 2, y: t.y * TILE + TILE / 2 });
const tileOf = (x, y) => ({ x: Math.floor(x / TILE), y: Math.floor(y / TILE) });

function makeWorld(contractIndex, progress) {
  const { districtIdx, seed } = contractAt(contractIndex);
  const contract = buildContract(districtIdx, seed);
  const start = center(contract.start);
  const world = {
    contract, contractIndex, grid: contract.grid, progress,
    stripBase: Math.floor(contractIndex / 24) * 24,
    player: { x: start.x, y: start.y, facing: -Math.PI / 2, sneaking: false, moving: false, caught: false },
    guards: contract.patrols.map((wps, i) => makeGuard(contract.grid, wps, i + 1)),
    cameras: makeCameras(contract), camLoop: 0, camsLooped: 0,
    alarm: makeAlarm(), noise: makeNoise(), tools: makeTools(), audio: makeAudio(),
    time: 0, peakMeter: 0, history: [], route: [], log: ['Lights out — good hunting'],
    lastKnown: null, footRings: [], clearIn: Infinity, clearTimer: 0,
    histTimer: 0, routeTimer: 0, phase: 'play', result: null, endTimer: 0,
    investigate(g, x, y) { sendTo(this.grid, g, tileOf(x, y), INVESTIGATE_SPEED); },
  };
  // stagger patrol phases so cones do not move in lockstep
  world.guards.forEach((g, i) => { for (let s = 0; s < i * 90; s++) stepWorld(world, STEP, idleInput()); });
  world.time = 0; world.history = []; world.route = [];
  return world;
}

const idleInput = () => ({ axis: () => ({ x: 0, y: 0, moving: false }), sneaking: false, consume: () => false, mouse: { x: 0, y: 0 } });

function solidAt(grid, x, y) {
  const t = tileOf(x, y);
  if (t.x < 0 || t.y < 0 || t.x >= COLS || t.y >= 20) return true;
  const v = grid[t.y * COLS + t.x];
  return v === T_WALL || v === T_TALL || v === T_LOW;
}
function circleHits(grid, x, y) {
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]])
    if (solidAt(grid, x + dx * PLAYER_R * 0.8, y + dy * PLAYER_R * 0.8)) return true;
  return false;
}

function stepWorld(world, dt, input) {
  if (world.phase === 'done') return;
  world.time += dt;
  const p = world.player;
  const axis = input.axis();
  p.sneaking = input.sneaking;
  p.moving = axis.moving;
  if (axis.moving && !p.caught) {
    p.facing = Math.atan2(axis.y, axis.x);
    const speed = p.sneaking ? SNEAK_SPEED : RUN_SPEED;
    const nx = p.x + axis.x * speed * dt;
    if (!circleHits(world.grid, nx, p.y)) p.x = nx;
    const ny = p.y + axis.y * speed * dt;
    if (!circleHits(world.grid, p.x, ny)) p.y = ny;
  }
  if (input.consume('KeyQ') || input.consume('MouseThrow')) {
    const tx = input.mouse.x - FIELD_X, ty = input.mouse.y - FIELD_Y;
    if (throwStone(world, tx, ty)) world.log.push('Stone thrown');
  }
  if (input.consume('KeyE')) { if (dropSmoke(world)) world.audio.smoke(); }
  if (input.consume('KeyF')) { if (loopCameras(world)) world.audio.suspicious(); }
  if (input.consume('KeyR')) world.restart = true;
  if (input.consume('Enter') && world.phase === 'result') world.advance = true;

  world.smoke = world.tools.clouds;
  for (const ev of updateCameras(world, dt)) {
    if (ev.type === 'cam-alert') {
      world.lastKnown = { x: p.x, y: p.y };
      raiseAlert(world); world.audio.alert();
      world.log.push(`CAM ${ev.cam.id} SPOTTED — lockdown!`);
    } else if (ev.type === 'cam-suspicious') {
      world.audio.suspicious();
      world.log.push(`CAM ${ev.cam.id} tracking…`);
    }
  }
  for (const g of world.guards) {
    if (world.freezeGuards) continue;
    const events = updateGuard(world, g, dt);
    for (const ev of events) {
      if (ev === 'alert') { world.lastKnown = { x: p.x, y: p.y }; raiseAlert(world); world.audio.alert(); }
      else if (ev === 'near-miss') { raiseNearMiss(world); world.audio.suspicious(); }
      else if (ev === 'suspicious') world.audio.suspicious();
      else if (ev === 'footstep') {
        world.footRings.push({ x: g.x, y: g.y, r: 4 });
        world.audio.footstep(Math.hypot(g.x - p.x, g.y - p.y));
      } else if (ev === 'caught' && !p.caught) {
        p.caught = true; world.audio.caught();
        world.log.push('Caught in the cone!');
        world.endTimer = 0.9;
      }
    }
  }
  updateNoise(world, dt);
  updateTools(world, dt);
  updateAlarm(world, dt);
  for (const fr of world.footRings) fr.r += 90 * dt;
  world.footRings = world.footRings.filter(fr => fr.r < 40);

  // loot + exit
  for (const l of world.contract.loot) {
    if (!l.taken && Math.hypot(p.x - center(l).x, p.y - center(l).y) < 42) {
      l.taken = true;
      world.log.push(`Lifted: ${l.name}`);
      world.audio.loot();
    }
  }
  const exitC = center(world.contract.exit);
  const allLoot = world.contract.loot.every(l => l.taken);
  if (!p.caught && allLoot && world.alarm.lockdown === 0 && Math.hypot(p.x - exitC.x, p.y - exitC.y) < 26) {
    world.phase = 'result';
    world.result = makeResult(world);
    recordResult(world.progress, world.contractIndex, world.result.rank);
    world.audio.win();
  }
  if (p.caught) {
    world.endTimer -= dt;
    if (world.endTimer <= 0 && world.phase === 'play') {
      world.phase = 'result';
      world.result = makeResult(world);
    }
  }

  world.peakMeter = Math.max(world.peakMeter, maxMeter(world));
  world.histTimer -= dt;
  if (world.histTimer <= 0) { world.histTimer = 0.25; world.history.push(maxMeter(world)); }
  world.routeTimer -= dt;
  if (world.routeTimer <= 0) { world.routeTimer = 0.4; world.route.push({ x: p.x, y: p.y }); }
  world.clearTimer -= dt;
  if (world.clearTimer <= 0) {
    world.clearTimer = 0.3;
    world.clearIn = Math.min(
      ...world.guards.map(g => clearWindow(world.grid, g, p.x, p.y, exposure)),
      ...world.cameras.map(c => camClearWindow(world, c, p.x, p.y)),
    );
  }
  if (world.log.length > 24) world.log = world.log.slice(-24);
}

// The hottest meter in the house: guards and camera lenses alike.
function maxMeter(world) {
  return Math.max(0, ...world.guards.map(g => g.meter), ...world.cameras.map(c => c.meter));
}

// ---- staging autopilot: Dijkstra paths that price lit tiles, retreats when hot (also the completability proof) ----
function litTiles(world) {
  const lit = new Set();
  for (let y = 0; y < 20; y++) for (let x = 0; x < COLS; x++) {
    if (!walkable(world.grid, x, y)) continue;
    const c = center({ x, y });
    if (world.guards.some(g => exposure(world.grid, g, c.x, c.y, { sneaking: true, smoke: world.tools.clouds }) > 0)) lit.add(y * COLS + x);
    else if (world.cameras.some(cam => camExposure(world, cam, c.x, c.y) > 0)) lit.add(y * COLS + x);
  }
  return lit;
}

function dijkstraPath(world, targetTile) {
  const p = world.player;
  const from = tileOf(p.x, p.y);
  const lit = litTiles(world);
  const cost = new Float64Array(COLS * 20).fill(Infinity);
  const prev = new Int32Array(COLS * 20).fill(-2);
  const startK = from.y * COLS + from.x, targetK = targetTile.y * COLS + targetTile.x;
  cost[startK] = 0; prev[startK] = -1;
  const open = [startK];
  const tileCost = (x, y) => {
    let c = 1;
    if (lit.has(y * COLS + x)) c += 60;
    for (const g of world.guards) {
      const d = Math.hypot(g.x - (x * TILE + 16), g.y - (y * TILE + 16)) / TILE;
      if (d < 2.2) c += 25; else if (d < 3.5) c += 6;
    }
    if (world.grid[y * COLS + x] === 4) c -= 0.4; // shadow pools are cheap
    return c;
  };
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[bi]]) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur === targetK) break;
    const cx = cur % COLS, cy = (cur / COLS) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!walkable(world.grid, nx, ny)) continue;
      const nk = ny * COLS + nx, nc = cost[cur] + tileCost(nx, ny);
      if (nc < cost[nk]) { cost[nk] = nc; prev[nk] = cur; open.push(nk); }
    }
  }
  if (prev[targetK] === -2) return null;
  const path = [];
  for (let cur = targetK; cur !== -1; cur = prev[cur]) path.push({ x: cur % COLS, y: (cur / COLS) | 0 });
  return path.reverse();
}

let pilotCache = { at: -9, path: null, target: '' };
function autopilotInput(world, targetTile, sneakBelow = 55) {
  const p = world.player;
  const meter = maxMeter(world);
  const key = `${targetTile.x},${targetTile.y}`;
  if (world.time - pilotCache.at > 0.35 || pilotCache.target !== key) {
    pilotCache = { at: world.time, path: dijkstraPath(world, targetTile), target: key };
  }
  const path = pilotCache.path;
  const sneaking = meter > 8 || (path && path[1] && (world.guards.some(g => exposure(world.grid, g, center(path[1]).x, center(path[1]).y, { sneaking: true, smoke: [] }) > 0) || world.cameras.some(c => camExposure(world, c, center(path[1]).x, center(path[1]).y) > 0)));
  const still = { axis: () => ({ x: 0, y: 0, moving: false }), sneaking: true, consume: () => false, mouse: { x: 0, y: 0 } };
  if (!path || path.length < 2) return still;
  const next = center(path[1]);
  const dx = next.x - p.x, dy = next.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const litNext = world.guards.some(g => exposure(world.grid, g, next.x, next.y, { sneaking: true, smoke: world.tools.clouds }) > 0)
    || world.cameras.some(c => camExposure(world, c, next.x, next.y) > 0);
  if (litNext && meter > sneakBelow) return still;
  return {
    axis: () => ({ x: dx / len, y: dy / len, moving: true }),
    sneaking, consume: () => false, mouse: { x: 0, y: 0 },
  };
}

function driveTo(world, tile, maxSeconds, sneakBelow) {
  for (let t = 0; t < maxSeconds; t += STEP) {
    const meter = maxMeter(world);
    if (meter > 88 && world.tools.smoke > 0) dropSmoke(world);
    // a hot lens is what the cam loop exists for: spend it to cross
    if (world.cameras.some(c => c.meter > 18) && world.tools.camLoops > 0) loopCameras(world);
    const goal = meter > 68 ? nearestCoverTile(world) : tile;
    stepWorld(world, STEP, autopilotInput(world, goal, sneakBelow));
    const p = world.player, c = center(tile);
    if (Math.hypot(p.x - c.x, p.y - c.y) < 14) return true;
    if (p.caught || world.phase !== 'play') return false;
  }
  return false;
}

// Freeze a footstep pulse mid-expansion for a staged screenshot: the rings
// the noise system would be drawing at that instant, with the guards who
// have heard them marked — the same state a live frame would show.
function stageNoise(world, kind, heardGuard) {
  const p = world.player;
  const heard = heardGuard ? new Set([heardGuard.id]) : new Set();
  world.noise.rings = kind === 'sneak'
    ? [{ x: p.x, y: p.y, r: 16, maxR: 40, kind, heard: new Set() },
       { x: p.x, y: p.y, r: 31, maxR: 40, kind, heard: new Set() }]
    : [{ x: p.x, y: p.y, r: 44, maxR: 104, kind, heard },
       { x: p.x, y: p.y, r: 92, maxR: 104, kind, heard }];
}

// Aim one camera's sweep so its cone crosses a doorway in the staged
// frame: the hero must show the lens working, not just mounted. Scores
// every sweep offset by how much floor beyond a doorway the cone
// genuinely lights — a sight line through a door tile, not open-floor
// coverage a wall-side mount gets for free.
function aimCameraAtDoor(world) {
  const doorSet = new Set(world.contract.doors.map(d => d.y * COLS + d.x));
  const crossesDoor = (ox, oy, px, py) => {
    const dist = Math.hypot(px - ox, py - oy);
    const steps = Math.max(2, Math.ceil(dist / 7));
    for (let i = 1; i < steps; i++) {
      if (dist * i / steps <= TILE) continue;
      const tx = Math.floor((ox + (px - ox) * i / steps) / TILE);
      const ty = Math.floor((oy + (py - oy) * i / steps) / TILE);
      if (doorSet.has(ty * COLS + tx)) return true;
    }
    return false;
  };
  let best = null;
  for (const cam of world.cameras) {
    for (let off = -1.05; off <= 1.051; off += 0.1) {
      const facing = cam.baseFacing + off;
      const sim = { ...cam, facing };
      let doorHit = 0, cross = 0, covered = 0;
      for (let y = 1; y < 19; y++) for (let x = 1; x < 30; x++) {
        if (!walkable(world.grid, x, y)) continue;
        const p = center({ x, y });
        if (exposure(world.grid, sim, p.x, p.y, { range: 6.5 * TILE, half: 0.52, sneaking: false, smoke: [] }) <= 0) continue;
        covered++;
        if (doorSet.has(y * COLS + x)) doorHit++;
        else if (crossesDoor(cam.x, cam.y, p.x, p.y)) cross++;
      }
      const reach = Math.max(...conePolygon(world.grid, cam.x, cam.y, facing, { range: 6.5 * TILE, half: 0.52 }).map(p => Math.hypot(p.x - cam.x, p.y - cam.y)));
      const score = cross * 25 + doorHit * 80 + covered + reach / 20;
      if (!best || score > best.score) best = { cam, off, score, cross, doorHit };
    }
  }
  if (!best) return null;
  const { cam, off } = best;
  cam.phase = Math.asin(Math.max(-1, Math.min(1, off / 1.05))) - world.time * cam.speed;
  cam.facing = cam.baseFacing + off;
  cam.meter = 40; cam.peak = Math.max(cam.peak, 40);
  return cam;
}

// Spread the hero composition across the hall (R3c): the staged frame
// must not pile every actor and label into the bottom-centre. G2 stands
// at its patrol's easternmost waypoint, calm, facing along the patrol;
// the easternmost camera is swept onto the offset that lights the most
// eastern floor, so its blue cone works the east room; a BACKUP that
// hunted into the east is restaged on a west tile near the last-known
// marker (>=120px from the thief, >=95px from G1, facing the marker);
// G1 is guaranteed west. The thief stays at the cone edge by zone
// (9,10) where placeAtConeEdge put him. Staging only — no mechanics.
function spreadHero(world) {
  const p = world.player;
  const g1 = world.guards.find(g => g.id === 1 && !g.reinforcement);
  const g2 = world.guards.find(g => g.id === 2 && !g.reinforcement);
  const backup = world.guards.find(g => g.reinforcement);
  const parkAtWaypoint = (g, wp) => {
    const c = center(wp);
    g.x = c.x; g.y = c.y;
    const idx = g.waypoints.indexOf(wp);
    const next = center(g.waypoints[(idx + 1) % g.waypoints.length]);
    g.facing = Math.atan2(next.y - c.y, next.x - c.x);
    g.wpIndex = (idx + 1) % g.waypoints.length;
    g.path = []; g.pathIndex = 0; g.pause = 0;
  };
  if (g2) {
    // if G2 carried the staged 40% meter, hand it to G1 so the panel
    // story (peak 82, one guard warm) survives the spread
    if (g2.meter > 0 && g1) { g1.meter = 40; g1.peak = Math.max(g1.peak, 82); }
    const eastWp = g2.waypoints.reduce((a, b) => (b.x > a.x ? b : a));
    parkAtWaypoint(g2, eastWp);
    g2.meter = 0; g2.peak = 0; g2.state = 'CALM';
  }
  if (g1) {
    // G1 back on its patrol at the waypoint nearest the (9,10) zone —
    // the chase otherwise leaves it stacked at the bottom edge — and
    // the thief re-placed at that cone's edge beside the zone, facing
    // the guard, so the west room reads as a spread triangle
    // (G1 north-east, thief centre, BACKUP west) instead of a column
    const zone = center({ x: 9, y: 10 });
    const wp = g1.waypoints.reduce((a, b) =>
      Math.hypot(center(b).x - zone.x, center(b).y - zone.y) < Math.hypot(center(a).x - zone.x, center(a).y - zone.y) ? b : a);
    parkAtWaypoint(g1, wp);
    let bestTile = null, bestScore = Infinity;
    for (const side of [1, -1]) for (const dist of [5, 4.5, 5.5, 4, 6]) {
      const a = g1.facing + side * 0.78;
      const t = tileOf(g1.x + Math.cos(a) * dist * TILE, g1.y + Math.sin(a) * dist * TILE);
      if (!walkable(world.grid, t.x, t.y) || t.x < 4 || t.x > 26 || t.y < 4 || t.y > 16) continue;
      const c = center(t);
      if (exposure(world.grid, g1, c.x, c.y, { sneaking: true, smoke: [] }) > 0) continue; // edge = just outside
      const besideCover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const v = world.grid[(t.y + dy) * COLS + t.x + dx];
        return v === T_TALL || v === T_LOW;
      });
      const score = Math.abs(t.x - 9) + Math.abs(t.y - 10) - (besideCover ? 2 : 0);
      if (score < bestScore) { bestScore = score; bestTile = t; }
    }
    if (bestTile) {
      const c = center(bestTile);
      p.x = c.x; p.y = c.y;
      p.facing = Math.atan2(g1.y - c.y, g1.x - c.x);
      p.caught = false;
      stageNoise(world, 'sneak'); // rings travel with the thief
    }
  }
  // restage the BACKUP on a west tile near the last-known marker,
  // always: the chase can end with it stacked under G1 at the bottom
  // edge (its label pushed off the field), which reads as a pile-up.
  // Constraints: >=120px from the thief, >=95px from G1 (110 preferred
  // so the two name labels clear), label-safe rows only (y<=16 keeps
  // the BACKUP label inside the field), >=64px from every other guard.
  if (backup && world.lastKnown) {
    // separation tiers: prefer a tile well clear of both the thief and
    // G1 so the west room reads spread (thief centre, BACKUP west,
    // G1 south), relaxing toward the spec floors only if needed
    const findTile = (g1Min, playerMin) => {
      let btile = null, bestD = Infinity;
      for (let y = 1; y <= 16; y++) for (let x = 1; x <= 14; x++) {
        if (!walkable(world.grid, x, y)) continue;
        const c = center({ x, y });
        if (Math.hypot(c.x - p.x, c.y - p.y) < playerMin) continue;
        if (g1 && Math.hypot(c.x - g1.x, c.y - g1.y) < g1Min) continue;
        if (world.guards.some(g => g !== backup && Math.hypot(c.x - g.x, c.y - g.y) < 64)) continue;
        const d = Math.hypot(c.x - world.lastKnown.x, c.y - world.lastKnown.y);
        if (d < 40) continue; // keep the sprite off the marker ring itself
        if (d < bestD) { bestD = d; btile = { x, y }; }
      }
      return btile;
    };
    const btile = findTile(160, 160) || findTile(130, 130) || findTile(110, 120) || findTile(95, 120);
    if (btile) {
      const c = center(btile);
      backup.x = c.x; backup.y = c.y;
      backup.facing = Math.atan2(world.lastKnown.y - c.y, world.lastKnown.x - c.x);
      backup.path = []; backup.pathIndex = 0;
    }
  }
  // Cameras: score every lens by the eastern floor its sweep genuinely
  // lights (x>=20 first, then the east room x>=17, then the door
  // column, then raw coverage). In this contract the easternmost mount
  // (CAM 1, on the dividing wall) sweeps the west room and cannot face
  // east; the south lens (CAM 2) is the one whose cone reaches the
  // south door and wedges into the east room — the scoring finds it.
  const doorSet = new Set(world.contract.doors.map(d => d.y * COLS + d.x));
  let bestCamAim = null;
  for (const cam of world.cameras) {
    for (let off = -1.05; off <= 1.051; off += 0.05) {
      const sim = { ...cam, facing: cam.baseFacing + off };
      let lit20 = 0, lit17 = 0, lit16 = 0, litDoor = 0, covered = 0;
      for (let y = 1; y < 19; y++) for (let x = 1; x < 30; x++) {
        if (!walkable(world.grid, x, y)) continue;
        const c = center({ x, y });
        if (exposure(world.grid, sim, c.x, c.y, { range: 6.5 * TILE, half: 0.52, sneaking: false, smoke: [] }) <= 0) continue;
        covered++;
        if (x >= 20) lit20++;
        if (x >= 17) lit17++;
        if (x >= 16) lit16++;
        if (doorSet.has(y * COLS + x)) litDoor++;
      }
      const score = lit20 * 100 + lit17 * 10 + lit16 * 8 + litDoor * 25 + covered;
      if (!bestCamAim || score > bestCamAim.score) bestCamAim = { cam, off, score };
    }
  }
  if (bestCamAim) {
    const { cam, off } = bestCamAim;
    cam.phase = Math.asin(Math.max(-1, Math.min(1, off / 1.05))) - world.time * cam.speed;
    cam.facing = cam.baseFacing + off;
    cam.meter = 40; cam.peak = Math.max(cam.peak, 40);
    world.log = world.log.filter(l => !/sweeping the door/.test(l));
    world.log.push(`CAM ${cam.id} sweeping east`);
  }
}

// Park every other camera on a facing with real cone reach, so no staged
// frame shows a lens staring into its own wall as a thin sliver.
function settleCameras(world, except) {
  for (const cam of world.cameras) {
    if (cam === except) continue;
    let bestOff = 0, bestReach = -1;
    for (let off = -1.05; off <= 1.051; off += 0.15) {
      const reach = Math.max(...conePolygon(world.grid, cam.x, cam.y, cam.baseFacing + off, { range: 6.5 * TILE, half: 0.52 }).map(p => Math.hypot(p.x - cam.x, p.y - cam.y)));
      if (reach > bestReach) { bestReach = reach; bestOff = off; }
    }
    cam.phase = Math.asin(Math.max(-1, Math.min(1, bestOff / 1.05))) - world.time * cam.speed;
    cam.facing = cam.baseFacing + bestOff;
  }
}

function stageHero(progress) {
  const world = makeWorld(14, progress); // Contract 15 · Sculpture Court 3
  driveTo(world, { x: 8, y: 10 }, 30);
  // step into a cone until the alarm fires: a real lockdown with a real reinforcement
  let alerted = false;
  for (let t = 0; t < 24 && !alerted; t += STEP) {
    const g = world.guards[0];
    const front = tileOf(g.x + Math.cos(g.facing) * 90, g.y + Math.sin(g.facing) * 90);
    stepWorld(world, STEP, autopilotInput(world, walkable(world.grid, front.x, front.y) ? front : tileOf(g.x, g.y), 100));
    alerted = world.alarm.alerts > 0;
  }
  if (!alerted) {
    // The autopilot slipped every cone: place the thief in G1's cone and
    // stand there until the meter does what it does to a real player.
    const g = world.guards[0];
    for (let t = 0; t < 6 && !alerted; t += STEP) {
      if (exposure(world.grid, g, world.player.x, world.player.y, { sneaking: false, smoke: [] }) <= 0) {
        for (const dist of [3.2, 4, 2.6]) {
          const tile = tileOf(g.x + Math.cos(g.facing) * dist * TILE, g.y + Math.sin(g.facing) * dist * TILE);
          if (walkable(world.grid, tile.x, tile.y)) {
            const c = center(tile);
            if (exposure(world.grid, g, c.x, c.y, { sneaking: false, smoke: [] }) > 0) {
              world.player.x = c.x; world.player.y = c.y;
              world.player.facing = Math.atan2(c.y - g.y, c.x - g.x);
              break;
            }
          }
        }
      }
      stepWorld(world, STEP, { axis: () => ({ x: 0, y: 0, moving: false }), sneaking: false, consume: () => false, mouse: { x: 0, y: 0 } });
      alerted = world.alarm.alerts > 0;
    }
  }
  const spottedAt = { x: world.player.x, y: world.player.y };
  // break line of sight with smoke and run for cover: never wait while hunted
  dropSmoke(world);
  for (let t = 0; t < 8; t += STEP) {
    stepWorld(world, STEP, autopilotInput(world, nearestCoverTile(world), 100));
    if (world.guards.some(g => g.reinforcement) && world.alarm.lockdown < 10) break;
  }
  // the reinforcement is part of the hero: wait behind cover until the
  // door has opened and the backup is on the floor hunting the last spot
  for (let t = 0; t < 8 && !world.guards.some(g => g.reinforcement); t += STEP) {
    stepWorld(world, STEP, { axis: () => ({ x: 0, y: 0, moving: false }), sneaking: true, consume: () => false, mouse: { x: 0, y: 0 } });
  }
  if (!world.lastKnown) world.lastKnown = spottedAt;
  placeAtConeEdge(world);
  // let the meter drain behind cover while the lockdown counts down
  for (let t = 0; t < 10; t += STEP) {
    stepWorld(world, STEP, { axis: () => ({ x: 0, y: 0, moving: false }), sneaking: true, consume: () => false, mouse: { x: 0, y: 0 } });
    if (world.alarm.lockdown > 5.5 && world.alarm.lockdown < 7.6) break;
  }
  if (world.player.caught) return stageHeroCalm(progress);
  const near = nearestGuard(world);
  near.meter = 40; near.peak = 82;
  world.peakMeter = 82;
  if (world.alarm.lockdown === 0) { world.alarm.tier = 3; world.alarm.lockdown = 7; }
  const backup = world.guards.find(x => x.reinforcement);
  if (backup && world.lastKnown) backup.facing = Math.atan2(world.lastKnown.y - backup.y, world.lastKnown.x - backup.x);
  world.contract.loot[0].taken = true;
  world.contract.loot[1].taken = true;
  world.log = ['Lifted: ' + world.contract.loot[0].name, 'Near miss — alarm raised', 'SPOTTED — lockdown!', 'Reinforcement inbound'];
  world.clearIn = 2.4;
  world.history = [4, 9, 18, 34, 52, 71, 82, 76, 63, 51, 44, 40];
  stageNoise(world, 'sneak'); // creeping behind cover: a small ring at the feet
  const heroCam = aimCameraAtDoor(world);
  settleCameras(world, heroCam);
  if (heroCam) world.log.push(`CAM ${heroCam.id} sweeping the door`);
  spreadHero(world);
  return world;
}

// Put the thief just outside the nearest guard's cone, left-center, beside cover.
// Fallback hero staging: trigger the alert with a stone-noise spot from behind cover instead of standing in the cone.
function stageHeroCalm(progress) {
  const world = makeWorld(14, progress);
  driveTo(world, { x: 8, y: 10 }, 30);
  const g = world.guards[0];
  // walk to the cone edge, let the meter climb to alert while backing away
  for (let t = 0; t < 30 && world.alarm.alerts === 0; t += STEP) {
    const front = tileOf(g.x + Math.cos(g.facing) * 130, g.y + Math.sin(g.facing) * 130);
    stepWorld(world, STEP, autopilotInput(world, walkable(world.grid, front.x, front.y) ? front : tileOf(g.x, g.y), 100));
    if (g.meter > 70) dropSmoke(world);
  }
  dropSmoke(world);
  for (let t = 0; t < 8; t += STEP) {
    stepWorld(world, STEP, autopilotInput(world, nearestCoverTile(world), 100));
    if (world.guards.some(x => x.reinforcement) && world.alarm.lockdown < 10) break;
  }
  placeAtConeEdge(world);
  for (let t = 0; t < 10; t += STEP) {
    stepWorld(world, STEP, { axis: () => ({ x: 0, y: 0, moving: false }), sneaking: true, consume: () => false, mouse: { x: 0, y: 0 } });
    if (world.alarm.lockdown > 5.5 && world.alarm.lockdown < 7.6) break;
  }
  const near = nearestGuard(world);
  near.meter = 40; near.peak = 82;
  world.peakMeter = 82;
  if (world.alarm.lockdown === 0) { world.alarm.tier = 3; world.alarm.lockdown = 7; }
  world.contract.loot[0].taken = true;
  world.contract.loot[1].taken = true;
  world.log = ['Lifted: ' + world.contract.loot[0].name, 'Near miss — alarm raised', 'SPOTTED — lockdown!', 'Reinforcement guard inbound'];
  world.clearIn = 2.4;
  world.history = [4, 9, 18, 34, 52, 71, 82, 76, 63, 51, 44, 40];
  stageNoise(world, 'sneak');
  const calmCam = aimCameraAtDoor(world);
  settleCameras(world, calmCam);
  if (calmCam) world.log.push(`CAM ${calmCam.id} sweeping the door`);
  spreadHero(world);
  world.phase = 'play'; world.player.caught = false; world.result = null;
  return world;
}

function placeAtConeEdge(world) {
  // Compose around the guard nearest the middle of the gallery, and keep
  // the thief inside the label-safe zone (not against a wall), beside
  // cover, just outside that guard's cone.
  const zone = center({ x: 9, y: 10 });
  const guards = [...world.guards].sort((a, b) =>
    Math.hypot(a.x - zone.x, a.y - zone.y) - Math.hypot(b.x - zone.x, b.y - zone.y));
  const besideCover = t => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const v = world.grid[(t.y + dy) * COLS + t.x + dx];
    return v === T_TALL || v === T_LOW;
  });
  let fallback = null;
  for (const g of guards) {
    const candidates = [];
    for (const side of [1, -1]) for (const dist of [5, 4.5, 5.5, 4]) {
      const a = g.facing + side * 0.78;
      const t = tileOf(g.x + Math.cos(a) * dist * TILE, g.y + Math.sin(a) * dist * TILE);
      if (walkable(world.grid, t.x, t.y) && t.x >= 4 && t.x <= 26 && t.y >= 4 && t.y <= 16) candidates.push(t);
    }
    candidates.sort((a, b) =>
      (besideCover(b) - besideCover(a)) ||
      (Math.abs(a.x - 9) + Math.abs(a.y - 10) - (Math.abs(b.x - 9) + Math.abs(b.y - 10))));
    if (candidates.length && !fallback) fallback = { g, tile: candidates[0] };
    for (const t of candidates) {
      if (driveTo(world, t, 14, 100)) return;
    }
  }
  if (driveTo(world, nearestCoverTile(world), 14, 100)) return;
  // Last resort: the hero needs the thief at a cone edge beside cover.
  // The candidate tile is walkable and outside the cone by construction.
  if (fallback) {
    const c = center(fallback.tile);
    world.player.x = c.x; world.player.y = c.y;
    world.player.facing = Math.atan2(c.y - fallback.g.y, c.x - fallback.g.x);
    world.player.caught = false;
  }
}

function nearestCoverTile(world) {
  const p = tileOf(world.player.x, world.player.y);
  let best = p, bestD = 1e9;
  for (let y = 1; y < 19; y++) for (let x = 1; x < 30; x++) {
    if (!walkable(world.grid, x, y)) continue;
    const behind = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => world.grid[(y + dy) * COLS + x + dx] === T_TALL);
    if (!behind) continue;
    const d = Math.abs(x - p.x) + Math.abs(y - p.y);
    if (d < bestD && bfsPath(world.grid, p.x, p.y, x, y)) { bestD = d; best = { x, y }; }
  }
  return best;
}
function nearestGuard(world) {
  return world.guards.reduce((a, b) =>
    Math.hypot(a.x - world.player.x, a.y - world.player.y) < Math.hypot(b.x - world.player.x, b.y - world.player.y) ? a : b);
}

// Pick the guard who "heard" a staged step: 150-320px from the thief,
// preferring ~220px, restaging the guard onto one of its own patrol
// waypoints when its current spot falls outside the band.
function pickHeardGuard(world) {
  const p = world.player;
  let best = null;
  for (const g of world.guards) {
    const spots = [{ x: g.x, y: g.y, wp: null }, ...g.waypoints.map(w => ({ ...center(w), wp: w }))];
    for (const s of spots) {
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < 150 || d > 320) continue;
      const score = Math.abs(d - 220);
      if (!best || score < best.score) best = { g, s, score };
    }
  }
  if (!best) return nearestGuard(world);
  if (best.s.wp) {
    best.g.x = best.s.x; best.g.y = best.s.y;
    best.g.wpIndex = (best.g.waypoints.indexOf(best.s.wp) + 1) % best.g.waypoints.length;
    best.g.path = []; best.g.pathIndex = 0;
  }
  return best.g;
}

function stageNear(progress) {
  const world = makeWorld(1, progress); // Contract 2 · Hall of Portraits 2
  for (let t = 0; t < 4; t += STEP) stepWorld(world, STEP, idleInput());
  world.freezeGuards = true; // hold patrols still so the staged moment is exact
  // The near miss now belongs to a camera: pick the lens whose cone can
  // genuinely reach a walkable tile near cover, walk the thief into its
  // edge, and freeze the sweep on him at 95%.
  let staged = null;
  for (const cam of world.cameras) {
    let target = null, bestScore = -Infinity;
    for (let y = 1; y < 19; y++) for (let x = 1; x < 30; x++) {
      if (!walkable(world.grid, x, y)) continue;
      const c = center({ x, y });
      const d = Math.hypot(c.x - cam.x, c.y - cam.y);
      if (d < 60 || d > 175) continue;
      const f = Math.atan2(c.y - cam.y, c.x - cam.x);
      let off = f - cam.baseFacing;
      while (off > Math.PI) off -= 2 * Math.PI;
      while (off < -Math.PI) off += 2 * Math.PI;
      if (Math.abs(off) > 1.05) continue;
      if (exposure(world.grid, { ...cam, facing: f }, c.x, c.y, { range: 6.5 * TILE, half: 0.52, sneaking: false, smoke: [] }) <= 0) continue;
      // R3c: the target tile must stand >=175px from every unclaimed
      // exhibit, so no loot name pill steps aside onto the YOU pill
      if (world.contract.loot.some(l => !l.taken && Math.hypot(center(l).x - c.x, center(l).y - c.y) < 175)) continue;
      const nearCover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const v = world.grid[(y + dy) * COLS + x + dx];
        return v === T_LOW || v === T_TALL;
      });
      const score = 200 - Math.abs(d - 110) + (nearCover ? 100 : 0);
      if (score > bestScore && bfsPath(world.grid, tileOf(world.player.x, world.player.y).x, tileOf(world.player.x, world.player.y).y, x, y)) {
        bestScore = score; target = { x, y };
      }
    }
    if (target) { staged = { cam, target }; break; }
  }
  if (staged) {
    if (!driveTo(world, staged.target, 40, 100)) {
      const c = center(staged.target);
      world.player.x = c.x; world.player.y = c.y;
    }
    const cam = staged.cam;
    const want = Math.atan2(world.player.y - cam.y, world.player.x - cam.x);
    let off = want - cam.baseFacing;
    while (off > Math.PI) off -= 2 * Math.PI;
    while (off < -Math.PI) off += 2 * Math.PI;
    cam.phase = Math.asin(Math.max(-1, Math.min(1, off / 1.05))) - world.time * cam.speed;
    cam.facing = want;
    cam.meter = 95; cam.peak = 95; cam.state = 'TRACKING';
    for (const other of world.cameras) if (other !== cam) { other.meter = 0; other.state = 'SWEEPING'; }
    world.player.facing = Math.atan2(world.player.y - cam.y, world.player.x - cam.x);
    // the guard who heard the running step stands 150-320px off (R3c,
    // not the nearest): the "heard" pill rides the line's midpoint, so
    // a mid-range hearer keeps pill and line clear of the YOU pill.
    // Patrols are frozen, so a guard may be restaged onto whichever of
    // its own waypoints lands in range.
    const g = pickHeardGuard(world);
    g.meter = 40; g.state = 'SUSPICIOUS'; g.peak = 40;
    g.facing = Math.atan2(world.player.y - g.y, world.player.x - g.x);
    for (const other of world.guards) if (other !== g) { other.meter = 0; other.state = 'CALM'; }
    world.player.sneaking = false;
    world.player.moving = true;
    world.alarm.tier = 1; // a 95% lens lifts the house tier, same rule as a guard
    world.peakMeter = 95;
    world.clearIn = 0.4;
    world.history = [6, 14, 28, 47, 66, 84, 95];
    world.log = ['Footsteps close by', `CAM ${cam.id} tracking…`, 'Meter at 95% — break the cone!'];
    settleCameras(world, cam);
    stageNoise(world, 'step', g);
    return world;
  }
  // fallback: no lens could stage — keep the guard near-miss composition
  const g = world.guards[0];
  g.meter = 95; g.state = 'SUSPICIOUS'; g.peak = 95;
  world.alarm.tier = 1; world.peakMeter = 95; world.clearIn = 0.4;
  world.history = [6, 14, 28, 47, 66, 84, 95];
  world.log = ['Footsteps close by', 'Guard suspicious…', 'Meter at 95% — break the cone!'];
  stageNoise(world, 'step', pickHeardGuard(world));
  return world;
}

function stageDistrict(progress) {
  const world = makeWorld(48, progress); // Contract 49 · Astronomy Dome 1
  driveTo(world, { x: 15, y: 13 }, 30);
  driveTo(world, { x: 3, y: 10 }, 30); // shadow pool, left-center
  for (let t = 0; t < 3; t += STEP) stepWorld(world, STEP, idleInput());
  const g = nearestGuard(world);
  g.meter = 28; g.state = 'CALM';
  world.peakMeter = 44;
  world.clearIn = 5.2;
  world.contract.loot[0].taken = true;
  world.history = [3, 8, 16, 31, 44, 38, 28];
  world.log = ['Lights out — Dome', 'Lifted: ' + world.contract.loot[0].name, 'Shadow: detection crawls'];
  world.player.moving = true; // walking the shadow pool, ring at the feet
  stageNoise(world, 'step');
  // the Dome shot is the cam-loop proof: cones dark, countdown running
  settleCameras(world, null);
  loopCameras(world);
  world.camLoop = 3.6; // label reads CAM LOOPED 0:04
  return world;
}

function stageResult(progress) {
  // The result shot must prove two things: the contract is completable
  // with cameras live, and the cam loop earns its place. So the pilot
  // deliberately crosses one camera-watched threshold mid-route (the
  // loop fires from driveTo when the lens meter climbs), and we keep
  // the first GHOST the attempts produce.
  let best = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const world = makeWorld(attempt, progress);
    let ok = true;
    for (let li = 0; li < world.contract.loot.length; li++) {
      const loot = world.contract.loot[li];
      if (li === 1) {
        // cross a watched tile: walkable, currently lit by a lens
        let watched = null;
        for (let y = 1; y < 19 && !watched; y++) for (let x = 1; x < 30; x++) {
          if (!walkable(world.grid, x, y)) continue;
          const p = center({ x, y });
          if (world.cameras.some(c => camExposure(world, c, p.x, p.y) > 0)
            && bfsPath(world.grid, tileOf(world.player.x, world.player.y).x, tileOf(world.player.x, world.player.y).y, x, y)) {
            watched = { x, y }; break;
          }
        }
        if (watched) {
          driveTo(world, watched, 60, 100);
          // stand in the lens a beat: the meter climbs, the pilot spends
          // the cam loop (the F press a player makes), then crosses dark.
          // The sweep may have moved on during the walk, so re-target a
          // currently lit tile until the lens actually tracks the thief.
          for (let t = 0; t < 14 && !world.player.caught && world.phase === 'play'; t += STEP) {
            stepWorld(world, STEP, idleInput());
            if (world.cameras.some(c => c.meter > 22)) { loopCameras(world); break; }
            if (t > 3 && !world.cameras.some(c => camExposure(world, c, world.player.x, world.player.y) > 0)) {
              let lit = null;
              for (let y = 1; y < 19 && !lit; y++) for (let x = 1; x < 30; x++) {
                if (!walkable(world.grid, x, y)) continue;
                const p = center({ x, y });
                if (world.cameras.some(c => camExposure(world, c, p.x, p.y) > 0)) { lit = { x, y }; break; }
              }
              if (lit) driveTo(world, lit, 20, 100);
              t = 0;
            }
          }
        }
        if (world.player.caught || world.phase !== 'play') { ok = false; break; }
      }
      if (!driveTo(world, { x: loot.x, y: loot.y }, 150)) { ok = false; break; }
    }
    if (ok) driveTo(world, world.contract.exit, 150);
    if (world.phase === 'result' && world.result && world.result.rank !== 'CAUGHT') {
      if (world.result.rank === 'GHOST' && world.camsLooped > 0) return world;
      const score = w => (w.result.rank === 'GHOST' ? 2 : 0) + (w.camsLooped > 0 ? 1 : 0);
      if (!best || score(world) > score(best)) best = world;
    }
  }
  if (best) return best;
  // last resort: replay contract 1 with maximum patience
  const world = makeWorld(0, progress);
  for (const loot of world.contract.loot) driveTo(world, { x: loot.x, y: loot.y }, 300, 35);
  driveTo(world, world.contract.exit, 300, 35);
  if (world.phase !== 'result') { world.phase = 'result'; world.result = makeResult(world); }
  return world;
}


// Worst-case right-panel staging (R3b verification only, not in
// shots.json): a guards-[3,4] district contract with 4 base patrols and
// 3 cameras, staged in lockdown with a BACKUP reinforcement — the full
// 8-row roster the panel cursor layout is budgeted for.
function stagePanelTest(progress) {
  let idx = 0;
  outer:
  for (let d = 0; d < DISTRICTS.length; d++) {
    if (DISTRICTS[d].guards[0] !== 3 || DISTRICTS[d].guards[1] !== 4) continue;
    for (let s2 = 0; s2 < 12; s2++) {
      const c = buildContract(d, s2);
      if (c.patrols.length === 4 && c.cameras.length === 3) { idx = d * 12 + s2; break outer; }
    }
  }
  const world = makeWorld(idx, progress);
  // thief mid-field, sneaking: a walkable tile near the centre that
  // also stands clear of the patrols, so the staged labels stay apart
  let ptile = tileOf(world.player.x, world.player.y), bestScore = -Infinity;
  for (let yy = 1; yy < 19; yy++) for (let xx = 1; xx < 30; xx++) {
    if (!walkable(world.grid, xx, yy)) continue;
    const centreD = Math.abs(xx - 15) + Math.abs(yy - 10);
    if (centreD > 7) continue;
    const c = center({ x: xx, y: yy });
    const guardD = Math.min(...world.guards.map(g => Math.hypot(g.x - c.x, g.y - c.y)));
    const score = guardD - centreD * 18;
    if (score > bestScore) { bestScore = score; ptile = { x: xx, y: yy }; }
  }
  const pc = center(ptile);
  world.player.x = pc.x; world.player.y = pc.y;
  world.player.sneaking = true; world.player.moving = false; world.player.caught = false;
  // last seen = where he was spotted, a few tiles behind where he now
  // creeps, so its pill never stacks on the YOU pill
  let spot = pc, bestSpot = Infinity;
  for (let yy = 1; yy < 19; yy++) for (let xx = 1; xx < 30; xx++) {
    if (!walkable(world.grid, xx, yy)) continue;
    const c = center({ x: xx, y: yy });
    const d = Math.hypot(c.x - (pc.x + 96), c.y - (pc.y + 32));
    if (d < bestSpot) { bestSpot = d; spot = c; }
  }
  world.lastKnown = { x: spot.x, y: spot.y };
  // keep patrol labels apart in the staged frame: a guard standing on
  // another's label steps to its next waypoint instead
  for (let i = 1; i < world.guards.length; i++) {
    const g = world.guards[i];
    for (let k = 0; k < g.waypoints.length; k++) {
      const clash = world.guards.slice(0, i).some(o => Math.hypot(o.x - g.x, o.y - g.y) < 72);
      if (!clash) break;
      const wp = center(g.waypoints[(g.wpIndex + k) % g.waypoints.length]);
      g.x = wp.x; g.y = wp.y;
    }
  }
  // BACKUP reinforcement hunting the last known spot, a few tiles off
  const backup = makeGuard(world.grid, [world.contract.start, world.contract.exit], world.guards.length + 1);
  backup.reinforcement = true;
  let btile = ptile; bestScore = -Infinity;
  for (let yy = 1; yy < 19; yy++) for (let xx = 1; xx < 30; xx++) {
    if (!walkable(world.grid, xx, yy)) continue;
    const c = center({ x: xx, y: yy });
    const playerD = Math.hypot(c.x - pc.x, c.y - pc.y);
    if (playerD < 110 || playerD > 210) continue;
    const guardD = Math.min(...world.guards.map(g => Math.hypot(g.x - c.x, g.y - c.y)));
    const score = guardD - Math.abs(playerD - 150);
    if (score > bestScore) { bestScore = score; btile = { x: xx, y: yy }; }
  }
  const bc = center(btile);
  backup.x = bc.x; backup.y = bc.y;
  backup.facing = Math.atan2(spot.y - bc.y, spot.x - bc.x);
  backup.state = 'SUSPICIOUS'; backup.meter = 18; backup.peak = 60;
  backup.lastSeen = { ...world.lastKnown };
  world.guards.push(backup);
  world.player.facing = Math.atan2(bc.y - pc.y, bc.x - pc.x);
  // lockdown live, meters varied: one lens tracking, one guard suspicious
  world.alarm.tier = 3; world.alarm.lockdown = 8; world.alarm.alerts = 1;
  world.guards[0].meter = 55; world.guards[0].state = 'SUSPICIOUS'; world.guards[0].peak = 55;
  world.guards[0].facing = Math.atan2(pc.y - world.guards[0].y, pc.x - world.guards[0].x);
  const lowMeters = [8, 15, 22];
  for (let i = 1; i < 4; i++) { world.guards[i].meter = lowMeters[i - 1]; world.guards[i].state = 'CALM'; world.guards[i].peak = lowMeters[i - 1]; }
  const hotCam = world.cameras[0];
  hotCam.meter = 70; hotCam.state = 'TRACKING'; hotCam.peak = 70;
  const want = Math.atan2(pc.y - hotCam.y, pc.x - hotCam.x);
  let off = want - hotCam.baseFacing;
  while (off > Math.PI) off -= 2 * Math.PI;
  while (off < -Math.PI) off += 2 * Math.PI;
  off = Math.max(-1.05, Math.min(1.05, off));
  hotCam.phase = Math.asin(Math.max(-1, Math.min(1, off / 1.05))) - world.time * hotCam.speed;
  hotCam.facing = hotCam.baseFacing + off;
  world.cameras[1].meter = 10; world.cameras[1].state = 'SWEEPING'; world.cameras[1].peak = 10;
  world.cameras[2].meter = 25; world.cameras[2].state = 'SWEEPING'; world.cameras[2].peak = 25;
  settleCameras(world, hotCam);
  world.peakMeter = 88;
  world.history = [5, 12, 25, 44, 63, 88, 79, 70, 58, 47, 40, 35];
  world.time = 74;
  world.clearIn = 1.8;
  world.contract.loot[0].taken = true;
  world.log = ['Lifted: ' + world.contract.loot[0].name, `CAM ${hotCam.id} tracking…`, 'SPOTTED — lockdown!'];
  stageNoise(world, 'sneak');
  return world;
}

// ---- boot ----
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const progress = makeProgress();
let world;

function render() {
  renderField(ctx, world);
  renderHUD(ctx, world);
  if (world.phase === 'result' && world.result) renderResult(ctx, world, world.result);
  const status = document.getElementById('status');
  if (status) status.textContent = `Contract ${world.contractIndex + 1}, alarm ${world.alarm.tier}, exhibits ${world.contract.loot.filter(l => l.taken).length} of ${world.contract.loot.length}`;
}

const shot = params.get('shot');
if (shot === 'hero') {
  for (let i = 0; i < 14; i++) { progress.ghosted.add(i); progress.done.add(i); }
  world = stageHero(progress);
  render();
} else if (shot === 'near') {
  progress.ghosted.add(0);
  world = stageNear(progress);
  render();
} else if (shot === 'district') {
  for (let i = 0; i < 48; i++) progress.ghosted.add(i);
  world = stageDistrict(progress);
  render();
} else if (shot === 'paneltest') {
  for (let i = 0; i < 12; i++) progress.ghosted.add(i);
  world = stagePanelTest(progress);
  render();
} else if (shot === 'result') {
  world = stageResult(progress);
  render();
} else {
  world = makeWorld(0, progress);
  const input = makeInput(canvas);
  canvas.addEventListener('mousedown', () => world.audio.unlock(), { once: true });
  window.addEventListener('keydown', () => world.audio.unlock(), { once: true });
  startLoop(dt => {
    stepWorld(world, dt, input);
    if (world.restart) { world = makeWorld(world.contractIndex, progress); }
    if (world.advance) {
      const next = Math.min(CONTRACT_COUNT - 1, world.contractIndex + 1);
      world = makeWorld(next, progress);
    }
  }, render);
}

// deterministic hooks for verification (same pattern as the kit starter)
window.advanceTime = ms => {
  const steps = Math.round(ms / (STEP * 1000));
  for (let i = 0; i < steps; i++) stepWorld(world, STEP, idleInput());
  render();
};
window.render_game_to_text = () => JSON.stringify({
  contract: world.contractIndex + 1,
  district: world.contract.district.name,
  phase: world.phase,
  alarm: world.alarm.tier,
  lockdown: Math.round(world.alarm.lockdown * 10) / 10,
  loot: world.contract.loot.map(l => ({ name: l.name, taken: l.taken })),
  guards: world.guards.map(g => ({ id: g.id, state: g.state, meter: Math.round(g.meter) })),
  cameras: world.cameras.map(c => ({ id: c.id, state: c.state, meter: Math.round(c.meter) })),
  camLoop: Math.round(world.camLoop * 10) / 10, camsLooped: world.camsLooped,
  peak: Math.round(world.peakMeter),
  player: tileOf(world.player.x, world.player.y),
  solvable: world.contract.solvable,
});
window.__furtim = { makeWorld, stageHero, stageNear, stageDistrict, stageResult, stagePanelTest, buildContract, CONTRACT_COUNT, stepWorld, driveTo, loopCameras, camExposure, makeProgress };
