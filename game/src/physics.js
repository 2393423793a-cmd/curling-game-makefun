// Stone physics: ice drag, the curl a spinning stone takes as it slows,
// elastic stone-on-stone collisions, and the lines that retire a stone.
// Pure functions over plain stone objects, so the AI can simulate shots
// with exactly the physics the player feels.
import { SHEET, TUNING } from './config.js';

export function makeStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0, spin: 0, angle: 0,
    moving: false, dead: false, delivered: false, touched: false,
    trail: [], id: Math.random().toString(36).slice(2, 8),
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

export function speedOf(s) { return Math.hypot(s.vx, s.vy); }
export function anyMoving(stones) { return stones.some((s) => s.moving && !s.dead); }

// Advance every stone by dt seconds. `sweeping` is true while the player's
// sweepers are working the ice in front of the moving stone: drag drops and
// the line straightens, which is how a draw is carried those extra feet.
// Returns collision events [{a, b, strength}] for sound and sparks.
export function stepStones(stones, dt, sweeping = false) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of stones) {
      if (s.dead || !s.moving) continue;
      const sp = speedOf(s);
      if (sp < TUNING.minSpeed) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
      const ux = s.vx / sp, uy = s.vy / sp;
      // Curl: lateral acceleration from rotation, growing as the stone slows
      // (the late break every skip plans around), capped so it stays readable.
      const curl = Math.max(-24, Math.min(24, (s.spin * 1150) / (sp + 70)));
      const drag = TUNING.friction * (sweeping && s.delivered ? TUNING.sweepFriction : 1);
      const lat = curl * (sweeping && s.delivered ? TUNING.sweepCurl : 1);
      s.vx += (-ux * drag - uy * lat) * h;
      s.vy += (-uy * drag + ux * lat) * h;
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h * 2.4;
      s.spin *= Math.pow(0.55, h); // rotation bleeds off slowly
    }
    // Collisions: equal masses, exchange the normal component of velocity.
    for (let a = 0; a < stones.length; a++) {
      for (let b = a + 1; b < stones.length; b++) {
        const A = stones[a], B = stones[b];
        if (A.dead || B.dead) continue;
        const dx = B.x - A.x, dy = B.y - A.y;
        const d2 = dx * dx + dy * dy, min = SHEET.stoneR * 2;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const overlap = (min - d) / 2;
        A.x -= nx * overlap; A.y -= ny * overlap;
        B.x += nx * overlap; B.y += ny * overlap;
        const rel = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (rel < 0) {
          const j = (-(1 + TUNING.restitution) * rel) / 2;
          A.vx -= j * nx; A.vy -= j * ny;
          B.vx += j * nx; B.vy += j * ny;
          A.moving = B.moving = true;
          A.touched = B.touched = true;
          // A glancing hit hands some rotation across.
          const t = A.spin; A.spin = B.spin * 0.6; B.spin = t * 0.6;
          events.push({ a: A, b: B, strength: Math.min(1, Math.abs(rel) / 220) });
        }
      }
    }
  }
  return events;
}

// Retire stones that leave play: over the back line, off either sideline.
// (The hog-line rule is judged when a delivered stone comes to rest.)
export function retireOutOfPlay(stones) {
  const retired = [];
  for (const s of stones) {
    if (s.dead) continue;
    if (s.y < SHEET.backLineY - SHEET.stoneR || s.x < SHEET.left - 6 || s.x > SHEET.right + 6 || s.y > SHEET.bottom + 30) {
      s.dead = true; s.moving = false; s.vx = 0; s.vy = 0;
      retired.push(s);
    }
  }
  return retired;
}

// Run a candidate delivery to rest on a clone. The AI's whole brain is
// "try it on the practice sheet first".
export function simulateShot(stones, team, angle, power, spin) {
  const sim = cloneStones(stones.filter((s) => !s.dead));
  const stone = makeStone(team, SHEET.centerX, SHEET.hackY);
  stone.vx = Math.sin(angle) * power;
  stone.vy = -Math.cos(angle) * power;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
  sim.push(stone);
  let guard = 0;
  while (anyMoving(sim) && guard++ < 2400) {
    stepStones(sim, 1 / 120, false);
    retireOutOfPlay(sim);
  }
  // Hog-line rule: a delivered stone that stops short without touching
  // another stone never entered play.
  if (!stone.dead && !stone.touched && stone.y > SHEET.hogLineY) stone.dead = true;
  return sim;
}

// Who is counting, and how many: stones in the house closer to the button
// than the opponent's best. Returns {team, points, counting:[stones]}.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => !s.dead)
    .map((s) => ({ s, d: Math.hypot(s.x - SHEET.centerX, s.y - SHEET.houseY) }))
    .filter((e) => e.d <= SHEET.houseR + SHEET.stoneR)
    .sort((a, b) => a.d - b.d);
  if (!inHouse.length) return { team: -1, points: 0, counting: [] };
  const team = inHouse[0].s.team;
  const oppBest = inHouse.find((e) => e.s.team !== team);
  const limit = oppBest ? oppBest.d : Infinity;
  const counting = inHouse.filter((e) => e.s.team === team && e.d < limit).map((e) => e.s);
  return { team, points: counting.length, counting };
}

// Shot weight in words, the way a skip calls it.
export function weightName(power) {
  if (power < 205) return 'Guard weight';
  if (power < 238) return 'Draw weight';
  if (power < 268) return 'Firm draw';
  if (power < 305) return 'Hack weight';
  if (power < 345) return 'Board weight';
  return 'Peel weight';
}
