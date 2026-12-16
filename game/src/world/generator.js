// CONTRACT_COUNT = 96 — builds one contract layout per (district, seed): cover, loot, patrols, BFS solvability proof
import { COLS, ROWS, DISTRICTS, T_FLOOR, T_WALL, T_TALL, T_LOW, T_SHADOW, T_CARPET } from './districts.js';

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

// Patrol anchor loops: rectangles guards walk between cover rows.
const LOOPS = [
  [{ x: 4, y: 3 }, { x: 26, y: 3 }, { x: 26, y: 7 }, { x: 4, y: 7 }],
  [{ x: 4, y: 12 }, { x: 26, y: 12 }, { x: 26, y: 17 }, { x: 4, y: 17 }],
  [{ x: 8, y: 8 }, { x: 22, y: 8 }, { x: 22, y: 11 }, { x: 8, y: 11 }],
  [{ x: 2, y: 2 }, { x: 28, y: 2 }, { x: 28, y: 17 }, { x: 2, y: 17 }],
];

export function buildContract(districtIdx, seed) {
  const district = DISTRICTS[districtIdx];
  for (let attempt = 0; attempt < 24; attempt++) {
    const rng = mulberry32(seed * 7919 + districtIdx * 104729 + attempt * 31 + 7);
    const grid = new Uint8Array(COLS * ROWS);
    for (let x = 0; x < COLS; x++) { grid[key(x, 0)] = T_WALL; grid[key(x, ROWS - 1)] = T_WALL; }
    for (let y = 0; y < ROWS; y++) { grid[key(0, y)] = T_WALL; grid[key(COLS - 1, y)] = T_WALL; }
    // carpet runner down the middle, shadow pools in the corners
    rect(grid, 2, 9, COLS - 4, 2, T_CARPET);
    rect(grid, 1, 1, 4, 3, T_SHADOW); rect(grid, COLS - 5, 1, 4, 3, T_SHADOW);
    rect(grid, 1, ROWS - 4, 4, 3, T_SHADOW); rect(grid, COLS - 5, ROWS - 4, 4, 3, T_SHADOW);
    layCover(district.style, grid, rng);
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
    const patrols = [];
    for (let g = 0; g < guardCount; g++) {
      const loop = LOOPS[(g + (seed % 2)) % LOOPS.length].map(p => ({ ...p }));
      if (rng() < 0.5) loop.reverse();
      // keep only reachable waypoints, in order
      const ok = loop.filter(p => walkable(grid, p.x, p.y) && bfsPath(grid, start.x, start.y, p.x, p.y));
      if (ok.length >= 2) patrols.push(ok);
    }
    if (patrols.length < 2) continue;
    const par = 75 + seed * 4 + guardCount * 9;
    return { districtIdx, seed, district, grid, start, exit, loot, patrols, par, solvable: true };
  }
  return null;
}
