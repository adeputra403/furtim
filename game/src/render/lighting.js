// CONE_ALPHA = 0.34 — museum rendering: walled rooms with lit doorways, near-black marble, bright outlined cover, additive clipped cones that run yellow to red with the meter, actors drawn 1.4x so they read at 768px
import { TILE, COLS, ROWS, T_WALL, T_TALL, T_LOW, T_SHADOW, T_CARPET } from '../world/districts.js';
import { conePolygon, CONE_RANGE } from '../vision/occlusion.js';
import { ghostETA } from '../ai/patrol.js';
import { bfsPath } from '../world/generator.js';

export const VIEW_W = 1280, VIEW_H = 800;
export const FIELD_X = 0, FIELD_Y = 64;
export const PANEL_X = 1004;
const CONE_ALPHA = 0.34;

const px = t => FIELD_X + t.x * TILE + TILE / 2;
const py = t => FIELD_Y + t.y * TILE + TILE / 2;
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

function drawFloor(ctx, world) {
  const { grid, contract } = world;
  const d = contract.district;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const t = grid[y * COLS + x];
    const X = FIELD_X + x * TILE, Y = FIELD_Y + y * TILE;
    if (t === T_WALL) { ctx.fillStyle = d.wall; ctx.fillRect(X, Y, TILE, TILE); continue; }
    ctx.fillStyle = (x + y) % 2 ? d.floor[0] : d.floor[1];
    ctx.fillRect(X, Y, TILE, TILE);
    if (t === T_CARPET) {
      ctx.fillStyle = d.carpet; ctx.fillRect(X, Y + 3, TILE, TILE - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(X, Y + 3, TILE, 2); ctx.fillRect(X, Y + TILE - 5, TILE, 2);
    } else if (t === T_SHADOW) {
      ctx.fillStyle = 'rgba(6,8,20,0.72)'; ctx.fillRect(X, Y, TILE, TILE);
      ctx.strokeStyle = 'rgba(120,150,255,0.20)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X + 4, Y + TILE - 4); ctx.lineTo(X + TILE - 4, Y + 4); ctx.stroke();
    }
  }
  // marble veins
  ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const h = hash(i, 7), x = FIELD_X + (h % (COLS * TILE)), y = FIELD_Y + ((h >> 8) % (ROWS * TILE));
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 40 + (h % 50), y + ((h >> 4) % 24) - 12); ctx.stroke();
  }
  // wall sconce light pools
  ctx.globalCompositeOperation = 'lighter';
  for (let x = 3; x < COLS; x += 6) {
    for (const y of [1, ROWS - 2]) {
      const gx = FIELD_X + x * TILE + 16, gy = FIELD_Y + y * TILE + 16;
      const g = ctx.createRadialGradient(gx, gy, 4, gx, gy, 120);
      g.addColorStop(0, 'rgba(255,214,140,0.20)'); g.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = g; ctx.fillRect(gx - 120, gy - 120, 240, 240);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

// Interior walls read as architecture, not flat blocks: a lit top face,
// an accent trim line on every edge that faces a room, sconce light pools
// spilling onto the floor, and doorways framed by posts + a glowing
// threshold so the way between rooms is visible at a glance.
function drawWalls(ctx, world) {
  const { grid, contract } = world;
  const d = contract.district;
  const at = (x, y) => (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? T_WALL : grid[y * COLS + x];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (at(x, y) !== T_WALL) continue;
    const X = FIELD_X + x * TILE, Y = FIELD_Y + y * TILE;
    // solid body: wall colour lifted toward the cover tone so a wall run
    // reads as one mass, with a lit top face only where the wall meets a
    // room below it (per-tile bands would stripe the run into a ladder)
    ctx.fillStyle = d.wall; ctx.fillRect(X, Y, TILE, TILE);
    ctx.globalAlpha = 0.45; ctx.fillStyle = d.cover; ctx.fillRect(X, Y, TILE, TILE); ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(X + 4, Y + 4, TILE - 8, TILE - 8);
    if (at(x, y + 1) !== T_WALL) { ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fillRect(X, Y, TILE, 4); }
    if (at(x, y - 1) !== T_WALL) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(X, Y + TILE - 4, TILE, 4); }
    ctx.strokeStyle = d.accent; ctx.lineWidth = 2; ctx.globalAlpha = 0.55;
    ctx.beginPath();
    if (at(x, y - 1) !== T_WALL) { ctx.moveTo(X, Y + 1); ctx.lineTo(X + TILE, Y + 1); }
    if (at(x, y + 1) !== T_WALL) { ctx.moveTo(X, Y + TILE - 1); ctx.lineTo(X + TILE, Y + TILE - 1); }
    if (at(x - 1, y) !== T_WALL) { ctx.moveTo(X + 1, Y); ctx.lineTo(X + 1, Y + TILE); }
    if (at(x + 1, y) !== T_WALL) { ctx.moveTo(X + TILE - 1, Y); ctx.lineTo(X + TILE - 1, Y + TILE); }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  // sconces: a warm pool on the floor beside every few wall tiles
  ctx.globalCompositeOperation = 'lighter';
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (at(x, y) !== T_WALL || (x * 3 + y * 7) % 9 !== 0) continue;
    const side = [[0, 1], [0, -1], [1, 0], [-1, 0]].find(([dx, dy]) => at(x + dx, y + dy) !== T_WALL);
    if (!side) continue;
    const gx = FIELD_X + (x + side[0]) * TILE + 16, gy = FIELD_Y + (y + side[1]) * TILE + 16;
    const g = ctx.createRadialGradient(gx, gy, 3, gx, gy, 74);
    g.addColorStop(0, 'rgba(255,214,140,0.22)'); g.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = g; ctx.fillRect(gx - 74, gy - 74, 148, 148);
    ctx.fillStyle = 'rgba(255,232,180,0.95)';
    ctx.beginPath(); ctx.arc(FIELD_X + x * TILE + 16, FIELD_Y + y * TILE + 16, 3.5, 0, 7); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  // doorways: threshold strip + posts at the wall ends + a light pool
  for (const door of contract.doors ?? []) {
    const X = FIELD_X + door.x * TILE, Y = FIELD_Y + door.y * TILE;
    const vertical = at(door.x, door.y - 1) === T_WALL || at(door.x, door.y + 1) === T_WALL;
    ctx.fillStyle = 'rgba(255,214,140,0.20)';
    ctx.fillRect(X, Y, TILE, TILE);
    ctx.fillStyle = d.accent;
    if (vertical) { ctx.fillRect(X + 13, Y, 6, TILE); } else { ctx.fillRect(X, Y + 13, TILE, 6); }
    ctx.fillStyle = '#0c0d13';
    const posts = vertical ? [[door.x, door.y - 1], [door.x, door.y + 1]] : [[door.x - 1, door.y], [door.x + 1, door.y]];
    for (const [qx, qy] of posts) {
      const PX = FIELD_X + qx * TILE, PY = FIELD_Y + qy * TILE;
      ctx.fillRect(PX + 9, PY + 9, 14, 14);
      ctx.strokeStyle = d.accent; ctx.lineWidth = 2; ctx.strokeRect(PX + 9, PY + 9, 14, 14);
    }
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(X + 16, Y + 16, 3, X + 16, Y + 16, 58);
    g.addColorStop(0, 'rgba(255,224,160,0.20)'); g.addColorStop(1, 'rgba(255,224,160,0)');
    ctx.fillStyle = g; ctx.fillRect(X - 42, Y - 42, 116, 116);
    ctx.globalCompositeOperation = 'source-over';
  }
}

function drawPaintings(ctx, world) {
  const d = world.contract.district;
  for (let x = 2; x < COLS - 1; x += 3) {
    const X = FIELD_X + x * TILE + 3, Y = FIELD_Y + 4;
    ctx.fillStyle = '#0c0d13'; ctx.fillRect(X - 2, Y - 2, 58, 26);
    ctx.strokeStyle = d.accent; ctx.lineWidth = 2; ctx.strokeRect(X - 2, Y - 2, 58, 26);
    const h = hash(x, 3);
    ctx.fillStyle = ['#7a4a6b', '#4a6b7a', '#6b7a4a', '#7a5c3a'][h % 4];
    ctx.fillRect(X, Y, 54, 22);
    ctx.fillStyle = 'rgba(255,240,200,0.75)';
    ctx.beginPath(); ctx.arc(X + 14 + (h % 24), Y + 9, 5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(10,10,20,0.6)';
    ctx.fillRect(X + 6, Y + 15, 42, 4);
  }
}

function drawCover(ctx, world) {
  const { grid, contract } = world;
  const d = contract.district;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const t = grid[y * COLS + x];
    if (t !== T_TALL && t !== T_LOW) continue;
    const X = FIELD_X + x * TILE, Y = FIELD_Y + y * TILE;
    const h = hash(x, y);
    // drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(X + 3, Y + 5, TILE - 2, TILE - 2);
    if (t === T_LOW) {
      ctx.fillStyle = d.cover; ctx.fillRect(X + 2, Y + 8, TILE - 4, TILE - 14);
      ctx.fillStyle = d.coverTop; ctx.fillRect(X + 2, Y + 8, TILE - 4, 5);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(X + 2, Y + 8, TILE - 4, TILE - 14);
      if (d.style === 'botanical') {
        ctx.fillStyle = '#2c5e35';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(X + 8 + (h >> i * 3) % 18, Y + 12 + (h >> i) % 8, 5, 0, 7); ctx.fill(); }
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.30)';
        ctx.fillRect(X + 5, Y + 16, TILE - 10, 2); ctx.fillRect(X + 5, Y + 21, TILE - 10, 2);
      }
      continue;
    }
    const kind = h % 3;
    if (kind === 0) { // vitrine: glass case with an artifact
      ctx.fillStyle = d.cover; ctx.fillRect(X + 2, Y + 4, TILE - 4, TILE - 6);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(X + 2, Y + 4, TILE - 4, TILE - 6);
      ctx.fillStyle = 'rgba(200,235,255,0.45)'; ctx.fillRect(X + 5, Y + 7, TILE - 10, TILE - 14);
      ctx.strokeStyle = 'rgba(235,248,255,0.95)'; ctx.lineWidth = 1.5; ctx.strokeRect(X + 5, Y + 7, TILE - 10, TILE - 14);
      ctx.fillStyle = d.accent;
      ctx.beginPath();
      ctx.moveTo(X + 16, Y + 11); ctx.lineTo(X + 22, Y + 18); ctx.lineTo(X + 16, Y + 25); ctx.lineTo(X + 10, Y + 18);
      ctx.closePath(); ctx.fill();
    } else if (kind === 1) { // statue on a pedestal
      ctx.fillStyle = d.cover; ctx.fillRect(X + 6, Y + 18, TILE - 12, TILE - 20);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(X + 6, Y + 18, TILE - 12, TILE - 20);
      ctx.fillStyle = d.coverTop;
      ctx.beginPath(); ctx.arc(X + 16, Y + 10, 5.5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(X + 9, Y + 20); ctx.lineTo(X + 16, Y + 11); ctx.lineTo(X + 23, Y + 20); ctx.closePath(); ctx.fill();
    } else { // pillar
      ctx.fillStyle = d.cover;
      ctx.beginPath(); ctx.arc(X + 16, Y + 16, 13, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X + 16, Y + 16, 13, 0, 7); ctx.stroke();
      ctx.fillStyle = d.coverTop;
      ctx.beginPath(); ctx.arc(X + 16, Y + 16, 9, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(X + 12, Y + 12, 3.5, 0, 7); ctx.fill();
    }
  }
}

function drawExitAndLoot(ctx, world) {
  const { contract, alarm } = world;
  const ex = px(contract.exit), ey = py(contract.exit);
  const locked = alarm.lockdown > 0;
  // the exit tile itself; its words live on the pill drawn late in
  // drawExitLabel, where no route line or cone can cross them
  ctx.fillStyle = locked ? '#5c1f28' : '#173d2a';
  ctx.fillRect(ex - 24, ey - 24, 48, 48);
  ctx.strokeStyle = locked ? '#ff5c6e' : '#3ddc84'; ctx.lineWidth = 3;
  ctx.strokeRect(ex - 24, ey - 24, 48, 48);
  ctx.fillStyle = locked ? '#ff8b96' : '#8affc1';
  ctx.beginPath();
  ctx.moveTo(ex, ey - 12); ctx.lineTo(ex + 9, ey); ctx.lineTo(ex, ey + 12); ctx.lineTo(ex - 9, ey);
  ctx.closePath(); ctx.fill();
  // entry door (the ENTRY label itself is drawn last, in drawEntryLabel, so a
  // guard or cone over the start tile can never cover it)
  const sx = px(contract.start), sy = py(contract.start);
  ctx.strokeStyle = 'rgba(200,210,255,0.55)'; ctx.lineWidth = 2;
  ctx.strokeRect(sx - 20, sy - 20, 40, 40);

  for (const l of contract.loot) {
    if (l.taken) continue;
    const lx = px(l), ly = py(l);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(lx - 11, ly + 4, 22, 8);
    ctx.fillStyle = '#4a3a1a'; ctx.fillRect(lx - 9, ly - 2, 18, 10);
    const pulse = 0.75 + 0.25 * Math.sin(world.time * 3 + lx);
    ctx.fillStyle = `rgba(255,210,90,${pulse})`;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 16); ctx.lineTo(lx + 8, ly - 6); ctx.lineTo(lx, ly + 2); ctx.lineTo(lx - 8, ly - 6);
    ctx.closePath(); ctx.fill();
    ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    const lw = ctx.measureText(l.name).width + 16;
    ctx.fillStyle = 'rgba(8,8,14,0.88)'; ctx.fillRect(lx - lw / 2, ly - 40, lw, 24);
    ctx.strokeStyle = 'rgba(255,214,90,0.7)'; ctx.lineWidth = 1.5; ctx.strokeRect(lx - lw / 2, ly - 40, lw, 24);
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(l.name, lx, ly - 22);
  }
}

function drawRoutesAndGhosts(ctx, world) {
  for (const g of world.guards) {
    if (g.reinforcement) continue;
    // the dotted route follows the BFS path the guard actually walks,
    // through the doorways — a straight line through a wall would lie
    const routePts = [];
    for (let i = 0; i < g.waypoints.length; i++) {
      const a = g.waypoints[i], b = g.waypoints[(i + 1) % g.waypoints.length];
      const leg = bfsPath(world.grid, a.x, a.y, b.x, b.y);
      if (leg) for (const t of leg) routePts.push(t);
    }
    ctx.strokeStyle = 'rgba(170,200,255,0.55)'; ctx.lineWidth = 2.5;
    ctx.setLineDash([2, 7]);
    ctx.beginPath();
    routePts.forEach((t, i) => {
      const X = px(t), Y = py(t);
      if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    });
    ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]);
    for (const w of g.waypoints) {
      ctx.fillStyle = 'rgba(160,190,255,0.6)';
      ctx.beginPath(); ctx.arc(px(w), py(w), 3, 0, 7); ctx.fill();
    }
    // ghost: where this guard will be next, with its countdown
    if (g.state === 'CALM') {
      const wp = g.waypoints[g.wpIndex];
      const gx = px(wp), gy = py(wp);
      const eta = ghostETA(world.grid, g);
      ctx.strokeStyle = 'rgba(180,210,255,0.75)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(gx, gy, 11, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(180,210,255,0.30)';
      ctx.beginPath(); ctx.arc(gx, gy, 11, 0, 7); ctx.fill();
      ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      const label = `0:${String(Math.round(eta)).padStart(2, '0')}`;
      ctx.strokeText(label, gx, gy - 16);
      ctx.fillStyle = '#cfe2ff'; ctx.fillText(label, gx, gy - 16);
    }
  }
}

// Cone colour follows the meter, not just the state: calm yellow, warming
// through orange, and red once the meter passes 70 — so a 95% near miss
// reads red at a glance.
function coneColor(g) {
  const yellow = [255, 214, 120], orange = [255, 160, 50], red = [255, 64, 54];
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  if (g.state === 'ALERT' || g.meter >= 100) return red;
  if (g.meter > 70) return mix(orange, red, (g.meter - 70) / 30);
  if (g.meter > 35) return mix(yellow, orange, (g.meter - 35) / 35);
  return yellow;
}

function drawCones(ctx, world) {
  ctx.globalCompositeOperation = 'lighter';
  for (const g of world.guards) {
    const pts = conePolygon(world.grid, g.x, g.y, g.facing); // world coords: raycast lives on the tile grid
    const hot = g.meter / 100;
    const base = coneColor(g);
    const a0 = (g.state === 'ALERT' ? 0.42 : g.state === 'SUSPICIOUS' ? 0.36 : CONE_ALPHA) + hot * 0.14;
    // Bright at the apex, fading to a whisper at the rim: the wedge behind
    // cover stays dark because the polygon itself is clipped there.
    const grad = ctx.createRadialGradient(g.x + FIELD_X, g.y + FIELD_Y, 8, g.x + FIELD_X, g.y + FIELD_Y, CONE_RANGE);
    grad.addColorStop(0, `rgba(${base[0]},${base[1]},${base[2]},${Math.min(0.92, a0 + 0.38)})`);
    grad.addColorStop(0.55, `rgba(${base[0]},${base[1]},${base[2]},${a0 * 0.85})`);
    grad.addColorStop(1, `rgba(${base[0]},${base[1]},${base[2]},${a0 * 0.22})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x + FIELD_X, p.y + FIELD_Y) : ctx.lineTo(p.x + FIELD_X, p.y + FIELD_Y));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = `rgba(${base[0]},${base[1]},${base[2]},${g.meter > 70 ? 0.9 : 0.6})`; ctx.lineWidth = 2.5; ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawGuard(ctx, world, g) {
  const x = g.x + FIELD_X, y = g.y + FIELD_Y;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(x, y + 14, 17, 7, 0, 0, 7); ctx.fill();
  // body: navy uniform with shoulders, cap, and a lit lantern in hand —
  // drawn 1.4x so the actor reads as a character at 768px, not a dot
  // (collision stays on the tile grid)
  const perp = g.facing + Math.PI / 2;
  ctx.fillStyle = g.reinforcement ? '#4a1d27' : '#1d2a4a';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(x + Math.cos(perp) * 15 * s, y + Math.sin(perp) * 15 * s, 8, 0, 7); ctx.fill();
  }
  ctx.fillStyle = g.reinforcement ? '#5c2430' : '#26355e';
  ctx.beginPath(); ctx.arc(x, y, 20, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  // lantern: warm glow at the guard's leading hand
  const lx = x + Math.cos(g.facing - 0.7) * 22, ly = y + Math.sin(g.facing - 0.7) * 22;
  ctx.globalCompositeOperation = 'lighter';
  const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 30);
  lg.addColorStop(0, 'rgba(255,224,160,0.55)'); lg.addColorStop(1, 'rgba(255,224,160,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 30, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(lx, ly, 4.5, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,6,0.9)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(x + Math.cos(g.facing) * 4.5, y + Math.sin(g.facing) * 4.5, 9, 0, 7); ctx.fill();
  ctx.fillStyle = g.reinforcement ? '#8c3547' : '#3d5a99';
  ctx.beginPath(); ctx.arc(x + Math.cos(g.facing) * 4.5, y + Math.sin(g.facing) * 4.5, 9, g.facing - 1.2, g.facing + 1.2); ctx.fill();
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(g.facing) * 14, y + Math.sin(g.facing) * 14);
  ctx.lineTo(x + Math.cos(g.facing) * 24, y + Math.sin(g.facing) * 24);
  ctx.stroke();
  // detection meter: a big ring around the guard's head
  const hot = g.meter / 100;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(x, y, 28, 0, 7); ctx.stroke();
  ctx.strokeStyle = hot > 0.7 ? '#ff4d4d' : hot > 0.35 ? '#ffb84d' : '#7dd87d';
  ctx.beginPath(); ctx.arc(x, y, 28, -Math.PI / 2, -Math.PI / 2 + hot * Math.PI * 2); ctx.stroke();
  if (g.meter >= 85 || g.state === 'ALERT') {
    ctx.font = 'bold 38px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText('!', x, y - 36); ctx.fillStyle = '#ff5c5c'; ctx.fillText('!', x, y - 36);
  } else if (g.state === 'SUSPICIOUS') {
    ctx.font = 'bold 36px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText('?', x, y - 36); ctx.fillStyle = '#ffc44d'; ctx.fillText('?', x, y - 36);
  }
  ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  // dark outline so the label stays readable where it crosses a bright cone edge
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
  ctx.strokeText(g.reinforcement ? 'BACKUP' : `G${g.id}`, x, y + 48);
  ctx.fillStyle = 'rgba(220,230,255,0.95)';
  ctx.fillText(g.reinforcement ? 'BACKUP' : `G${g.id}`, x, y + 48);
}

function drawPlayer(ctx, world) {
  const p = world.player;
  const x = p.x + FIELD_X, y = p.y + FIELD_Y;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.ellipse(x, y + 14, 17, 7, 0, 0, 7); ctx.fill();
  const r = p.sneaking ? 16.5 : 19;
  // white glow halo: the thief must be findable in under three seconds
  const halo = ctx.createRadialGradient(x, y, r - 4, x, y, r + 13);
  halo.addColorStop(0, 'rgba(255,255,255,0.55)');
  halo.addColorStop(0.55, 'rgba(167,243,234,0.28)');
  halo.addColorStop(1, 'rgba(167,243,234,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, r + 13, 0, 7); ctx.fill();
  // cloak trailing behind the hood, so the thief reads as a cloaked
  // figure from above rather than a plain disc
  const back = p.facing + Math.PI;
  ctx.fillStyle = '#0b3b36';
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(p.facing + 2.2) * r, y + Math.sin(p.facing + 2.2) * r);
  ctx.lineTo(x + Math.cos(back) * (r + 13), y + Math.sin(back) * (r + 13));
  ctx.lineTo(x + Math.cos(p.facing - 2.2) * r, y + Math.sin(p.facing - 2.2) * r);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0f766e';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5;
  ctx.shadowColor = 'rgba(255,255,255,0.95)'; ctx.shadowBlur = 14;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#134e4a';
  ctx.beginPath(); ctx.arc(x + Math.cos(p.facing) * 3, y + Math.sin(p.facing) * 3, 8.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#f5d0a9';
  ctx.beginPath(); ctx.arc(x + Math.cos(p.facing) * 6, y + Math.sin(p.facing) * 6, 5, 0, 7); ctx.fill();
  if (world.contract.loot.some(l => l.taken)) {
    ctx.fillStyle = '#ffd65c';
    ctx.beginPath(); ctx.arc(x - Math.cos(p.facing) * 11, y - Math.sin(p.facing) * 11, 5.5, 0, 7); ctx.fill();
  }
  // YOU label on a dark pill, so it survives crossing a bright cone;
  // clamped inside the field so it never clips at a wall
  ctx.font = 'bold 22px system-ui, sans-serif'; ctx.textAlign = 'center';
  const youW = ctx.measureText('YOU').width + 18;
  const youX = Math.max(youW / 2 + 4, Math.min(COLS * TILE - youW / 2 - 4, x));
  const youY = Math.max(FIELD_Y + 4, y - r - 32);
  ctx.fillStyle = 'rgba(6,10,14,0.85)';
  ctx.fillRect(youX - youW / 2, youY, youW, 26);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(youX - youW / 2, youY, youW, 26);
  ctx.fillStyle = '#d9fffa'; ctx.fillText('YOU', youX, youY + 20);
  // clear-window arc: how long until a cone sweeps this spot
  if (world.clearIn !== undefined && !p.caught) {
    const label = world.clearIn === Infinity ? 'clear 8s+' : world.clearIn < 0.1 ? 'IN CONE' : `clear ${Math.floor(world.clearIn)}s`;
    ctx.strokeStyle = world.clearIn < 1.5 ? '#ff8b6e' : '#7dd87d'; ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x, y, r + 11, -Math.PI / 2, -Math.PI / 2 + Math.min(1, world.clearIn / 8) * Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 18px system-ui, sans-serif';
    const cw2 = ctx.measureText(label).width + 16;
    const clearX = Math.max(cw2 / 2 + 4, Math.min(COLS * TILE - cw2 / 2 - 4, x));
    const clearY = Math.min(FIELD_Y + ROWS * TILE - 28, y + r + 16);
    ctx.fillStyle = 'rgba(6,10,14,0.85)';
    ctx.fillRect(clearX - cw2 / 2, clearY, cw2, 24);
    ctx.strokeStyle = world.clearIn < 1.5 ? 'rgba(255,139,110,0.8)' : 'rgba(125,216,125,0.8)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(clearX - cw2 / 2, clearY, cw2, 24);
    ctx.fillStyle = world.clearIn < 1.5 ? '#ffb59e' : '#b8f0b8'; ctx.fillText(label, clearX, clearY + 18);
  }
}

// Dashed amber line from a sound to each guard who heard it, drawn over
// the actors so neither sprite can cover it. The "heard" pill sits beside
// the line (offset along its normal), never on top of a sprite.
function drawHeardLines(ctx, world) {
  for (const ring of world.noise.rings) {
    const cx2 = ring.x + FIELD_X, cy2 = ring.y + FIELD_Y;
    for (const g of world.guards) {
      if (!ring.heard.has(g.id)) continue;
      const gx2 = g.x + FIELD_X, gy2 = g.y + FIELD_Y;
      ctx.strokeStyle = 'rgba(255,190,90,0.9)'; ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(cx2, cy2); ctx.lineTo(gx2, gy2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,190,90,0.95)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(gx2, gy2, 34, 0, 7); ctx.stroke();
      const dx = gx2 - cx2, dy = gy2 - cy2, len = Math.hypot(dx, dy) || 1;
      const mx2 = (cx2 + gx2) / 2 - (dy / len) * 34, my2 = (cy2 + gy2) / 2 + (dx / len) * 34;
      ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
      const hw = ctx.measureText('heard').width + 14;
      ctx.fillStyle = 'rgba(20,14,4,0.92)';
      ctx.fillRect(mx2 - hw / 2, my2 - 11, hw, 22);
      ctx.strokeStyle = 'rgba(255,190,90,0.85)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(mx2 - hw / 2, my2 - 11, hw, 22);
      ctx.fillStyle = '#ffd98a'; ctx.fillText('heard', mx2, my2 + 5);
    }
  }
}

// Exit sign on a padded pill above the tile, drawn after routes, cones
// and the vignette: the words are never crossed by a patrol line, and a
// sealed exit still spells EXIT.
function drawExitLabel(ctx, world) {
  const { contract, alarm } = world;
  const ex = px(contract.exit), ey = py(contract.exit);
  const locked = alarm.lockdown > 0;
  ctx.fillStyle = locked ? '#5c1f28' : '#173d2a';
  ctx.fillRect(ex - 24, ey - 24, 48, 48);
  ctx.strokeStyle = locked ? '#ff5c6e' : '#3ddc84'; ctx.lineWidth = 3;
  ctx.strokeRect(ex - 24, ey - 24, 48, 48);
  ctx.fillStyle = locked ? '#ff8b96' : '#8affc1';
  ctx.beginPath();
  ctx.moveTo(ex, ey - 12); ctx.lineTo(ex + 9, ey); ctx.lineTo(ex, ey + 12); ctx.lineTo(ex - 9, ey);
  ctx.closePath(); ctx.fill();
  const line1 = locked ? 'EXIT · SEALED' : 'EXIT';
  const line2 = locked ? `opens 0:${String(Math.ceil(alarm.lockdown)).padStart(2, '0')}` : 'reach unseen';
  ctx.textAlign = 'center';
  ctx.font = 'bold 19px system-ui, sans-serif';
  const w1 = ctx.measureText(line1).width;
  ctx.font = 'bold 16px system-ui, sans-serif';
  const w2 = ctx.measureText(line2).width;
  const pw = Math.max(w1, w2) + 28, ph = 52;
  const cx3 = Math.max(pw / 2 + 4, Math.min(COLS * TILE - pw / 2 - 4, ex));
  const top = Math.max(FIELD_Y + 4, ey - 30 - ph);
  ctx.fillStyle = locked ? 'rgba(20,7,10,0.94)' : 'rgba(6,16,11,0.94)';
  ctx.fillRect(cx3 - pw / 2, top, pw, ph);
  ctx.strokeStyle = locked ? '#ff5c6e' : '#3ddc84'; ctx.lineWidth = 2;
  ctx.strokeRect(cx3 - pw / 2, top, pw, ph);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = locked ? '#ffb3ba' : '#8affc1';
  ctx.fillText(line1, cx3, top + 22);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = locked ? '#ff8b96' : '#b8f0d0';
  ctx.fillText(line2, cx3, top + 42);
}

// "last seen" pill over the actors: clamped inside the field, and stepped
// sideways when a guard is standing on the marker so the two never stack.
function drawLastSeenLabel(ctx, world) {
  if (world.alarm.tier < 2 || !world.lastKnown) return;
  const x = world.lastKnown.x + FIELD_X, y = world.lastKnown.y + FIELD_Y;
  ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
  const lw2 = ctx.measureText('last seen').width + 14;
  const crowded = world.guards.some(g => Math.hypot(g.x + FIELD_X - x, g.y + FIELD_Y - y) < 56);
  const lx2 = Math.max(lw2 / 2 + 4, Math.min(COLS * TILE - lw2 / 2 - 4, x + (crowded ? 64 : 0)));
  const ly2 = Math.max(FIELD_Y + 4, y - 44);
  ctx.fillStyle = 'rgba(16,8,6,0.92)';
  ctx.fillRect(lx2 - lw2 / 2, ly2, lw2, 22);
  ctx.strokeStyle = 'rgba(255,139,110,0.85)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(lx2 - lw2 / 2, ly2, lw2, 22);
  ctx.fillStyle = '#ffb59e'; ctx.fillText('last seen', lx2, ly2 + 16);
}

// ENTRY label on a dark pill, drawn after guards and the vignette so it is
// always readable even when a patrol crosses the start tile.
function drawEntryLabel(ctx, world) {
  const sx = px(world.contract.start), sy = py(world.contract.start);
  ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  const w = ctx.measureText('ENTRY').width + 16;
  // below the guard-label line, so a patrol standing on the start tile
  // keeps its G-label clear of this pill
  const top = Math.min(FIELD_Y + ROWS * TILE - 28, sy + 52);
  ctx.fillStyle = 'rgba(8,10,20,0.92)';
  ctx.fillRect(sx - w / 2, top, w, 24);
  ctx.strokeStyle = 'rgba(200,210,255,0.75)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(sx - w / 2, top, w, 24);
  ctx.fillStyle = '#dbe4ff';
  ctx.fillText('ENTRY', sx, top + 18);
}

export function renderField(ctx, world) {
  ctx.fillStyle = '#07080d';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawFloor(ctx, world);
  drawWalls(ctx, world);
  drawPaintings(ctx, world);
  drawRoutesAndGhosts(ctx, world);
  drawCones(ctx, world);
  drawCover(ctx, world);
  drawExitAndLoot(ctx, world);
  // noise rings at the thief's feet: a bright core inside a soft glow, so
  // a step reads as a pulse of sound even at 768px (the dashed "heard"
  // lines are drawn later, over the actors, in drawHeardLines)
  for (const ring of world.noise.rings) {
    const fade = Math.max(0, 1 - ring.r / ring.maxR);
    const cx2 = ring.x + FIELD_X, cy2 = ring.y + FIELD_Y;
    const core = ring.kind === 'stone' ? `rgba(255,190,90,${0.55 + 0.45 * fade})`
      : ring.kind === 'sneak' ? `rgba(167,243,234,${0.5 + 0.45 * fade})`
      : `rgba(210,248,255,${0.55 + 0.45 * fade})`;
    ctx.strokeStyle = ring.kind === 'stone' ? 'rgba(255,190,90,0.28)' : 'rgba(125,211,252,0.28)';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(cx2, cy2, ring.r, 0, 7); ctx.stroke();
    ctx.strokeStyle = core; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx2, cy2, ring.r, 0, 7); ctx.stroke();
  }
  for (const fr of world.footRings) {
    ctx.strokeStyle = `rgba(200,220,255,${0.35 * (1 - fr.r / 40)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(fr.x + FIELD_X, fr.y + FIELD_Y, fr.r, 0, 7); ctx.stroke();
  }
  // smoke
  for (const c of world.tools.clouds) {
    const g = ctx.createRadialGradient(c.x + FIELD_X, c.y + FIELD_Y, 6, c.x + FIELD_X, c.y + FIELD_Y, c.r);
    g.addColorStop(0, 'rgba(190,195,205,0.55)'); g.addColorStop(1, 'rgba(190,195,205,0.05)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(c.x + FIELD_X, c.y + FIELD_Y, c.r, 0, 7); ctx.fill();
  }
  for (const s of world.tools.flying) {
    ctx.fillStyle = '#d8d8e0';
    ctx.beginPath(); ctx.arc(s.x + FIELD_X, s.y + FIELD_Y, 4, 0, 7); ctx.fill();
  }
  // last known position marker (its pill label is drawn late, in
  // drawLastSeenLabel, so no guard glyph can cover it)
  if (world.alarm.tier >= 2 && world.lastKnown) {
    const x = world.lastKnown.x + FIELD_X, y = world.lastKnown.y + FIELD_Y;
    ctx.strokeStyle = '#ff8b6e'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, 16 + Math.sin(world.time * 5) * 3, 0, 7); ctx.stroke();
  }
  for (const g of world.guards) drawGuard(ctx, world, g);
  drawPlayer(ctx, world);
  // vignette
  const v = ctx.createRadialGradient(496, 384, 320, 496, 384, 760);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = v; ctx.fillRect(0, FIELD_Y, COLS * TILE, ROWS * TILE);
  drawHeardLines(ctx, world);
  drawLastSeenLabel(ctx, world);
  drawExitLabel(ctx, world);
  drawEntryLabel(ctx, world);
  void CONE_RANGE;
}
