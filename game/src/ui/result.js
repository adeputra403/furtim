// RESULT_RANK = GHOST — contract result: rank, stars, detection graph, route vs par, exhibit list
import { TILE, COLS, ROWS, T_TALL, T_LOW, T_WALL } from '../world/districts.js';
import { rankFor, starsFor } from '../meta/contracts.js';

export function makeResult(world) {
  const taken = world.contract.loot.filter(l => l.taken).length;
  const rank = rankFor({ alerts: world.alarm.alerts, peak: world.peakMeter, caught: world.player.caught });
  return {
    rank,
    stars: starsFor({ rank, time: world.time, par: world.contract.par, lootTaken: taken, lootTotal: world.contract.loot.length }),
    time: world.time, par: world.contract.par,
    peak: Math.round(world.peakMeter),
    alerts: world.alarm.alerts, nearMisses: world.alarm.nearMisses,
    camsLooped: world.camsLooped || 0, camCount: (world.cameras || []).length,
    loot: world.contract.loot.map(l => ({ name: l.name, taken: l.taken })),
    history: [...world.history], route: [...world.route],
  };
}

const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function renderResult(ctx, world, result) {
  ctx.fillStyle = 'rgba(5,6,11,0.88)';
  ctx.fillRect(0, 0, 1280, 800);
  const X = 190, Y = 76, W = 900, H = 648;
  ctx.fillStyle = '#10131f'; ctx.fillRect(X, Y, W, H);
  ctx.strokeStyle = '#ffd65c'; ctx.lineWidth = 3; ctx.strokeRect(X, Y, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9aa5c4'; ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(result.rank === 'CAUGHT' ? 'CONTRACT FAILED' : 'CONTRACT COMPLETE', 640, Y + 52);
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillStyle = result.rank === 'GHOST' ? '#a7f3ea' : result.rank === 'CAUGHT' ? '#ff5c6e' : '#ffd65c';
  ctx.fillText(result.rank, 640, Y + 140);
  ctx.font = '44px system-ui, sans-serif'; ctx.fillStyle = '#ffd65c';
  ctx.fillText('★★★'.slice(0, result.stars) + '☆☆☆'.slice(0, 3 - result.stars), 640, Y + 196);
  ctx.font = '22px system-ui, sans-serif'; ctx.fillStyle = '#e8ecf8';
  const blurb = result.rank === 'GHOST' ? 'Never spotted. The gallery never knew.'
    : result.rank === 'SHADOW' ? 'Seen at the edge of the light — but gone.'
    : result.rank === 'SPOTTED' ? 'Out the door, with the alarm still ringing.'
    : 'Caught in the cone. Study the patrol and retry.';
  ctx.fillText(blurb, 640, Y + 232);

  // detection graph
  const gx = X + 60, gy = Y + 280, gw = 500, gh = 150;
  ctx.fillStyle = '#e8ecf8'; ctx.font = 'bold 22px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('DETECTION OVER TIME', gx, gy - 12);
  ctx.strokeStyle = '#2a2f45'; ctx.lineWidth = 2; ctx.strokeRect(gx, gy, gw, gh);
  ctx.strokeStyle = 'rgba(255,92,110,0.7)'; ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.moveTo(gx, gy + 8); ctx.lineTo(gx + gw, gy + 8); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#ff8b96'; ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('spotted = 100%', gx + 8, gy + 26);
  const hist = result.history.length ? result.history : [0];
  ctx.strokeStyle = '#3ddc84'; ctx.lineWidth = 3;
  ctx.beginPath();
  hist.forEach((v, i) => {
    const hx = gx + (i / Math.max(1, hist.length - 1)) * gw;
    const hy = gy + gh - (v / 100) * (gh - 12);
    i === 0 ? ctx.moveTo(hx, hy) : ctx.lineTo(hx, hy);
  });
  ctx.stroke();
  ctx.fillStyle = '#e8ecf8'; ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`peak ${result.peak}%`, gx + gw - 120, gy + gh + 30);

  // route mini-map
  const mx = X + 610, my = Y + 280, mw = 230, mh = 150;
  ctx.fillText('YOUR ROUTE', mx, my - 12);
  const c = world.contract;
  ctx.fillStyle = c.district.floor[1]; ctx.fillRect(mx, my, mw, mh);
  const sx = mw / (COLS * TILE), sy = mh / (ROWS * TILE);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const t = c.grid[y * COLS + x];
    if (t === T_WALL) ctx.fillStyle = c.district.wall;
    else if (t === T_TALL) ctx.fillStyle = c.district.coverTop;
    else if (t === T_LOW) ctx.fillStyle = c.district.cover;
    else continue;
    ctx.fillRect(mx + x * TILE * sx, my + y * TILE * sy, TILE * sx, TILE * sy);
  }
  ctx.strokeStyle = '#a7f3ea'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  result.route.forEach((p, i) => {
    const rx = mx + p.x * sx, ry = my + p.y * sy;
    i === 0 ? ctx.moveTo(rx, ry) : ctx.lineTo(rx, ry);
  });
  ctx.stroke();
  ctx.fillStyle = '#3ddc84';
  ctx.fillRect(mx + c.exit.x * TILE * sx - 3, my + c.exit.y * TILE * sy - 3, 7, 7);

  // stats vs par
  ctx.fillStyle = '#e8ecf8'; ctx.font = '22px system-ui, sans-serif';
  const rows = [
    [`time ${fmt(result.time)}`, `par ${fmt(result.par)}`],
    [`alerts ${result.alerts}`, `near misses ${result.nearMisses}`],
    [`cameras looped ×${result.camsLooped}`, `${result.camCount} lenses swept the halls`],
    [`exhibits ${result.loot.filter(l => l.taken).length}/${result.loot.length}`, result.loot.filter(l => l.taken).map(l => l.name).join(' · ') || 'none lifted'],
  ];
  rows.forEach((r, i) => {
    ctx.fillText(r[0], X + 60, Y + 488 + i * 30);
    ctx.fillStyle = '#9aa5c4';
    ctx.font = i === 3 ? '20px system-ui, sans-serif' : '22px system-ui, sans-serif';
    ctx.fillText(r[1].slice(0, 48), X + 300, Y + 488 + i * 30);
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillStyle = '#e8ecf8';
  });
  // footer sits in its own band, clear of the panel border
  ctx.strokeStyle = '#2a2f45'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(X + 40, Y + H - 64); ctx.lineTo(X + W - 40, Y + H - 64); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd65c'; ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(result.rank === 'CAUGHT' ? 'R — retry contract' : 'Enter — next contract · R — replay for Ghost', 640, Y + H - 26);
}
