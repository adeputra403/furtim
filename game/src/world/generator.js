// CONTRACT_COUNT = 96 — builds one contract layout per (district, seed): walled rooms with doors, cover, loot, door-crossing patrols, BFS solvability proof
import { TILE, COLS, ROWS, DISTRICTS, T_FLOOR, T_WALL, T_TALL, T_LOW, T_SHADOW, T_CARPET } from './districts.js';
import { exposure } from '../vision/occlusion.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const key = (x, y) => y * COLS + x;
export const walkable = (grid, x, y) =>
  x >= 0 && y >= 0 && x < COLS && y < ROWS && grid[key(x, y)] !== T_WALL && grid[key(x, y)] !== T_TALL && grid[key(x, y)] !== T_LOW;

// Breadth-first path over walkable tiles; returns tile list or null.
export function bfsPath(grid, sx, sy, tx, ty) {
  if (!walkable(grid, sx, sy) || !walkable(grid, tx, ty)) return null;
  const prev = new Int32Array(COLS * ROWS).fill(-2);
  const q = [key(sx, sy)]; prev[key(sx, sy)] = -1;
  for (let head = 0; head < q.length; head++) {
    const cur = q[head], cx = cur % COLS, cy = (cur / COLS) | 0;
    if (cx === tx && cy === ty) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (walkable(grid, nx, ny) && prev[key(nx, ny)] === -2) { prev[key(nx, ny)] = cur; q.push(key(nx, ny)); }
    }
  }
  if (prev[key(tx, ty)] === -2) return null;
  const path = [];
  for (let cur = key(tx, ty); cur !== -1; cur = prev[cur]) path.push({ x: cur % COLS, y: (cur / COLS) | 0 });
  return path.reverse();
}

function rect(grid, x, y, w, h, t) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++)
    if (i > 0 && j > 0 && i < COLS - 1 && j < ROWS - 1) grid[key(i, j)] = t;
}

// Hand-laid cover templates per district style; the seed toggles a few
// optional pieces and picks loot + patrol variants, so every contract is
// solvable by construction and still proven by BFS below.
function layCover(style, grid, rng) {
  const opt = () => rng() < 0.65;
  if (style === 'portraits') {
    for (const x of [6, 12, 18, 24]) { rect(grid, x, 5, 2, 1, T_TALL); rect(grid, x, 14, 2, 1, T_TALL); }
    rect(grid, 14, 9, 3, 2, T_TALL);
    rect(grid, 3, 9, 1, 2, T_TALL); rect(grid, 27, 9, 1, 2, T_TALL);
    rect(grid, 9, 9, 2, 1, T_LOW); rect(grid, 20, 10, 2, 1, T_LOW);
    if (opt()) rect(grid, 6, 10, 1, 1, T_TALL);
    if (opt()) rect(grid, 24, 9, 1, 1, T_TALL);
  } else if (style === 'sculpture') {
    for (const x of [7, 15, 23]) for (const y of [5, 13]) rect(grid, x, y, 1, 1, T_TALL);
    rect(grid, 14, 9, 3, 2, T_TALL);
    rect(grid, 4, 9, 2, 1, T_LOW); rect(grid, 25, 10, 2, 1, T_LOW);
    rect(grid, 11, 9, 1, 2, T_LOW); rect(grid, 19, 9, 1, 2, T_LOW);
    if (opt()) rect(grid, 7, 9, 1, 1, T_TALL);
    if (opt()) rect(grid, 23, 9, 1, 1, T_TALL);
  } else if (style === 'vault') {
    for (const y of [4, 9, 14]) for (const x of [5, 11, 17, 23]) rect(grid, x, y, 2, 1, T_TALL);
    rect(grid, 14, 6, 3, 1, T_LOW); rect(grid, 14, 12, 3, 1, T_LOW);
    if (opt()) rect(grid, 8, 6, 1, 1, T_TALL);
    if (opt()) rect(grid, 22, 12, 1, 1, T_TALL);
  } else if (style === 'botanical') {
    for (const [x, y] of [[5, 4], [12, 4], [20, 4], [5, 14], [12, 14], [20, 14], [26, 9]]) rect(grid, x, y, 2, 2, T_LOW);
    rect(grid, 14, 8, 3, 3, T_TALL);
    rect(grid, 3, 9, 1, 1, T_TALL); rect(grid, 27, 9, 1, 1, T_TALL);
    if (opt()) rect(grid, 9, 9, 2, 1, T_LOW);
    if (opt()) rect(grid, 21, 9, 2, 1, T_LOW);
  } else if (style === 'dome') {
    for (const [x, y] of [[9, 4], [21, 4], [9, 15], [21, 15], [5, 9], [25, 9]]) rect(grid, x, y, 1, 1, T_TALL);
    rect(grid, 13, 8, 5, 4, T_TALL); // orrery plinth
    rect(grid, 13, 4, 5, 1, T_LOW); rect(grid, 13, 15, 5, 1, T_LOW);
    if (opt()) rect(grid, 15, 2, 1, 1, T_TALL);
    if (opt()) rect(grid, 15, 17, 1, 1, T_TALL);
  } else if (style === 'jewel') {
    for (const y of [5, 10, 15]) for (const x of [6, 13, 20]) rect(grid, x, y, 2, 1, T_TALL);
    rect(grid, 26, 5, 1, 1, T_TALL); rect(grid, 4, 15, 1, 1, T_TALL);
    rect(grid, 9, 7, 2, 1, T_LOW); rect(grid, 20, 12, 2, 1, T_LOW);
    if (opt()) rect(grid, 15, 7, 1, 1, T_TALL);
    if (opt()) rect(grid, 15, 12, 1, 1, T_TALL);
  } else if (style === 'archive') {
    for (const y of [4, 8, 12, 16]) { rect(grid, 4, y, 9, 1, T_TALL); rect(grid, 18, y, 9, 1, T_TALL); }
    rect(grid, 14, 6, 3, 1, T_LOW); rect(grid, 14, 13, 3, 1, T_LOW);
    if (opt()) rect(grid, 8, 10, 1, 1, T_TALL);
    if (opt()) rect(grid, 22, 10, 1, 1, T_TALL);
  } else { // rotunda
    for (const [x, y] of [[11, 5], [19, 5], [11, 14], [19, 14], [7, 9], [23, 9], [15, 3], [15, 16]]) rect(grid, x, y, 1, 1, T_TALL);
    rect(grid, 14, 9, 3, 2, T_TALL);
    rect(grid, 4, 4, 2, 1, T_LOW); rect(grid, 25, 15, 2, 1, T_LOW);
    rect(grid, 25, 4, 2, 1, T_LOW); rect(grid, 4, 15, 2, 1, T_LOW);
  }
}

// Interior walls with door gaps: each district is a different floor plan,
// so the eight districts read as eight places, not one frame re-skinned.
// A door is a one-tile gap in a wall line; walls block sight and movement
// exactly like the outer wall, so cones clip at room boundaries and the
// thief must use the doors the patrols use.
function vwall(grid, x, y0, y1, gaps) {
  for (let y = y0; y <= y1; y++) if (!gaps.includes(y)) grid[key(x, y)] = T_WALL;
  return gaps.map(y => ({ x, y }));
}
function hwall(grid, y, x0, x1, gaps) {
  for (let x = x0; x <= x1; x++) if (!gaps.includes(x)) grid[key(x, y)] = T_WALL;
  return gaps.map(x => ({ x, y }));
}

const ROOMS_BY_STYLE = { portraits: 3, sculpture: 2, vault: 3, botanical: 2, dome: 2, jewel: 4, archive: 4, rotunda: 3 };

function layWalls(style, grid) {
  let doors = [];
  if (style === 'portraits') {
    doors = [...vwall(grid, 10, 1, ROWS - 2, [6]), ...vwall(grid, 20, 1, ROWS - 2, [13])];
  } else if (style === 'sculpture') {
    doors = vwall(grid, 16, 1, ROWS - 2, [5, 14]);
    hwall(grid, 13, 1, 7, []); // west alcove stub
  } else if (style === 'vault') {
    doors = [...hwall(grid, 7, 1, COLS - 2, [22]), ...hwall(grid, 13, 1, COLS - 2, [8])];
  } else if (style === 'botanical') {
    doors = vwall(grid, 15, 1, ROWS - 2, [5, 14]);
    hwall(grid, 10, 16, 24, []); // hedge wall stub in the east garden
  } else if (style === 'dome') {
    doors = [...hwall(grid, 6, 11, 19, [15]), ...hwall(grid, 13, 11, 19, [15])];
    vwall(grid, 11, 6, 13, []); vwall(grid, 19, 6, 13, []);
  } else if (style === 'jewel') {
    doors = [...vwall(grid, 10, 1, ROWS - 2, [12]), ...vwall(grid, 21, 1, ROWS - 2, [5]), ...hwall(grid, 10, 10, 21, [15])];
  } else if (style === 'archive') {
    doors = [...hwall(grid, 8, 13, 17, [17]), ...hwall(grid, 12, 13, 17, [13])];
    vwall(grid, 27, 9, 11, []); vwall(grid, 3, 13, 15, []);
  } else { // rotunda
    vwall(grid, 10, 2, 8, []); vwall(grid, 20, 11, 17, []);
    doors = hwall(grid, 10, 10, 20, [15]);
  }
  for (const d of doors) {
    grid[key(d.x, d.y)] = T_FLOOR;
    // a door is only a door if both sides are standable: clear any cover
    // piece the cover template parked on a door's approach tiles
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = d.x + dx, ny = d.y + dy;
      if (grid[key(nx, ny)] === T_TALL || grid[key(nx, ny)] === T_LOW) grid[key(nx, ny)] = T_FLOOR;
    }
  }
  return doors;
}

// Carpet is per-district now: a runner in each room, a ring around the
// dome atrium, none down the archive corridors — the floor itself tells
// the districts apart before the cover does.
function layCarpet(style, grid) {
  if (style === 'portraits') {
    rect(grid, 2, 9, 8, 2, T_CARPET); rect(grid, 11, 9, 9, 2, T_CARPET); rect(grid, 21, 9, 8, 2, T_CARPET);
  } else if (style === 'sculpture') {
    rect(grid, 2, 9, 13, 2, T_CARPET); rect(grid, 17, 9, 12, 2, T_CARPET);
  } else if (style === 'vault') {
    rect(grid, 3, 3, 24, 2, T_CARPET); rect(grid, 3, 10, 24, 2, T_CARPET); rect(grid, 3, 16, 24, 2, T_CARPET);
  } else if (style === 'botanical') {
    rect(grid, 2, 9, 12, 2, T_CARPET); rect(grid, 17, 4, 10, 2, T_CARPET);
  } else if (style === 'dome') {
    rect(grid, 10, 5, 11, 1, T_CARPET); rect(grid, 10, 14, 11, 1, T_CARPET);
    rect(grid, 10, 5, 1, 10, T_CARPET); rect(grid, 20, 5, 1, 10, T_CARPET);
  } else if (style === 'jewel') {
    rect(grid, 2, 9, 27, 2, T_CARPET); rect(grid, 15, 2, 2, 16, T_CARPET);
  } else if (style === 'archive') {
    rect(grid, 2, 17, 6, 1, T_CARPET); // entry runner only; corridors stay bare
  } else { // rotunda
    rect(grid, 9, 4, 13, 1, T_CARPET); rect(grid, 9, 15, 13, 1, T_CARPET);
    rect(grid, 9, 4, 1, 12, T_CARPET); rect(grid, 21, 4, 1, 12, T_CARPET);
  }
}

// Patrol loops per district: room loops plus a door-crossing loop whose
// waypoints sit in the doorways, so the dotted route the player learns
// is the route through the rooms. Consecutive-waypoint BFS is validated
// in buildContract; a loop a guard cannot actually walk rejects the try.
const LOOPS_BY_STYLE = {
  portraits: [
    [{ x: 4, y: 3 }, { x: 8, y: 3 }, { x: 8, y: 16 }, { x: 4, y: 16 }],
    [{ x: 5, y: 6 }, { x: 10, y: 6 }, { x: 15, y: 6 }, { x: 15, y: 13 }, { x: 20, y: 13 }, { x: 25, y: 13 }, { x: 25, y: 4 }, { x: 15, y: 4 }],
    [{ x: 23, y: 3 }, { x: 28, y: 3 }, { x: 28, y: 16 }, { x: 23, y: 16 }],
    [{ x: 12, y: 3 }, { x: 18, y: 3 }, { x: 18, y: 16 }, { x: 12, y: 16 }],
  ],
  sculpture: [
    [{ x: 4, y: 3 }, { x: 13, y: 3 }, { x: 13, y: 8 }, { x: 4, y: 8 }],
    [{ x: 6, y: 5 }, { x: 16, y: 5 }, { x: 24, y: 5 }, { x: 24, y: 14 }, { x: 16, y: 14 }, { x: 6, y: 14 }],
    [{ x: 19, y: 3 }, { x: 28, y: 3 }, { x: 28, y: 16 }, { x: 19, y: 16 }],
    [{ x: 3, y: 15 }, { x: 13, y: 15 }, { x: 13, y: 17 }, { x: 3, y: 17 }],
  ],
  vault: [
    [{ x: 4, y: 3 }, { x: 26, y: 3 }, { x: 26, y: 5 }, { x: 4, y: 5 }],
    [{ x: 22, y: 3 }, { x: 22, y: 7 }, { x: 22, y: 10 }, { x: 8, y: 10 }, { x: 8, y: 13 }, { x: 8, y: 16 }],
    [{ x: 4, y: 15 }, { x: 26, y: 15 }, { x: 26, y: 17 }, { x: 4, y: 17 }],
    [{ x: 4, y: 9 }, { x: 26, y: 9 }, { x: 26, y: 11 }, { x: 4, y: 11 }],
  ],
  botanical: [
    [{ x: 4, y: 3 }, { x: 12, y: 3 }, { x: 12, y: 16 }, { x: 4, y: 16 }],
    [{ x: 6, y: 5 }, { x: 15, y: 5 }, { x: 24, y: 5 }, { x: 24, y: 14 }, { x: 15, y: 14 }, { x: 6, y: 14 }],
    [{ x: 18, y: 3 }, { x: 28, y: 3 }, { x: 28, y: 16 }, { x: 18, y: 16 }],
  ],
  dome: [
    [{ x: 4, y: 3 }, { x: 26, y: 3 }, { x: 26, y: 5 }, { x: 4, y: 5 }],
    [{ x: 15, y: 3 }, { x: 15, y: 6 }, { x: 17, y: 9 }, { x: 15, y: 13 }, { x: 15, y: 16 }],
    [{ x: 4, y: 15 }, { x: 26, y: 15 }, { x: 26, y: 17 }, { x: 4, y: 17 }],
    [{ x: 5, y: 8 }, { x: 9, y: 8 }, { x: 9, y: 12 }, { x: 5, y: 12 }],
  ],
  jewel: [
    [{ x: 4, y: 3 }, { x: 8, y: 3 }, { x: 8, y: 16 }, { x: 4, y: 16 }],
    [{ x: 5, y: 12 }, { x: 10, y: 12 }, { x: 15, y: 12 }, { x: 15, y: 10 }, { x: 15, y: 6 }, { x: 21, y: 5 }, { x: 26, y: 5 }],
    [{ x: 23, y: 3 }, { x: 28, y: 3 }, { x: 28, y: 16 }, { x: 23, y: 16 }],
    [{ x: 12, y: 3 }, { x: 19, y: 3 }, { x: 19, y: 8 }, { x: 12, y: 8 }],
  ],
  archive: [
    [{ x: 4, y: 2 }, { x: 26, y: 2 }, { x: 26, y: 6 }, { x: 4, y: 6 }],
    [{ x: 5, y: 6 }, { x: 17, y: 8 }, { x: 24, y: 10 }, { x: 13, y: 12 }, { x: 6, y: 14 }, { x: 24, y: 14 }],
    [{ x: 4, y: 14 }, { x: 26, y: 14 }, { x: 26, y: 17 }, { x: 4, y: 17 }],
    [{ x: 4, y: 10 }, { x: 26, y: 10 }, { x: 26, y: 11 }, { x: 4, y: 11 }],
  ],
  rotunda: [
    [{ x: 4, y: 3 }, { x: 8, y: 3 }, { x: 8, y: 16 }, { x: 4, y: 16 }],
    [{ x: 6, y: 10 }, { x: 15, y: 10 }, { x: 24, y: 10 }, { x: 24, y: 4 }, { x: 15, y: 4 }],
    [{ x: 23, y: 3 }, { x: 28, y: 3 }, { x: 28, y: 16 }, { x: 23, y: 16 }],
    [{ x: 12, y: 13 }, { x: 18, y: 13 }, { x: 18, y: 16 }, { x: 12, y: 16 }],
  ],
};

// CCTV mounts: 2-3 cameras per contract, bolted to wall tiles so the
// grid (and its BFS proof) never changes. A mount only counts if its
// sweeping cone genuinely covers floor the thief walks — coverage is
// measured with the same raycast the game uses. The first mount is a
// door watcher: its cone must cross a doorway into the next room
// (rooms mapped with doors shut), so the lens guards a threshold.
// Deterministic per (district, seed).
function placeCameras(grid, doors, loot, exit, seed, rng) {
  const center = t => ({ x: t.x * TILE + TILE / 2, y: t.y * TILE + TILE / 2 });
  const range = 6.5 * TILE, half = 0.52;
  const doorSet = new Set(doors.map(d => key(d.x, d.y)));
  const hotSet = new Set([...loot, exit].map(t => key(t.x, t.y)));
  // A covered tile counts as doorway-crossing when the sight line to it
  // passes through a door tile beyond the mount's own doorstep: the
  // cone visibly spills through the threshold into the next room.
  const crossesDoor = (ox, oy, px, py) => {
    const dist = Math.hypot(px - ox, py - oy);
    const steps = Math.max(2, Math.ceil(dist / 7));
    for (let i = 1; i < steps; i++) {
      if (dist * i / steps <= TILE) continue;
      const tx = Math.floor((ox + (px - ox) * i / steps) / TILE);
      const ty = Math.floor((oy + (py - oy) * i / steps) / TILE);
      if (doorSet.has(key(tx, ty))) return true;
    }
    return false;
  };
  const coverage = (ox, oy, facing) => {
    let score = 0, crossCov = 0, doorHit = 0;
    for (const off of [-1.05, -0.5, 0, 0.5, 1.05]) {
      const viewer = { x: ox, y: oy, facing: facing + off };
      const cx = Math.floor(ox / TILE), cy = Math.floor(oy / TILE);
      for (let y = Math.max(1, cy - 7); y < Math.min(ROWS - 1, cy + 8); y++)
        for (let x = Math.max(1, cx - 7); x < Math.min(COLS - 1, cx + 8); x++) {
          if (!walkable(grid, x, y)) continue;
          const p = center({ x, y });
          if (exposure(grid, viewer, p.x, p.y, { range, half, sneaking: false, smoke: [] }) <= 0) continue;
          score += doorSet.has(key(x, y)) ? 3 : hotSet.has(key(x, y)) ? 2 : 1;
          if (doorSet.has(key(x, y))) doorHit++;
          else if (crossesDoor(ox, oy, p.x, p.y)) crossCov++;
        }
    }
    return { score: score + crossCov * 25 + (doorHit > 0 ? 60 : 0), crossCov, doorHit };
  };
  const candidates = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (grid[key(x, y)] !== T_WALL) continue;
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => walkable(grid, x + dx, y + dy));
    if (!open.length) continue;
    const c = center({ x, y });
    const facings = new Set(open.map(([dx, dy]) => Math.atan2(dy, dx)));
    for (const it of [...doors, ...loot, exit]) {
      const ic = center(it);
      if (Math.hypot(ic.x - c.x, ic.y - c.y) <= range + TILE) facings.add(Math.atan2(ic.y - c.y, ic.x - c.x));
    }
    // through-door facings: aim past a doorway into the far room
    for (const door of doors) {
      const dc = center(door);
      if (Math.hypot(dc.x - c.x, dc.y - c.y) > range + TILE) continue;
      for (const [ox2, oy2] of [[3, 0], [-3, 0], [0, 3], [0, -3]])
        facings.add(Math.atan2(dc.y + oy2 * TILE - c.y, dc.x + ox2 * TILE - c.x));
    }
    let best = null;
    for (const facing of facings) {
      // origin: step off the wall into a room (never the doorway itself,
      // or the cone starts inside the threshold it should guard), on
      // the side nearest the facing, so the raycast starts on floor
      const dirs = [...open].sort((a, b) =>
        (doorSet.has(key(x + a[0], y + a[1])) ? 1 : 0) - (doorSet.has(key(x + b[0], y + b[1])) ? 1 : 0) ||
        Math.abs(Math.atan2(a[1], a[0]) - facing) - Math.abs(Math.atan2(b[1], b[0]) - facing));
      let ox = null, oy = null;
      for (const [dx, dy] of dirs) {
        const tx2 = c.x + dx * TILE * 0.62 + Math.cos(facing) * 8;
        const ty2 = c.y + dy * TILE * 0.62 + Math.sin(facing) * 8;
        if (walkable(grid, Math.floor(tx2 / TILE), Math.floor(ty2 / TILE))) { ox = tx2; oy = ty2; break; }
      }
      if (ox === null) continue;
      const cov = coverage(ox, oy, facing);
      if (!best || cov.score > best.score) best = { facing, score: cov.score, crossCov: cov.crossCov, doorHit: cov.doorHit, ox, oy };
    }
    if (!best || best.score < 30) continue; // a lens that watches nothing is not a camera
    const interior = x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1;
    candidates.push({
      tx: x, ty: y, x: best.ox, y: best.oy, baseFacing: best.facing,
      crossCov: best.crossCov, doorHit: best.doorHit,
      score: best.score + (interior ? 6 : 0) + rng() * 4,
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const count = 2 + (seed % 2);
  const picked = [];
  // first mount: the best door watcher, so every contract has a lens
  // sweeping a threshold the thief must cross
  const doorWatcher = candidates.find(cand => cand.crossCov > 0);
  if (doorWatcher) picked.push(doorWatcher);
  for (const cand of candidates) {
    if (picked.length >= count) break;
    if (picked.includes(cand)) continue;
    if (picked.every(p => Math.abs(p.tx - cand.tx) + Math.abs(p.ty - cand.ty) >= 9)) picked.push(cand);
  }
  for (const cand of candidates) {
    if (picked.length >= 2) break;
    if (!picked.includes(cand)) picked.push(cand);
  }
  // re-centre each sweep on its strongest facing, so the cone is never
  // parked against a wall at the middle of its arc
  const singleCov = (ox, oy, facing) => {
    let score = 0;
    const viewer = { x: ox, y: oy, facing };
    const cx = Math.floor(ox / TILE), cy = Math.floor(oy / TILE);
    for (let y = Math.max(1, cy - 7); y < Math.min(ROWS - 1, cy + 8); y++)
      for (let x = Math.max(1, cx - 7); x < Math.min(COLS - 1, cx + 8); x++) {
        if (!walkable(grid, x, y)) continue;
        const p = center({ x, y });
        if (exposure(grid, viewer, p.x, p.y, { range, half, sneaking: false, smoke: [] }) <= 0) continue;
        score += doorSet.has(key(x, y)) ? 3 : hotSet.has(key(x, y)) ? 2 : 1;
        if (!doorSet.has(key(x, y)) && crossesDoor(ox, oy, p.x, p.y)) score += 25;
      }
    return score;
  };
  return picked.map(c => {
    let bestOff = 0, bestScore = -1;
    for (const off of [-0.7, -0.35, 0, 0.35, 0.7]) {
      const s = singleCov(c.x, c.y, c.baseFacing + off);
      if (s > bestScore) { bestScore = s; bestOff = off; }
    }
    return {
      tx: c.tx, ty: c.ty, x: c.x, y: c.y, baseFacing: c.baseFacing + bestOff,
      phase: rng() * Math.PI * 2, speed: 0.55 + rng() * 0.25,
    };
  });
}

export function buildContract(districtIdx, seed) {
  const district = DISTRICTS[districtIdx];
  for (let attempt = 0; attempt < 24; attempt++) {
    const rng = mulberry32(seed * 7919 + districtIdx * 104729 + attempt * 31 + 7);
    const grid = new Uint8Array(COLS * ROWS);
    for (let x = 0; x < COLS; x++) { grid[key(x, 0)] = T_WALL; grid[key(x, ROWS - 1)] = T_WALL; }
    for (let y = 0; y < ROWS; y++) { grid[key(0, y)] = T_WALL; grid[key(COLS - 1, y)] = T_WALL; }
    // per-district carpet, shadow pools in the corners, then cover, then
    // the district's walls (walls cut through cover, never through doors)
    layCarpet(district.style, grid);
    rect(grid, 1, 1, 4, 3, T_SHADOW); rect(grid, COLS - 5, 1, 4, 3, T_SHADOW);
    rect(grid, 1, ROWS - 4, 4, 3, T_SHADOW); rect(grid, COLS - 5, ROWS - 4, 4, 3, T_SHADOW);
    layCover(district.style, grid, rng);
    const doors = layWalls(district.style, grid);
    const start = { x: 2, y: ROWS - 3 };
    const exit = { x: COLS - 3, y: 2 };
    rect(grid, start.x - 1, start.y - 1, 3, 3, T_FLOOR);
    rect(grid, exit.x - 1, exit.y - 1, 3, 3, T_FLOOR);
    // loot: exhibits on pedestals — floor tiles beside tall cover, spread out
    const lootCount = 3;
    const spots = [];
    for (let y = 2; y < ROWS - 2; y++) for (let x = 2; x < COLS - 2; x++) {
      if (!walkable(grid, x, y)) continue;
      const nearCover = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[key(x + dx, y + dy)] === T_TALL);
      if (nearCover) spots.push({ x, y });
    }
    spots.sort(() => rng() - 0.5);
    const loot = [];
    for (const s of spots) {
      if (loot.length >= lootCount) break;
      if (loot.every(l => Math.abs(l.x - s.x) + Math.abs(l.y - s.y) >= 7) &&
          Math.abs(s.x - start.x) + Math.abs(s.y - start.y) >= 6)
        loot.push({ x: s.x, y: s.y, name: district.exhibits[loot.length % district.exhibits.length], taken: false });
    }
    if (loot.length < lootCount) continue;
    // BFS proof: start reaches every exhibit and the exit
    if (!bfsPath(grid, start.x, start.y, exit.x, exit.y)) continue;
    if (!loot.every(l => bfsPath(grid, start.x, start.y, l.x, l.y))) continue;
    const guardCount = district.guards[0] + (seed % (district.guards[1] - district.guards[0] + 1));
    const loops = LOOPS_BY_STYLE[district.style];
    const patrols = [];
    let loopBroken = false;
    for (let g = 0; g < guardCount; g++) {
      const loop = loops[(g + (seed % 2)) % loops.length].map(p => ({ ...p }));
      if (rng() < 0.5) loop.reverse();
      // keep only reachable waypoints, in order
      const ok = loop.filter(p => walkable(grid, p.x, p.y) && bfsPath(grid, start.x, start.y, p.x, p.y));
      if (ok.length < 2) { loopBroken = true; break; }
      // every consecutive pair (wrapping last -> first) must be walkable
      // as a patrol leg: a guard must never stall in a pause loop because
      // two neighbouring waypoints sit in rooms it cannot cross between
      for (let i = 0; i < ok.length; i++) {
        const a = ok[i], b = ok[(i + 1) % ok.length];
        if (!bfsPath(grid, a.x, a.y, b.x, b.y)) { loopBroken = true; break; }
      }
      if (loopBroken) break;
      patrols.push(ok);
    }
    if (loopBroken || patrols.length < 2) continue;
    const cameras = placeCameras(grid, doors, loot, exit, seed, rng);
    const par = 75 + seed * 4 + guardCount * 9;
    return { districtIdx, seed, district, grid, start, exit, loot, patrols, doors, cameras, rooms: ROOMS_BY_STYLE[district.style], par, solvable: true };
  }
  return null;
}
