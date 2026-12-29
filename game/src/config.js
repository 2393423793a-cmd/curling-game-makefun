// Granite & Glide — sheet geometry, teams and shot tuning in one place.
// The sheet is seen from above: hack at the bottom, house at the top.
export const VIEW = { width: 1280, height: 800 };

export const SHEET = {
  centerX: 640,
  left: 432,
  right: 848,
  top: 34,
  bottom: 766,
  houseY: 208,          // tee / centre of the house
  houseR: 132,          // outer ring (12-foot)
  ring8: 88,
  ring4: 46,
  buttonR: 15,
  backLineY: 66,
  hogLineY: 472,
  hackY: 712,           // where a stone is delivered from
  stoneR: 15,
};

export const TEAMS = [
  { id: 0, name: 'Amber', short: 'AMB', handle: '#f59e0b', dark: '#b45309', light: '#fcd34d' },
  { id: 1, name: 'Azure', short: 'AZU', handle: '#2563eb', dark: '#1e40af', light: '#93c5fd' },
];

export const TUNING = {
  friction: 52,         // px/s^2 of ice drag on an unswept stone
  sweepFriction: 0.52,  // sweeping multiplies drag by this
  sweepCurl: 0.4,       // ... and straightens the curl by this
  restitution: 0.94,    // stone-on-stone bounce
  minSpeed: 4,          // below this a stone is at rest
  powerMin: 150,        // delivery speed range, px/s
  powerMax: 395,
  stonesPerEnd: 8,      // per team
  freeGuardStones: 4,   // opening stones protected by the free-guard rule
};

export const DIFFICULTIES = [
  { id: 'club', name: 'Club', aimError: 0.011, weightError: 9, blurb: 'A friendly club skip' },
  { id: 'pro', name: 'Pro', aimError: 0.005, weightError: 4.5, blurb: 'Reads the ice, punishes misses' },
  { id: 'champion', name: 'Champion', aimError: 0.0022, weightError: 2, blurb: 'Nearly flawless weight' },
];
