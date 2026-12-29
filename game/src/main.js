// Button & Broom — match flow and input. Owns the state the renderer draws:
// title menu, aiming and weight charge, delivery, sweeping, AI turns,
// end scoring with hammer passing, tournament ladder and replays.

import { VIEW, SHEET, STONE_R, TEAMS, DIFFICULTY, LADDER, END_CHOICES, STONES_PER_END, FREE_GUARD_STONES, speedForPower } from './config.js';
import { makeStone, cloneStones, stepStones, allStopped, scorePosition, inFreeGuardZone, speedOf } from './physics.js';
import { chooseShot, aiWantsSweep } from './ai.js';
import { drawScene } from './render.js';
import { ensureAudio, setMuted, isMuted, sfx, slideSound, stopSlide } from './audio.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = VIEW.w; canvas.height = VIEW.h;

const params = new URLSearchParams(location.search);
let rngState = (Number(params.get('seed')) || 987654321) >>> 0;
function rng() { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; }

const state = {
  screen: 'title', phase: 'aim', time: 0, paused: false, helpOpen: false, muted: false,
  mode: 'quick', difficulty: 1, endsTotal: 4, end: 1, stage: 0,
  scores: [0, 0], endScores: [], hammer: 0, turnTeam: 1,
  stones: [], stonesLeft: [8, 8], lying: null,
  aim: { angle: 0, power: 0.45, spin: 0.8 }, chargeDir: 1,
  previewPath: [], previewOn: true, replayPath: null, replayTimer: 0,
  deliveredStone: null, sweeping: false, sweepHeat: 0, brushTrail: [], particles: [],
  banner: null, shotLabel: '', helpLines: [], menuRow: 3, crowdExcited: 0,
  aiTimer: 0, aiShot: null, preShot: null, thrownBefore: 0, stealNote: '',
  tournamentWon: false, demo: false, lastShotPath: [], mouse: { x: 700, y: 374, down: false },
};
const keys = new Set();
let sweepTickTimer = 0;

function announce(msg) { if (statusEl) statusEl.textContent = msg; }
function banner(title, sub, seconds = 2.4) { state.banner = { title, sub, life: seconds }; announce(title + (sub ? '. ' + sub : '')); }
function isHumanTurn() { return state.mode === 'versus' || state.turnTeam === 0; }
function effectiveDifficulty() {
  return DIFFICULTY[state.mode === 'tournament' ? LADDER[state.stage].difficulty : state.difficulty];
}

function startMatch() {
  state.scores = [0, 0]; state.endScores = []; state.end = 1;
  state.endsTotal = state.mode === 'tournament' ? LADDER[state.stage].ends : state.endsTotal;
  state.hammer = rng() > 0.5 ? 0 : 1;
  state.tournamentWon = false;
  state.screen = 'play';
  banner(state.mode === 'tournament' ? LADDER[state.stage].round.toUpperCase() : 'MATCH START',
    `${state.endsTotal} ends · ${state.hammer === 0 ? 'You hold' : 'Rivals hold'} the hammer first`);
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.stonesLeft = [STONES_PER_END, STONES_PER_END];
  state.turnTeam = 1 - state.hammer; // hammer throws last, so the other side leads off
  state.lying = scorePosition(state.stones);
  state.deliveredStone = null; state.brushTrail = []; state.replayPath = null;
  beginTurn();
}

function beginTurn() {
  state.phase = 'aim';
  state.aim = { angle: 0, power: 0.45, spin: state.turnTeam === 0 ? 0.8 : -0.8 };
  state.sweepHeat = 0; state.sweeping = false;
  const who = state.mode === 'versus' ? `Player ${state.turnTeam + 1}` : state.turnTeam === 0 ? 'Your stone' : 'Rivals to throw';
  const left = state.stonesLeft[state.turnTeam];
  state.shotLabel = `${who} · stone ${STONES_PER_END - left + 1} of ${STONES_PER_END}${left === 1 ? (state.hammer === state.turnTeam ? ' · HAMMER' : ' · last stone') : ''}`;
  if (!isHumanTurn()) {
    state.phase = 'aiThink';
    state.aiTimer = 0.85;
    state.aiShot = chooseShot(state.stones, state.turnTeam,
      { stonesLeft: state.stonesLeft, hammer: state.hammer, end: state.end, ends: state.endsTotal },
      effectiveDifficulty(), rng);
  }
  updateHelp();
  refreshPreview();
}

function updateHelp() {
  if (state.phase === 'aim' || state.phase === 'charge') {
    state.helpLines = ['YOUR SHOT', 'Mouse aims the line', 'A / D set the turn (curl)', 'Hold SPACE / mouse: weight', 'Release to deliver', 'T preview · H rules'];
  } else if (state.phase === 'slide') {
    state.helpLines = ['SWEEP!', 'Hold S or mouse to sweep:', 'farther + straighter', 'Ease off before heat maxes'];
  } else if (state.phase === 'aiThink' || state.phase === 'aiSlide') {
    state.helpLines = ['RIVAL SKIP', state.aiShot ? `Calling: ${state.aiShot.label}` : 'Reading the ice…', 'Watch where it finishes'];
  } else {
    state.helpLines = ['BUTTON & BROOM', 'Closest stone scores', 'Hammer throws last'];
  }
}

function refreshPreview() {
  if (!state.previewOn || (state.phase !== 'aim' && state.phase !== 'charge')) { state.previewPath = []; return; }
  const sim = cloneStones(state.stones);
  const stone = makeStone(state.turnTeam, SHEET.hackX, SHEET.centreY);
  const v = speedForPower(state.aim.power);
  stone.vx = Math.cos(state.aim.angle) * v; stone.vy = Math.sin(state.aim.angle) * v;
  stone.spin = state.aim.spin; stone.delivered = true;
  sim.push(stone);
  const path = [{ x: stone.x, y: stone.y }];
  for (let t = 0; t < 60 * 14 && !allStopped(sim); t++) {
    stepStones(sim, 1 / 60, 0, null);
    if (t % 5 === 0 && stone.live) path.push({ x: stone.x, y: stone.y });
    if (!stone.live) break;
  }
  if (stone.live) path.push({ x: stone.x, y: stone.y });
  state.previewPath = path;
}

function deliver(team, angle, power, spin, label) {
  state.preShot = cloneStones(state.stones);
  state.thrownBefore = STONES_PER_END * 2 - state.stonesLeft[0] - state.stonesLeft[1];
  const stone = makeStone(team, SHEET.hackX, SHEET.centreY);
  const v = speedForPower(Math.max(0.05, Math.min(1, power)));
  stone.vx = Math.cos(angle) * v; stone.vy = Math.sin(angle) * v;
  stone.spin = spin; stone.delivered = true;
  state.stones.push(stone);
  state.deliveredStone = stone;
  state.stonesLeft[team]--;
  state.lastShotPath = [{ x: stone.x, y: stone.y }];
  state.replayPath = null;
  state.phase = isHumanTurn() ? 'slide' : 'aiSlide';
  state.shotLabel = label || state.shotLabel;
  sfx.release();
  updateHelp();
}

function resolveShot() {
  stopSlide();
  state.sweeping = false;
  const stone = state.deliveredStone;
  // Hog-line violation: never crossed, never touched anything.
  if (stone && stone.live && !stone.touched && stone.x - STONE_R < SHEET.farHogX && stone.x > SHEET.hackX + 40) {
    stone.live = false;
    banner('HOG LINE!', 'The stone never crossed — taken out of play.', 2);
    sfx.hog();
  }
  // Free guard zone: in the first five stones, an opposition guard between
  // hog line and tee may not be removed. Restore the sheet, remove shooter.
  if (state.thrownBefore < FREE_GUARD_STONES && state.preShot) {
    const removedGuard = state.preShot.some((before) => {
      if (before.team === state.turnTeam || !inFreeGuardZone(before)) return false;
      const now = state.stones.find((s) => s.id === before.id);
      return now && !now.live;
    });
    if (removedGuard) {
      const shooterId = stone ? stone.id : -1;
      state.stones = state.preShot.map((s) => ({ ...s, vx: 0, vy: 0 }));
      if (stone) { const off = { ...stone, live: false, vx: 0, vy: 0 }; state.stones.push(off); }
      banner('FREE GUARD ZONE', 'That guard was protected — replaced, shooter removed.', 2.6);
      sfx.hog();
      void shooterId;
    }
  }
  for (const s of state.stones) { s.delivered = false; s.touched = false; }
  state.deliveredStone = null;
  state.lying = scorePosition(state.stones);
  if (state.stonesLeft[0] === 0 && state.stonesLeft[1] === 0) { finishEnd(); return; }
  state.turnTeam = 1 - state.turnTeam;
  beginTurn();
}

function finishEnd() {
  const result = scorePosition(state.stones);
  const pair = [0, 0];
  if (result.team >= 0) pair[result.team] = result.points;
  state.endScores.push(pair);
  state.scores[0] += pair[0]; state.scores[1] += pair[1];
  state.stealNote = result.team >= 0 && result.team !== state.hammer
    ? `A steal — scored without the hammer!` : result.team === state.hammer ? 'Hammer converted.' : '';
  if (result.team >= 0) state.hammer = 1 - result.team; // blank end: hammer stays
  state.crowdExcited = 2.5;
  sfx.score(pair[0] > 0);
  const lastEnd = state.end >= state.endsTotal;
  if (lastEnd && state.scores[0] === state.scores[1]) {
    state.endsTotal++; // extra end to settle it
    banner('TIED — EXTRA END', 'One more end decides the match.', 2.6);
  }
  state.end++;
  if (state.end > state.endsTotal) {
    state.screen = 'matchEnd'; state.phase = 'done';
    if (state.mode === 'tournament' && state.scores[0] > state.scores[1] && state.stage === LADDER.length - 1) {
      state.tournamentWon = true; sfx.fanfare();
    }
    saveProgress();
  } else {
    state.screen = 'endSummary'; state.phase = 'done';
  }
  announce(`End complete. Score ${state.scores[0]} to ${state.scores[1]}.`);
}

function saveProgress() {
  try {
    localStorage.setItem('button-broom', JSON.stringify({
      stage: state.stage, scores: state.scores, tournamentWon: state.tournamentWon,
    }));
  } catch (e) { /* storage unavailable: progress simply is not kept */ }
}

function update(dt) {
  state.time += dt;
  if (state.banner) { state.banner.life -= dt; if (state.banner.life <= 0) state.banner = null; }
  if (state.crowdExcited > 0) state.crowdExcited -= dt;
  for (const p of state.brushTrail) p.life -= dt * 0.55;
  state.brushTrail = state.brushTrail.filter((p) => p.life > 0);
  for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt * 1.6; }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.replayTimer > 0) { state.replayTimer -= dt; if (state.replayTimer <= 0) state.replayPath = null; }
  if (state.paused || state.helpOpen || state.demo) return;
  if (state.screen !== 'play') return;

  if (state.phase === 'charge') {
    state.aim.power += state.chargeDir * dt * 0.62;
    if (state.aim.power >= 1) { state.aim.power = 1; state.chargeDir = -1; }
    if (state.aim.power <= 0.14) { state.aim.power = 0.14; state.chargeDir = 1; }
    refreshPreview();
  }
  if (state.phase === 'aim') {
    if (keys.has('arrowleft')) state.aim.angle -= dt * 0.09;
    if (keys.has('arrowright')) state.aim.angle += dt * 0.09;
    state.aim.angle = Math.max(-0.17, Math.min(0.17, state.aim.angle));
  }
  if (state.phase === 'aiThink') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0 && state.aiShot) {
      state.aim = { angle: state.aiShot.angle, power: state.aiShot.power, spin: state.aiShot.spin };
      deliver(state.turnTeam, state.aiShot.angle, state.aiShot.power, state.aiShot.spin,
        `Rivals call: ${state.aiShot.label}`);
    }
    return;
  }
  if (state.phase === 'slide' || state.phase === 'aiSlide') {
    const stone = state.deliveredStone;
    let sweep = 0;
    if (state.phase === 'slide') {
      const want = keys.has('s') || state.mouse.down;
      if (want && stone && stone.live && speedOf(stone) > 20) {
        state.sweepHeat = Math.min(1, state.sweepHeat + dt * 0.42);
        sweep = state.sweepHeat >= 1 ? 0.35 : 1;
      } else state.sweepHeat = Math.max(0, state.sweepHeat - dt * 0.3);
    } else if (stone && aiWantsSweep(stone, state.aiShot, effectiveDifficulty(), rng)) {
      sweep = 0.9; state.sweepHeat = Math.min(1, state.sweepHeat + dt * 0.4);
    } else state.sweepHeat = Math.max(0, state.sweepHeat - dt * 0.3);
    state.sweeping = sweep > 0;
    if (state.sweeping && stone && stone.live) {
      sweepTickTimer -= dt;
      if (sweepTickTimer <= 0) { sfx.sweepTick(); sweepTickTimer = 0.16; }
      const sp = speedOf(stone) || 1;
      state.brushTrail.push({
        x: stone.x + (stone.vx / sp) * 46, y: stone.y + (stone.vy / sp) * 46,
        life: 1, rot: Math.atan2(stone.vy, stone.vx),
      });
      if (state.brushTrail.length > 90) state.brushTrail.shift();
    }
    const events = [];
    const steps = 3;
    for (let i = 0; i < steps; i++) stepStones(state.stones, dt / steps, sweep, events);
    for (const ev of events) {
      if (ev.force > 26) {
        sfx.clack(ev.force);
        for (let i = 0; i < 10; i++) {
          state.particles.push({
            x: ev.x, y: ev.y, vx: (rng() - 0.5) * 190, vy: -rng() * 130,
            r: 1.4 + rng() * 2.2, life: 0.55,
          });
        }
      }
    }
    if (stone && stone.live) {
      state.lastShotPath.push({ x: stone.x, y: stone.y });
      slideSound(speedOf(stone), state.sweeping);
    }
    state.lying = scorePosition(state.stones);
    if (allStopped(state.stones)) resolveShot();
  }
}

// ---------- input ----------
function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return { x: (ev.clientX - rect.left) * VIEW.w / rect.width, y: (ev.clientY - rect.top) * VIEW.h / rect.height };
}
canvas.addEventListener('mousemove', (ev) => {
  state.mouse = { ...state.mouse, ...canvasPos(ev) };
  if (state.screen === 'play' && state.phase === 'aim' && isHumanTurn()) {
    const angle = Math.atan2(state.mouse.y - SHEET.centreY, Math.max(60, state.mouse.x - SHEET.hackX));
    state.aim.angle = Math.max(-0.17, Math.min(0.17, angle));
    refreshPreview();
  }
});
canvas.addEventListener('mousedown', (ev) => {
  ensureAudio();
  state.mouse.down = true;
  const pos = canvasPos(ev);
  if (state.screen === 'title') {
    for (let i = 0; i < 4; i++) {
      const y = 268 + i * 62;
      if (pos.x > 286 && pos.x < 786 && Math.abs(pos.y - y) < 26) {
        state.menuRow = i;
        if (i === 3) startMatch(); else cycleMenu(i, pos.x > 536 ? 1 : -1);
      }
    }
    return;
  }
  if (state.screen === 'play' && state.phase === 'aim' && isHumanTurn()) startCharge();
});
window.addEventListener('mouseup', () => {
  const wasDown = state.mouse.down;
  state.mouse.down = false;
  if (wasDown && state.phase === 'charge') releaseShot();
});
function startCharge() {
  if (state.phase !== 'aim') return;
  state.phase = 'charge'; state.aim.power = 0.14; state.chargeDir = 1;
  updateHelp();
}
function releaseShot() {
  if (state.phase !== 'charge') return;
  deliver(state.turnTeam, state.aim.angle, state.aim.power, state.aim.spin);
}
function cycleMenu(row, dir) {
  sfx.click();
  if (row === 0) {
    const modes = ['quick', 'tournament', 'versus'];
    state.mode = modes[(modes.indexOf(state.mode) + dir + 3) % 3];
    if (state.mode === 'tournament') state.stage = 0;
  } else if (row === 1) {
    state.difficulty = (state.difficulty + dir + DIFFICULTY.length) % DIFFICULTY.length;
  } else if (row === 2) {
    const i = END_CHOICES.indexOf(state.endsTotal);
    state.endsTotal = END_CHOICES[(i + dir + END_CHOICES.length) % END_CHOICES.length];
  }
}

window.addEventListener('keydown', (ev) => {
  const key = ev.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) ev.preventDefault();
  ensureAudio();
  if (key === 'm') { state.muted = !state.muted; setMuted(state.muted); return; }
  if (key === 'h') { state.helpOpen = !state.helpOpen; return; }
  if (state.helpOpen && key === 'escape') { state.helpOpen = false; return; }
  keys.add(key);
  if (state.screen === 'title') {
    if (key === 'arrowup' || key === 'w') state.menuRow = (state.menuRow + 3) % 4;
    if (key === 'arrowdown' || key === 's') state.menuRow = (state.menuRow + 1) % 4;
    if (key === 'arrowleft') cycleMenu(state.menuRow, -1);
    if (key === 'arrowright') cycleMenu(state.menuRow, 1);
    if (key === 'enter' || key === ' ') { if (state.menuRow === 3) startMatch(); else cycleMenu(state.menuRow, 1); }
    return;
  }
  if (key === 'escape') { state.screen = 'title'; state.phase = 'aim'; stopSlide(); return; }
  if (key === 'p' && state.screen === 'play') { state.paused = !state.paused; return; }
  if (state.screen === 'endSummary' && key === 'enter') {
    state.screen = 'play'; banner(`END ${state.end}`, `${state.hammer === 0 ? 'You hold' : 'Rivals hold'} the hammer`);
    startEnd(); return;
  }
  if (state.screen === 'matchEnd' && key === 'enter') {
    if (state.mode === 'tournament' && state.scores[0] > state.scores[1] && !state.tournamentWon) state.stage++;
    else if (state.mode === 'tournament') state.stage = 0;
    startMatch(); return;
  }
  if (state.screen !== 'play' || state.paused) return;
  if (key === 't') { state.previewOn = !state.previewOn; refreshPreview(); }
  if (key === 'r' && state.lastShotPath.length > 2) { state.replayPath = state.lastShotPath; state.replayTimer = 2.6; }
  if ((state.phase === 'aim') && isHumanTurn()) {
    if (key === 'a' || key === 'q') { state.aim.spin = Math.max(-1, state.aim.spin - 0.4); refreshPreview(); }
    if (key === 'd' || key === 'e') { state.aim.spin = Math.min(1, state.aim.spin + 0.4); refreshPreview(); }
    if (key === ' ' && !ev.repeat) startCharge();
  }
});
window.addEventListener('keyup', (ev) => {
  const key = ev.key.toLowerCase();
  keys.delete(key);
  if (key === ' ' && state.phase === 'charge') releaseShot();
});

// ---------- screenshot scenes (?shot=…) ----------
function placeStone(team, x, y, angle) {
  const s = makeStone(team, x, y); s.angle = angle || 0; state.stones.push(s); return s;
}
function setupShot(name) {
  state.demo = true;
  state.mode = 'quick'; state.difficulty = 2; state.endsTotal = 8; state.end = 7;
  state.scores = [5, 4]; state.endScores = [[2, 0], [0, 1], [1, 0], [0, 2], [2, 0], [0, 1]];
  state.hammer = 0; state.turnTeam = 0;
  if (name === 'title') {
    state.screen = 'title'; state.menuRow = 3;
    placeStone(0, 820, 350, 0.6); placeStone(1, 866, 402, 2.1); placeStone(0, 760, 430, 1.2);
    placeStone(1, 700, 330, 0.2); placeStone(0, 640, 388, 2.8); placeStone(1, 896, 330, 1.7);
    state.stonesLeft = [5, 5]; state.lying = scorePosition(state.stones);
    state.shotLabel = '';
    return;
  }
  state.screen = 'play';
  // A busy house: both colours counting, guards up, hammer still to come.
  placeStone(1, 846, 362, 0.4);            // rivals lying shot
  placeStone(0, 812, 398, 1.9);
  placeStone(0, 884, 420, 2.6);
  placeStone(1, 788, 322, 1.1);
  placeStone(0, 742, 356, 0.8);            // centre guard
  placeStone(1, 706, 438, 2.2);
  placeStone(0, 918, 318, 1.4);
  placeStone(1, 664, 300, 0.1);
  if (name === 'aim') {
    state.phase = 'charge'; state.aim = { angle: -0.045, power: 0.74, spin: 0.8 };
    state.stonesLeft = [2, 1];
    state.shotLabel = 'Your stone · stone 7 of 8 · take-out called';
    refreshPreview();
  } else if (name === 'score') {
    state.screen = 'endSummary'; state.phase = 'done';
    state.endScores.push([2, 0]); state.scores = [7, 4]; state.end = 8; state.hammer = 1;
    state.stealNote = 'A steal — scored without the hammer!';
    state.stonesLeft = [0, 0];
    state.shotLabel = '';
  } else { // cover / sweep: your draw is sliding in, brooms down, trail behind
    state.phase = 'slide';
    state.stonesLeft = [1, 0];
    const sliding = placeStone(0, 612, 408, 2.4);
    sliding.vx = 150; sliding.vy = -26; sliding.delivered = true;
    state.deliveredStone = sliding;
    state.sweeping = true; state.sweepHeat = 0.55;
    for (let i = 0; i < 26; i++) {
      state.brushTrail.push({ x: 612 + 46 - i * 13, y: 408 - 8 + i * 2.4 + Math.sin(i) * 5, life: 1 - i / 30, rot: -0.17 });
    }
    state.shotLabel = 'Your stone · HAMMER — draw for two!';
    banner('HAMMER STONE', 'Sweep it home — lying two if it stops in the four-foot', 99);
  }
  state.lying = scorePosition(state.stones);
  updateHelp();
  if (name === 'cover' || name === 'sweep') {
    state.helpLines = ['SWEEP!', 'Hold S or mouse to sweep:', 'farther + straighter', 'Ease off before heat maxes'];
  }
}
const shotName = params.get('shot');
if (shotName) setupShot(shotName);
else { state.lying = scorePosition(state.stones); updateHelp(); }

// Hooks for automated play-testing in a headless browser.
window.__curling = {
  state,
  startMatch,
  deliverNow(power = 0.52, angle = 0, spin = 0.8) {
    if (state.screen !== 'play') startMatch();
    state.phase = 'aim';
    deliver(state.turnTeam, angle, power, spin);
  },
  fastForward(seconds = 20) {
    for (let t = 0; t < seconds * 60; t++) update(1 / 60);
  },
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawScene(g, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
