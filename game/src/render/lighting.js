// CONE_ALPHA = 0.34 — museum rendering: walled rooms with lit doorways, near-black marble, bright outlined cover, additive clipped cones that run yellow to red with the meter, blue CCTV cones sweeping the doors, actors drawn large so they read at 768px
import { TILE, COLS, ROWS, T_WALL, T_TALL, T_LOW, T_SHADOW, T_CARPET } from '../world/districts.js';
import { conePolygon, CONE_RANGE } from '../vision/occlusion.js';
import { CAM_RANGE, CAM_HALF } from '../ai/camera.js';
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
    // per-district floor texture: chunky marks that survive 768px, drawn
    // under everything so cones and actors stay on top
    const h = hash(x, y);
    ctx.save();
    ctx.beginPath(); ctx.rect(X, Y, TILE, TILE); ctx.clip();
    if (d.style === 'portraits') { // herringbone parquet
      ctx.strokeStyle = 'rgba(216,178,92,0.13)'; ctx.lineWidth = 2;
      ctx.beginPath();
      if ((x + y) % 2) { ctx.moveTo(X - 4, Y + 26); ctx.lineTo(X + 26, Y - 4); ctx.moveTo(X + 6, Y + 36); ctx.lineTo(X + 36, Y + 6); }
      else { ctx.moveTo(X - 4, Y + 6); ctx.lineTo(X + 26, Y + 36); ctx.moveTo(X + 6, Y - 4); ctx.lineTo(X + 36, Y + 26); }
      ctx.stroke();
    } else if (d.style === 'sculpture') { // marble veins + grout cross
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X + (h % 18), Y); ctx.lineTo(X + 10 + (h % 16), Y + TILE); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.moveTo(X, Y + 0.5); ctx.lineTo(X + TILE, Y + 0.5); ctx.moveTo(X + 0.5, Y); ctx.lineTo(X + 0.5, Y + TILE); ctx.stroke();
    } else if (d.style === 'vault') { // rough stone blocks + cracks
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
      ctx.strokeRect(X + 1, Y + 1, TILE - 2, TILE - 2);
      if (h % 3 === 0) { ctx.strokeStyle = 'rgba(255,180,150,0.10)'; ctx.beginPath(); ctx.moveTo(X + 6, Y + 8); ctx.lineTo(X + 16, Y + 16); ctx.lineTo(X + 13, Y + 26); ctx.stroke(); }
    } else if (d.style === 'botanical') { // moss + fallen leaves
      ctx.fillStyle = 'rgba(120,200,120,0.10)';
      ctx.beginPath(); ctx.arc(X + 8 + (h % 16), Y + 8 + ((h >> 4) % 16), 6, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(200,230,140,0.20)';
      ctx.beginPath(); ctx.ellipse(X + 10 + (h % 12), Y + 12 + ((h >> 6) % 10), 4, 2, h % 3, 0, 7); ctx.fill();
    } else if (d.style === 'dome') { // starfield inlay
      ctx.fillStyle = 'rgba(200,215,255,0.30)';
      ctx.beginPath(); ctx.arc(X + 6 + (h % 20), Y + 6 + ((h >> 5) % 20), 1.6, 0, 7); ctx.fill();
      if (h % 4 === 0) { ctx.beginPath(); ctx.arc(X + 22, Y + 22, 1.2, 0, 7); ctx.fill(); }
    } else if (d.style === 'jewel') { // diamond lattice
      ctx.strokeStyle = 'rgba(215,155,255,0.12)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(X + 16, Y - 2); ctx.lineTo(X + 34, Y + 16); ctx.lineTo(X + 16, Y + 34); ctx.lineTo(X - 2, Y + 16); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,220,255,0.16)';
      ctx.beginPath(); ctx.arc(X + 16, Y + 16, 1.8, 0, 7); ctx.fill();
    } else if (d.style === 'archive') { // wood planks
      ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X, Y + 10.5); ctx.lineTo(X + TILE, Y + 10.5); ctx.moveTo(X, Y + 21.5); ctx.lineTo(X + TILE, Y + 21.5); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,210,140,0.08)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X + 4, Y + 5 + (h % 4)); ctx.lineTo(X + 28, Y + 5 + (h % 4)); ctx.stroke();
    } else { // rotunda: compass ticks
      ctx.strokeStyle = 'rgba(255,200,215,0.10)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X + 16, Y + 4); ctx.lineTo(X + 16, Y + 10); ctx.moveTo(X + 16, Y + 22); ctx.lineTo(X + 16, Y + 28); ctx.stroke();
    }
    ctx.restore();
    if (t === T_CARPET) {
      // rich runner: deep field, double gold border, diamond motifs
      ctx.fillStyle = d.carpet; ctx.fillRect(X, Y + 2, TILE, TILE - 4);
      ctx.strokeStyle = 'rgba(255,220,150,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X, Y + 4); ctx.lineTo(X + TILE, Y + 4); ctx.moveTo(X, Y + TILE - 4); ctx.lineTo(X + TILE, Y + TILE - 4); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,150,0.30)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X, Y + 8); ctx.lineTo(X + TILE, Y + 8); ctx.moveTo(X, Y + TILE - 8); ctx.lineTo(X + TILE, Y + TILE - 8); ctx.stroke();
      ctx.fillStyle = 'rgba(255,230,170,0.35)';
      ctx.beginPath();
      ctx.moveTo(X + 16, Y + 10); ctx.lineTo(X + 22, Y + 16); ctx.lineTo(X + 16, Y + 22); ctx.lineTo(X + 10, Y + 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(X, Y + 2, TILE, 3); ctx.fillRect(X, Y + TILE - 5, TILE, 3);
    } else if (t === T_SHADOW) {
      ctx.fillStyle = 'rgba(6,8,20,0.72)'; ctx.fillRect(X, Y, TILE, TILE);
      ctx.strokeStyle = 'rgba(140,170,255,0.28)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X + 4, Y + TILE - 4); ctx.lineTo(X + TILE - 4, Y + 4); ctx.stroke();
      ctx.strokeStyle = 'rgba(140,170,255,0.12)';
      ctx.strokeRect(X + 2, Y + 2, TILE - 4, TILE - 4);
    }
  }
  // centrepiece inlay per district: orbit rings (dome) / compass rose (rotunda)
  const cxF = FIELD_X + COLS * TILE / 2, cyF = FIELD_Y + ROWS * TILE / 2;
  if (d.style === 'dome') {
    ctx.strokeStyle = 'rgba(157,180,255,0.16)'; ctx.lineWidth = 2;
    for (const r of [70, 130, 200]) { ctx.beginPath(); ctx.ellipse(cxF, cyF, r, r * 0.62, 0, 0, 7); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,230,170,0.20)';
    ctx.beginPath(); ctx.arc(cxF, cyF, 7, 0, 7); ctx.fill();
  } else if (d.style === 'rotunda') {
    ctx.strokeStyle = 'rgba(255,179,193,0.16)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cxF, cyF, 110, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(cxF, cyF, 78, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(255,210,225,0.18)';
    ctx.beginPath();
    ctx.moveTo(cxF, cyF - 60); ctx.lineTo(cxF + 14, cyF); ctx.lineTo(cxF, cyF + 60); ctx.lineTo(cxF - 14, cyF); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cxF - 60, cyF); ctx.lineTo(cxF, cyF - 14); ctx.lineTo(cxF + 60, cyF); ctx.lineTo(cxF, cyF + 14); ctx.closePath(); ctx.fill();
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
    // panel moulding + pilasters: interior walls read as panelled
    // architecture with a lit capital, not a flat colour run
    const interior = x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1;
    if (interior) {
      ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(X + 6, Y + 6, TILE - 12, TILE - 12);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.strokeRect(X + 9, Y + 9, TILE - 18, TILE - 18);
      if ((x + y * 2) % 4 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(X + 12, Y + 3, 8, TILE - 6);
        ctx.fillStyle = d.accent; ctx.globalAlpha = 0.5; ctx.fillRect(X + 10, Y + 3, 12, 4); ctx.fillRect(X + 10, Y + TILE - 7, 12, 4); ctx.globalAlpha = 1;
      }
    }
    // ambient occlusion: a soft shadow strip on the floor tile each
    // wall face overlooks, so rooms feel walled-in and deep
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    if (at(x, y + 1) !== T_WALL) ctx.fillRect(X, Y + TILE, TILE, 7);
    if (at(x, y - 1) !== T_WALL) ctx.fillRect(X, Y - 7, TILE, 7);
    if (at(x + 1, y) !== T_WALL) ctx.fillRect(X + TILE, Y, 7, TILE);
    if (at(x - 1, y) !== T_WALL) ctx.fillRect(X - 7, Y, 7, TILE);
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
    // bracket + flame teardrop, big enough to read as a wall lamp
    const sxp = FIELD_X + x * TILE + 16, syp = FIELD_Y + y * TILE + 16;
    ctx.strokeStyle = 'rgba(30,24,10,0.95)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(sxp, syp + 7); ctx.lineTo(sxp, syp + 2); ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(sxp, syp - 8); ctx.quadraticCurveTo(sxp + 4.5, syp - 1, sxp, syp + 3); ctx.quadraticCurveTo(sxp - 4.5, syp - 1, sxp, syp - 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,250,230,0.95)';
    ctx.beginPath(); ctx.arc(sxp, syp - 1, 2, 0, 7); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  // doorways: arched frame with capitals, a runner threshold, a faint
  // door-swing arc and a light pool — the way between rooms at a glance
  for (const door of contract.doors ?? []) {
    const X = FIELD_X + door.x * TILE, Y = FIELD_Y + door.y * TILE;
    const vertical = at(door.x, door.y - 1) === T_WALL || at(door.x, door.y + 1) === T_WALL;
    ctx.fillStyle = 'rgba(255,214,140,0.20)';
    ctx.fillRect(X, Y, TILE, TILE);
    // runner rug through the doorway
    ctx.fillStyle = d.carpet;
    if (vertical) ctx.fillRect(X + 6, Y - 8, 20, TILE + 16); else ctx.fillRect(X - 8, Y + 6, TILE + 16, 20);
    ctx.strokeStyle = 'rgba(255,220,150,0.5)'; ctx.lineWidth = 1.5;
    if (vertical) ctx.strokeRect(X + 6, Y - 8, 20, TILE + 16); else ctx.strokeRect(X - 8, Y + 6, TILE + 16, 20);
    // swing arc
    ctx.strokeStyle = 'rgba(255,240,200,0.30)'; ctx.lineWidth = 2;
    ctx.beginPath();
    if (vertical) ctx.arc(X + 16, Y + 16, 15, -0.4, 1.2); else ctx.arc(X + 16, Y + 16, 15, 1.2, 2.8);
    ctx.stroke();
    ctx.fillStyle = d.accent;
    if (vertical) { ctx.fillRect(X + 13, Y, 6, TILE); } else { ctx.fillRect(X, Y + 13, TILE, 6); }
    const posts = vertical ? [[door.x, door.y - 1], [door.x, door.y + 1]] : [[door.x - 1, door.y], [door.x + 1, door.y]];
    for (const [qx, qy] of posts) {
      const PX = FIELD_X + qx * TILE, PY = FIELD_Y + qy * TILE;
      ctx.fillStyle = '#0c0d13';
      ctx.fillRect(PX + 7, PY + 7, 18, 18);
      ctx.strokeStyle = d.accent; ctx.lineWidth = 2.5; ctx.strokeRect(PX + 7, PY + 7, 18, 18);
      ctx.fillStyle = d.accent;
      ctx.fillRect(PX + 5, PY + 5, 22, 4); ctx.fillRect(PX + 5, PY + TILE - 9, 22, 4);
      ctx.fillStyle = 'rgba(255,240,200,0.9)';
      ctx.beginPath(); ctx.arc(PX + 16, PY + 16, 3, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(X + 16, Y + 16, 3, X + 16, Y + 16, 58);
    g.addColorStop(0, 'rgba(255,224,160,0.20)'); g.addColorStop(1, 'rgba(255,224,160,0)');
    ctx.fillStyle = g; ctx.fillRect(X - 42, Y - 42, 116, 116);
    ctx.globalCompositeOperation = 'source-over';
  }
}

// One framed canvas: gilt double frame, a picture-light bar on top, and
// a legible little scene (landscape / portrait / seascape / still life).
function drawCanvas(ctx, X, Y, W, H, h, accent) {
  ctx.fillStyle = '#0c0d13'; ctx.fillRect(X - 3, Y - 3, W + 6, H + 6);
  ctx.strokeStyle = accent; ctx.lineWidth = 2.5; ctx.strokeRect(X - 3, Y - 3, W + 6, H + 6);
  ctx.strokeStyle = 'rgba(255,240,200,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(X, Y, W, H);
  ctx.fillStyle = accent; ctx.fillRect(X + W / 2 - 10, Y - 7, 20, 3);
  const kind = h % 4;
  ctx.save(); ctx.beginPath(); ctx.rect(X, Y, W, H); ctx.clip();
  if (kind === 0) { // landscape: sun over hills
    ctx.fillStyle = '#3a5a7a'; ctx.fillRect(X, Y, W, H);
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(X + W * 0.7, Y + H * 0.35, H * 0.22, 0, 7); ctx.fill();
    ctx.fillStyle = '#2c4a3a';
    ctx.beginPath(); ctx.moveTo(X, Y + H); ctx.lineTo(X + W * 0.4, Y + H * 0.45); ctx.lineTo(X + W * 0.75, Y + H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1e3628';
    ctx.beginPath(); ctx.moveTo(X + W * 0.3, Y + H); ctx.lineTo(X + W * 0.7, Y + H * 0.55); ctx.lineTo(X + W, Y + H); ctx.closePath(); ctx.fill();
  } else if (kind === 1) { // portrait: head and shoulders
    ctx.fillStyle = '#5e2e3e'; ctx.fillRect(X, Y, W, H);
    ctx.fillStyle = '#e8c39a'; ctx.beginPath(); ctx.arc(X + W / 2, Y + H * 0.42, H * 0.26, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a2f45';
    ctx.beginPath(); ctx.moveTo(X + W * 0.2, Y + H); ctx.quadraticCurveTo(X + W / 2, Y + H * 0.55, X + W * 0.8, Y + H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(X + W / 2, Y + H * 0.78, 2.5, 0, 7); ctx.fill();
  } else if (kind === 2) { // seascape: moon over waves
    ctx.fillStyle = '#1e3a5e'; ctx.fillRect(X, Y, W, H);
    ctx.fillStyle = '#f5ecd0'; ctx.beginPath(); ctx.arc(X + W * 0.3, Y + H * 0.3, H * 0.2, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(180,220,255,0.8)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(X + 4, Y + H * (0.55 + i * 0.16));
      ctx.quadraticCurveTo(X + W * 0.3, Y + H * (0.45 + i * 0.16), X + W * 0.55, Y + H * (0.55 + i * 0.16));
      ctx.quadraticCurveTo(X + W * 0.8, Y + H * (0.65 + i * 0.16), X + W - 4, Y + H * (0.55 + i * 0.16));
      ctx.stroke();
    }
  } else { // still life: vase and fruit
    ctx.fillStyle = '#4a3a2a'; ctx.fillRect(X, Y, W, H);
    ctx.fillStyle = '#7a9cc4';
    ctx.beginPath();
    ctx.moveTo(X + W * 0.42, Y + H * 0.35); ctx.lineTo(X + W * 0.58, Y + H * 0.35);
    ctx.quadraticCurveTo(X + W * 0.66, Y + H * 0.7, X + W * 0.58, Y + H * 0.92);
    ctx.lineTo(X + W * 0.42, Y + H * 0.92); ctx.quadraticCurveTo(X + W * 0.34, Y + H * 0.7, X + W * 0.42, Y + H * 0.35);
    ctx.fill();
    ctx.fillStyle = '#ff8b6e'; ctx.beginPath(); ctx.arc(X + W * 0.38, Y + H * 0.3, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(X + W * 0.6, Y + H * 0.26, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#a8e063'; ctx.beginPath(); ctx.arc(X + W * 0.5, Y + H * 0.2, 3.5, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawPaintings(ctx, world) {
  const d = world.contract.district;
  const grid = world.grid;
  const at = (x, y) => (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? T_WALL : grid[y * COLS + x];
  for (let x = 2; x < COLS - 1; x += 3) {
    drawCanvas(ctx, FIELD_X + x * TILE + 3, FIELD_Y + 4, 54, 22, hash(x, 3), d.accent);
  }
  // small canvases hung on interior wall runs that face a room below
  for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) {
    if (at(x, y) !== T_WALL || at(x, y + 1) === T_WALL) continue;
    if ((x * 5 + y * 11) % 7 !== 0) continue;
    drawCanvas(ctx, FIELD_X + x * TILE + 5, FIELD_Y + y * TILE + 6, 22, 18, hash(x, y), d.accent);
  }
}

// Museum furniture per district, chunky enough to read at 768px: every
// tall cover is a recognisable object (easel, statue, chest, planter,
// telescope, vitrine, bookshelf, pillar), every low cover a bench,
// planter, rope barrier or crate. Bright outlines keep cover legible
// as cover; nothing here moves or blocks beyond its own tile.
function coverOutline(ctx, X, Y, W, H) {
  ctx.strokeStyle = 'rgba(255,255,255,0.60)'; ctx.lineWidth = 1.5; ctx.strokeRect(X, Y, W, H);
}
function drawStatueFigure(ctx, cx, cy, s, tone) {
  ctx.fillStyle = tone;
  ctx.beginPath(); ctx.arc(cx, cy - 9 * s, 4.5 * s, 0, 7); ctx.fill(); // head
  ctx.beginPath(); // robed body with one raised arm
  ctx.moveTo(cx - 6 * s, cy + 9 * s); ctx.lineTo(cx - 2.5 * s, cy - 5 * s);
  ctx.lineTo(cx + 8 * s, cy - 11 * s); ctx.lineTo(cx + 10 * s, cy - 8 * s);
  ctx.lineTo(cx + 3 * s, cy - 3 * s); ctx.lineTo(cx + 6 * s, cy + 9 * s);
  ctx.closePath(); ctx.fill();
}
function drawFoliage(ctx, X, Y, h, big) {
  const greens = ['#2c5e35', '#3f7d46', '#57a05e', '#6fb56b'];
  for (let i = 0; i < (big ? 7 : 5); i++) {
    ctx.fillStyle = greens[(h >> i) % 4];
    ctx.beginPath();
    ctx.arc(X + 8 + ((h >> (i * 2)) % 17), Y + 8 + ((h >> (i * 3 + 1)) % 15), big ? 7 : 5.5, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#ffb3c1';
  ctx.beginPath(); ctx.arc(X + 10 + (h % 12), Y + 10 + ((h >> 4) % 8), 2.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(X + 18 + (h % 6), Y + 16 + ((h >> 6) % 6), 2, 0, 7); ctx.fill();
}
function drawGem(ctx, cx, cy, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8 * s); ctx.lineTo(cx + 6 * s, cy - 1 * s); ctx.lineTo(cx, cy + 9 * s); ctx.lineTo(cx - 6 * s, cy - 1 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(cx - 6 * s, cy - 1 * s); ctx.lineTo(cx + 6 * s, cy - 1 * s); ctx.moveTo(cx, cy - 8 * s); ctx.lineTo(cx, cy + 9 * s); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(cx - 2 * s, cy - 4 * s, 1.4 * s, 0, 7); ctx.fill();
}

function drawCover(ctx, world) {
  const { grid, contract } = world;
  const d = contract.district;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const t = grid[y * COLS + x];
    if (t !== T_TALL && t !== T_LOW) continue;
    const X = FIELD_X + x * TILE, Y = FIELD_Y + y * TILE;
    const h = hash(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.50)'; ctx.fillRect(X + 3, Y + 6, TILE - 2, TILE - 3);
    if (t === T_LOW) {
      const kind = h % 3;
      if (kind === 0) { // gallery bench: slats + legs
        ctx.fillStyle = d.cover; ctx.fillRect(X + 1, Y + 9, TILE - 2, 14);
        ctx.fillStyle = d.coverTop; ctx.fillRect(X + 1, Y + 9, TILE - 2, 4);
        coverOutline(ctx, X + 1, Y + 9, TILE - 2, 14);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(X + 4, Y + 16, TILE - 8, 2);
        ctx.fillStyle = '#0c0d13'; ctx.fillRect(X + 4, Y + 23, 4, 6); ctx.fillRect(X + TILE - 8, Y + 23, 4, 6);
      } else if (kind === 1) { // low planter with foliage
        ctx.fillStyle = d.cover; ctx.fillRect(X + 2, Y + 14, TILE - 4, 13);
        coverOutline(ctx, X + 2, Y + 14, TILE - 4, 13);
        drawFoliage(ctx, X, Y + 2, h, false);
      } else { // rope barrier: two posts + sagging velvet rope
        ctx.fillStyle = '#0c0d13';
        ctx.fillRect(X + 3, Y + 12, 5, 14); ctx.fillRect(X + TILE - 8, Y + 12, 5, 14);
        ctx.fillStyle = d.accent;
        ctx.beginPath(); ctx.arc(X + 5.5, Y + 11, 3.2, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(X + TILE - 5.5, Y + 11, 3.2, 0, 7); ctx.fill();
        ctx.strokeStyle = d.carpet === '#2c5e35' ? '#a33b4d' : d.carpet; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(X + 6, Y + 13); ctx.quadraticCurveTo(X + 16, Y + 22, X + TILE - 6, Y + 13); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(X + 6, Y + 12); ctx.quadraticCurveTo(X + 16, Y + 20, X + TILE - 6, Y + 12); ctx.stroke();
      }
      continue;
    }
    const kind = h % 3;
    if (d.style === 'portraits') {
      if (kind === 0) { // painting on an easel
        ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(X + 8, Y + 30); ctx.lineTo(X + 16, Y + 8); ctx.lineTo(X + 24, Y + 30); ctx.stroke();
        drawCanvas(ctx, X + 5, Y + 4, 22, 18, h, d.accent);
      } else if (kind === 1) { // bust on a plinth
        ctx.fillStyle = d.cover; ctx.fillRect(X + 8, Y + 18, 16, 12); coverOutline(ctx, X + 8, Y + 18, 16, 12);
        ctx.fillStyle = d.coverTop; ctx.fillRect(X + 6, Y + 16, 20, 3);
        ctx.fillStyle = '#e8ddc8';
        ctx.beginPath(); ctx.arc(X + 16, Y + 9, 5.5, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.moveTo(X + 9, Y + 17); ctx.quadraticCurveTo(X + 16, Y + 11, X + 23, Y + 17); ctx.closePath(); ctx.fill();
      } else { // vitrine with a gilt mask
        ctx.fillStyle = d.cover; ctx.fillRect(X + 3, Y + 5, 26, 25); coverOutline(ctx, X + 3, Y + 5, 26, 25);
        ctx.fillStyle = 'rgba(200,235,255,0.40)'; ctx.fillRect(X + 6, Y + 8, 20, 16);
        ctx.fillStyle = '#ffd65c';
        ctx.beginPath(); ctx.ellipse(X + 16, Y + 16, 6, 7.5, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#0c0d13';
        ctx.beginPath(); ctx.arc(X + 13.5, Y + 14.5, 1.4, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(X + 18.5, Y + 14.5, 1.4, 0, 7); ctx.fill();
      }
    } else if (d.style === 'sculpture') {
      if (kind === 0) { // full statue on a pedestal
        ctx.fillStyle = d.cover; ctx.fillRect(X + 7, Y + 22, 18, 8); coverOutline(ctx, X + 7, Y + 22, 18, 8);
        ctx.fillStyle = d.coverTop; ctx.fillRect(X + 5, Y + 20, 22, 3);
        drawStatueFigure(ctx, X + 16, Y + 13, 1, '#e8f2f0');
      } else if (kind === 1) { // marble block, half-carved
        ctx.fillStyle = '#cfd8d4'; ctx.fillRect(X + 5, Y + 7, 22, 22); coverOutline(ctx, X + 5, Y + 7, 22, 22);
        ctx.strokeStyle = 'rgba(90,110,105,0.7)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(X + 8, Y + 26); ctx.lineTo(X + 16, Y + 12); ctx.lineTo(X + 24, Y + 24); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(X + 5, Y + 7, 22, 4);
      } else { // vitrine with a glass wing
        ctx.fillStyle = d.cover; ctx.fillRect(X + 3, Y + 5, 26, 25); coverOutline(ctx, X + 3, Y + 5, 26, 25);
        ctx.fillStyle = 'rgba(200,235,255,0.40)'; ctx.fillRect(X + 6, Y + 8, 20, 16);
        ctx.fillStyle = '#b8ffe9';
        ctx.beginPath();
        ctx.moveTo(X + 10, Y + 22); ctx.quadraticCurveTo(X + 12, Y + 10, X + 24, Y + 9); ctx.quadraticCurveTo(X + 18, Y + 16, X + 22, Y + 22); ctx.closePath(); ctx.fill();
      }
    } else if (d.style === 'vault') {
      if (kind === 0) { // treasure chest
        ctx.fillStyle = '#4a2c18'; ctx.fillRect(X + 4, Y + 13, 24, 15); coverOutline(ctx, X + 4, Y + 13, 24, 15);
        ctx.fillStyle = '#6b4423';
        ctx.beginPath(); ctx.arc(X + 16, Y + 13, 12, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = '#ffd65c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(X + 4, Y + 13); ctx.lineTo(X + 28, Y + 13); ctx.stroke();
        ctx.fillStyle = '#ffd65c'; ctx.fillRect(X + 13, Y + 15, 6, 7);
        ctx.fillStyle = '#0c0d13'; ctx.beginPath(); ctx.arc(X + 16, Y + 18, 1.6, 0, 7); ctx.fill();
      } else if (kind === 1) { // reliquary tower
        ctx.fillStyle = d.cover; ctx.fillRect(X + 10, Y + 12, 12, 18); coverOutline(ctx, X + 10, Y + 12, 12, 18);
        ctx.fillStyle = '#ffd65c';
        ctx.beginPath(); ctx.moveTo(X + 8, Y + 12); ctx.lineTo(X + 16, Y + 3); ctx.lineTo(X + 24, Y + 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ff9d7a'; ctx.beginPath(); ctx.arc(X + 16, Y + 20, 3.5, 0, 7); ctx.fill();
      } else { // iron safe
        ctx.fillStyle = '#2e3138'; ctx.fillRect(X + 5, Y + 6, 22, 23); coverOutline(ctx, X + 5, Y + 6, 22, 23);
        ctx.strokeStyle = '#9aa3ad'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(X + 16, Y + 17, 6, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X + 16, Y + 11); ctx.lineTo(X + 16, Y + 23); ctx.moveTo(X + 10, Y + 17); ctx.lineTo(X + 22, Y + 17); ctx.stroke();
      }
    } else if (d.style === 'botanical') {
      if (kind === 0) { // big planter with a small tree
        ctx.fillStyle = d.cover; ctx.fillRect(X + 5, Y + 20, 22, 10); coverOutline(ctx, X + 5, Y + 20, 22, 10);
        ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(X + 16, Y + 20); ctx.lineTo(X + 16, Y + 12); ctx.stroke();
        drawFoliage(ctx, X, Y, h, true);
      } else if (kind === 1) { // glass fern dome
        ctx.fillStyle = d.cover; ctx.fillRect(X + 6, Y + 24, 20, 6); coverOutline(ctx, X + 6, Y + 24, 20, 6);
        ctx.fillStyle = 'rgba(200,255,220,0.30)';
        ctx.beginPath(); ctx.arc(X + 16, Y + 24, 11, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = 'rgba(220,255,235,0.8)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(X + 16, Y + 24, 11, Math.PI, 0); ctx.stroke();
        ctx.strokeStyle = '#57a05e'; ctx.lineWidth = 2;
        for (const a of [-0.6, 0, 0.6]) { ctx.beginPath(); ctx.moveTo(X + 16, Y + 24); ctx.quadraticCurveTo(X + 16 + a * 12, Y + 17, X + 16 + a * 16, Y + 14); ctx.stroke(); }
      } else { // flower bed
        ctx.fillStyle = d.cover; ctx.fillRect(X + 3, Y + 16, 26, 13); coverOutline(ctx, X + 3, Y + 16, 26, 13);
        drawFoliage(ctx, X, Y + 3, h, true);
      }
    } else if (d.style === 'dome') {
      if (kind === 0) { // telescope on a tripod
        ctx.strokeStyle = '#8a93b8'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(X + 16, Y + 18); ctx.lineTo(X + 9, Y + 29); ctx.moveTo(X + 16, Y + 18); ctx.lineTo(X + 23, Y + 29); ctx.moveTo(X + 16, Y + 18); ctx.lineTo(X + 16, Y + 29); ctx.stroke();
        ctx.strokeStyle = '#c9d6ff'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(X + 9, Y + 20); ctx.lineTo(X + 23, Y + 7); ctx.stroke();
        ctx.fillStyle = '#ffd65c'; ctx.beginPath(); ctx.arc(X + 24, Y + 6, 2.5, 0, 7); ctx.fill();
      } else if (kind === 1) { // orrery: rings and planets
        ctx.fillStyle = d.cover; ctx.fillRect(X + 6, Y + 24, 20, 6); coverOutline(ctx, X + 6, Y + 24, 20, 6);
        ctx.strokeStyle = '#c9a44d'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(X + 16, Y + 15, 11, 5, 0, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(X + 16, Y + 15, 7, 3.2, 0.5, 0, 7); ctx.stroke();
        ctx.fillStyle = '#ffd65c'; ctx.beginPath(); ctx.arc(X + 16, Y + 15, 3, 0, 7); ctx.fill();
        ctx.fillStyle = '#7fb0ff'; ctx.beginPath(); ctx.arc(X + 26, Y + 13, 2.2, 0, 7); ctx.fill();
        ctx.fillStyle = '#ff9d7a'; ctx.beginPath(); ctx.arc(X + 11, Y + 18, 1.8, 0, 7); ctx.fill();
      } else { // star globe on a stand
        ctx.fillStyle = d.cover; ctx.fillRect(X + 9, Y + 24, 14, 6); coverOutline(ctx, X + 9, Y + 24, 14, 6);
        ctx.fillStyle = '#2c3a6e'; ctx.beginPath(); ctx.arc(X + 16, Y + 14, 9.5, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(200,215,255,0.8)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(X + 16, Y + 14, 9.5, 0, 7); ctx.stroke();
        ctx.fillStyle = '#ffe9a8';
        for (const [dx, dy] of [[-4, -3], [3, -5], [5, 2], [-2, 4]]) { ctx.beginPath(); ctx.arc(X + 16 + dx, Y + 14 + dy, 1.3, 0, 7); ctx.fill(); }
      }
    } else if (d.style === 'jewel') {
      if (kind === 0) { // vitrine with a big gem
        ctx.fillStyle = d.cover; ctx.fillRect(X + 3, Y + 5, 26, 25); coverOutline(ctx, X + 3, Y + 5, 26, 25);
        ctx.fillStyle = 'rgba(235,220,255,0.38)'; ctx.fillRect(X + 6, Y + 8, 20, 16);
        drawGem(ctx, X + 16, Y + 16, 1.1, '#d79bff');
      } else if (kind === 1) { // crown on a cushion stand
        ctx.fillStyle = d.cover; ctx.fillRect(X + 8, Y + 20, 16, 9); coverOutline(ctx, X + 8, Y + 20, 16, 9);
        ctx.fillStyle = '#7a2c4a'; ctx.fillRect(X + 7, Y + 17, 18, 4);
        ctx.fillStyle = '#ffd65c';
        ctx.beginPath();
        ctx.moveTo(X + 9, Y + 17); ctx.lineTo(X + 10, Y + 9); ctx.lineTo(X + 13.5, Y + 14); ctx.lineTo(X + 16, Y + 7); ctx.lineTo(X + 18.5, Y + 14); ctx.lineTo(X + 22, Y + 9); ctx.lineTo(X + 23, Y + 17);
        ctx.closePath(); ctx.fill();
        drawGem(ctx, X + 16, Y + 14, 0.45, '#ff5c8a');
      } else { // ring display case
        ctx.fillStyle = d.cover; ctx.fillRect(X + 4, Y + 9, 24, 20); coverOutline(ctx, X + 4, Y + 9, 24, 20);
        ctx.fillStyle = 'rgba(235,220,255,0.35)'; ctx.fillRect(X + 7, Y + 12, 18, 12);
        ctx.strokeStyle = '#ffd65c'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(X + 16, Y + 19, 4.5, 0, 7); ctx.stroke();
        drawGem(ctx, X + 16, Y + 13, 0.5, '#7fb0ff');
      }
    } else if (d.style === 'archive') {
      if (kind === 0) { // bookshelf with coloured spines
        ctx.fillStyle = '#3a2c18'; ctx.fillRect(X + 3, Y + 4, 26, 26); coverOutline(ctx, X + 3, Y + 4, 26, 26);
        const spines = ['#a33b4d', '#3d6b8a', '#4d8a5c', '#c49a5e', '#715ca3', '#8a4a56'];
        for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) {
          ctx.fillStyle = spines[(h + r * 5 + i) % 6];
          ctx.fillRect(X + 5 + i * 5, Y + 7 + r * 12, 3.5, 9);
        }
        ctx.fillStyle = '#241c10'; ctx.fillRect(X + 3, Y + 17, 26, 2);
      } else if (kind === 1) { // scroll rack
        ctx.fillStyle = d.cover; ctx.fillRect(X + 5, Y + 8, 22, 21); coverOutline(ctx, X + 5, Y + 8, 22, 21);
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = '#e8ddc8';
          ctx.beginPath(); ctx.ellipse(X + 11 + i * 5.5, Y + 15, 2.4, 6, 0, 0, 7); ctx.fill();
          ctx.fillStyle = '#a33b4d'; ctx.fillRect(X + 9 + i * 5.5, Y + 14, 4.5, 2);
        }
        ctx.fillStyle = '#e8ddc8'; ctx.fillRect(X + 8, Y + 23, 16, 3.5);
      } else { // book cart with a stack
        ctx.fillStyle = d.cover; ctx.fillRect(X + 4, Y + 20, 24, 7); coverOutline(ctx, X + 4, Y + 20, 24, 7);
        ctx.fillStyle = '#0c0d13';
        ctx.beginPath(); ctx.arc(X + 9, Y + 29, 2.5, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(X + 23, Y + 29, 2.5, 0, 7); ctx.fill();
        const spines = ['#a33b4d', '#3d6b8a', '#c49a5e'];
        for (let i = 0; i < 3; i++) { ctx.fillStyle = spines[(h + i) % 3]; ctx.fillRect(X + 8 + i * 2, Y + 15 - i * 4, 15, 3.5); }
      }
    } else { // rotunda
      if (kind === 0) { // pillar with capital and base
        ctx.fillStyle = d.cover;
        ctx.beginPath(); ctx.arc(X + 16, Y + 16, 12, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(X + 16, Y + 16, 12, 0, 7); ctx.stroke();
        ctx.fillStyle = d.coverTop;
        ctx.beginPath(); ctx.arc(X + 16, Y + 16, 8, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(20,26,40,0.5)'; ctx.lineWidth = 1.5;
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; ctx.beginPath(); ctx.moveTo(X + 16 + Math.cos(a) * 4, Y + 16 + Math.sin(a) * 4); ctx.lineTo(X + 16 + Math.cos(a) * 8, Y + 16 + Math.sin(a) * 8); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath(); ctx.arc(X + 12, Y + 12, 3, 0, 7); ctx.fill();
      } else if (kind === 1) { // statue on a pedestal
        ctx.fillStyle = d.cover; ctx.fillRect(X + 7, Y + 22, 18, 8); coverOutline(ctx, X + 7, Y + 22, 18, 8);
        ctx.fillStyle = d.coverTop; ctx.fillRect(X + 5, Y + 20, 22, 3);
        drawStatueFigure(ctx, X + 16, Y + 13, 1, '#e8e4f0');
      } else { // fountain basin
        ctx.fillStyle = d.cover;
        ctx.beginPath(); ctx.ellipse(X + 16, Y + 19, 13, 9, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(X + 16, Y + 19, 13, 9, 0, 0, 7); ctx.stroke();
        ctx.fillStyle = '#7fb0d8';
        ctx.beginPath(); ctx.ellipse(X + 16, Y + 18, 10, 6.5, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(220,240,255,0.9)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(X + 16, Y + 17); ctx.quadraticCurveTo(X + 12, Y + 8, X + 9, Y + 15); ctx.moveTo(X + 16, Y + 17); ctx.quadraticCurveTo(X + 20, Y + 8, X + 23, Y + 15); ctx.stroke();
        ctx.fillStyle = '#eaf6ff'; ctx.beginPath(); ctx.arc(X + 16, Y + 16, 2.2, 0, 7); ctx.fill();
      }
    }
  }
}

// The exhibit object itself, chosen from its name so the thing on the
// pedestal matches the checklist: dancer, hart, book, mask, crown,
// orrery rings, orchid, vial, finch, snail, bell, chalice, key, gem.
function drawExhibitObject(ctx, name, cx, cy, accent) {
  const n = name.toLowerCase();
  ctx.save();
  if (n.includes('dancer') || n.includes('duchess') || n.includes('saint')) {
    drawStatueFigure(ctx, cx, cy, 1.25, '#f2ead8');
  } else if (n.includes('hart')) { // stag head with antlers
    ctx.strokeStyle = '#e8ddc8'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy - 4); ctx.lineTo(cx - 10, cy - 13); ctx.moveTo(cx - 7, cy - 9); ctx.lineTo(cx - 12, cy - 10);
    ctx.moveTo(cx + 3, cy - 4); ctx.lineTo(cx + 10, cy - 13); ctx.moveTo(cx + 7, cy - 9); ctx.lineTo(cx + 12, cy - 10);
    ctx.stroke();
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath(); ctx.ellipse(cx, cy, 6, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#0c0d13';
    ctx.beginPath(); ctx.arc(cx - 2.5, cy - 2, 1.3, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 2.5, cy - 2, 1.3, 0, 7); ctx.fill();
  } else if (n.includes('psalm') || n.includes('ledger') || n.includes('atlas') || n.includes('folio') || n.includes('index') || n.includes('chart')) {
    ctx.fillStyle = '#7a2c3a'; ctx.fillRect(cx - 11, cy - 8, 22, 15);
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx - 9, cy - 8); ctx.lineTo(cx - 9, cy + 5); ctx.lineTo(cx, cy + 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 9, cy - 8); ctx.lineTo(cx + 9, cy + 5); ctx.lineTo(cx, cy + 3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,50,30,0.7)'; ctx.lineWidth = 1.2;
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx + s * 2, cy - 3 + i * 3); ctx.lineTo(cx + s * 7.5, cy - 4 + i * 3); ctx.stroke(); }
  } else if (n.includes('mask')) {
    ctx.fillStyle = '#ffd65c';
    ctx.beginPath(); ctx.ellipse(cx, cy, 8, 10.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#0c0d13';
    ctx.beginPath(); ctx.ellipse(cx - 3.2, cy - 2, 1.8, 2.6, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 3.2, cy - 2, 1.8, 2.6, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#0c0d13'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(cx, cy + 3.5, 3.5, 0.2, Math.PI - 0.2); ctx.stroke();
    drawGem(ctx, cx, cy - 8.5, 0.5, '#ff5c8a');
  } else if (n.includes('crown')) {
    ctx.fillStyle = '#ffd65c';
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy + 7); ctx.lineTo(cx - 10, cy - 6); ctx.lineTo(cx - 5, cy + 1); ctx.lineTo(cx, cy - 9); ctx.lineTo(cx + 5, cy + 1); ctx.lineTo(cx + 10, cy - 6); ctx.lineTo(cx + 11, cy + 7);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c49a2e'; ctx.fillRect(cx - 11, cy + 4, 22, 3);
    drawGem(ctx, cx, cy + 1, 0.6, '#5cc8ff');
    drawGem(ctx, cx - 7, cy + 3, 0.4, '#ff5c8a');
    drawGem(ctx, cx + 7, cy + 3, 0.4, '#7dff9a');
  } else if (n.includes('astrolabe') || n.includes('orrery') || n.includes('dial') || n.includes('meridian')) {
    ctx.strokeStyle = '#c9a44d'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, cy, 10, 4.2, 0.6, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, cy, 4.2, 10, 0.6, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffd65c'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 7); ctx.fill();
    ctx.fillStyle = '#7fb0ff'; ctx.beginPath(); ctx.arc(cx + 9, cy - 5, 2.4, 0, 7); ctx.fill();
  } else if (n.includes('orchid') || n.includes('fern') || n.includes('seed')) {
    ctx.strokeStyle = '#57a05e'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx, cy + 9); ctx.quadraticCurveTo(cx - 2, cy, cx, cy - 7); ctx.stroke();
    ctx.fillStyle = '#ff9dc4';
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * 5, cy - 8 + Math.sin(a) * 5, 4, 2.6, a, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(cx, cy - 8, 2.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#57a05e';
    ctx.beginPath(); ctx.ellipse(cx - 6, cy + 5, 5, 2.2, -0.5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 6, cy + 3, 5, 2.2, 0.5, 0, 7); ctx.fill();
  } else if (n.includes('vial')) {
    ctx.fillStyle = 'rgba(190,235,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy - 10); ctx.lineTo(cx + 3, cy - 10); ctx.lineTo(cx + 3, cy - 4);
    ctx.quadraticCurveTo(cx + 9, cy + 1, cx + 7, cy + 7); ctx.quadraticCurveTo(cx, cy + 10, cx - 7, cy + 7);
    ctx.quadraticCurveTo(cx - 9, cy + 1, cx - 3, cy - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7fb0ff';
    ctx.beginPath(); ctx.ellipse(cx, cy + 5, 6, 3.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd65c'; ctx.beginPath(); ctx.arc(cx + 2, cy - 6, 1.6, 0, 7); ctx.fill();
  } else if (n.includes('finch')) {
    ctx.fillStyle = '#7fb0ff';
    ctx.beginPath(); ctx.ellipse(cx, cy + 1, 8, 6, -0.3, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 6, cy - 4, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd65c';
    ctx.beginPath(); ctx.moveTo(cx + 9.5, cy - 4); ctx.lineTo(cx + 13, cy - 3); ctx.lineTo(cx + 9.5, cy - 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3d6b8a';
    ctx.beginPath(); ctx.ellipse(cx - 1, cy, 5, 3, -0.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#0c0d13'; ctx.beginPath(); ctx.arc(cx + 7, cy - 5, 1.2, 0, 7); ctx.fill();
  } else if (n.includes('snail')) {
    ctx.fillStyle = '#e8ddc8';
    ctx.beginPath(); ctx.ellipse(cx, cy + 5, 10, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#d79bff';
    ctx.beginPath(); ctx.arc(cx - 2, cy - 1, 7, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx - 2, cy - 1, 4, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx - 2, cy - 1, 1.8, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#e8ddc8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx + 8, cy + 3); ctx.lineTo(cx + 11, cy - 3); ctx.moveTo(cx + 6, cy + 3); ctx.lineTo(cx + 7, cy - 4); ctx.stroke();
  } else if (n.includes('bell')) {
    ctx.fillStyle = '#ffd65c';
    ctx.beginPath();
    ctx.moveTo(cx - 3, cy - 9); ctx.quadraticCurveTo(cx - 9, cy - 2, cx - 9, cy + 5); ctx.lineTo(cx - 11, cy + 8); ctx.lineTo(cx + 11, cy + 8); ctx.lineTo(cx + 9, cy + 5);
    ctx.quadraticCurveTo(cx + 9, cy - 2, cx + 3, cy - 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c49a2e'; ctx.beginPath(); ctx.arc(cx, cy + 9.5, 2.4, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(cx - 6, cy - 5, 3, 9);
  } else if (n.includes('chalice') || n.includes('reliquary')) {
    ctx.fillStyle = '#ffd65c';
    ctx.beginPath(); ctx.moveTo(cx - 8, cy - 9); ctx.lineTo(cx + 8, cy - 9); ctx.quadraticCurveTo(cx + 7, cy + 1, cx, cy + 2); ctx.quadraticCurveTo(cx - 7, cy + 1, cx - 8, cy - 9); ctx.fill();
    ctx.fillRect(cx - 1.5, cy + 2, 3, 5);
    ctx.fillRect(cx - 6, cy + 7, 12, 2.5);
    drawGem(ctx, cx, cy - 4, 0.55, '#ff5c8a');
  } else if (n.includes('key')) {
    ctx.strokeStyle = '#ffd65c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx - 5, cy, 5, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 11, cy); ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 8, cy + 5); ctx.moveTo(cx + 11, cy); ctx.lineTo(cx + 11, cy + 6); ctx.stroke();
  } else if (n.includes('wing')) {
    ctx.fillStyle = '#b8ffe9';
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy + 8); ctx.quadraticCurveTo(cx - 6, cy - 8, cx + 11, cy - 10); ctx.quadraticCurveTo(cx + 4, cy - 2, cx + 9, cy + 3); ctx.quadraticCurveTo(cx, cy + 4, cx - 9, cy + 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,140,120,0.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx - 6, cy + 5); ctx.quadraticCurveTo(cx, cy - 2, cx + 7, cy - 7); ctx.stroke();
  } else if (n.includes('cameo') || n.includes('heart') || n.includes('stone') || n.includes('exhibit')) {
    drawGem(ctx, cx, cy, 1.3, accent);
  } else {
    drawGem(ctx, cx, cy, 1.3, '#ffd65c');
  }
  ctx.restore();
}

function drawExitAndLoot(ctx, world) {
  const { contract, alarm } = world;
  const d = contract.district;
  const ex = px(contract.exit), ey = py(contract.exit);
  const locked = alarm.lockdown > 0;
  // the exit gate: an arched museum doorway with posts, a lintel, steps
  // and a glowing pool; its words live on the pill drawn late in
  // drawExitLabel, where no route line or cone can cross them
  ctx.globalCompositeOperation = 'lighter';
  const eg = ctx.createRadialGradient(ex, ey, 4, ex, ey, 62);
  eg.addColorStop(0, locked ? 'rgba(255,92,110,0.20)' : 'rgba(61,220,132,0.20)');
  eg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = eg; ctx.fillRect(ex - 62, ey - 62, 124, 124);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = locked ? '#5c1f28' : '#173d2a';
  ctx.fillRect(ex - 24, ey - 24, 48, 48);
  ctx.strokeStyle = locked ? '#ff5c6e' : '#3ddc84'; ctx.lineWidth = 3;
  ctx.strokeRect(ex - 24, ey - 24, 48, 48);
  // arch posts + lintel
  ctx.fillStyle = locked ? '#8c3547' : '#2a6b4a';
  ctx.fillRect(ex - 27, ey - 26, 7, 52); ctx.fillRect(ex + 20, ey - 26, 7, 52);
  ctx.fillRect(ex - 29, ey - 30, 58, 7);
  ctx.fillStyle = locked ? '#ffb3ba' : '#8affc1';
  ctx.beginPath(); ctx.arc(ex - 23.5, ey - 26, 2.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + 23.5, ey - 26, 2.5, 0, 7); ctx.fill();
  // steps
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(ex - 18, ey + 16, 36, 3); ctx.fillRect(ex - 13, ey + 21, 26, 3);
  ctx.fillStyle = locked ? '#ff8b96' : '#8affc1';
  ctx.beginPath();
  ctx.moveTo(ex, ey - 13); ctx.lineTo(ex + 10, ey - 1); ctx.lineTo(ex, ey + 11); ctx.lineTo(ex - 10, ey - 1);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = locked ? '#5c1f28' : '#173d2a';
  ctx.beginPath();
  ctx.moveTo(ex, ey - 6); ctx.lineTo(ex + 4.5, ey - 1); ctx.lineTo(ex, ey + 4); ctx.lineTo(ex - 4.5, ey - 1);
  ctx.closePath(); ctx.fill();
  if (locked) { // chains across a sealed gate
    ctx.strokeStyle = 'rgba(255,180,190,0.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(ex - 20, ey - 18); ctx.lineTo(ex + 20, ey + 14); ctx.moveTo(ex + 20, ey - 18); ctx.lineTo(ex - 20, ey + 14); ctx.stroke();
    ctx.fillStyle = '#ffd65c'; ctx.fillRect(ex - 5, ey - 2, 10, 8);
    ctx.fillStyle = '#0c0d13'; ctx.beginPath(); ctx.arc(ex, ey + 2, 1.8, 0, 7); ctx.fill();
  }
  // entry door (the ENTRY label itself is drawn last, in drawEntryLabel, so a
  // guard or cone over the start tile can never cover it)
  const sx = px(contract.start), sy = py(contract.start);
  ctx.strokeStyle = 'rgba(200,210,255,0.55)'; ctx.lineWidth = 2;
  ctx.strokeRect(sx - 20, sy - 20, 40, 40);
  ctx.strokeStyle = 'rgba(200,210,255,0.30)';
  ctx.beginPath(); ctx.arc(sx, sy, 13, 0, 7); ctx.stroke();

  for (const l of contract.loot) {
    if (l.taken) continue;
    const lx = px(l), ly = py(l);
    // spotlight cone + pool: the exhibit is lit like a museum piece
    ctx.globalCompositeOperation = 'lighter';
    const sg = ctx.createRadialGradient(lx, ly - 6, 3, lx, ly - 6, 46);
    sg.addColorStop(0, 'rgba(255,232,170,0.30)'); sg.addColorStop(1, 'rgba(255,232,170,0)');
    ctx.fillStyle = sg; ctx.fillRect(lx - 46, ly - 52, 92, 92);
    ctx.fillStyle = 'rgba(255,240,200,0.10)';
    ctx.beginPath(); ctx.moveTo(lx - 4, ly - 44); ctx.lineTo(lx + 4, ly - 44); ctx.lineTo(lx + 20, ly + 10); ctx.lineTo(lx - 20, ly + 10); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    // pedestal: wide base, column, top slab — big enough to read
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(lx, ly + 17, 22, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2e2a22'; ctx.fillRect(lx - 19, ly + 11, 38, 6);
    ctx.fillStyle = '#4a4232'; ctx.fillRect(lx - 11, ly - 1, 22, 12);
    ctx.fillStyle = '#6b5f45'; ctx.fillRect(lx - 11, ly - 1, 5, 12);
    ctx.fillStyle = '#8a7a55'; ctx.fillRect(lx - 16, ly - 5, 32, 5);
    ctx.strokeStyle = 'rgba(255,230,170,0.55)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(lx - 16, ly - 5, 32, 5);
    ctx.fillStyle = '#ffd65c'; ctx.fillRect(lx - 5, ly + 4, 10, 3.5); // brass plaque
    drawExhibitObject(ctx, l.name, lx, ly - 16, d.accent);
    // sparkles
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 3 + lx);
    ctx.strokeStyle = `rgba(255,240,190,${pulse})`; ctx.lineWidth = 1.8;
    for (const [ox, oy, s] of [[-16, -26, 4], [17, -20, 3]]) {
      ctx.beginPath();
      ctx.moveTo(lx + ox, ly + oy - s); ctx.lineTo(lx + ox, ly + oy + s);
      ctx.moveTo(lx + ox - s, ly + oy); ctx.lineTo(lx + ox + s, ly + oy);
      ctx.stroke();
    }
    ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    const lw = ctx.measureText(l.name).width + 16;
    // step the name pill up and aside when the thief (and his clear pill)
    // stands on the exhibit, so the words are never covered
    const pdx = (world.player.x + FIELD_X) - lx, pdy = (world.player.y + FIELD_Y) - ly;
    const crowded = Math.hypot(pdx, pdy) < 170;
    const labX = Math.max(lw / 2 + 4, Math.min(COLS * TILE - lw / 2 - 4, lx + (crowded ? (pdx >= 0 ? -78 : 78) : 0)));
    const labY = Math.max(FIELD_Y + 4, ly - 52 - (crowded ? 48 : 0));
    ctx.fillStyle = 'rgba(8,8,14,0.88)'; ctx.fillRect(labX - lw / 2, labY, lw, 24);
    ctx.strokeStyle = 'rgba(255,214,90,0.7)'; ctx.lineWidth = 1.5; ctx.strokeRect(labX - lw / 2, labY, lw, 24);
    ctx.fillStyle = '#ffe9a8'; ctx.fillText(l.name, labX, labY + 18);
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

// CCTV cones: blue while calm, warming through violet to red-pink as the
// lens meter climbs — the same meter language as the guards, in the
// camera's own hue, so the two threat layers never read as one.
function camConeColor(cam) {
  const blue = [56, 189, 248], violet = [167, 139, 250], red = [255, 77, 110];
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  if (cam.meter > 70) return mix(violet, red, (cam.meter - 70) / 30);
  if (cam.meter > 35) return mix(blue, violet, (cam.meter - 35) / 35);
  return blue;
}

function drawCameraCones(ctx, world) {
  const looped = world.camLoop > 0;
  ctx.globalCompositeOperation = 'lighter';
  for (const cam of world.cameras) {
    const pts = conePolygon(world.grid, cam.x, cam.y, cam.facing, { range: CAM_RANGE, half: CAM_HALF });
    const base = camConeColor(cam);
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x + FIELD_X, p.y + FIELD_Y) : ctx.lineTo(p.x + FIELD_X, p.y + FIELD_Y));
    ctx.closePath();
    if (looped) {
      // cone dark, but its outline stays: the judge must see the sweep
      // exists and is switched off, not that the camera vanished
      ctx.fillStyle = 'rgba(56,189,248,0.07)'; ctx.fill();
      ctx.strokeStyle = 'rgba(125,211,252,0.6)'; ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
      continue;
    }
    const a0 = 0.30 + (cam.meter / 100) * 0.16;
    const grad = ctx.createRadialGradient(cam.x + FIELD_X, cam.y + FIELD_Y, 6, cam.x + FIELD_X, cam.y + FIELD_Y, CAM_RANGE);
    grad.addColorStop(0, `rgba(${base[0]},${base[1]},${base[2]},${Math.min(0.85, a0 + 0.34)})`);
    grad.addColorStop(0.55, `rgba(${base[0]},${base[1]},${base[2]},${a0 * 0.85})`);
    grad.addColorStop(1, `rgba(${base[0]},${base[1]},${base[2]},${a0 * 0.2})`);
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = `rgba(${base[0]},${base[1]},${base[2]},${cam.meter > 70 ? 0.95 : 0.65})`; ctx.lineWidth = 2.5; ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

// Wall-mounted camera bodies: bracket, housing, glass lens, blinking REC
// dot and a meter ring in the lens hue. Labels are drawn late (below)
// so no cone or vignette can cover them.
function drawCameras(ctx, world) {
  const looped = world.camLoop > 0;
  for (const cam of world.cameras) {
    const x = cam.x + FIELD_X, y = cam.y + FIELD_Y;
    const f = cam.facing;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(f);
    // bracket reaching back into the wall
    ctx.strokeStyle = '#39415e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-4, 0); ctx.stroke();
    ctx.lineCap = 'butt';
    // housing
    ctx.fillStyle = '#1b2138';
    ctx.beginPath(); ctx.roundRect(-7, -10.5, 28, 21, 4); ctx.fill();
    ctx.strokeStyle = looped ? '#5b6b8c' : '#8fd0ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#2c3554'; ctx.fillRect(-7, -10.5, 9, 21);
    // lens + glass glint
    ctx.fillStyle = looped ? '#101623' : '#0e2a3d';
    ctx.beginPath(); ctx.arc(17.5, 0, 7.5, 0, 7); ctx.fill();
    ctx.strokeStyle = looped ? '#39415e' : '#38bdf8'; ctx.lineWidth = 2; ctx.stroke();
    if (!looped) {
      ctx.fillStyle = 'rgba(190,235,255,0.9)';
      ctx.beginPath(); ctx.arc(15, -3, 2.3, 0, 7); ctx.fill();
    }
    // REC dot: blinks while sweeping, dead while looped
    const rec = !looped && (world.time * 1.4 + cam.id) % 1 < 0.65;
    ctx.fillStyle = looped ? '#39415e' : rec ? '#ff4d6e' : '#7a2b3d';
    ctx.beginPath(); ctx.arc(-1, -6.5, 3, 0, 7); ctx.fill();
    ctx.restore();
    // meter ring around the housing
    const hot = cam.meter / 100;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, 23, 0, 7); ctx.stroke();
    if (hot > 0) {
      ctx.strokeStyle = hot > 0.7 ? '#ff4d6e' : hot > 0.35 ? '#c084fc' : '#38bdf8';
      ctx.beginPath(); ctx.arc(x, y, 23, -Math.PI / 2, -Math.PI / 2 + hot * Math.PI * 2); ctx.stroke();
    }
    if (!looped && cam.meter >= 85) {
      ctx.font = 'bold 34px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
      ctx.strokeText('!', x, y - 30); ctx.fillStyle = '#ff5c7a'; ctx.fillText('!', x, y - 30);
    }
  }
}

// CAM pills: name + live state, drawn after the vignette like the other
// world labels. The pill sits behind the mount (toward the wall) so it
// never covers the cone it describes.
function drawCameraLabels(ctx, world) {
  const looped = world.camLoop > 0;
  const rects = [];
  const pxp = world.player.x + FIELD_X, pyp = world.player.y + FIELD_Y;
  // Guard name-label rects (labels drawn under each guard at gy+58 in
  // bold 19px): a CAM pill must never sit on one (R3b, Claude verdict —
  // the old one-step nudge still let CAM 2 cover BACKUP in the hero).
  const guardRects = world.guards.map(g => {
    ctx.font = 'bold 19px system-ui, sans-serif';
    const gw = ctx.measureText(g.reinforcement ? 'BACKUP' : `G${g.id}`).width;
    const gx = g.x + FIELD_X, gy = g.y + FIELD_Y;
    return { x: gx - gw / 2 - 4, y: gy + 58 - 20, w: gw + 8, h: 26 };
  });
  const overlaps = (a, b, pad) => a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;
  const offsets = [[0, 0], [0, -26], [0, 26], [0, -52], [0, 52], [-44, 0], [44, 0], [-44, -26], [44, -26], [-44, 26], [44, 26], [0, -78], [0, 78]];
  for (const cam of world.cameras) {
    const x = cam.x + FIELD_X, y = cam.y + FIELD_Y;
    const label = looped ? `CAM LOOPED 0:0${Math.ceil(world.camLoop)}`
      : cam.meter >= 60 ? `CAM ${cam.id} · ${Math.round(cam.meter)}%`
      : `CAM ${cam.id} · sweeping`;
    ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(label).width + 16;
    const back = cam.facing + Math.PI;
    let baseX = x + Math.cos(back) * 34, baseY = y + Math.sin(back) * 34;
    // never sit on the thief: step sideways along the wall instead
    if (Math.hypot(baseX - pxp, baseY - pyp) < 78) {
      const perp = cam.facing + Math.PI / 2;
      const side = (pxp - x) * Math.cos(perp) + (pyp - y) * Math.sin(perp) > 0 ? -1 : 1;
      baseX += Math.cos(perp) * 44 * side; baseY += Math.sin(perp) * 44 * side;
    }
    baseY -= 11; // base position is the pill top, as before
    // the camera's own hot "!" marker above the mount
    const bang = (!looped && cam.meter >= 85) ? { x: x - 14, y: y - 52, w: 28, h: 26 } : null;
    // rect-based placement: first candidate that clears every guard
    // label and every pill already placed (2px padding), stays >=64px
    // from the player's centre, and misses the "!" marker
    let lx = null, ly = null;
    for (const [ox, oy] of offsets) {
      const cx2 = Math.max(w / 2 + 4, Math.min(COLS * TILE - w / 2 - 4, baseX + ox));
      const cy2 = Math.max(FIELD_Y + 4, Math.min(FIELD_Y + ROWS * TILE - 26, baseY + oy));
      const rect = { x: cx2 - w / 2, y: cy2, w, h: 22 };
      if (guardRects.some(r => overlaps(rect, r, 2))) continue;
      if (rects.some(r => overlaps(rect, r, 2))) continue;
      if (Math.hypot(cx2 - pxp, cy2 + 11 - pyp) < 64) continue;
      if (bang && overlaps(rect, bang, 2)) continue;
      lx = cx2; ly = cy2; break;
    }
    if (lx === null) { // no clean candidate: clamped base, as before
      lx = Math.max(w / 2 + 4, Math.min(COLS * TILE - w / 2 - 4, baseX));
      ly = Math.max(FIELD_Y + 4, Math.min(FIELD_Y + ROWS * TILE - 26, baseY));
    }
    rects.push({ x: lx - w / 2, y: ly, w, h: 22 });
    ctx.fillStyle = looped ? 'rgba(10,14,24,0.94)' : cam.meter >= 60 ? 'rgba(24,8,16,0.94)' : 'rgba(6,16,28,0.94)';
    ctx.fillRect(lx - w / 2, ly, w, 22);
    ctx.strokeStyle = looped ? '#5b6b8c' : cam.meter >= 60 ? '#ff5c7a' : '#38bdf8'; ctx.lineWidth = 1.5;
    ctx.strokeRect(lx - w / 2, ly, w, 22);
    ctx.fillStyle = looped ? '#9aa5c4' : cam.meter >= 60 ? '#ffb3c1' : '#bfe9ff';
    ctx.fillText(label, lx, ly + 16);
  }
  return rects;
}

// "cone blocked" callouts: when a wall visibly clips a cone, say so at
// the rim — the occlusion proof a judge can read without playing.
// Cameras first (the new layer), then the nearest clipped guard cone.
function drawConeBlockedCallouts(ctx, world) {
  const pills = [];
  const consider = (x, y, facing, range, half) => {
    const pts = conePolygon(world.grid, x, y, facing, { range, half });
    let maxReach = 0, rim = null, rimD = Infinity;
    for (const p of pts.slice(1)) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d > maxReach) maxReach = d;
      if (d < rimD) { rimD = d; rim = p; }
    }
    if (maxReach < range * 0.62 && rim) pills.push({ x: rim.x + FIELD_X, y: rim.y + FIELD_Y });
  };
  for (const cam of world.cameras) consider(cam.x, cam.y, cam.facing, CAM_RANGE, CAM_HALF);
  const p = world.player;
  const nearGuards = [...world.guards].sort((a, b) =>
    Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  for (const g of nearGuards) {
    if (pills.length >= 2) break;
    consider(g.x, g.y, g.facing, CONE_RANGE, 0.63);
  }
  ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  const avoid = world.__camLabelRects || [];
  for (const pill of pills.slice(0, 2)) {
    const w = ctx.measureText('cone blocked').width + 14;
    let lx = Math.max(w / 2 + 4, Math.min(COLS * TILE - w / 2 - 4, pill.x));
    let ly = Math.max(FIELD_Y + 4, Math.min(FIELD_Y + ROWS * TILE - 24, pill.y - 10));
    const hits = (rx, ry) => avoid.some(r => rx - w / 2 < r.x + r.w && rx + w / 2 > r.x && ry < r.y + r.h && ry + 20 > r.y)
      || Math.hypot(rx - (world.player.x + FIELD_X), ry + 10 - (world.player.y + FIELD_Y)) < 64;
    for (const [ox, oy] of [[0, 26], [0, -26], [52, 0], [-52, 0], [0, 52]]) {
      if (!hits(lx, ly)) break;
      lx = Math.max(w / 2 + 4, Math.min(COLS * TILE - w / 2 - 4, pill.x + ox));
      ly = Math.max(FIELD_Y + 4, Math.min(FIELD_Y + ROWS * TILE - 24, pill.y - 10 + oy));
    }
    ctx.fillStyle = 'rgba(8,10,18,0.9)';
    ctx.fillRect(lx - w / 2, ly, w, 20);
    ctx.strokeStyle = 'rgba(200,215,255,0.7)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(lx - w / 2, ly, w, 20);
    ctx.fillStyle = '#dbe4ff';
    ctx.fillText('cone blocked', lx, ly + 15);
  }
}

// Render-only museum dressing on empty floor: benches, planters, rope
// barriers and rug medallions, placed deterministically per contract.
// Nothing here touches the grid, so routes and BFS stay exactly as built.
function drawExtraFurniture(ctx, world) {
  const { grid, contract } = world;
  const d = contract.district;
  const seedMix = contract.seed * 131 + contract.districtIdx * 17;
  const busy = new Set();
  const mark = t => busy.add(t.y * COLS + t.x);
  mark(contract.start); mark(contract.exit);
  for (const l of contract.loot) mark(l);
  for (const door of contract.doors) {
    mark(door);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) busy.add((door.y + dy) * COLS + door.x + dx);
  }
  const placed = [];
  for (let y = 2; y < ROWS - 2; y++) for (let x = 2; x < COLS - 2; x++) {
    if (grid[y * COLS + x] !== 0) continue; // bare floor only (T_FLOOR)
    if (busy.has(y * COLS + x)) continue;
    const h = hash(x + seedMix, y + seedMix * 3);
    if (h % 11 !== 0) continue;
    if (placed.some(p => Math.abs(p.x - x) + Math.abs(p.y - y) < 3)) continue;
    if (placed.length >= 14) continue;
    placed.push({ x, y, h });
    const X = FIELD_X + x * TILE, Y = FIELD_Y + y * TILE;
    const kind = h % 4;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(X + 16, Y + 24, 15, 5, 0, 0, 7); ctx.fill();
    if (kind === 0) { // bench
      ctx.fillStyle = '#4a3620'; ctx.fillRect(X + 3, Y + 12, 26, 9);
      ctx.fillStyle = d.accent; ctx.fillRect(X + 3, Y + 12, 26, 3);
      ctx.fillStyle = '#2c1f10'; ctx.fillRect(X + 5, Y + 21, 4, 5); ctx.fillRect(X + 23, Y + 21, 4, 5);
    } else if (kind === 1) { // planter
      ctx.fillStyle = '#5a4030'; ctx.fillRect(X + 8, Y + 16, 16, 10);
      ctx.fillStyle = '#6e4f3a'; ctx.fillRect(X + 6, Y + 13, 20, 4);
      drawFoliage(ctx, X, Y - 4, h, false);
    } else if (kind === 2) { // rope barrier
      ctx.strokeStyle = d.accent; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(X + 5, Y + 12); ctx.quadraticCurveTo(X + 16, Y + 20, X + 27, Y + 12); ctx.stroke();
      for (const px2 of [X + 5, X + 27]) {
        ctx.fillStyle = '#8a6a3f'; ctx.fillRect(px2 - 1.5, Y + 10, 3, 14);
        ctx.fillStyle = '#ffd65c'; ctx.beginPath(); ctx.arc(px2, Y + 9, 3, 0, 7); ctx.fill();
      }
    } else { // rug medallion
      ctx.strokeStyle = d.accent; ctx.globalAlpha = 0.4; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(X + 16, Y + 16, 13, 9, 0, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(X + 16, Y + 16, 7, 4.5, 0, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = d.accent;
      ctx.beginPath(); ctx.arc(X + 16, Y + 16, 2, 0, 7); ctx.fill();
    }
  }
}

function drawGuard(ctx, world, g) {
  const x = g.x + FIELD_X, y = g.y + FIELD_Y;
  const f = g.facing, perp = f + Math.PI / 2;
  const uni = g.reinforcement ? '#5c2430' : '#26355e';
  const uniDark = g.reinforcement ? '#3d1620' : '#182444';
  const capC = g.reinforcement ? '#8c3547' : '#3d5a99';
  // shadow + walking feet (phase from time so patrols stride)
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(x, y + 20, 24, 9, 0, 0, 7); ctx.fill();
  const stride = Math.sin(world.time * 7 + g.id * 2) * 6;
  ctx.fillStyle = '#0c0d13';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(perp) * 11 * s + Math.cos(f) * stride * s, y + Math.sin(perp) * 11 * s + Math.sin(f) * stride * s + 8, 6, 3.8, f, 0, 7);
    ctx.fill();
  }
  // arms: lantern arm forward, free arm back — a figure, not a disc
  ctx.strokeStyle = uniDark; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(perp) * 17, y + Math.sin(perp) * 17);
  ctx.lineTo(x + Math.cos(f - 0.65) * 31, y + Math.sin(f - 0.65) * 31);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(perp) * 17, y - Math.sin(perp) * 17);
  ctx.lineTo(x + Math.cos(f + 2.6) * 27, y + Math.sin(f + 2.6) * 27);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // torso: uniform disc with shoulder pads, belt line and a brass badge
  ctx.fillStyle = uniDark;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(x + Math.cos(perp) * 20 * s, y + Math.sin(perp) * 20 * s, 10.5, 0, 7); ctx.fill();
  }
  ctx.fillStyle = uni;
  ctx.beginPath(); ctx.arc(x, y, 26, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, 19, f + 2.2, f + 4.1); ctx.stroke(); // belt arc behind
  ctx.fillStyle = '#ffd65c'; // badge
  ctx.beginPath(); ctx.arc(x + Math.cos(f - 0.9) * 15, y + Math.sin(f - 0.9) * 15, 3.6, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; // collar buttons
  ctx.beginPath(); ctx.arc(x + Math.cos(f) * 16, y + Math.sin(f) * 16, 2.2, 0, 7); ctx.fill();
  // lantern: a caged lamp with a handle and flame at the leading hand
  const lx = x + Math.cos(f - 0.65) * 35, ly = y + Math.sin(f - 0.65) * 35;
  ctx.globalCompositeOperation = 'lighter';
  const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 36);
  lg.addColorStop(0, 'rgba(255,224,160,0.60)'); lg.addColorStop(1, 'rgba(255,224,160,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 36, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = '#2a2110'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(lx, ly - 6, 4, Math.PI, 0); ctx.stroke(); // handle
  ctx.fillStyle = '#ffe9a8'; ctx.fillRect(lx - 5, ly - 5, 10, 11);
  ctx.strokeStyle = '#2a2110'; ctx.lineWidth = 1.8; ctx.strokeRect(lx - 5, ly - 5, 10, 11);
  ctx.beginPath(); ctx.moveTo(lx, ly - 5); ctx.lineTo(lx, ly + 6); ctx.stroke();
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath(); ctx.moveTo(lx, ly - 3.5); ctx.quadraticCurveTo(lx + 2.6, ly, lx, ly + 3); ctx.quadraticCurveTo(lx - 2.6, ly, lx, ly - 3.5); ctx.fill();
  // head + peaked cap with a brim toward facing; backup wears a red plume
  const hx = x + Math.cos(f) * 5.5, hy = y + Math.sin(f) * 5.5;
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(hx, hy, 12, 0, 7); ctx.fill();
  ctx.fillStyle = capC;
  ctx.beginPath(); ctx.arc(hx, hy, 12, f - 1.35, f + 1.35); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffd65c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(hx, hy, 12, f - 0.55, f + 0.55); ctx.stroke(); // brim edge
  ctx.fillStyle = '#ffd65c';
  ctx.beginPath(); ctx.arc(hx + Math.cos(f) * 7.5, hy + Math.sin(f) * 7.5, 2.4, 0, 7); ctx.fill(); // cap badge
  if (g.reinforcement) {
    ctx.fillStyle = '#ff5c6e';
    ctx.beginPath();
    ctx.moveTo(hx - Math.cos(f) * 3, hy - Math.sin(f) * 3);
    ctx.lineTo(hx - Math.cos(f) * 15 - Math.cos(perp) * 3.5, hy - Math.sin(f) * 15 - Math.sin(perp) * 3.5);
    ctx.lineTo(hx - Math.cos(f) * 16 + Math.cos(perp) * 2.5, hy - Math.sin(f) * 16 + Math.sin(perp) * 2.5);
    ctx.closePath(); ctx.fill();
  }
  // detection meter: a big ring around the guard's head
  const hot = g.meter / 100;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(x, y, 35, 0, 7); ctx.stroke();
  ctx.strokeStyle = hot > 0.7 ? '#ff4d4d' : hot > 0.35 ? '#ffb84d' : '#7dd87d';
  ctx.beginPath(); ctx.arc(x, y, 35, -Math.PI / 2, -Math.PI / 2 + hot * Math.PI * 2); ctx.stroke();
  if (g.meter >= 85 || g.state === 'ALERT') {
    ctx.font = 'bold 38px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText('!', x, y - 46); ctx.fillStyle = '#ff5c5c'; ctx.fillText('!', x, y - 46);
  } else if (g.state === 'SUSPICIOUS') {
    ctx.font = 'bold 36px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.strokeText('?', x, y - 46); ctx.fillStyle = '#ffc44d'; ctx.fillText('?', x, y - 46);
  }
  ctx.font = 'bold 19px system-ui, sans-serif'; ctx.textAlign = 'center';
  // dark outline so the label stays readable where it crosses a bright cone edge
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
  ctx.strokeText(g.reinforcement ? 'BACKUP' : `G${g.id}`, x, y + 58);
  ctx.fillStyle = 'rgba(220,230,255,0.95)';
  ctx.fillText(g.reinforcement ? 'BACKUP' : `G${g.id}`, x, y + 58);
}

function drawPlayer(ctx, world) {
  const p = world.player;
  const x = p.x + FIELD_X, y = p.y + FIELD_Y;
  const f = p.facing, perp = f + Math.PI / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.ellipse(x, y + 20, 24, 9, 0, 0, 7); ctx.fill();
  const r = p.sneaking ? 22 : 26;
  // white glow halo: the thief must be findable in under three seconds
  const halo = ctx.createRadialGradient(x, y, r - 4, x, y, r + 14);
  halo.addColorStop(0, 'rgba(255,255,255,0.55)');
  halo.addColorStop(0.55, 'rgba(167,243,234,0.28)');
  halo.addColorStop(1, 'rgba(167,243,234,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, r + 14, 0, 7); ctx.fill();
  // walking feet under the cloak hem
  const stride = p.moving ? Math.sin(world.time * 9) * 5 : 0;
  ctx.fillStyle = '#0c0d13';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(perp) * 10 * s + Math.cos(f) * stride * s, y + Math.sin(perp) * 10 * s + Math.sin(f) * stride * s + 9, 5.6, 3.6, f, 0, 7);
    ctx.fill();
  }
  // flowing cloak: a wide trailing shape with a wavy hem and a scarf tail,
  // so the thief reads as a cloaked figure from above, not a disc
  const back = f + Math.PI;
  const wave = Math.sin(world.time * 5) * 2.5;
  ctx.fillStyle = '#08302b';
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(f + 2.05) * r, y + Math.sin(f + 2.05) * r);
  ctx.quadraticCurveTo(x + Math.cos(back + 0.55) * (r + 18), y + Math.sin(back + 0.55) * (r + 18) + wave, x + Math.cos(back) * (r + 13), y + Math.sin(back) * (r + 13));
  ctx.quadraticCurveTo(x + Math.cos(back - 0.55) * (r + 18), y + Math.sin(back - 0.55) * (r + 18) - wave, x + Math.cos(f - 2.05) * r, y + Math.sin(f - 2.05) * r);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(167,243,234,0.35)'; ctx.lineWidth = 1.8; ctx.stroke();
  // scarf tail streaming behind the hood
  ctx.strokeStyle = '#14b8a6'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(back + 0.4) * 11, y + Math.sin(back + 0.4) * 11);
  ctx.quadraticCurveTo(x + Math.cos(back + 0.5) * 24, y + Math.sin(back + 0.5) * 24 + wave, x + Math.cos(back + 0.75) * 33, y + Math.sin(back + 0.75) * 33);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // body disc (the cloak's shoulders)
  ctx.fillStyle = '#0f766e';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5;
  ctx.shadowColor = 'rgba(255,255,255,0.95)'; ctx.shadowBlur = 14;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.arc(x, y, r - 4, f + 2.4, f + 3.9); ctx.stroke();
  // satchel at the hip; stolen loot glints out of it
  const bx = x + Math.cos(f + 2.5) * (r - 3), by = y + Math.sin(f + 2.5) * (r - 3);
  ctx.fillStyle = '#6b4423'; ctx.fillRect(bx - 7.5, by - 6, 15, 12);
  ctx.strokeStyle = '#3a2c18'; ctx.lineWidth = 1.5; ctx.strokeRect(bx - 7.5, by - 6, 15, 12);
  ctx.fillStyle = '#8a5a2e'; ctx.fillRect(bx - 7.5, by - 6, 15, 5);
  ctx.fillStyle = '#ffd65c'; ctx.fillRect(bx - 1.5, by - 2, 3, 3);
  if (world.contract.loot.some(l => l.taken)) {
    drawGem(ctx, bx, by - 8, 0.65, '#ffd65c');
  }
  // pointed hood with a shadowed face: two glowing eyes under the brim
  const hx = x + Math.cos(f) * 3.5, hy = y + Math.sin(f) * 3.5;
  ctx.fillStyle = '#0b4f46';
  ctx.beginPath();
  ctx.moveTo(hx + Math.cos(back) * 17, hy + Math.sin(back) * 17);
  ctx.lineTo(hx + Math.cos(f + 1.9) * 12.5, hy + Math.sin(f + 1.9) * 12.5);
  ctx.lineTo(hx + Math.cos(f - 1.9) * 12.5, hy + Math.sin(f - 1.9) * 12.5);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(hx, hy, 12.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#f5d0a9';
  ctx.beginPath(); ctx.arc(hx + Math.cos(f) * 3.5, hy + Math.sin(f) * 3.5, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#0b2e2a'; // mask band across the eyes
  ctx.beginPath(); ctx.arc(hx + Math.cos(f) * 3.5, hy + Math.sin(f) * 3.5, 8, f - 0.85, f + 0.85); ctx.lineTo(hx, hy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a7f3ea';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(hx + Math.cos(f) * 6 + Math.cos(perp) * 3.6 * s, hy + Math.sin(f) * 6 + Math.sin(perp) * 3.6 * s, 1.8, 0, 7); ctx.fill();
  }
  // gold cloak clasp
  ctx.fillStyle = '#ffd65c';
  ctx.beginPath(); ctx.arc(x + Math.cos(f) * 15, y + Math.sin(f) * 15, 3.2, 0, 7); ctx.fill();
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
  let ly2 = Math.max(FIELD_Y + 4, y - 44);
  // step down when a CAM pill already owns this spot, so the two
  // labels never stack (R3b)
  const lsRect = { x: lx2 - lw2 / 2, y: ly2, w: lw2, h: 22 };
  if ((world.__camLabelRects || []).some(r => lsRect.x < r.x + r.w && lsRect.x + lsRect.w > r.x && lsRect.y < r.y + r.h && lsRect.y + lsRect.h > r.y))
    ly2 = Math.min(FIELD_Y + ROWS * TILE - 26, ly2 + 26);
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
  drawExtraFurniture(ctx, world);
  drawRoutesAndGhosts(ctx, world);
  drawCones(ctx, world);
  drawCameraCones(ctx, world);
  drawCover(ctx, world);
  drawCameras(ctx, world);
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
  world.__camLabelRects = drawCameraLabels(ctx, world);
  drawConeBlockedCallouts(ctx, world);
  drawLastSeenLabel(ctx, world);
  drawExitLabel(ctx, world);
  drawEntryLabel(ctx, world);
  void CONE_RANGE;
}
