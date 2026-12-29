// The Azure skip, in four layers a real skip would recognise:
//   1. assessSituation — score, hammer, stones left, who is counting;
//   2. chooseTactics — an intent (build two, steal, force one, protect)
//      and the shot families that serve it, in order;
//   3. a two-stage physics search — every candidate delivery is run
//      through the real physics on a cloned sheet (simulateShot), the
//      cheap first pass grades the called line only, then the best few
//      are refined over a fan of lines and weights, all inside a time
//      budget so the search never freezes the rink;
//   4. execution error by difficulty, applied last.
// Every choice leaves a decision record on the returned shot.
import { SHEET, TUNING } from './config.js';
import { simulateShot, scoreEnd, isGuardStone } from './physics.js';

function distToButton(s) {
  return Math.hypot(s.x - SHEET.centerX, s.y - SHEET.houseY);
}

// Layer 1: read the end before calling a shot.
export function assessSituation(stones, team, context) {
  const scored = scoreEnd(stones.filter((s) => !s.dead));
  const stonesLeft = context.stonesLeft ?? Math.max(1, TUNING.stonesPerEnd - Math.floor((context.stonesThrown ?? 0) / 2));
  const endsLeft = context.endsLeft ?? 1;
  const scoreDiff = context.scoreDiff ?? 0; // this team minus opponent
  const phase = stonesLeft >= 6 ? 'early' : stonesLeft >= 3 ? 'middle' : 'late';
  return {
    countingMine: scored.team === team ? scored.points : 0,
    countingTheirs: scored.team !== -1 && scored.team !== team ? scored.points : 0,
    hasHammer: !!context.hasHammer,
    stonesLeft,
    endsLeft,
    scoreDiff,
    phase,
    // Behind late, points are precious; ahead late, denying theirs is.
    urgency: endsLeft <= 1 && scoreDiff < 0 ? 1.35 : endsLeft <= 1 && scoreDiff > 0 ? 0.85 : 1,
  };
}

// Layer 2: intent first, shot families second. Returns the intent and a
// weight per tactic family; candidate generation and grading both read it.
export function chooseTactics(situation) {
  const { hasHammer, phase, countingMine, countingTheirs, scoreDiff, endsLeft } = situation;
  let intent;
  if (countingTheirs >= 2 && phase !== 'early') intent = 'limit-damage';
  else if (hasHammer && phase === 'late' && countingMine === 0) intent = 'build-two';
  else if (hasHammer && countingMine >= 1) intent = 'protect';
  else if (!hasHammer && countingMine >= 1) intent = 'steal';
  else if (!hasHammer && phase === 'late') intent = 'force-one';
  else if (hasHammer) intent = 'build-two';
  else intent = 'steal';
  if (endsLeft <= 1 && scoreDiff < 0 && countingMine === 0) intent = 'build-two';

  const weights = {
    DRAW: 1, GUARD: phase === 'early' ? 1 : 0.45,
    TAKEOUT: phase === 'early' ? 0.5 : 1, FREEZE: 0.8, HIT_ROLL: 0.8,
  };
  if (intent === 'limit-damage') { weights.TAKEOUT = 1.6; weights.FREEZE = 1.2; weights.GUARD = 0.2; }
  if (intent === 'protect') { weights.GUARD = 1.3; weights.FREEZE = 1.1; weights.TAKEOUT = 0.7; }
  if (intent === 'force-one') { weights.TAKEOUT = 1.3; weights.DRAW = 0.8; }
  if (intent === 'steal') { weights.DRAW = 1.25; weights.GUARD = phase === 'early' ? 1.2 : 0.6; }
  if (intent === 'build-two') { weights.DRAW = 1.2; weights.HIT_ROLL = 1.1; }
  return { intent, weights };
}

// A house stone with a friendly guard on its line is buried, not open.
function isBuried(stone, live) {
  return live.some((g) => g.team === stone.team && isGuardStone(g)
    && Math.abs(g.x - stone.x) < SHEET.stoneR * 1.6 && g.y > stone.y);
}

// Grade a resting sheet from `team`'s point of view. Higher is better.
// Counting stones dominate, layout breaks ties, and the blank/force-one
// values move with hammer, stones left and the match score instead of
// being constants.
export function gradePosition(stones, team, context) {
  const live = stones.filter((s) => !s.dead);
  const scored = scoreEnd(live);
  const situation = assessSituation(live, team, context);
  const pointValue = 100 * situation.urgency;
  let grade = 0;
  if (scored.team === team) grade += pointValue * scored.points;
  else if (scored.team !== -1) grade -= pointValue * scored.points;

  for (const s of live) {
    const d = distToButton(s);
    const mine = s.team === team;
    if (d <= SHEET.houseR + SHEET.stoneR) {
      const closeness = 26 * (1 - d / (SHEET.houseR + SHEET.stoneR));
      const buried = isBuried(s, live) ? 9 : 0;
      grade += mine ? closeness + buried : -(closeness + buried);
    } else if (isGuardStone(s)) {
      const guardValue = Math.abs(s.x - SHEET.centerX) < 70 ? 7 : 3;
      grade += mine ? guardValue : -guardValue;
    }
  }
  // Blank end: with hammer it keeps last stone, worth more the later it
  // is and the closer the match; without hammer a blank hands it back.
  if (scored.team === -1) {
    const late = situation.phase === 'late' ? 8 : situation.phase === 'middle' ? 4 : 0;
    grade += situation.hasHammer ? 10 + late : -6 - late / 2;
  }
  // Without hammer, forcing the single beats conceding a crooked number;
  // the later and tighter the match, the more that single is worth.
  if (!situation.hasHammer && scored.team !== -1 && scored.team !== team && scored.points === 1) {
    grade += 6 + (situation.phase === 'late' ? 8 : 0) + (situation.endsLeft <= 1 ? 4 : 0);
  }
  return grade;
}

// Candidate deliveries by tactic family: draws to spots in the house,
// guards in front of it, take-outs/freezes/hit-and-rolls on the
// opponent's nearest stones (capped — the far stones rarely matter).
function candidateShots(stones, team, context, tactics, maxTargets) {
  const shots = [];
  const aimAt = (x, y, power, spin, tactic, label) => {
    const angle = Math.atan2(x - SHEET.centerX, SHEET.hackY - y);
    shots.push({ angle, power, spin, tactic, label, weight: tactics.weights[tactic] ?? 1 });
  };
  const drawPower = (y) => Math.sqrt(2 * TUNING.friction * (SHEET.hackY - y)) * 1.015;

  for (const [x, y] of [
    [SHEET.centerX, SHEET.houseY], [SHEET.centerX - 34, SHEET.houseY + 6],
    [SHEET.centerX + 34, SHEET.houseY + 6], [SHEET.centerX, SHEET.houseY - 52],
    [SHEET.centerX - 58, SHEET.houseY - 20], [SHEET.centerX + 58, SHEET.houseY - 20],
  ]) {
    for (const spin of [-1, 1]) {
      aimAt(x - spin * 26, y, drawPower(y), spin, 'DRAW', 'Draw to the house');
    }
  }
  if (context.stonesThrown < 10) {
    for (const gx of [SHEET.centerX, SHEET.centerX - 76, SHEET.centerX + 76]) {
      for (const gy of [SHEET.houseY + 118, SHEET.houseY + 168]) {
        aimAt(gx, gy, drawPower(gy), gx < SHEET.centerX ? 1 : -1, 'GUARD', 'Guard out front');
      }
    }
  }
  const targets = stones
    .filter((s) => !s.dead && s.team !== team && distToButton(s) < SHEET.houseR + 70)
    .sort((a, b) => distToButton(a) - distToButton(b))
    .slice(0, maxTargets);
  for (const t of targets) {
    for (const power of [318, 345, 372]) {
      for (const spin of [-1, 1]) {
        aimAt(t.x - spin * 10, t.y, power, spin, 'TAKEOUT', 'Take-out');
      }
    }
    aimAt(t.x, t.y + SHEET.stoneR * 2 + 2, drawPower(t.y + 32) * 1.03,
      t.x < SHEET.centerX ? 1 : -1, 'FREEZE', 'Freeze');
    aimAt(t.x - 12, t.y, 300, 1, 'HIT_ROLL', 'Hit and roll');
    aimAt(t.x + 12, t.y, 300, -1, 'HIT_ROLL', 'Hit and roll');
  }
  // Tactics order the search: favoured families are simulated first, so
  // a tight time budget still covers the shots the intent calls for.
  return shots.sort((a, b) => b.weight - a.weight);
}

// Grade one simulated delivery. A simulation that hit its step cap with
// stones still moving is not a resting sheet and is discarded outright,
// never graded as if it had settled.
export function gradeSimulatedShot(stones, team, shot, context, options = {}) {
  const resting = simulateShot(stones, team, shot.angle, shot.power, shot.spin, options);
  if (!resting.finished) return { grade: -Infinity, finished: false };
  const grade = gradePosition(resting, team, context) + (shot.weight ? (shot.weight - 1) * 6 : 0);
  return { grade, finished: true };
}

// Choose the delivery: situation, tactics, two-stage search inside the
// difficulty's time budget, then execution error. The returned shot
// carries its decision record for the HUD, tests and the dossier outline.
export function chooseShot(stones, team, context, difficulty, rng = Math.random) {
  const started = performance.now();
  const search = difficulty.search ?? { targets: 3, refineTop: 8, budgetMs: 140 };
  const situation = assessSituation(stones, team, context);
  const tactics = chooseTactics(situation);
  const candidates = candidateShots(stones, team, context, tactics, search.targets);
  const record = {
    strategy: tactics.intent,
    phase: situation.phase,
    candidateCount: candidates.length,
    simulatedCount: 0,
    refinedCount: 0,
    timedOutSims: 0,
    tactic: 'DRAW',
    target: 'Draw to the house',
    predictedScore: -Infinity,
    searchMs: 0,
  };
  const overBudget = () => performance.now() - started > search.budgetMs;

  // Stage 1, the cheap screen: the called line only, one simulation
  // each, on half the budget so refinement always gets its share.
  const screenBudgetMs = search.budgetMs * 0.55;
  const screened = [];
  for (const shot of candidates) {
    if (screened.length && performance.now() - started > screenBudgetMs) break;
    const { grade, finished } = gradeSimulatedShot(stones, team, shot, context);
    record.simulatedCount++;
    if (!finished) { record.timedOutSims++; continue; }
    screened.push({ ...shot, grade });
  }
  screened.sort((a, b) => b.grade - a.grade);

  // Stage 2, refinement: a fan of lines and weights around the best few,
  // so the search finds the exact delivery the physics rewards.
  let best = screened[0] ?? null;
  for (const shot of screened.slice(0, search.refineTop)) {
    if (overBudget()) break;
    record.refinedCount++;
    for (const dAngle of [-0.006, 0.006]) {
      for (const dPower of [-7, 0, 7]) {
        if (overBudget()) break;
        const variant = { ...shot, angle: shot.angle + dAngle, power: shot.power + dPower };
        const { grade, finished } = gradeSimulatedShot(stones, team, variant, context);
        record.simulatedCount++;
        if (!finished) { record.timedOutSims++; continue; }
        if (!best || grade > best.grade) best = { ...variant, grade };
      }
    }
  }
  if (!best) {
    best = { angle: 0, power: 240, spin: 1, tactic: 'DRAW', label: 'Draw to the house', grade: gradePosition(stones, team, context) };
  }
  record.tactic = best.tactic;
  record.target = best.label;
  record.predictedScore = best.grade;
  record.searchMs = Math.round(performance.now() - started);

  // Execution error: a club skip misses the broom, a champion rarely does.
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  const shot = {
    angle: best.angle + gauss() * difficulty.aimError,
    power: Math.max(TUNING.powerMin, Math.min(TUNING.powerMax, best.power + gauss() * difficulty.weightError)),
    spin: best.spin,
    label: best.label,
    grade: best.grade,
    decision: record,
  };
  return shot;
}
