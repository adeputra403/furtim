// CONE_ALPHA = 0.22 — noir gallery rendering: near-black marble, additive clipped cones, light pools, readable cover
import { TILE, COLS, ROWS, T_WALL, T_TALL, T_LOW, T_SHADOW, T_CARPET } from '../world/districts.js';
import { conePolygon, CONE_RANGE } from '../vision/occlusion.js';
import { ghostETA } from '../ai/patrol.js';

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
      if (d.style === 'botanical') {
        ctx.fillStyle = '#3f7d46';
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(X + 8 + (h >> i * 3) % 18, Y + 12 + (h >> i) % 8, 5, 0, 7); ctx.fill(); }
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(X + 5, Y + 16, TILE - 10, 2); ctx.fillRect(X + 5, Y + 21, TILE - 10, 2);
      }
      continue;
    }
    const kind = h % 3;
    if (kind === 0) { // vitrine: glass case with an artifact
      ctx.fillStyle = d.cover; ctx.fillRect(X + 2, Y + 4, TILE - 4, TILE - 6);
      ctx.fillStyle = 'rgba(170,220,255,0.30)'; ctx.fillRect(X + 5, Y + 7, TILE - 10, TILE - 14);
      ctx.strokeStyle = 'rgba(220,240,255,0.8)'; ctx.lineWidth = 1.5; ctx.strokeRect(X + 5, Y + 7, TILE - 10, TILE - 14);
      ctx.fillStyle = d.accent;
      ctx.beginPath();
      ctx.moveTo(X + 16, Y + 11); ctx.lineTo(X + 22, Y + 18); ctx.lineTo(X + 16, Y + 25); ctx.lineTo(X + 10, Y + 18);
      ctx.closePath(); ctx.fill();
    } else if (kind === 1) { // statue on a pedestal
      ctx.fillStyle = d.cover; ctx.fillRect(X + 6, Y + 18, TILE - 12, TILE - 20);
      ctx.fillStyle = d.coverTop;
      ctx.beginPath(); ctx.arc(X + 16, Y + 10, 5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(X + 10, Y + 20); ctx.lineTo(X + 16, Y + 12); ctx.lineTo(X + 22, Y + 20); ctx.closePath(); ctx.fill();
    } else { // pillar
      ctx.fillStyle = d.cover;
      ctx.beginPath(); ctx.arc(X + 16, Y + 16, 13, 0, 7); ctx.fill();
      ctx.fillStyle = d.coverTop;
      ctx.beginPath(); ctx.arc(X + 16, Y + 16, 9, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.beginPath(); ctx.arc(X + 12, Y + 12, 3.5, 0, 7); ctx.fill();
    }
  }
}

function drawExitAndLoot(ctx, world) {
  const { contract, alarm } = world;
  const ex = px(contract.exit), ey = py(contract.exit);
  const locked = alarm.lockdown > 0;
  ctx.fillStyle = locked ? '#5c1f28' : '#173d2a';
  ctx.fillRect(ex - 22, ey - 22, 44, 44);
  ctx.strokeStyle = locked ? '#ff5c6e' : '#3ddc84'; ctx.lineWidth = 3;
  ctx.strokeRect(ex - 22, ey - 22, 44, 44);
  ctx.fillStyle = locked ? '#ff8b96' : '#8affc1';
  ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(locked ? 'SEALED' : 'EXIT', ex, ey + 2);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(locked ? `0:${String(Math.ceil(alarm.lockdown)).padStart(2, '0')}` : 'reach unseen', ex, ey + 20);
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
    ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
    const lw = ctx.measureText(l.name).width + 12;
    ctx.fillStyle = 'rgba(8,8,14,0.82)'; ctx.fillRect(lx - lw / 2, ly - 36, lw, 20);
    ctx.strokeStyle = 'rgba(255,214,90,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(lx - lw / 2, ly - 36, lw, 20);
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(l.name, lx, ly - 21);
  }
}

function drawRoutesAndGhosts(ctx, world) {
  for (const g of world.guards) {
    if (g.reinforcement) continue;
    ctx.strokeStyle = 'rgba(170,200,255,0.55)'; ctx.lineWidth = 2.5;
    ctx.setLineDash([2, 7]);
    ctx.beginPath();
    g.waypoints.forEach((w, i) => {
      const X = px(w), Y = py(w);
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

function drawCones(ctx, world) {
  ctx.globalCompositeOperation = 'lighter';
  for (const g of world.guards) {
    const pts = conePolygon(world.grid, g.x, g.y, g.facing); // world coords: raycast lives on the tile grid
    const hot = g.meter / 100;
    const base = g.state === 'ALERT' ? [255, 70, 60] : g.state === 'SUSPICIOUS' ? [255, 170, 60] : [255, 214, 120];
    const a0 = (g.state === 'ALERT' ? 0.42 : g.state === 'SUSPICIOUS' ? 0.36 : CONE_ALPHA) + hot * 0.14;
    const grad = ctx.createRadialGradient(g.x + FIELD_X, g.y + FIELD_Y, 10, g.x + FIELD_X, g.y + FIELD_Y, CONE_RANGE);
    grad.addColorStop(0, `rgba(${base[0]},${base[1]},${base[2]},${a0 + 0.22})`);
    grad.addColorStop(1, `rgba(${base[0]},${base[1]},${base[2]},${a0 * 0.55})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x + FIELD_X, p.y + FIELD_Y) : ctx.lineTo(p.x + FIELD_X, p.y + FIELD_Y));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = `rgba(${base[0]},${base[1]},${base[2]},0.55)`; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawGuard(ctx, world, g) {
  const x = g.x + FIELD_X, y = g.y + FIELD_Y;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(x, y + 10, 12, 5, 0, 0, 7); ctx.fill();
  // body: navy uniform, cap, facing tick
  ctx.fillStyle = g.reinforcement ? '#5c2430' : '#26355e';
  ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(x + Math.cos(g.facing) * 3, y + Math.sin(g.facing) * 3, 6.5, 0, 7); ctx.fill();
  ctx.fillStyle = g.reinforcement ? '#8c3547' : '#3d5a99';
  ctx.beginPath(); ctx.arc(x + Math.cos(g.facing) * 3, y + Math.sin(g.facing) * 3, 6.5, g.facing - 1.2, g.facing + 1.2); ctx.fill();
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(g.facing) * 10, y + Math.sin(g.facing) * 10);
  ctx.lineTo(x + Math.cos(g.facing) * 17, y + Math.sin(g.facing) * 17);
  ctx.stroke();
  // detection meter: a big ring around the guard's head
  const hot = g.meter / 100;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(x, y, 20, 0, 7); ctx.stroke();
  ctx.strokeStyle = hot > 0.8 ? '#ff4d4d' : hot > 0.35 ? '#ffb84d' : '#7dd87d';
  ctx.beginPath(); ctx.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + hot * Math.PI * 2); ctx.stroke();
  if (g.meter >= 85 || g.state === 'ALERT') {
    ctx.font = 'bold 30px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText('!', x, y - 26); ctx.fillStyle = '#ff5c5c'; ctx.fillText('!', x, y - 26);
  } else if (g.state === 'SUSPICIOUS') {
    ctx.font = 'bold 28px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText('?', x, y - 26); ctx.fillStyle = '#ffc44d'; ctx.fillText('?', x, y - 26);
  }
  ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  // dark outline so the label stays readable where it crosses a bright cone edge
  ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
  ctx.strokeText(g.reinforcement ? 'BACKUP' : `G${g.id}`, x, y + 34);
  ctx.fillStyle = 'rgba(220,230,255,0.95)';
  ctx.fillText(g.reinforcement ? 'BACKUP' : `G${g.id}`, x, y + 34);
}

function drawPlayer(ctx, world) {
  const p = world.player;
  const x = p.x + FIELD_X, y = p.y + FIELD_Y;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.ellipse(x, y + 10, 12, 5, 0, 0, 7); ctx.fill();
  const r = p.sneaking ? 11.5 : 13.5;
  ctx.fillStyle = '#0f766e';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#134e4a';
  ctx.beginPath(); ctx.arc(x + Math.cos(p.facing) * 2, y + Math.sin(p.facing) * 2, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#f5d0a9';
  ctx.beginPath(); ctx.arc(x + Math.cos(p.facing) * 4, y + Math.sin(p.facing) * 4, 3.6, 0, 7); ctx.fill();
  if (world.contract.loot.some(l => l.taken)) {
    ctx.fillStyle = '#ffd65c';
    ctx.beginPath(); ctx.arc(x - Math.cos(p.facing) * 8, y - Math.sin(p.facing) * 8, 4, 0, 7); ctx.fill();
  }
  ctx.font = 'bold 19px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
  ctx.strokeText('YOU', x, y - 20);
  ctx.fillStyle = '#a7f3ea'; ctx.fillText('YOU', x, y - 20);
  // clear-window arc: how long until a cone sweeps this spot
  if (world.clearIn !== undefined && !p.caught) {
    const label = world.clearIn === Infinity ? 'clear 8s+' : world.clearIn < 0.1 ? 'IN CONE' : `clear ${Math.floor(world.clearIn)}s`;
    ctx.strokeStyle = world.clearIn < 1.5 ? '#ff8b6e' : '#7dd87d'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 22, -Math.PI / 2, -Math.PI / 2 + Math.min(1, world.clearIn / 8) * Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText(label, x, y + 40);
    ctx.fillStyle = world.clearIn < 1.5 ? '#ffb59e' : '#b8f0b8'; ctx.fillText(label, x, y + 40);
  }
}

// ENTRY label on a dark pill, drawn after guards and the vignette so it is
// always readable even when a patrol crosses the start tile.
function drawEntryLabel(ctx, world) {
  const sx = px(world.contract.start), sy = py(world.contract.start);
  ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  const w = ctx.measureText('ENTRY').width + 14;
  ctx.fillStyle = 'rgba(8,10,20,0.88)';
  ctx.fillRect(sx - w / 2, sy + 22, w, 20);
  ctx.strokeStyle = 'rgba(200,210,255,0.7)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(sx - w / 2, sy + 22, w, 20);
  ctx.fillStyle = '#dbe4ff';
  ctx.fillText('ENTRY', sx, sy + 37);
}

export function renderField(ctx, world) {
  ctx.fillStyle = '#07080d';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawFloor(ctx, world);
  drawPaintings(ctx, world);
  drawRoutesAndGhosts(ctx, world);
  drawCones(ctx, world);
  drawCover(ctx, world);
  drawExitAndLoot(ctx, world);
  // noise + footstep rings
  for (const ring of world.noise.rings) {
    ctx.strokeStyle = ring.kind === 'stone' ? 'rgba(255,190,90,0.75)' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ring.x + FIELD_X, ring.y + FIELD_Y, ring.r, 0, 7); ctx.stroke();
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
  // last known position marker
  if (world.alarm.tier >= 2 && world.lastKnown) {
    const x = world.lastKnown.x + FIELD_X, y = world.lastKnown.y + FIELD_Y;
    ctx.strokeStyle = '#ff8b6e'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, 16 + Math.sin(world.time * 5) * 3, 0, 7); ctx.stroke();
    ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText('last seen', x, y - 24);
    ctx.fillStyle = '#ffb59e'; ctx.fillText('last seen', x, y - 24);
  }
  for (const g of world.guards) drawGuard(ctx, world, g);
  drawPlayer(ctx, world);
  // vignette
  const v = ctx.createRadialGradient(496, 384, 320, 496, 384, 760);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = v; ctx.fillRect(0, FIELD_Y, COLS * TILE, ROWS * TILE);
  drawEntryLabel(ctx, world);
  void CONE_RANGE;
}
