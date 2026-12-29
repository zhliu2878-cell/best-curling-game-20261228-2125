// Stone physics: sliding friction, rotational curl, elastic collisions,
// sweeping, out-of-play removal and end scoring. Pure functions over plain
// stone objects so the AI and the trajectory preview can simulate clones.

import { SHEET, HOUSE, STONE_R, ICE } from './config.js';

let nextId = 1;
export function makeStone(team, x, y) {
  return { id: nextId++, team, x, y, vx: 0, vy: 0, spin: 0, angle: 0, live: true, delivered: false, touched: false };
}
export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}
export function speedOf(s) { return Math.hypot(s.vx, s.vy); }
export function distToButton(s) { return Math.hypot(s.x - SHEET.teeX, s.y - SHEET.centreY); }
export function inHouse(s) { return s.live && distToButton(s) <= HOUSE.outer + STONE_R * 0.4; }
export function inFreeGuardZone(s) {
  return s.live && s.x > SHEET.farHogX && s.x < SHEET.teeX && !inHouse(s)
    && s.y > SHEET.top && s.y < SHEET.bottom;
}

// Advance every live stone by dt seconds. `sweep` is 0..1 sweeping effort
// applied to the delivered stone; `events` collects collision reports.
export function stepStones(stones, dt, sweep, events) {
  const moving = stones.filter((s) => s.live && speedOf(s) > 0);
  for (const s of moving) {
    const sp = speedOf(s);
    const swept = s.delivered && sweep > 0;
    const fric = ICE.friction * (swept ? 1 - (1 - ICE.sweptFriction) * sweep : 1);
    // Curl: sideways acceleration grows as the stone slows, the way a real
    // stone hooks late. Positive spin bends toward +y for a stone travelling
    // +x (an in-turn for a right-handed delivery, shown as clockwise).
    const curlScale = Math.max(0, 1 - sp / 460);
    const curlAcc = s.spin * ICE.curl * curlScale * (swept ? 1 - (1 - ICE.sweptCurl) * sweep : 1);
    const ux = s.vx / sp, uy = s.vy / sp;
    s.vx += (-uy * curlAcc) * dt;
    s.vy += (ux * curlAcc) * dt;
    const sp2 = speedOf(s);
    const slowed = Math.max(0, sp2 - fric * dt);
    if (slowed <= ICE.stopSpeed && sp2 < 26) { s.vx = 0; s.vy = 0; }
    else { s.vx *= slowed / sp2; s.vy *= slowed / sp2; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * (0.4 + sp / 160);
    s.spin *= Math.pow(0.86, dt); // rotation decays slowly
  }
  collide(stones, events);
  removeOut(stones);
}

function collide(stones, events) {
  const live = stones.filter((s) => s.live);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = STONE_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const closing = rvx * nx + rvy * ny;
      if (closing >= 0) continue;
      const impulse = -(1 + ICE.restitution) * closing / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // A glancing hit picks up a whisper of the shooter's rotation.
      b.spin += a.spin * 0.18; a.spin *= 0.82;
      a.touched = true; b.touched = true;
      if (events) events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, force: Math.abs(closing) });
    }
  }
}

function removeOut(stones) {
  for (const s of stones) {
    if (!s.live) continue;
    if (s.y < SHEET.top - STONE_R * 0.4 || s.y > SHEET.bottom + STONE_R * 0.4 || s.x > SHEET.backX + STONE_R) {
      s.live = false; s.vx = 0; s.vy = 0;
    }
  }
}

export function allStopped(stones) {
  return stones.every((s) => !s.live || speedOf(s) === 0);
}

// Run a cloned position to rest. Returns the stones; used by AI + preview.
export function simulate(stones, sweepFn) {
  const sim = cloneStones(stones);
  const dt = 1 / 60;
  for (let t = 0; t < 60 * 16 && !allStopped(sim); t++) {
    stepStones(sim, dt, sweepFn ? sweepFn(sim, t * dt) : 0, null);
  }
  for (const s of sim) { s.vx = 0; s.vy = 0; }
  return sim;
}

// Who is lying shot, and for how many? Standard curling count: only the
// team with the closest stone scores, one per stone nearer than the
// opposition's best.
export function scorePosition(stones) {
  const inPlay = stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (!inPlay.length) return { team: -1, points: 0, shotStone: null, counting: [] };
  const team = inPlay[0].team;
  const counting = [];
  for (const s of inPlay) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, points: counting.length, shotStone: inPlay[0], counting };
}

// A soft evaluation of a position for `team`, for AI shot choice: points
// lying, plus credit for guards and buried stones, minus danger.
export function evaluate(stones, team) {
  const score = scorePosition(stones);
  let value = 0;
  if (score.team === team) value += score.points * 10;
  else if (score.team !== -1) value -= score.points * 10;
  for (const s of stones) {
    if (!s.live) continue;
    const d = distToButton(s);
    const sign = s.team === team ? 1 : -1;
    if (d <= HOUSE.outer) value += sign * (4.5 - d / HOUSE.outer * 3.5);
    else if (inFreeGuardZone(s) && Math.abs(s.y - SHEET.centreY) < 90) value += sign * 1.6; // centre guard
    else if (s.x > SHEET.farHogX && s.x < SHEET.teeX) value += sign * 0.5;
    // A stone sitting open in front of the house is a take-out target.
    if (s.team !== team && d <= HOUSE.outer && !guarded(stones, s)) value += 1.2;
    if (s.team === team && d <= HOUSE.outer && guarded(stones, s)) value += 1.4;
  }
  return value;
}

export function guarded(stones, target) {
  return stones.some((s) => s.live && s !== target && s.team === target.team
    && s.x < target.x - STONE_R && Math.abs(s.y - target.y) < STONE_R * 1.7
    && s.x > SHEET.farHogX);
}
