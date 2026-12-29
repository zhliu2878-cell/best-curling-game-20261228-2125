// Button & Broom — sheet geometry, teams and difficulty tables.
// The sheet is drawn horizontally: hack on the left, house on the right.
// All distances are canvas pixels; the physics module works in the same units.

export const VIEW = { w: 1280, h: 720 };

export const SHEET = {
  left: 56, right: 1016, top: 104, bottom: 644, // playing surface
  hackX: 128,            // delivery point
  nearHogX: 300,         // stone must be released before here (flavour line)
  farHogX: 596,          // delivered stone must fully cross this line
  teeX: 836, teeY: 374,  // centre of the house (the button)
  backX: 992,            // stones crossing this line are out
  centreY: 374,
};

export const HOUSE = { outer: 148, middle: 99, inner: 52, button: 19 };
export const STONE_R = 17;

// Ice: how fast a sliding stone bleeds speed, and how hard rotation bends it.
export const ICE = {
  friction: 62,          // px/s^2 of deceleration on unswept ice
  sweptFriction: 0.58,   // multiplier while the brooms are working
  curl: 26,              // peak sideways acceleration at full turn, slow stone
  sweptCurl: 0.34,       // sweeping straightens the line this much
  restitution: 0.93,     // stone-on-stone bounciness
  stopSpeed: 4,          // below this a stone is called at rest
};

// Delivery weight: power 0..1 maps onto launch speed. A draw to the button
// sits near 0.52, a firm take-out near 0.78, a peel above 0.9.
export const WEIGHT = { minSpeed: 150, maxSpeed: 520 };
export function speedForPower(power) {
  return WEIGHT.minSpeed + (WEIGHT.maxSpeed - WEIGHT.minSpeed) * power;
}
export function powerForSpeed(speed) {
  return (speed - WEIGHT.minSpeed) / (WEIGHT.maxSpeed - WEIGHT.minSpeed);
}
// Rough stopping distance on clean ice, for the weight readout.
export function carryForPower(power) {
  const v = speedForPower(power);
  return (v * v) / (2 * ICE.friction);
}
export function weightName(power) {
  if (power < 0.34) return 'Guard weight';
  if (power < 0.46) return 'Draw weight';
  if (power < 0.58) return 'Tee weight';
  if (power < 0.68) return 'Hack weight';
  if (power < 0.8) return 'Take-out weight';
  if (power < 0.9) return 'Firm take-out';
  return 'Peel weight';
}

export const TEAMS = [
  { id: 0, name: 'YOU', short: 'YOU', colour: '#e33f4e', dark: '#8f1d2a', light: '#ff8a94', handle: '#c62839' },
  { id: 1, name: 'RIVALS', short: 'RIV', colour: '#f2b705', dark: '#9a7203', light: '#ffd94d', handle: '#d99a06' },
];

// AI difficulty: aim/power error (1 sigma), how many candidate shots it
// simulates, and how eagerly it sweeps its own stones.
export const DIFFICULTY = [
  { id: 'rookie', label: 'Rookie', aimErr: 0.030, powerErr: 0.045, spinErr: 0.35, candidates: 14, sweepSkill: 0.25 },
  { id: 'club', label: 'Club', aimErr: 0.016, powerErr: 0.026, spinErr: 0.22, candidates: 26, sweepSkill: 0.5 },
  { id: 'pro', label: 'Pro', aimErr: 0.008, powerErr: 0.014, spinErr: 0.12, candidates: 44, sweepSkill: 0.75 },
  { id: 'world', label: 'World class', aimErr: 0.0035, powerErr: 0.007, spinErr: 0.06, candidates: 72, sweepSkill: 0.95 },
];

// Tournament ladder: three matches, each a step up.
export const LADDER = [
  { round: 'Quarter-final', opponent: 'Harbour Town', difficulty: 1, ends: 4 },
  { round: 'Semi-final', opponent: 'Northgate', difficulty: 2, ends: 6 },
  { round: 'Final', opponent: 'The Icemen', difficulty: 3, ends: 8 },
];

export const END_CHOICES = [2, 4, 6, 10];
export const STONES_PER_END = 8;
// Modern free-guard-zone rule: for the first five stones of an end, guards
// between the hog line and the tee may not be removed by the opposition.
export const FREE_GUARD_STONES = 5;
