// HUD_TEXT_MIN = 22 — live side panel + top chip + 24-thumbnail contract strip: every panel shows state that changes
import { TILE, COLS, ROWS, T_TALL, T_LOW, T_WALL } from '../world/districts.js';
import { PANEL_X, VIEW_W } from '../render/lighting.js';
import { TIER_NAMES } from '../ai/reinforcement.js';
import { CONTRACT_COUNT, contractName } from '../meta/contracts.js';
import { buildContract } from '../world/generator.js';
import { contractAt } from '../meta/contracts.js';

export const HUD_TEXT_MIN = 22;
const KEY = 30, NORM = 22, SMALL = 20;
const INK = '#e8ecf8', DIM = '#9aa5c4', GOLD = '#ffd65c';

const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Mini-render of one contract layout for the bottom strip (drawn once, cached).
const thumbCache = new Map();
function thumbnail(n) {
  if (thumbCache.has(n)) return thumbCache.get(n);
  const { districtIdx, seed } = contractAt(n);
  const c = buildContract(districtIdx, seed);
  const cv = document.createElement('canvas');
  cv.width = COLS * 2; cv.height = ROWS * 2;
  const g = cv.getContext('2d');
  g.fillStyle = c.district.floor[1]; g.fillRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const t = c.grid[y * COLS + x];
    if (t === T_WALL) g.fillStyle = c.district.wall;
    else if (t === T_TALL) g.fillStyle = c.district.coverTop;
    else if (t === T_LOW) g.fillStyle = c.district.cover;
    else continue;
    g.fillRect(x * 2, y * 2, 2, 2);
  }
  g.fillStyle = '#3ddc84'; g.fillRect(c.exit.x * 2 - 1, c.exit.y * 2 - 1, 4, 4);
  g.fillStyle = GOLD;
  for (const l of c.loot) g.fillRect(l.x * 2 - 1, l.y * 2 - 1, 3, 3);
  g.fillStyle = '#a7f3ea'; g.fillRect(c.start.x * 2 - 1, c.start.y * 2 - 1, 3, 3);
  thumbCache.set(n, cv);
  return cv;
}

export function renderHUD(ctx, world) {
  const { contract, alarm, player, progress } = world;
  const taken = contract.loot.filter(l => l.taken).length;
  // ---- top bar ----
  ctx.fillStyle = '#0b0d16'; ctx.fillRect(0, 0, VIEW_W, 64);
  ctx.strokeStyle = '#2a2f45'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 64); ctx.lineTo(VIEW_W, 64); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = 'bold 34px Georgia, serif'; ctx.fillStyle = GOLD;
  ctx.fillText('FURTIM', 16, 43);
  const titleW = ctx.measureText('FURTIM').width;
  ctx.font = '20px system-ui, sans-serif'; ctx.fillStyle = DIM;
  ctx.fillText('night gallery', 16 + titleW + 14, 42);
  // contracts chip
  const chip = `CONTRACTS ${progress.ghosted.size}/${CONTRACT_COUNT} GHOSTED`;
  ctx.font = `bold ${KEY}px system-ui, sans-serif`;
  const cw = ctx.measureText(chip).width + 28;
  ctx.fillStyle = '#1c2138'; ctx.fillRect(330, 12, cw, 40);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(330, 12, cw, 40);
  ctx.fillStyle = GOLD; ctx.fillText(chip, 344, 42);
  // timer + loot + alarm
  ctx.font = `bold ${KEY}px system-ui, sans-serif`; ctx.fillStyle = INK;
  ctx.fillText(fmtTime(world.time), 330 + cw + 24, 42);
  ctx.fillStyle = DIM; ctx.font = `${SMALL}px system-ui, sans-serif`;
  ctx.fillText(`par ${fmtTime(contract.par)}`, 330 + cw + 24, 60);
  ctx.font = `bold ${KEY}px system-ui, sans-serif`; ctx.fillStyle = GOLD;
  ctx.fillText(`◆ ${taken}/${contract.loot.length}`, 330 + cw + 150, 42);
  const tier = TIER_NAMES[alarm.tier];
  ctx.fillStyle = alarm.tier >= 3 ? '#ff5c6e' : alarm.tier === 2 ? '#ffb84d' : alarm.tier === 1 ? '#ffe08a' : '#7dd87d';
  ctx.fillText(tier, 330 + cw + 250, 42);
  if (alarm.lockdown > 0) {
    ctx.fillStyle = '#ff8b96';
    ctx.fillText(`0:${String(Math.ceil(alarm.lockdown)).padStart(2, '0')}`, 330 + cw + 250 + ctx.measureText(tier).width + 14, 42);
  }

  // ---- right panel ----
  const X = PANEL_X;
  ctx.fillStyle = '#0b0d16'; ctx.fillRect(X, 64, VIEW_W - X, 640);
  ctx.strokeStyle = '#2a2f45';
  ctx.beginPath(); ctx.moveTo(X, 64); ctx.lineTo(X, 704); ctx.stroke();
  let y = 96;
  ctx.fillStyle = INK; ctx.font = `bold ${NORM}px system-ui, sans-serif`;
  ctx.fillText(`Contract ${world.contractIndex + 1}`, X + 14, y); y += 26;
  ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`;
  ctx.fillText(world.contract.district.name, X + 14, y); y += 24;
  ctx.fillStyle = DIM; ctx.font = `${SMALL}px system-ui, sans-serif`;
  ctx.fillText('Steal all · reach EXIT', X + 14, y); y += 30;

  ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`;
  ctx.fillText('GUARDS', X + 14, y); y += 10;
  for (const g of world.guards) {
    y += 22;
    ctx.fillStyle = INK; ctx.font = `bold ${NORM}px system-ui, sans-serif`;
    ctx.fillText(g.reinforcement ? 'BACKUP' : `G${g.id}`, X + 14, y);
    ctx.fillStyle = g.state === 'ALERT' ? '#ff5c5c' : g.state === 'SUSPICIOUS' ? '#ffc44d' : '#7dd87d';
    ctx.fillText(g.state === 'ALERT' ? '!' : g.state === 'SUSPICIOUS' ? '?' : '·', X + 96, y);
    ctx.fillStyle = '#232842'; ctx.fillRect(X + 120, y - 14, 110, 12);
    ctx.fillStyle = g.meter > 80 ? '#ff4d4d' : g.meter > 35 ? '#ffb84d' : '#7dd87d';
    ctx.fillRect(X + 120, y - 14, 110 * g.meter / 100, 12);
    ctx.fillStyle = INK; ctx.font = `${SMALL}px system-ui, sans-serif`;
    ctx.fillText(`${Math.round(g.meter)}%`, X + 236, y);
  }
  y += 30;
  ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`;
  ctx.fillText('EXHIBITS', X + 14, y); y += 8;
  for (const l of contract.loot) {
    y += 24;
    ctx.fillStyle = l.taken ? '#7dd87d' : GOLD;
    ctx.font = `bold ${NORM}px system-ui, sans-serif`;
    ctx.fillText(l.taken ? '✓' : '◆', X + 14, y);
    ctx.fillStyle = l.taken ? DIM : INK;
    ctx.font = `${NORM}px system-ui, sans-serif`;
    ctx.fillText(l.name, X + 42, y);
  }
  y += 30;
  ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`;
  ctx.fillText('DETECTION', X + 14, y); y += 28;
  const now = Math.round(Math.max(0, ...world.guards.map(g => g.meter)));
  ctx.fillStyle = INK; ctx.font = `bold ${NORM}px system-ui, sans-serif`;
  ctx.fillText(`peak ${Math.round(world.peakMeter)}% → ${now}%`, X + 14, y);
  // sparkline of the last minute
  const hist = world.history.slice(-60);
  if (hist.length > 1) {
    ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = 2;
    ctx.beginPath();
    hist.forEach((v, i) => {
      const hx = X + 14 + (i / 59) * 240, hy = y + 26 - (v / 100) * 22;
      i === 0 ? ctx.moveTo(hx, hy) : ctx.lineTo(hx, hy);
    });
    ctx.stroke();
  }
  y += 38;
  ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`;
  ctx.fillText('TOOLS', X + 14, y); y += 28;
  ctx.fillStyle = INK; ctx.font = `${NORM}px system-ui, sans-serif`;
  ctx.fillText(`● stones ×${world.tools.stones}  (Q / click)`, X + 14, y); y += 24;
  ctx.fillText(`☁ smoke ×${world.tools.smoke}  (E)`, X + 14, y); y += 24;
  ctx.fillStyle = player.sneaking ? '#a7f3ea' : DIM;
  ctx.fillText(player.sneaking ? 'sneaking — silent' : 'walking — audible', X + 14, y); y += 30;

  ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`;
  ctx.fillText('LOG', X + 14, y); y += 8;
  ctx.font = `${SMALL}px system-ui, sans-serif`;
  // Wrap log entries to the panel width (measured, not char-counted) and keep
  // the newest entries that fit the 3-line log block, so no line is ever cut
  // by the panel edge.
  const logMaxW = VIEW_W - X - 28;
  const wrapLog = line => {
    const out = [];
    let cur = '';
    for (const word of line.split(' ')) {
      const trial = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(trial).width <= logMaxW) { cur = trial; continue; }
      if (cur) out.push(cur);
      if (ctx.measureText(word).width <= logMaxW) { cur = word; continue; }
      let rest = word;
      while (ctx.measureText(rest).width > logMaxW) {
        let cut = rest.length - 1;
        while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > logMaxW) cut--;
        out.push(rest.slice(0, cut)); rest = rest.slice(cut);
      }
      cur = rest;
    }
    if (cur) out.push(cur);
    return out;
  };
  const logLines = [];
  for (const line of world.log.slice(-3).reverse()) {
    const wrapped = wrapLog(line);
    if (logLines.length + wrapped.length > 3) break;
    logLines.unshift(...wrapped);
  }
  for (const line of logLines) {
    y += 22;
    ctx.fillStyle = DIM;
    ctx.fillText(line, X + 14, y);
  }
  ctx.strokeStyle = '#2a2f45'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X + 14, 656); ctx.lineTo(VIEW_W - 14, 656); ctx.stroke();
  ctx.fillStyle = DIM; ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('WASD move · Shift sneak', X + 14, 678);
  ctx.fillText('dark = safe · cone = seen', X + 14, 698);

  // ---- bottom strip: 24 contract thumbnails ----
  ctx.fillStyle = '#0b0d16'; ctx.fillRect(0, 704, VIEW_W, 96);
  ctx.strokeStyle = '#2a2f45';
  ctx.beginPath(); ctx.moveTo(0, 704); ctx.lineTo(VIEW_W, 704); ctx.stroke();
  ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`; ctx.textAlign = 'left';
  ctx.fillText('96 CONTRACTS', 16, 728);
  ctx.fillStyle = DIM; ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('8 districts · gold tick = ghosted', 16, 750);
  ctx.fillText('white frame = current contract', 16, 770);
  ctx.fillText('patrols repeat — walk the gap', 16, 790);
  const tw = 58, th = 38, gap = 5, x0 = 300;
  for (let i = 0; i < 24; i++) {
    const n = world.stripBase + i;
    const X2 = x0 + (i % 12) * (tw + gap), Y2 = 712 + Math.floor(i / 12) * (th + 6);
    ctx.drawImage(thumbnail(n), X2, Y2, tw, th);
    ctx.strokeStyle = n === world.contractIndex ? '#ffffff' : '#2a2f45';
    ctx.lineWidth = n === world.contractIndex ? 3 : 1;
    ctx.strokeRect(X2, Y2, tw, th);
    if (progress.ghosted.has(n)) {
      ctx.fillStyle = GOLD; ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('✓', X2 + tw - 18, Y2 + 20);
    }
    ctx.fillStyle = 'rgba(232,236,248,0.85)'; ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(String(n + 1), X2 + 3, Y2 + th - 4);
  }
  void TILE;
}
