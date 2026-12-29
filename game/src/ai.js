// The Azure skip. It never throws blind: every candidate delivery is run
// through the real physics on a cloned sheet (simulateShot) and the resting
// position is graded the way a skip grades an end — counting stones first,
// then guards, then how hard the reply will be. Strategy layers on top:
// with hammer it plays for two, without it plays to steal or blank, and
// late in the end it turns aggressive and takes out counting stones.
import { SHEET, TUNING } from './config.js';
import { simulateShot, scoreEnd } from './physics.js';

function distToButton(s) {
  return Math.hypot(s.x - SHEET.centerX, s.y - SHEET.houseY);
}

// Grade a resting sheet from `team`'s point of view. Higher is better.
export function gradePosition(stones, team, context) {
  const live = stones.filter((s) => !s.dead);
  const scored = scoreEnd(live);
  let grade = 0;
  if (scored.team === team) grade += 100 * scored.points;
  else if (scored.team !== -1) grade -= 100 * scored.points;

  for (const s of live) {
    const d = distToButton(s);
    const mine = s.team === team;
    if (d <= SHEET.houseR + SHEET.stoneR) {
      // In the house: closer is better, and a stone buried behind a guard
      // is worth more than one sitting open.
      const closeness = 26 * (1 - d / (SHEET.houseR + SHEET.stoneR));
      grade += mine ? closeness : -closeness;
    } else if (s.y < SHEET.hogLineY && s.y > SHEET.houseY) {
      // A guard in front of the house protects what is behind it.
      const guardValue = Math.abs(s.x - SHEET.centerX) < 70 ? 7 : 3;
      grade += mine ? guardValue : -guardValue;
    }
  }
  // With hammer, a blank end keeps last stone: prefer it to giving up one.
  if (context.hasHammer && scored.team === -1) grade += 18;
  // Without hammer late, force the single rather than concede a crooked number.
  if (!context.hasHammer && scored.team !== -1 && scored.team !== team && scored.points === 1) grade += 12;
  return grade;
}

// Candidate deliveries: draws to spots in the house, guards in front of it,
// take-outs on the opponent's counting stones, and freezes behind them.
// Each is tried at a fan of lines and weights around the called shot.
function candidateShots(stones, team, context) {
  const shots = [];
  const aimAt = (x, y, power, spin, label) => {
    const angle = Math.atan2(x - SHEET.centerX, SHEET.hackY - y);
    shots.push({ angle, power, spin, label });
  };
  const drawPower = (y) => Math.sqrt(2 * TUNING.friction * (SHEET.hackY - y)) * 1.015;

  // Draws: button, either side of it, back of the house.
  for (const [x, y] of [
    [SHEET.centerX, SHEET.houseY], [SHEET.centerX - 34, SHEET.houseY + 6],
    [SHEET.centerX + 34, SHEET.houseY + 6], [SHEET.centerX, SHEET.houseY - 52],
    [SHEET.centerX - 58, SHEET.houseY - 20], [SHEET.centerX + 58, SHEET.houseY - 20],
  ]) {
    for (const spin of [-1, 1]) {
      // Aim off to the side the curl will bring it back from.
      aimAt(x - spin * 26, y, drawPower(y), spin, 'Draw to the house');
    }
  }
  // Guards: centre and corner, early in the end.
  if (context.stonesThrown < 10) {
    for (const gx of [SHEET.centerX, SHEET.centerX - 76, SHEET.centerX + 76]) {
      for (const gy of [SHEET.houseY + 118, SHEET.houseY + 168]) {
        aimAt(gx, gy, drawPower(gy), gx < SHEET.centerX ? 1 : -1, 'Guard out front');
      }
    }
  }
  // Take-outs and freezes on the opponent's stones in or near the house.
  const targets = stones.filter((s) => !s.dead && s.team !== team && distToButton(s) < SHEET.houseR + 70);
  for (const t of targets) {
    for (const power of [318, 345, 372]) {
      for (const spin of [-1, 1]) {
        aimAt(t.x - spin * 10, t.y, power, spin, 'Take-out');
      }
    }
    // Freeze: draw weight onto the front of their stone.
    aimAt(t.x, t.y + SHEET.stoneR * 2 + 2, drawPower(t.y + 32) * 1.03, t.x < SHEET.centerX ? 1 : -1, 'Freeze');
    // Hit and roll to the side.
    aimAt(t.x - 12, t.y, 300, 1, 'Hit and roll');
    aimAt(t.x + 12, t.y, 300, -1, 'Hit and roll');
  }
  return shots;
}

// Choose the delivery: simulate every candidate, keep the best resting
// sheet, then blur it by the difficulty's execution error.
export function chooseShot(stones, team, context, difficulty, rng = Math.random) {
  const before = gradePosition(stones, team, context);
  let best = null;
  for (const shot of candidateShots(stones, team, context)) {
    // A fan around the called line and weight, so the search finds the
    // exact delivery the physics rewards, not just the textbook one.
    for (const dAngle of [-0.006, 0, 0.006]) {
      for (const dPower of [-7, 0, 7]) {
        const angle = shot.angle + dAngle;
        const power = shot.power + dPower;
        const resting = simulateShot(stones, team, angle, power, shot.spin);
        const grade = gradePosition(resting, team, context);
        if (!best || grade > best.grade) {
          best = { angle, power, spin: shot.spin, label: shot.label, grade };
        }
      }
    }
  }
  if (!best) best = { angle: 0, power: 240, spin: 1, label: 'Draw to the house', grade: before };
  // Execution error: a club skip misses the broom, a champion rarely does.
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  best.angle += gauss() * difficulty.aimError;
  best.power += gauss() * difficulty.weightError;
  best.power = Math.max(TUNING.powerMin, Math.min(TUNING.powerMax, best.power));
  return best;
}
