// The rival skip. It builds a menu of sensible shots — draws to the button,
// guards, take-outs, freezes, come-arounds — simulates each one on a cloned
// sheet, and plays the shot whose resulting position it likes best. Skill
// changes how many shots it considers and how much execution error it adds.

import { SHEET, HOUSE, STONE_R, speedForPower, powerForSpeed, ICE } from './config.js';
import { makeStone, simulate, evaluate, scorePosition, distToButton, inHouse, inFreeGuardZone } from './physics.js';

function gauss(rng) {
  let u = 0, v = 0;
  while (!u) u = rng();
  while (!v) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Power whose clean-ice carry ends `extra` px past the aim point.
function powerToReach(x, extra) {
  const carry = Math.max(60, x - SHEET.hackX + extra);
  return powerForSpeed(Math.sqrt(2 * ICE.friction * carry));
}

// Aim angle that lets curl bring the stone onto (tx, ty): aim wide of the
// target on the side the stone will bend away from.
function aimAt(tx, ty, spin) {
  const bend = spin * 46; // px of late hook at draw weight
  return Math.atan2(ty - bend - SHEET.centreY, tx - SHEET.hackX);
}

export function candidateShots(stones, team, ctx) {
  const shots = [];
  const foe = 1 - team;
  const lying = scorePosition(stones);
  const foeStones = stones.filter((s) => s.live && s.team === foe).sort((a, b) => distToButton(a) - distToButton(b));
  const myStones = stones.filter((s) => s.live && s.team === team);
  const lastStone = ctx.stonesLeft[team] === 1;
  const hammer = ctx.hammer === team;

  const draw = (tx, ty, spin, label) => shots.push({ label, angle: aimAt(tx, ty, spin), power: powerToReach(tx, 6), spin });
  const guard = (ty, spin) => shots.push({ label: 'Guard', angle: aimAt(SHEET.teeX - 210, ty, spin), power: powerToReach(SHEET.teeX - 210, 0), spin });
  const hit = (target, firm, label) => {
    const spin = target.y >= SHEET.centreY ? -0.55 : 0.55;
    shots.push({ label, angle: aimAt(target.x, target.y, spin * 0.4), power: Math.min(0.97, powerToReach(target.x, firm)), spin });
  };

  // Draws: button, either side of it, back of the house.
  for (const spin of [-0.8, 0.8]) {
    draw(SHEET.teeX, SHEET.centreY, spin, 'Draw to the button');
    draw(SHEET.teeX - 34, SHEET.centreY + spin * 52, spin, 'Draw, top four-foot');
    draw(SHEET.teeX + 58, SHEET.centreY - spin * 40, spin, 'Draw to the back');
    guard(SHEET.centreY + spin * 26, spin);
    guard(SHEET.centreY + spin * 84, spin);
  }
  // Come-around behind a centre guard.
  const centreGuard = stones.find((s) => inFreeGuardZone(s) && Math.abs(s.y - SHEET.centreY) < 70);
  if (centreGuard) {
    for (const spin of [-0.9, 0.9]) draw(SHEET.teeX - 10, SHEET.centreY + spin * 30, spin, 'Come around');
  }
  // Take-outs on the stones that matter, plus a freeze onto shot stone.
  for (const t of foeStones.slice(0, 4)) {
    if (inHouse(t) || inFreeGuardZone(t)) {
      hit(t, 260, 'Take-out');
      hit(t, 430, 'Peel');
      hit(t, 90, 'Hit and roll');
    }
  }
  if (foeStones.length && inHouse(foeStones[0])) {
    const t = foeStones[0];
    draw(t.x - STONE_R * 2.1, t.y, t.y >= SHEET.centreY ? 0.7 : -0.7, 'Freeze');
  }
  // When lying shot with hammer late, protect it; when chasing, be brave.
  if (lying.team === team && myStones.some(inHouse)) guard(SHEET.centreY, 0.7);
  if (lastStone && !hammer && lying.team === foe) {
    draw(SHEET.teeX, SHEET.centreY, 0.85, 'Last-stone draw');
    draw(SHEET.teeX, SHEET.centreY, -0.85, 'Last-stone draw');
  }
  return shots;
}

export function chooseShot(stones, team, ctx, difficulty, rng) {
  const menu = candidateShots(stones, team, ctx);
  // Weaker skips only look at part of the menu, in a shuffled order.
  const shuffled = menu.map((s) => [rng(), s]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  const considered = shuffled.slice(0, Math.max(6, difficulty.candidates));
  let best = null, bestValue = -Infinity;
  for (const shot of considered) {
    const trial = stones.map((s) => ({ ...s }));
    const delivered = makeStone(team, SHEET.hackX, SHEET.centreY);
    const v = speedForPower(Math.max(0.05, Math.min(1, shot.power)));
    delivered.vx = Math.cos(shot.angle) * v;
    delivered.vy = Math.sin(shot.angle) * v;
    delivered.spin = shot.spin;
    delivered.delivered = true;
    trial.push(delivered);
    const end = simulate(trial, null);
    let value = evaluate(end, team);
    // Prefer keeping the shooter in play on hits, and blanking over giving
    // up a steal when holding hammer in a late end.
    if (!delivered.live) value -= 0.4;
    if (ctx.hammer === team && ctx.end >= ctx.ends - 1) {
      const sc = scorePosition(end);
      if (sc.team === 1 - team) value -= 6;
    }
    value += rng() * 0.35; // a skip is not a spreadsheet
    if (value > bestValue) { bestValue = value; best = shot; }
  }
  // Execution error, scaled by difficulty.
  return {
    label: best.label,
    angle: best.angle + gauss(rng) * difficulty.aimErr,
    power: Math.max(0.05, Math.min(1, best.power + gauss(rng) * difficulty.powerErr)),
    spin: Math.max(-1, Math.min(1, best.spin + gauss(rng) * difficulty.spinErr)),
  };
}

// Should the AI sweep its stone right now? Sweep a draw that is dying short
// or curling off line; never sweep a firm take-out.
export function aiWantsSweep(stone, shot, difficulty, rng) {
  if (!stone || !stone.live) return false;
  const sp = Math.hypot(stone.vx, stone.vy);
  if (shot.power > 0.72 || sp < 30) return false;
  const short = stone.x < SHEET.teeX - 130 && sp < 150;
  const offLine = Math.abs(stone.y - SHEET.centreY) > 120 && sp < 170;
  return (short || offLine) && rng() < difficulty.sweepSkill + 0.25;
}
