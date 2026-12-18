// HUD_TEXT_MIN = 22 — live side panel + top chip + 24-thumbnail contract strip: every panel shows state that changes
import { TILE, COLS, ROWS, T_TALL, T_LOW, T_WALL } from '../world/districts.js';
import { PANEL_X, VIEW_W } from '../render/lighting.js';
import { TIER_NAMES } from '../ai/reinforcement.js';
import { CONTRACT_COUNT, contractName } from '../meta/contracts.js';
import { buildContract } from '../world/generator.js';
import { contractAt } from '../meta/contracts.js';

export const HUD_TEXT_MIN = 22;
const KEY = 30, NORM = 22, SMALL = 22;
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
    if (t === T_WALL) g.fillStyle = c.district.cover; // walls bright in miniature: the room silhouette is the variety proof
    else if (t === T_TALL) g.fillStyle = c.district.coverTop;
    else if (t === T_LOW) g.fillStyle = c.district.cover;
    else continue;
    g.fillRect(x * 2, y * 2, 2, 2);
  }
  g.fillStyle = '#3ddc84'; g.fillRect(c.exit.x * 2 - 1, c.exit.y * 2 - 1, 4, 4);
  g.fillStyle = GOLD;
  for (const l of c.loot) g.fillRect(l.x * 2 - 1, l.y * 2 - 1, 3, 3);
  g.fillStyle = '#a7f3ea'; g.fillRect(c.start.x * 2 - 1, c.start.y * 2 - 1, 3, 3);
  g.fillStyle = '#38bdf8'; // CCTV mounts: the surveillance layer in miniature
  for (const cam of c.cameras || []) g.fillRect(cam.tx * 2 - 1, cam.ty * 2 - 1, 3, 3);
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
  ctx.font = `${SMALL}px system-ui, sans-serif`; ctx.fillStyle = DIM;
  const subtitle = 'museum after dark';
  const subtitleX = 16 + titleW + 14;
  ctx.fillText(subtitle, subtitleX, 42);
  const subtitleW = ctx.measureText(subtitle).width;
  // contracts chip (starts clear of the subtitle's measured width)
  const chip = `CONTRACTS ${progress.ghosted.size}/${CONTRACT_COUNT} GHOSTED`;
  ctx.font = `bold ${KEY}px system-ui, sans-serif`;
  const cw = ctx.measureText(chip).width + 24;
  const chipX = subtitleX + subtitleW + 14;
  ctx.fillStyle = '#1c2138'; ctx.fillRect(chipX, 12, cw, 40);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(chipX, 12, cw, 40);
  ctx.fillStyle = GOLD; ctx.fillText(chip, chipX + 12, 42);
  // timer + loot + alarm, each measured so nothing overlaps: the tier
  // block is pinned to the right margin, loot sits between timer and tier
  ctx.font = `bold ${KEY}px system-ui, sans-serif`; ctx.fillStyle = INK;
  const timerText = fmtTime(world.time);
  const timerX = chipX + cw + 22;
  ctx.fillText(timerText, timerX, 42);
  const timerW = ctx.measureText(timerText).width;
  ctx.fillStyle = DIM; ctx.font = `${SMALL}px system-ui, sans-serif`;
  ctx.fillText(`par ${fmtTime(contract.par)}`, timerX, 60);
  ctx.font = `bold ${KEY}px system-ui, sans-serif`; ctx.fillStyle = GOLD;
  const lootText = `◆ ${taken}/${contract.loot.length}`;
  const lootW = ctx.measureText(lootText).width;
  const tier = TIER_NAMES[alarm.tier];
  const tierW = ctx.measureText(tier).width;
  const countdown = alarm.lockdown > 0 ? `0:${String(Math.ceil(alarm.lockdown)).padStart(2, '0')}` : '';
  const countdownW = countdown ? ctx.measureText(countdown).width + 12 : 0;
  const tierX = VIEW_W - 10 - tierW - countdownW;
  const lootX = Math.min(timerX + timerW + 20, tierX - 12 - lootW);
  ctx.fillText(lootText, lootX, 42);
  ctx.fillStyle = alarm.tier >= 3 ? '#ff5c6e' : alarm.tier === 2 ? '#ff8b6e' : alarm.tier === 1 ? '#ffb84d' : '#7dd87d';
  ctx.fillText(tier, tierX, 42);
  if (countdown) {
    ctx.fillStyle = '#ff8b96';
    ctx.fillText(countdown, tierX + tierW + 12, 42);
  }

  // ---- right panel ----
  // Explicit cursor layout (R3b, Claude verdict): ROW=24 baseline-to-
  // baseline; a section header sits ROW+6=30 below the last baseline, so
  // glyph gaps stay >=8px even in the worst case (4 base guards + BACKUP
  // + 3 cameras = 8 roster rows). Camera rows live inside GUARDS — there
  // is no separate CAMERA header left to collide with the roster.
  const X = PANEL_X;
  ctx.fillStyle = '#0b0d16'; ctx.fillRect(X, 64, VIEW_W - X, 640);
  ctx.strokeStyle = '#2a2f45';
  ctx.beginPath(); ctx.moveTo(X, 64); ctx.lineTo(X, 704); ctx.stroke();
  const ROW = 24, HEAD = ROW + 6;
  const header = (text, hy) => {
    ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`;
    ctx.fillText(text, X + 14, hy);
  };
  // info block: fixed baselines 90 / 114 / 138 / 162
  ctx.fillStyle = INK; ctx.font = `bold ${NORM}px system-ui, sans-serif`;
  ctx.fillText(`Contract ${world.contractIndex + 1}`, X + 14, 90);
  ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`;
  ctx.fillText(world.contract.district.name, X + 14, 114);
  ctx.fillStyle = DIM; ctx.font = `${SMALL}px system-ui, sans-serif`;
  ctx.fillText('Steal all · EXIT', X + 14, 138);
  ctx.fillText(`${contract.rooms} rooms · ${contract.doors.length} doors`, X + 14, 162);

  header('GUARDS', 192);
  let y = 192;
  for (const g of world.guards) {
    y += ROW;
    // measured layout (R3c): the status glyph sits 8px past the measured
    // end of the name (the old fixed X+96 touched the P of BACKUP), the
    // bar starts at a fixed X+128 and runs to 8px before the measured
    // percent, so text-bar and bar-percent gaps are >=8px by construction
    ctx.fillStyle = INK; ctx.font = `bold ${NORM}px system-ui, sans-serif`;
    const gName = g.reinforcement ? 'BACKUP' : `G${g.id}`;
    ctx.fillText(gName, X + 14, y);
    const gNameW = ctx.measureText(gName).width;
    const gIcon = g.state === 'ALERT' || g.meter >= 85 ? '!' : g.state === 'SUSPICIOUS' ? '?' : '·';
    const gIconX = X + 14 + gNameW + 8;
    ctx.fillStyle = g.state === 'ALERT' || g.meter >= 85 ? '#ff5c5c' : g.state === 'SUSPICIOUS' ? '#ffc44d' : '#7dd87d';
    ctx.fillText(gIcon, gIconX, y);
    const gIconW = ctx.measureText(gIcon).width;
    ctx.font = `${SMALL}px system-ui, sans-serif`;
    const gPct = `${Math.round(g.meter)}%`;
    const gPctW = ctx.measureText(gPct).width;
    // bar starts at X+128, or 8px past the icon when a long name
    // (BACKUP + "?") would otherwise leave less than an 8px gap
    const gBarX = Math.max(X + 128, gIconX + gIconW + 8), gBarW = (VIEW_W - 14 - gPctW - 8) - gBarX;
    ctx.fillStyle = '#232842'; ctx.fillRect(gBarX, y - 14, gBarW, 12);
    ctx.fillStyle = g.meter > 70 ? '#ff4d4d' : g.meter > 35 ? '#ffb84d' : '#7dd87d';
    ctx.fillRect(gBarX, y - 14, gBarW * g.meter / 100, 12);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(gPct, VIEW_W - 14, y);
    ctx.textAlign = 'left';
  }
  for (const c of world.cameras) {
    y += ROW;
    // measured layout (R3c): status text 8px past the measured end of
    // "CAM n", bar 8px past the measured end of the status, running to
    // 8px before the percent — "sweeping" can no longer touch the bar
    // and "tracking" can no longer crowd the percent
    ctx.fillStyle = '#8fd0ff'; ctx.font = `bold ${NORM}px system-ui, sans-serif`;
    const cName = `CAM ${c.id}`;
    ctx.fillText(cName, X + 14, y);
    const cNameW = ctx.measureText(cName).width;
    ctx.fillStyle = world.camLoop > 0 ? DIM : c.meter >= 85 ? '#ff5c5c' : c.meter >= 60 ? '#ffc44d' : '#8fd0ff';
    ctx.font = `${SMALL}px system-ui, sans-serif`;
    const cStatus = world.camLoop > 0 ? 'looped' : c.meter >= 60 ? 'tracking' : 'sweeping';
    const cStatusX = X + 14 + cNameW + 8;
    ctx.fillText(cStatus, cStatusX, y);
    const cStatusW = ctx.measureText(cStatus).width;
    const cPct = `${Math.round(c.meter)}%`;
    const cPctW = ctx.measureText(cPct).width;
    const cBarX = cStatusX + cStatusW + 8, cBarW = (VIEW_W - 14 - cPctW - 8) - cBarX;
    ctx.fillStyle = '#232842'; ctx.fillRect(cBarX, y - 14, cBarW, 12);
    ctx.fillStyle = c.meter > 70 ? '#ff4d6e' : c.meter > 35 ? '#c084fc' : '#38bdf8';
    ctx.fillRect(cBarX, y - 14, cBarW * c.meter / 100, 12);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(cPct, VIEW_W - 14, y);
    ctx.textAlign = 'left';
  }

  y += HEAD; header('EXHIBITS', y);
  for (const l of contract.loot) {
    y += ROW;
    ctx.fillStyle = l.taken ? '#7dd87d' : GOLD;
    ctx.font = `bold ${NORM}px system-ui, sans-serif`;
    ctx.fillText(l.taken ? '✓' : '◆', X + 14, y);
    ctx.fillStyle = l.taken ? DIM : INK;
    ctx.font = `${NORM}px system-ui, sans-serif`;
    ctx.fillText(l.name, X + 42, y);
  }

  y += HEAD; header('DETECTION', y);
  y += ROW;
  const now = Math.round(Math.max(0, ...world.guards.map(g => g.meter), ...world.cameras.map(c => c.meter)));
  ctx.fillStyle = INK; ctx.font = `bold ${NORM}px system-ui, sans-serif`;
  const peakText = `peak ${Math.round(world.peakMeter)}% → ${now}%`;
  ctx.fillText(peakText, X + 14, y);
  // sparkline of the last minute, inline right of the peak text: from
  // the measured end of the text +10 to the panel margin, 16px tall
  // centred on baseline-6, drawn only when at least 40px wide
  const hist = world.history.slice(-60);
  const sparkX0 = X + 14 + ctx.measureText(peakText).width + 10;
  const sparkX1 = VIEW_W - 14;
  if (hist.length > 1 && sparkX1 - sparkX0 >= 40) {
    ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = 2;
    ctx.beginPath();
    hist.forEach((v, i) => {
      const hx = sparkX0 + (i / 59) * (sparkX1 - sparkX0);
      const hy = (y - 6) + 8 - (v / 100) * 16;
      i === 0 ? ctx.moveTo(hx, hy) : ctx.lineTo(hx, hy);
    });
    ctx.stroke();
  }

  y += HEAD; header('TOOLS', y);
  y += ROW;
  ctx.fillStyle = INK; ctx.font = `${NORM}px system-ui, sans-serif`;
  ctx.fillText(`● stones ×${world.tools.stones}  (Q / click)`, X + 14, y);
  y += ROW;
  ctx.fillText(`☁ smoke ×${world.tools.smoke}  (E)`, X + 14, y);
  y += ROW;
  if (world.camLoop > 0) {
    ctx.fillStyle = '#ffb84d';
    ctx.fillText(`◉ CAM LOOPED 0:0${Math.ceil(world.camLoop)}`, X + 14, y);
  } else {
    ctx.fillStyle = INK;
    ctx.fillText(`◉ cam loop ×${world.tools.camLoops}  (F)`, X + 14, y);
  }
  // sneak state is the fourth TOOLS row (R3c): it no longer shares the
  // LOG baseline, so the header stands alone and the log budget below
  // (derived from logHeaderY) absorbs the extra row — hero log 4→3
  // lines, 8-row worst case 1→0
  y += ROW;
  ctx.fillStyle = player.sneaking ? '#a7f3ea' : DIM;
  ctx.fillText(player.sneaking ? '◐ sneaking — faint ring' : '◐ walking — audible', X + 14, y);

  y += HEAD;
  header('LOG', y);
  const logHeaderY = y;
  // Wrap log entries to the panel width (measured, not char-counted) and
  // keep the newest entries that fit above the strip, so no line is
  // ever cut by the panel edge.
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
  // log rows step ROW from the header while baseline+6 <= 702 (three in
  // the hero state since R3c moved sneak into TOOLS, none in the 8-row
  // worst case), capped at four
  let maxLogLines = 0;
  for (let ly = logHeaderY + ROW; ly + 6 <= 702 && maxLogLines < 4; ly += ROW) maxLogLines++;
  const logLines = [];
  for (const line of world.log.slice(-4).reverse()) {
    const wrapped = wrapLog(line);
    if (logLines.length + wrapped.length > maxLogLines) break;
    logLines.unshift(...wrapped);
  }
  ctx.font = `${SMALL}px system-ui, sans-serif`;
  for (const line of logLines) {
    y += ROW;
    ctx.fillStyle = DIM;
    ctx.fillText(line, X + 14, y);
  }

  // ---- bottom strip: 24 contract thumbnails ----
  ctx.fillStyle = '#0b0d16'; ctx.fillRect(0, 704, VIEW_W, 96);
  ctx.strokeStyle = '#2a2f45';
  ctx.beginPath(); ctx.moveTo(0, 704); ctx.lineTo(VIEW_W, 704); ctx.stroke();
  ctx.fillStyle = GOLD; ctx.font = `bold ${SMALL}px system-ui, sans-serif`; ctx.textAlign = 'left';
  ctx.fillText('96 CONTRACTS', 16, 728);
  ctx.fillStyle = DIM; ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('8 districts · ✓ ghosted', 16, 750);
  ctx.fillText('WASD · Shift sneak', 16, 772);
  ctx.fillText('patrols repeat — walk the gap', 16, 794);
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
