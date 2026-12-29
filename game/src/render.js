// All drawing: the pebbled ice, painted house, granite stones with team
// handles, sweepers and their brush trail, and the scoreboard HUD that
// always shows end, hammer and score. Canvas 2D, no image assets — the
// ice texture is generated once onto an offscreen canvas.
import { VIEW, SHEET, TEAMS, TUNING } from './config.js';
import { weightName } from './physics.js';

let iceCanvas = null;

function buildIce() {
  iceCanvas = document.createElement('canvas');
  iceCanvas.width = VIEW.width; iceCanvas.height = VIEW.height;
  const c = iceCanvas.getContext('2d');
  // Arena surround: dark boards with advertising hoardings.
  c.fillStyle = '#0b1d33'; c.fillRect(0, 0, VIEW.width, VIEW.height);
  const boardGrad = c.createLinearGradient(0, 0, 0, VIEW.height);
  boardGrad.addColorStop(0, '#123258'); boardGrad.addColorStop(1, '#081426');
  c.fillStyle = boardGrad; c.fillRect(0, 0, VIEW.width, VIEW.height);
  c.save();
  c.font = '700 21px Georgia, serif'; c.textAlign = 'center';
  const ads = ['GRANITE & GLIDE', 'PEBBLE ICE Co.', 'THE BUTTON CLUB', 'HOG LINE DINER', 'SWEEP HARD'];
  ads.forEach((text, i) => {
    c.fillStyle = i % 2 ? 'rgba(147,197,253,0.5)' : 'rgba(252,211,77,0.55)';
    c.fillText(text, 198, 420 + i * 62);
    c.fillText(ads[(i + 2) % ads.length], VIEW.width - 198, 420 + i * 62);
  });
  c.restore();

  // The sheet itself.
  const x0 = SHEET.left - 26, x1 = SHEET.right + 26, y0 = 18, y1 = VIEW.height - 14;
  const ice = c.createLinearGradient(x0, y0, x1, y1);
  ice.addColorStop(0, '#eaf4fb'); ice.addColorStop(0.5, '#d7e9f5'); ice.addColorStop(1, '#c3dcee');
  c.fillStyle = ice;
  roundRect(c, x0, y0, x1 - x0, y1 - y0, 18); c.fill();
  c.strokeStyle = 'rgba(30,64,175,0.35)'; c.lineWidth = 2; c.stroke();

  // Pebble: thousands of frozen droplets catching the light.
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 5200; i++) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
    c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(120,165,205,0.28)';
    c.beginPath(); c.arc(x, y, 0.8 + rnd() * 1.5, 0, Math.PI * 2); c.fill();
  }
  // Skate scratches and old slide paths.
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const x = x0 + 30 + rnd() * (x1 - x0 - 60), y = y0 + rnd() * (y1 - y0);
    c.beginPath(); c.moveTo(x, y);
    c.quadraticCurveTo(x + (rnd() - 0.5) * 60, y + 40 + rnd() * 90, x + (rnd() - 0.5) * 90, y + 110 + rnd() * 140);
    c.stroke();
  }

  drawPaintedLines(c);
  drawHouse(c);
  return iceCanvas;
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawPaintedLines(c) {
  const { centerX, left, right, houseY, backLineY, hogLineY, hackY } = SHEET;
  c.lineWidth = 3;
  // Sidelines and centre line.
  c.strokeStyle = 'rgba(37,99,235,0.55)';
  line(c, left, 30, left, VIEW.height - 26);
  line(c, right, 30, right, VIEW.height - 26);
  c.strokeStyle = 'rgba(37,99,235,0.4)';
  line(c, centerX, 30, centerX, VIEW.height - 26);
  // Tee line through the house, back line behind it.
  c.strokeStyle = 'rgba(220,38,38,0.5)';
  line(c, left, houseY, right, houseY);
  line(c, left, backLineY, right, backLineY);
  // Hog line: a stone must fully cross it to stay in play.
  c.strokeStyle = 'rgba(220,38,38,0.85)'; c.lineWidth = 7;
  line(c, left, hogLineY, right, hogLineY);
  c.fillStyle = 'rgba(185,28,28,0.75)';
  c.font = '700 13px system-ui, sans-serif'; c.textAlign = 'left';
  c.fillText('HOG LINE', left + 8, hogLineY - 10);
  c.fillText('BACK LINE', left + 8, backLineY - 8);
  // The hack: rubber footholds the delivery pushes from.
  c.fillStyle = '#334155';
  roundRect(c, centerX - 26, hackY + 16, 20, 34, 5); c.fill();
  roundRect(c, centerX + 6, hackY + 16, 20, 34, 5); c.fill();
  c.fillStyle = 'rgba(51,65,85,0.8)';
  c.font = '700 12px system-ui, sans-serif'; c.textAlign = 'center';
  c.fillText('HACK', centerX, hackY + 66);
}

function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }

function drawHouse(c) {
  const { centerX, houseY, houseR, ring8, ring4, buttonR } = SHEET;
  const rings = [
    [houseR, '#2563eb'], [ring8, '#f8fafc'], [ring4, '#dc2626'], [buttonR, '#f8fafc'],
  ];
  for (const [r, fill] of rings) {
    const g = c.createRadialGradient(centerX - r * 0.3, houseY - r * 0.35, r * 0.1, centerX, houseY, r);
    g.addColorStop(0, lighten(fill)); g.addColorStop(1, fill);
    c.fillStyle = g;
    c.beginPath(); c.arc(centerX, houseY, r, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(15,42,80,0.25)'; c.lineWidth = 1.5; c.stroke();
  }
  c.fillStyle = '#1e3a8a';
  c.beginPath(); c.arc(centerX, houseY, 3.5, 0, Math.PI * 2); c.fill();
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + 46), g = Math.min(255, ((n >> 8) & 255) + 46), b = Math.min(255, (n & 255) + 46);
  return `rgb(${r},${g},${b})`;
}

// One granite stone: speckled body, polished running band, coloured handle
// that rotates with the stone's spin so the curl reads at a glance.
function drawStone(c, s, highlight) {
  const team = TEAMS[s.team];
  c.save();
  c.translate(s.x, s.y);
  c.fillStyle = 'rgba(15,42,80,0.28)';
  c.beginPath(); c.ellipse(3, 5, SHEET.stoneR, SHEET.stoneR * 0.92, 0, 0, Math.PI * 2); c.fill();
  const body = c.createRadialGradient(-5, -6, 3, 0, 0, SHEET.stoneR);
  body.addColorStop(0, '#f1f5f9'); body.addColorStop(0.55, '#b6c2cf'); body.addColorStop(1, '#7d8ea0');
  c.fillStyle = body;
  c.beginPath(); c.arc(0, 0, SHEET.stoneR, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(51,65,85,0.6)'; c.lineWidth = 1.4; c.stroke();
  // Granite speckle, fixed per stone so it does not swim.
  let seed = 0; for (const ch of s.id) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  c.fillStyle = 'rgba(71,85,105,0.5)';
  for (let i = 0; i < 14; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const a = (seed % 628) / 100, r = 4 + (seed % 9);
    c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, 1.1, 0, Math.PI * 2); c.fill();
  }
  // Handle: gooseneck bar in team colours, turned by the stone's rotation.
  c.rotate(s.angle);
  c.fillStyle = team.dark;
  c.beginPath(); c.arc(0, 0, 8.6, 0, Math.PI * 2); c.fill();
  const hg = c.createLinearGradient(-9, 0, 9, 0);
  hg.addColorStop(0, team.dark); hg.addColorStop(0.5, team.light); hg.addColorStop(1, team.handle);
  c.fillStyle = hg;
  roundRect(c, -10, -3.4, 20, 6.8, 3.4); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.75)';
  c.beginPath(); c.arc(-4.5, -5.5, 2.6, 0, Math.PI * 2); c.fill();
  c.restore();
  if (highlight) {
    c.save();
    c.strokeStyle = '#facc15'; c.lineWidth = 3;
    c.setLineDash([6, 5]);
    c.beginPath(); c.arc(s.x, s.y, SHEET.stoneR + 6, 0, Math.PI * 2); c.stroke();
    c.restore();
  }
}

// Two sweepers working the ice just ahead of the stone, brushes scrubbing
// side to side. Their effort is what melts the pebble and carries the draw.
function drawSweepers(c, stone, effort, time) {
  if (!stone || effort <= 0.02) return;
  const sp = Math.hypot(stone.vx, stone.vy) || 1;
  const ux = stone.vx / sp, uy = stone.vy / sp;
  const px = -uy, py = ux;
  const team = TEAMS[stone.team];
  for (const side of [-1, 1]) {
    const bx = stone.x + ux * 34 + px * side * 20;
    const by = stone.y + uy * 34 + py * side * 20;
    const scrub = Math.sin(time * 26 + side * 2) * 9 * effort;
    const hx = bx + px * scrub, hy = by + py * scrub;
    c.save();
    // Brush shaft from hands to head.
    c.strokeStyle = '#92400e'; c.lineWidth = 3.4; c.lineCap = 'round';
    line(c, hx + px * side * 16, hy + py * side * 16 - 12, hx, hy);
    // Brush head.
    c.translate(hx, hy); c.rotate(Math.atan2(uy, ux));
    c.fillStyle = team.handle;
    roundRect(c, -4, -15, 8, 30, 3); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    roundRect(c, -4, -15, 3, 30, 2); c.fill();
    c.restore();
    // Sweeper: jacket, head, sliding shoe.
    const sx = hx + px * side * 22, sy = hy + py * side * 22 - 14;
    c.save();
    c.fillStyle = 'rgba(15,42,80,0.25)';
    c.beginPath(); c.ellipse(sx + 2, sy + 16, 13, 5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = team.dark;
    roundRect(c, sx - 10, sy - 4, 20, 22, 8); c.fill();
    c.fillStyle = team.light;
    roundRect(c, sx - 10, sy + 4, 20, 5, 2); c.fill();
    c.fillStyle = '#f2c79b';
    c.beginPath(); c.arc(sx, sy - 11, 7.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = team.handle;
    c.beginPath(); c.arc(sx, sy - 13, 7.5, Math.PI, Math.PI * 2); c.fill();
    c.restore();
  }
}

function drawBrushTrail(c, trail) {
  for (const t of trail) {
    c.save();
    c.globalAlpha = Math.max(0, t.life) * 0.5;
    c.fillStyle = '#ffffff';
    c.beginPath(); c.ellipse(t.x, t.y, t.w, t.w * 0.42, t.rot, 0, Math.PI * 2); c.fill();
    c.restore();
  }
}

function drawParticles(c, particles) {
  for (const p of particles) {
    c.save();
    c.globalAlpha = Math.max(0, p.life);
    c.fillStyle = p.color;
    c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
    c.restore();
  }
}

// Predicted line while aiming: the curl made visible before the throw.
function drawAimGuide(c, G) {
  if (!G.preview || G.preview.length < 2) return;
  c.save();
  for (let i = 0; i < G.preview.length; i++) {
    const p = G.preview[i];
    const fade = 1 - i / G.preview.length;
    c.globalAlpha = 0.25 + fade * 0.65;
    c.fillStyle = TEAMS[G.turn].handle;
    c.beginPath(); c.arc(p.x, p.y, 4.2 - fade * 1.4, 0, Math.PI * 2); c.fill();
  }
  const end = G.preview[G.preview.length - 1];
  c.globalAlpha = 0.95;
  c.strokeStyle = TEAMS[G.turn].dark; c.lineWidth = 2.6;
  c.setLineDash([5, 4]);
  c.beginPath(); c.arc(end.x, end.y, SHEET.stoneR, 0, Math.PI * 2); c.stroke();
  c.restore();
}

function panel(c, x, y, w, h) {
  c.save();
  c.fillStyle = 'rgba(6,24,46,0.88)';
  roundRect(c, x, y, w, h, 14); c.fill();
  c.strokeStyle = 'rgba(147,197,253,0.4)'; c.lineWidth = 1.6; c.stroke();
  c.restore();
}

function drawScoreboard(c, G) {
  panel(c, 22, 22, 352, 300);
  c.save();
  c.fillStyle = '#fcd34d';
  c.font = '700 27px Georgia, serif'; c.textAlign = 'left';
  c.fillText('Granite & Glide', 42, 60);
  c.fillStyle = '#bfdbfe';
  c.font = '600 14px system-ui, sans-serif';
  c.fillText('CURLING CLUB · EST. TONIGHT', 42, 82);

  // End / hammer / score: the three things every screenshot must show.
  c.font = '800 21px system-ui, sans-serif';
  c.fillStyle = '#ffffff';
  c.fillText(`END ${Math.min(G.end, G.endsTotal)} / ${G.endsTotal}`, 42, 120);
  const hammerTeam = TEAMS[G.hammer];
  c.fillStyle = hammerTeam.light;
  c.fillText(`HAMMER: ${hammerTeam.name.toUpperCase()}`, 196, 120);

  // Per-end score grid in the sport's own style.
  const gx = 42, gy = 138, cw = Math.min(34, 238 / G.endsTotal);
  c.font = '700 13px system-ui, sans-serif'; c.textAlign = 'center';
  c.fillStyle = '#93c5fd';
  for (let e = 0; e < G.endsTotal; e++) c.fillText(String(e + 1), gx + 74 + e * cw + cw / 2, gy + 14);
  c.fillText('TOT', gx + 74 + G.endsTotal * cw + 24, gy + 14);
  TEAMS.forEach((team, t) => {
    const y = gy + 24 + t * 40;
    c.fillStyle = team.handle;
    roundRect(c, gx, y, 66, 32, 7); c.fill();
    c.fillStyle = '#ffffff'; c.font = '800 15px system-ui, sans-serif';
    c.fillText(team.short, gx + 33, y + 21);
    c.font = '700 17px system-ui, sans-serif';
    for (let e = 0; e < G.endsTotal; e++) {
      const v = G.scores[t][e];
      c.fillStyle = e === G.end - 1 && G.phase !== 'gameOver' ? 'rgba(250,204,21,0.22)' : 'rgba(255,255,255,0.07)';
      roundRect(c, gx + 74 + e * cw + 2, y, cw - 4, 32, 6); c.fill();
      c.fillStyle = '#ffffff';
      c.fillText(v === null || v === undefined ? '·' : String(v), gx + 74 + e * cw + cw / 2, y + 22);
    }
    c.fillStyle = '#facc15'; c.font = '900 24px system-ui, sans-serif';
    c.fillText(String(G.total[t]), gx + 74 + G.endsTotal * cw + 24, y + 25);
  });

  // Stones remaining this end, as little handles.
  c.textAlign = 'left'; c.font = '700 14px system-ui, sans-serif';
  TEAMS.forEach((team, t) => {
    const y = 258 + t * 30;
    c.fillStyle = '#bfdbfe';
    c.fillText(team.name, 42, y + 5);
    for (let i = 0; i < TUNING.stonesPerEnd; i++) {
      const x = 118 + i * 27;
      const left = i >= G.thrown[t];
      c.globalAlpha = left ? 1 : 0.18;
      c.fillStyle = '#cbd5e1';
      c.beginPath(); c.arc(x, y, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = team.handle;
      roundRect(c, x - 7, y - 2.6, 14, 5.2, 2.6); c.fill();
      c.globalAlpha = 1;
    }
    if (G.hammer === t) {
      c.fillStyle = '#facc15'; c.font = '800 13px system-ui, sans-serif';
      c.fillText('HAMMER', 118 + TUNING.stonesPerEnd * 27 + 6, y + 5);
      c.font = '700 14px system-ui, sans-serif';
    }
  });
  c.restore();
}

function drawShotPanel(c, G) {
  panel(c, VIEW.width - 374, 22, 352, 300);
  c.save();
  const turnTeam = TEAMS[G.turn];
  c.textAlign = 'left';
  c.fillStyle = '#93c5fd'; c.font = '700 14px system-ui, sans-serif';
  c.fillText(G.phase === 'menu' ? 'WELCOME TO THE CLUB' : 'NOW THROWING', VIEW.width - 354, 56);
  c.fillStyle = turnTeam.light; c.font = '900 31px system-ui, sans-serif';
  c.fillText(G.phase === 'menu' ? 'Amber vs Azure' : `${turnTeam.name}${G.turn === 0 ? ' (you)' : ' (CPU)'}`, VIEW.width - 354, 92);
  c.fillStyle = '#e2e8f0'; c.font = '600 16px system-ui, sans-serif';
  wrapText(c, G.message || '', VIEW.width - 354, 122, 316, 21, 3);
  if (G.shotLabel) {
    c.fillStyle = '#fcd34d'; c.font = 'italic 700 16px Georgia, serif';
    c.fillText(`Skip's call: ${G.shotLabel}`, VIEW.width - 354, 196);
  }
  // Curl selector: in-turn or out-turn, shown as a curving arrow.
  c.fillStyle = '#93c5fd'; c.font = '700 14px system-ui, sans-serif';
  c.fillText('CURL  [A] / [D]', VIEW.width - 354, 228);
  c.font = '900 20px system-ui, sans-serif';
  c.fillStyle = G.curlDir < 0 ? '#facc15' : '#64748b';
  c.fillText('⟲ IN-TURN', VIEW.width - 354, 256);
  c.fillStyle = G.curlDir > 0 ? '#facc15' : '#64748b';
  c.fillText('OUT-TURN ⟳', VIEW.width - 196, 256);

  // Weight meter with the called weights marked along it.
  c.fillStyle = '#93c5fd'; c.font = '700 14px system-ui, sans-serif';
  c.fillText(`WEIGHT — ${weightName(G.power)}`, VIEW.width - 354, 290);
  const mx = VIEW.width - 354, mw = 316, my = 298;
  const frac = (G.power - TUNING.powerMin) / (TUNING.powerMax - TUNING.powerMin);
  const grad = c.createLinearGradient(mx, 0, mx + mw, 0);
  grad.addColorStop(0, '#38bdf8'); grad.addColorStop(0.45, '#4ade80');
  grad.addColorStop(0.75, '#facc15'); grad.addColorStop(1, '#ef4444');
  c.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(c, mx, my, mw, 16, 8); c.fill();
  c.fillStyle = grad;
  roundRect(c, mx, my, Math.max(16, mw * frac), 16, 8); c.fill();
  c.restore();
}

function wrapText(c, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let lineText = '', lines = 0;
  for (const word of words) {
    const test = lineText ? `${lineText} ${word}` : word;
    if (c.measureText(test).width > maxWidth && lineText) {
      c.fillText(lineText, x, y + lines * lineHeight);
      lineText = word; lines++;
      if (lines >= maxLines) return;
    } else lineText = test;
  }
  if (lineText && lines < maxLines) c.fillText(lineText, x, y + lines * lineHeight);
}

function drawBottomBar(c, G) {
  panel(c, 22, VIEW.height - 108, 352, 86);
  panel(c, VIEW.width - 374, VIEW.height - 108, 352, 86);
  c.save();
  c.fillStyle = '#bfdbfe'; c.font = '600 15px system-ui, sans-serif'; c.textAlign = 'left';
  const help = [
    'Mouse: aim line   ←/→: fine aim',
    'Hold SPACE / mouse: charge weight',
    'A / D: curl   W / S: nudge weight',
  ];
  help.forEach((t, i) => c.fillText(t, 42, VIEW.height - 76 + i * 24));
  const help2 = [
    'While sliding: HOLD mouse or SPACE',
    'to sweep — carries the stone farther',
    'and straightens its curl.  M: mute',
  ];
  help2.forEach((t, i) => c.fillText(t, VIEW.width - 354, VIEW.height - 76 + i * 24));
  // Sweep effort meter while a stone is running.
  if (G.phase === 'slide') {
    const mx = VIEW.width - 354, my = VIEW.height - 138;
    c.fillStyle = G.sweep.active ? '#facc15' : '#93c5fd';
    c.font = '900 17px system-ui, sans-serif';
    c.fillText(G.sweep.active ? 'SWEEPING! HARD! HARD!' : 'Hold to sweep!', mx, my);
    c.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(c, mx, my + 8, 316, 12, 6); c.fill();
    c.fillStyle = '#facc15';
    roundRect(c, mx, my + 8, 316 * Math.min(1, G.sweep.effort), 12, 6); c.fill();
  }
  c.restore();
}

function drawBanner(c, G) {
  if (G.phase === 'endScore' && G.lastScore) {
    const { team, points } = G.lastScore;
    panel(c, VIEW.width / 2 - 300, 330, 600, 130);
    c.save(); c.textAlign = 'center';
    c.fillStyle = '#fcd34d'; c.font = '900 40px Georgia, serif';
    c.fillText(team === -1 ? 'Blank end' : `${TEAMS[team].name} scores ${points}!`, VIEW.width / 2, 388);
    c.fillStyle = '#e2e8f0'; c.font = '600 19px system-ui, sans-serif';
    c.fillText(team === -1
      ? `${TEAMS[G.hammer].name} keeps the hammer`
      : `Hammer passes to ${TEAMS[G.hammer].name} · Total ${G.total[0]}–${G.total[1]}`,
    VIEW.width / 2, 426);
    c.restore();
  }
  if (G.phase === 'gameOver') {
    panel(c, VIEW.width / 2 - 320, 300, 640, 190);
    c.save(); c.textAlign = 'center';
    c.fillStyle = '#fcd34d'; c.font = '900 46px Georgia, serif';
    c.fillText(G.winner === -1 ? 'A drawn match' : `${TEAMS[G.winner].name} takes the trophy!`, VIEW.width / 2, 366);
    c.fillStyle = '#ffffff'; c.font = '800 30px system-ui, sans-serif';
    c.fillText(`Final score  Amber ${G.total[0]} — ${G.total[1]} Azure`, VIEW.width / 2, 412);
    c.fillStyle = '#bfdbfe'; c.font = '600 18px system-ui, sans-serif';
    c.fillText('Press R or click Play again for another match', VIEW.width / 2, 450);
    c.restore();
  }
}

function drawMenu(c, G) {
  panel(c, 22, 342, 352, 330);
  c.save(); c.textAlign = 'left';
  c.fillStyle = '#ffffff'; c.font = '900 24px system-ui, sans-serif';
  c.fillText('Match setup', 42, 382);
  c.font = '700 16px system-ui, sans-serif'; c.fillStyle = '#93c5fd';
  c.fillText('ENDS  [1] 4   [2] 6   [3] 8', 42, 418);
  c.fillStyle = '#facc15'; c.font = '900 22px system-ui, sans-serif';
  c.fillText(`${G.endsTotal} ends`, 42, 448);
  c.font = '700 16px system-ui, sans-serif'; c.fillStyle = '#93c5fd';
  c.fillText('OPPONENT  [Q] Club  [W] Pro  [E] Champion', 42, 486);
  c.fillStyle = '#facc15'; c.font = '900 22px system-ui, sans-serif';
  c.fillText(`${G.difficulty.name} — ${G.difficulty.blurb}`, 42, 516);
  c.fillStyle = '#e2e8f0'; c.font = '600 16px system-ui, sans-serif';
  wrapText(c, 'You throw Amber. Last stone (the hammer) is worth about a point an end — use it, or blank the end to keep it.', 42, 552, 316, 22, 4);
  c.fillStyle = '#f59e0b';
  roundRect(c, 42, 612, 312, 42, 10); c.fill();
  c.fillStyle = '#1c1005'; c.font = '900 20px system-ui, sans-serif'; c.textAlign = 'center';
  c.fillText('▶  START MATCH  (Enter)', 198, 640);
  c.restore();
}

export function render(c, G, time) {
  if (!iceCanvas) buildIce();
  c.drawImage(iceCanvas, 0, 0);
  drawBrushTrail(c, G.brushTrail);
  drawAimGuide(c, G);
  const counting = new Set(G.countingIds || []);
  const sorted = [...G.stones].filter((s) => !s.dead).sort((a, b) => a.y - b.y);
  for (const s of sorted) drawStone(c, s, counting.has(s.id));
  const running = G.stones.find((s) => s.moving && s.delivered && !s.dead);
  if (running) drawSweepers(c, running, G.sweep.effort, time);
  drawParticles(c, G.particles);
  drawScoreboard(c, G);
  drawShotPanel(c, G);
  drawBottomBar(c, G);
  if (G.phase === 'menu') drawMenu(c, G);
  drawBanner(c, G);
  if (G.muted) {
    c.save();
    c.fillStyle = 'rgba(6,24,46,0.85)';
    roundRect(c, VIEW.width / 2 - 52, 14, 104, 30, 8); c.fill();
    c.fillStyle = '#fca5a5'; c.font = '800 15px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText('MUTED (M)', VIEW.width / 2, 34);
    c.restore();
  }
}
