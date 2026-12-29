// Granite & Glide — match state machine and input.
// Phases: menu -> aim -> slide -> (next throw | endScore) -> gameOver.
// You throw Amber with mouse aim + held charge for weight, A/D for curl,
// and you sweep your own stones home by holding mouse or SPACE.
import { VIEW, SHEET, TEAMS, TUNING, DIFFICULTIES } from './config.js';
import { makeStone, stepStones, retireOutOfPlay, anyMoving, scoreEnd, speedOf, cloneStones } from './physics.js';
import { chooseShot } from './ai.js';
import { RinkAudio } from './audio.js';
import { render } from './render.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const audio = new RinkAudio();

const G = {
  phase: 'menu',
  stones: [], turn: 0, end: 1, endsTotal: 4,
  scores: [[], []], total: [0, 0], hammer: 1, thrown: [0, 0],
  aimAngle: 0, power: 238, charging: false, chargeDir: 1, curlDir: 1,
  sweep: { active: false, effort: 0 },
  message: '', shotLabel: '', preview: [], particles: [], brushTrail: [],
  countingIds: [], lastScore: null, winner: -1, muted: false,
  difficulty: DIFFICULTIES[1], mouse: { x: SHEET.centerX, y: SHEET.houseY },
  aiTimer: 0, endTimer: 0, snapshot: null, deliveredStone: null, demo: false,
};
window.__game = G;

function say(message, label = '') { G.message = message; G.shotLabel = label; }

function resetMatch() {
  G.scores = [Array(G.endsTotal).fill(null), Array(G.endsTotal).fill(null)];
  G.total = [0, 0]; G.end = 1; G.hammer = 1; // Azure starts with hammer, Amber throws first
  startEnd();
}

function startEnd() {
  G.stones = []; G.thrown = [0, 0]; G.countingIds = []; G.lastScore = null;
  G.turn = 1 - G.hammer;
  G.phase = G.turn === 0 ? 'aim' : 'aiWait';
  G.aiTimer = 1.0;
  resetAim();
  say(G.turn === 0
    ? `End ${G.end}. You throw first — set a guard or draw to the button.`
    : `End ${G.end}. Azure throws first; you hold the hammer.`);
}

function resetAim() {
  G.aimAngle = 0; G.power = 238; G.charging = false; G.curlDir = 1;
  updatePreview();
}

// The dotted line is the real physics run ahead of time, so what you see
// is the curl you get (before sweeping bends it straighter).
function updatePreview() {
  if (G.phase !== 'aim') { G.preview = []; return; }
  const sim = cloneStones(G.stones.filter((s) => !s.dead));
  const stone = makeStone(G.turn, SHEET.centerX, SHEET.hackY);
  stone.vx = Math.sin(G.aimAngle) * G.power;
  stone.vy = -Math.cos(G.aimAngle) * G.power;
  stone.spin = G.curlDir; stone.moving = true; stone.delivered = true;
  sim.push(stone);
  G.preview = [];
  let guard = 0;
  while (anyMoving(sim) && guard++ < 1600) {
    stepStones(sim, 1 / 90, false);
    retireOutOfPlay(sim);
    if (guard % 7 === 0 && !stone.dead) G.preview.push({ x: stone.x, y: stone.y });
    if (stone.dead) break;
  }
  if (!stone.dead) G.preview.push({ x: stone.x, y: stone.y });
}

function deliver(team, angle, power, spin, label) {
  G.snapshot = cloneStones(G.stones);
  const stone = makeStone(team, SHEET.centerX, SHEET.hackY);
  stone.vx = Math.sin(angle) * power;
  stone.vy = -Math.cos(angle) * power;
  stone.spin = spin; stone.moving = true; stone.delivered = true;
  G.stones.push(stone);
  G.deliveredStone = stone;
  G.thrown[team]++;
  G.phase = 'slide';
  G.preview = [];
  G.sweep = { active: false, effort: 0 };
  say(label || (team === 0 ? 'Stone away — sweep it home!' : 'Azure delivers…'), label);
  audio.ensure(); audio.release();
}

function playerThrow() {
  deliver(0, G.aimAngle, G.power, G.curlDir, '');
}

function aiThrow() {
  const context = {
    hasHammer: G.hammer === 1,
    stonesThrown: G.thrown[0] + G.thrown[1],
  };
  const shot = chooseShot(G.stones, 1, context, G.difficulty);
  G.curlDir = shot.spin; G.power = shot.power; G.aimAngle = shot.angle;
  deliver(1, shot.angle, shot.power, shot.spin, shot.label);
}

function isGuard(s) {
  return !s.dead && s.y < SHEET.hogLineY && s.y > SHEET.houseY
    && Math.hypot(s.x - SHEET.centerX, s.y - SHEET.houseY) > SHEET.houseR + SHEET.stoneR;
}

// When everything stops: hog-line rule, free-guard rule, then next throw,
// end scoring, hammer switch and match end.
function settleShot() {
  const stone = G.deliveredStone;
  if (stone && !stone.dead && !stone.touched && stone.y > SHEET.hogLineY) {
    stone.dead = true;
    say('Hogged! The stone never crossed the hog line, so it comes off.');
  }
  // Free-guard rule: among the first four stones, an opponent guard may
  // not be removed — it is replaced and the shooter comes off instead.
  const thrownBefore = G.thrown[0] + G.thrown[1] - 1;
  if (G.snapshot && thrownBefore < TUNING.freeGuardStones && stone && !stone.dead) {
    for (const before of G.snapshot) {
      if (before.team === stone.team || !isGuard(before)) continue;
      const now = G.stones.find((s) => s.id === before.id);
      if (now && now.dead) {
        now.dead = false; now.x = before.x; now.y = before.y; now.vx = 0; now.vy = 0;
        stone.dead = true;
        say('Free-guard rule! That guard is replaced and the shooter comes off.');
        break;
      }
    }
  }
  G.deliveredStone = null;
  G.sweep = { active: false, effort: 0 };

  if (G.thrown[0] >= TUNING.stonesPerEnd && G.thrown[1] >= TUNING.stonesPerEnd) {
    finishEnd();
    return;
  }
  G.turn = 1 - G.turn;
  if (G.turn === 0) {
    G.phase = 'aim'; resetAim();
    if (!G.message.includes('rule') && !G.message.includes('Hogged')) {
      say(G.thrown[0] === TUNING.stonesPerEnd - 1 && G.hammer === 0
        ? 'Last stone, hammer in hand. Make it count.'
        : 'Your throw. Aim with the mouse, hold to charge weight.');
    }
  } else {
    G.phase = 'aiWait'; G.aiTimer = 0.85;
    say('Azure skip is reading the ice…');
  }
}

function finishEnd() {
  const result = scoreEnd(G.stones);
  G.lastScore = result;
  G.countingIds = result.counting.map((s) => s.id);
  for (let t = 0; t < 2; t++) {
    const points = result.team === t ? result.points : 0;
    if (G.scores[t].length < G.end) G.scores[t].push(points);
    else G.scores[t][G.end - 1] = points;
    G.total[t] += points;
  }
  // Hammer goes to the team that did not score; a blank keeps it put.
  if (result.team !== -1) G.hammer = 1 - result.team;
  G.phase = 'endScore';
  G.endTimer = 3.4;
  audio.scoreChime(result.team === 0);
  burst(SHEET.centerX, SHEET.houseY, result.team === -1 ? '#93c5fd' : TEAMS[result.team].handle);
}

function afterEnd() {
  if (G.end >= G.endsTotal) {
    if (G.total[0] === G.total[1]) {
      G.endsTotal++; // extra end, hammer decides it
      G.scores[0].push(null); G.scores[1].push(null);
      G.end++;
      startEnd();
      say('Tied match — extra end! Hammer takes all.');
      return;
    }
    G.winner = G.total[0] > G.total[1] ? 0 : 1;
    G.phase = 'gameOver';
    audio.scoreChime(G.winner === 0);
    return;
  }
  G.end++;
  startEnd();
}

function burst(x, y, color) {
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 150;
    G.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      r: 2 + Math.random() * 3, life: 1, color,
    });
  }
}

function spawnIceSpray(stone, effort) {
  for (let i = 0; i < 3; i++) {
    G.particles.push({
      x: stone.x + (Math.random() - 0.5) * 34,
      y: stone.y - 26 + (Math.random() - 0.5) * 16,
      vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 60,
      r: 1 + Math.random() * 2.2, life: 0.7, color: '#ffffff',
    });
  }
  G.brushTrail.push({
    x: stone.x + (Math.random() - 0.5) * 10, y: stone.y - 30,
    w: 17 + effort * 10, rot: Math.atan2(stone.vy, stone.vx) + Math.PI / 2, life: 1,
  });
  if (G.brushTrail.length > 220) G.brushTrail.splice(0, G.brushTrail.length - 220);
}

// ---- input ---------------------------------------------------------------
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW.width / rect.width),
    y: (event.clientY - rect.top) * (VIEW.height / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  G.mouse = canvasPos(event);
  if (G.phase === 'aim' && !G.charging) {
    const dx = G.mouse.x - SHEET.centerX;
    const dy = SHEET.hackY - G.mouse.y;
    if (dy > 40) {
      G.aimAngle = Math.max(-0.16, Math.min(0.16, Math.atan2(dx, dy)));
      updatePreview();
    }
  }
});

canvas.addEventListener('mousedown', (event) => {
  audio.ensure();
  const p = canvasPos(event);
  if (G.phase === 'menu') {
    if (p.x > 42 && p.x < 354 && p.y > 612 && p.y < 654) { audio.click(); resetMatch(); }
    return;
  }
  if (G.phase === 'gameOver') { resetMatch(); return; }
  if (G.phase === 'endScore') { G.endTimer = Math.min(G.endTimer, 0.05); return; }
  if (G.phase === 'aim') { G.charging = true; G.chargeDir = 1; }
  if (G.phase === 'slide' && G.deliveredStone && G.deliveredStone.team === 0) G.sweep.active = true;
});

window.addEventListener('mouseup', () => {
  if (G.phase === 'aim' && G.charging) { G.charging = false; playerThrow(); }
  G.sweep.active = false;
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  audio.ensure();
  if (key === 'm') { G.muted = !G.muted; audio.setMuted(G.muted); return; }
  if (G.phase === 'menu') {
    if (key === '1') G.endsTotal = 4;
    if (key === '2') G.endsTotal = 6;
    if (key === '3') G.endsTotal = 8;
    if (key === 'q') G.difficulty = DIFFICULTIES[0];
    if (key === 'w') G.difficulty = DIFFICULTIES[1];
    if (key === 'e') G.difficulty = DIFFICULTIES[2];
    if (key === 'enter' || key === ' ') { resetMatch(); }
    return;
  }
  if (key === 'r' && (G.phase === 'gameOver' || G.phase === 'endScore')) { resetMatch(); return; }
  if (G.phase === 'aim') {
    if (key === 'arrowleft') { G.aimAngle -= 0.0016; updatePreview(); }
    if (key === 'arrowright') { G.aimAngle += 0.0016; updatePreview(); }
    if (key === 'a') { G.curlDir = -1; updatePreview(); }
    if (key === 'd') { G.curlDir = 1; updatePreview(); }
    if (key === 'w') { G.power = Math.min(TUNING.powerMax, G.power + 3); updatePreview(); }
    if (key === 's') { G.power = Math.max(TUNING.powerMin, G.power - 3); updatePreview(); }
    if (key === ' ' && !event.repeat) { G.charging = true; G.chargeDir = 1; event.preventDefault(); }
  }
  if (G.phase === 'slide' && key === ' ' && G.deliveredStone && G.deliveredStone.team === 0) {
    G.sweep.active = true; event.preventDefault();
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key === ' ') {
    if (G.phase === 'aim' && G.charging) { G.charging = false; playerThrow(); }
    G.sweep.active = false;
  }
});

// ---- demo scenes for screenshots (?shot=aim|collision|sweep|score) -------
function demoStone(team, x, y, angle = 0) {
  const s = makeStone(team, x, y); s.angle = angle; return s;
}

function setupDemo(name) {
  G.demo = true;
  G.endsTotal = 4;
  G.scores = [[2, 0, null, null], [0, 1, null, null]];
  G.total = [2, 1]; G.end = 3; G.hammer = 0;
  G.thrown = [5, 5]; G.turn = 0;
  const cx = SHEET.centerX, hy = SHEET.houseY;
  G.stones = [
    demoStone(0, cx - 26, hy + 18, 0.6), demoStone(1, cx + 44, hy - 30, 2.1),
    demoStone(0, cx + 8, hy - 74, 1.2), demoStone(1, cx - 88, hy + 52, 0.2),
    demoStone(1, cx + 4, hy + 138, 2.8), demoStone(0, cx - 70, hy + 196, 1.7),
    demoStone(1, cx + 96, hy + 96, 0.9), demoStone(0, cx - 118, hy - 44, 2.4),
  ];
  if (name === 'aim') {
    G.phase = 'aim'; G.aimAngle = 0.045; G.power = 252; G.curlDir = -1;
    say('Your throw, hammer in hand. Draw around the guard to the button.', 'Draw to the button');
    updatePreview();
  } else if (name === 'collision') {
    G.phase = 'slide'; G.turn = 0;
    const hit = demoStone(0, cx + 30, hy + 66, 0.4);
    hit.vx = 26; hit.vy = -238; hit.spin = 1; hit.moving = true; hit.delivered = true;
    G.stones.push(hit); G.deliveredStone = hit; G.thrown = [6, 5];
    say('Take-out weight! Amber crashes into the counting Azure stone.', 'Take-out');
    for (let i = 0; i < 26; i++) {
      G.brushTrail.push({ x: cx + 24 - i * 0.4, y: hy + 96 + i * 9, w: 20, rot: 0.1, life: 1 - i / 34 });
    }
  } else if (name === 'sweep') {
    G.phase = 'slide'; G.turn = 0;
    const draw = demoStone(0, cx - 34, SHEET.hogLineY - 58, 1.1);
    draw.vx = 14; draw.vy = -168; draw.spin = -1; draw.moving = true; draw.delivered = true;
    G.stones.push(draw); G.deliveredStone = draw; G.thrown = [6, 5];
    G.sweep = { active: true, effort: 0.92 };
    say('SWEEPING! Hard! Hard! Carry the draw past the guard to the button.', 'Draw to the button');
    for (let i = 0; i < 44; i++) {
      G.brushTrail.push({
        x: cx - 40 + i * 0.35 + Math.sin(i * 0.9) * 7, y: SHEET.hogLineY - 88 + i * 8.4,
        w: 22, rot: 0.05, life: 1 - i / 58,
      });
    }
  } else if (name === 'score') {
    G.phase = 'endScore'; G.endTimer = 999;
    G.thrown = [8, 8];
    G.scores = [[2, 0, 3, null], [0, 1, 0, null]];
    G.total = [5, 1]; G.hammer = 1;
    G.lastScore = { team: 0, points: 3 };
    G.countingIds = [G.stones[0].id, G.stones[2].id];
    say('Amber counts three. Hammer passes to Azure for end 4.');
    burst(cx, hy, TEAMS[0].handle);
  }
}

// ---- main loop -------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  const time = now / 1000;

  if (G.phase === 'aim' && G.charging) {
    G.power += G.chargeDir * dt * 150;
    if (G.power >= TUNING.powerMax) { G.power = TUNING.powerMax; G.chargeDir = -1; }
    if (G.power <= TUNING.powerMin) { G.power = TUNING.powerMin; G.chargeDir = 1; }
    updatePreview();
  }

  if (G.phase === 'aiWait') {
    G.aiTimer -= dt;
    if (G.aiTimer <= 0) aiThrow();
  }

  if (G.phase === 'slide') {
    const stone = G.deliveredStone;
    // Azure sweeps its own draws; you sweep yours by holding.
    const aiSweeping = stone && stone.team === 1 && speedOf(stone) < 210 && stone.y > SHEET.houseY;
    const sweeping = (G.sweep.active && stone && stone.team === 0) || aiSweeping;
    G.sweep.effort += ((sweeping ? 1 : 0) - G.sweep.effort) * Math.min(1, dt * 7);
    const events = stepStones(G.stones, dt, sweeping && G.sweep.effort > 0.35);
    retireOutOfPlay(G.stones);
    for (const e of events) {
      if (e.strength > 0.04) {
        audio.clack(0.25 + e.strength * 0.75);
        burst((e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2, '#e0f2fe');
      }
    }
    if (stone && !stone.dead && stone.moving) {
      stone.trail.push({ x: stone.x, y: stone.y });
      if (sweeping && G.sweep.effort > 0.3) spawnIceSpray(stone, G.sweep.effort);
    }
    const running = stone && !stone.dead ? speedOf(stone) : 0;
    audio.update(running / 900, sweeping ? G.sweep.effort * 0.16 : 0);
    if (!anyMoving(G.stones) && !G.demo) settleShot();
    if (G.demo && !anyMoving(G.stones)) { /* hold the demo pose for its screenshot */ }
  } else {
    audio.update(0, 0);
  }

  if (G.phase === 'endScore' && !G.demo) {
    G.endTimer -= dt;
    if (G.endTimer <= 0) afterEnd();
  }

  for (const t of G.brushTrail) t.life -= dt * 0.16;
  G.brushTrail = G.brushTrail.filter((t) => t.life > 0);
  for (const p of G.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.life -= dt * 0.9;
  }
  G.particles = G.particles.filter((p) => p.life > 0);

  render(ctx, G, time);
  requestAnimationFrame(frame);
}

const params = new URLSearchParams(location.search);
if (params.get('shot')) {
  setupDemo(params.get('shot'));
} else {
  // Menu backdrop: a dressed sheet so the club feels alive before puck drop.
  setupDemo('aim');
  G.demo = false;
  G.phase = 'menu';
  G.preview = [];
  say('Four ends, eight stones each. Closest to the button counts — only one team scores per end.');
}
requestAnimationFrame(frame);
