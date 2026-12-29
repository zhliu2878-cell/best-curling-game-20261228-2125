// All drawing: the arena, pebbled ice, house rings, granite stones with
// coloured handles, broom trails, scoreboard, menus and end summaries.
// Everything is code-drawn on one 1280x720 canvas; there are no image files.

import { VIEW, SHEET, HOUSE, STONE_R, TEAMS, weightName, DIFFICULTY, LADDER } from './config.js';
import { distToButton } from './physics.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
let iceCanvas = null;

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function buildIce() {
  iceCanvas = document.createElement('canvas');
  iceCanvas.width = VIEW.w; iceCanvas.height = VIEW.h;
  const g = iceCanvas.getContext('2d');
  const grad = g.createLinearGradient(0, SHEET.top, 0, SHEET.bottom);
  grad.addColorStop(0, '#dceef7'); grad.addColorStop(0.5, '#eef7fc'); grad.addColorStop(1, '#d4e8f4');
  g.fillStyle = grad;
  g.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  // Pebbled texture: thousands of tiny frozen droplets catching the light.
  const rng = seededRandom(20261228);
  for (let i = 0; i < 5200; i++) {
    const x = SHEET.left + rng() * (SHEET.right - SHEET.left);
    const y = SHEET.top + rng() * (SHEET.bottom - SHEET.top);
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,190,215,0.35)';
    g.beginPath(); g.arc(x, y, 0.8 + rng() * 1.5, 0, Math.PI * 2); g.fill();
  }
  // Faint skate scuffs along the sheet.
  g.strokeStyle = 'rgba(160,195,220,0.25)'; g.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const y = SHEET.top + rng() * (SHEET.bottom - SHEET.top);
    g.beginPath(); g.moveTo(SHEET.left + rng() * 300, y);
    g.bezierCurveTo(420, y + rng() * 24 - 12, 700, y + rng() * 24 - 12, SHEET.right - rng() * 200, y);
    g.stroke();
  }
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function text(g, str, x, y, size, colour, align = 'left', weight = 700) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = colour;
  g.fillText(str, x, y);
}

function drawArena(g, state) {
  const bg = g.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, '#0d1b2e'); bg.addColorStop(0.55, '#132a44'); bg.addColorStop(1, '#0a1524');
  g.fillStyle = bg; g.fillRect(0, 0, VIEW.w, VIEW.h);
  // Crowd tiers top and bottom: rows of heads in muted colours.
  const rng = seededRandom(777);
  for (const band of [{ y: 64, rows: 2 }, { y: 668, rows: 2 }]) {
    for (let row = 0; row < band.rows; row++) {
      for (let x = 24; x < 1020; x += 17) {
        const bob = Math.sin(state.time * 2 + x * 0.11 + row) * (state.crowdExcited > 0 ? 2.4 : 0.7);
        g.fillStyle = ['#3d5a7a', '#5a4a6a', '#6a5a3d', '#44586e', '#71555c'][(x / 17 + row * 3) % 5 | 0];
        g.beginPath(); g.arc(x + rng() * 4, band.y + row * 15 + bob, 5.2, 0, Math.PI * 2); g.fill();
      }
    }
  }
  // Advertising boards around the sheet.
  g.fillStyle = '#123a5e'; g.fillRect(SHEET.left - 14, SHEET.top - 26, SHEET.right - SHEET.left + 28, 20);
  g.fillStyle = '#123a5e'; g.fillRect(SHEET.left - 14, SHEET.bottom + 6, SHEET.right - SHEET.left + 28, 20);
  const boards = ['BUTTON & BROOM', 'SWEEP HARD', 'HACK WEIGHT', 'THE HOUSE', 'LAST STONE WINS'];
  boards.forEach((b, i) => {
    text(g, b, SHEET.left + 96 + i * 192, SHEET.top - 15, 13, i % 2 ? '#ffd94d' : '#cfe8f7', 'center', 800);
    text(g, boards[(i + 2) % boards.length], SHEET.left + 96 + i * 192, SHEET.bottom + 16, 13, i % 2 ? '#cfe8f7' : '#ffd94d', 'center', 800);
  });
}

function drawSheet(g) {
  if (!iceCanvas) buildIce();
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
  g.fillStyle = '#e8f3fa';
  g.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  g.restore();
  g.drawImage(iceCanvas, 0, 0);
  // House rings.
  const rings = [
    [HOUSE.outer, '#2e6fb7'], [HOUSE.middle, '#f4f9fc'], [HOUSE.inner, '#d93a49'], [HOUSE.button, '#f4f9fc'],
  ];
  for (const [r, colour] of rings) {
    g.fillStyle = colour;
    g.beginPath(); g.arc(SHEET.teeX, SHEET.centreY, r, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = 'rgba(20,50,80,0.35)'; g.lineWidth = 1.5;
  for (const [r] of rings) { g.beginPath(); g.arc(SHEET.teeX, SHEET.centreY, r, 0, Math.PI * 2); g.stroke(); }
  // Lines: centre, tee, hog lines, back line.
  g.strokeStyle = 'rgba(30,80,130,0.55)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(SHEET.left, SHEET.centreY); g.lineTo(SHEET.right, SHEET.centreY); g.stroke();
  g.beginPath(); g.moveTo(SHEET.teeX, SHEET.top); g.lineTo(SHEET.teeX, SHEET.bottom); g.stroke();
  g.strokeStyle = '#d93a49'; g.lineWidth = 5;
  for (const x of [SHEET.nearHogX, SHEET.farHogX]) {
    g.beginPath(); g.moveTo(x, SHEET.top); g.lineTo(x, SHEET.bottom); g.stroke();
  }
  g.strokeStyle = 'rgba(30,80,130,0.8)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(SHEET.backX, SHEET.top); g.lineTo(SHEET.backX, SHEET.bottom); g.stroke();
  // Free-guard-zone shading between far hog line and house.
  g.fillStyle = 'rgba(46,111,183,0.07)';
  g.fillRect(SHEET.farHogX, SHEET.top, SHEET.teeX - HOUSE.outer - SHEET.farHogX, SHEET.bottom - SHEET.top);
  text(g, 'FREE GUARD ZONE', (SHEET.farHogX + SHEET.teeX - HOUSE.outer) / 2, SHEET.top + 16, 11, 'rgba(30,80,130,0.75)', 'center', 800);
  text(g, 'HOG LINE', SHEET.farHogX, SHEET.bottom - 14, 11, 'rgba(180,40,55,0.85)', 'center', 800);
  // The hack: two rubber footholds.
  g.fillStyle = '#243447';
  roundRect(g, SHEET.hackX - 26, SHEET.centreY - 30, 34, 14, 4); g.fill();
  roundRect(g, SHEET.hackX - 26, SHEET.centreY + 16, 34, 14, 4); g.fill();
  text(g, 'HACK', SHEET.hackX - 9, SHEET.centreY + 52, 11, 'rgba(30,80,130,0.8)', 'center', 800);
  // Button cross.
  g.strokeStyle = '#d93a49'; g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(SHEET.teeX - 9, SHEET.centreY); g.lineTo(SHEET.teeX + 9, SHEET.centreY);
  g.moveTo(SHEET.teeX, SHEET.centreY - 9); g.lineTo(SHEET.teeX, SHEET.centreY + 9);
  g.stroke();
}

export function drawStone(g, s, opts = {}) {
  const team = TEAMS[s.team];
  g.save();
  g.translate(s.x, s.y);
  g.fillStyle = 'rgba(20,45,70,0.28)';
  g.beginPath(); g.ellipse(3, 5, STONE_R, STONE_R * 0.82, 0, 0, Math.PI * 2); g.fill();
  const body = g.createRadialGradient(-6, -7, 3, 0, 0, STONE_R + 2);
  body.addColorStop(0, '#f2f5f7'); body.addColorStop(0.55, '#c3ccd4'); body.addColorStop(1, '#7e8b97');
  g.fillStyle = body;
  g.beginPath(); g.arc(0, 0, STONE_R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#5d6b78'; g.lineWidth = 1.4; g.stroke();
  // Running band and polished top.
  g.strokeStyle = 'rgba(90,105,120,0.7)'; g.lineWidth = 3;
  g.beginPath(); g.arc(0, 0, STONE_R - 3.4, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#dde5eb';
  g.beginPath(); g.arc(0, 0, STONE_R - 6.5, 0, Math.PI * 2); g.fill();
  // Coloured handle, rotating with the stone so spin is visible.
  g.rotate(s.angle);
  g.fillStyle = team.handle;
  roundRect(g, -11, -4.6, 22, 9.2, 4.6); g.fill();
  g.fillStyle = team.light;
  roundRect(g, -11, -4.6, 22, 3.4, 1.7); g.fill();
  g.fillStyle = '#39434e';
  g.beginPath(); g.arc(-8, 0, 2.6, 0, Math.PI * 2); g.arc(8, 0, 2.6, 0, Math.PI * 2); g.fill();
  g.restore();
  if (opts.shot) {
    g.strokeStyle = 'rgba(255,217,77,0.95)'; g.lineWidth = 2.4;
    g.setLineDash([5, 5]);
    g.beginPath(); g.arc(s.x, s.y, STONE_R + 6, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
  }
  if (opts.counting) {
    g.fillStyle = TEAMS[s.team].colour;
    g.beginPath(); g.arc(s.x + STONE_R - 2, s.y - STONE_R + 2, 6.5, 0, Math.PI * 2); g.fill();
    text(g, '1', s.x + STONE_R - 2, s.y - STONE_R + 2.5, 10, '#fff', 'center', 900);
  }
}

function drawBrushTrail(g, state) {
  for (const p of state.brushTrail) {
    const a = Math.max(0, p.life) * 0.8;
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath(); g.ellipse(p.x, p.y, 30, 15, p.rot, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(190,220,240,${a})`; g.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(p.x - 20, p.y + i * 5);
      g.lineTo(p.x + 20, p.y + i * 5 + Math.sin(p.rot) * 8);
      g.stroke();
    }
  }
  // The broom itself, scrubbing ahead of the delivered stone.
  const s = state.deliveredStone;
  if (s && s.live && state.sweeping) {
    const sp = Math.hypot(s.vx, s.vy) || 1;
    const bx = s.x + (s.vx / sp) * 44 + Math.sin(state.time * 26) * 9;
    const by = s.y + (s.vy / sp) * 44 + Math.cos(state.time * 26) * 7;
    g.save(); g.translate(bx, by); g.rotate(Math.atan2(s.vy, s.vx) + Math.PI / 2);
    g.fillStyle = '#e8b13c'; roundRect(g, -24, -6, 48, 12, 4); g.fill();
    g.fillStyle = '#8a5a20';
    for (let i = -20; i <= 20; i += 5) g.fillRect(i, 4, 2.6, 9);
    g.strokeStyle = '#5d4630'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, -6); g.lineTo(16, -52); g.stroke();
    g.restore();
    text(g, 'SWEEP!', bx, by - 66, 17, '#0d5c8a', 'center', 900);
  }
}

function drawAim(g, state) {
  if (state.phase !== 'aim' && state.phase !== 'charge') return;
  const { angle, power, spin } = state.aim;
  // Predicted path from the preview simulation.
  if (state.previewPath && state.previewPath.length > 1) {
    g.strokeStyle = 'rgba(13,92,138,0.75)'; g.lineWidth = 2.6; g.setLineDash([7, 7]);
    g.beginPath();
    state.previewPath.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.stroke(); g.setLineDash([]);
    const end = state.previewPath[state.previewPath.length - 1];
    g.strokeStyle = '#0d5c8a'; g.lineWidth = 2.4;
    g.beginPath(); g.arc(end.x, end.y, STONE_R, 0, Math.PI * 2); g.stroke();
  }
  // Delivery stone waiting in the hack, with its turn arrow.
  const waiting = { x: SHEET.hackX, y: SHEET.centreY, team: state.turnTeam, angle: state.time * spin * 1.4 };
  drawStone(g, waiting);
  g.strokeStyle = TEAMS[state.turnTeam].colour; g.lineWidth = 3;
  g.beginPath();
  g.arc(SHEET.hackX, SHEET.centreY, STONE_R + 11, spin >= 0 ? -0.4 : Math.PI + 0.4, spin >= 0 ? 1.7 : Math.PI - 1.7, spin < 0);
  g.stroke();
  // Aim line and broom target.
  const tx = SHEET.hackX + Math.cos(angle) * 560, ty = SHEET.centreY + Math.sin(angle) * 560;
  g.strokeStyle = 'rgba(227,63,78,0.55)'; g.lineWidth = 2; g.setLineDash([3, 8]);
  g.beginPath(); g.moveTo(SHEET.hackX, SHEET.centreY); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
  // Weight meter along the bottom of the sheet.
  const mx = 300, my = SHEET.bottom - 34, mw = 430;
  g.fillStyle = 'rgba(13,27,46,0.82)'; roundRect(g, mx - 12, my - 24, mw + 24, 52, 10); g.fill();
  text(g, `WEIGHT  ${weightName(power)}`, mx, my - 12, 13, '#cfe8f7', 'left', 800);
  text(g, spin > 0.15 ? 'IN-TURN ↻' : spin < -0.15 ? 'OUT-TURN ↺' : 'NO TURN', mx + mw, my - 12, 13, '#ffd94d', 'right', 800);
  const grad = g.createLinearGradient(mx, 0, mx + mw, 0);
  grad.addColorStop(0, '#3fa7d6'); grad.addColorStop(0.55, '#59c135'); grad.addColorStop(0.8, '#f2b705'); grad.addColorStop(1, '#e33f4e');
  g.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(g, mx, my + 2, mw, 13, 6); g.fill();
  g.fillStyle = grad; roundRect(g, mx, my + 2, Math.max(10, mw * power), 13, 6); g.fill();
  for (const [p, label] of [[0.4, 'DRAW'], [0.52, 'TEE'], [0.74, 'HIT'], [0.92, 'PEEL']]) {
    g.fillStyle = '#fff'; g.fillRect(mx + mw * p, my, 2, 17);
    text(g, label, mx + mw * p, my + 24, 9, '#9fc6de', 'center', 700);
  }
}

function drawTopBar(g, state) {
  g.fillStyle = 'rgba(8,18,32,0.92)'; g.fillRect(0, 0, VIEW.w, 54);
  text(g, 'BUTTON & BROOM', 22, 27, 24, '#ffffff', 'left', 900);
  text(g, 'CHAMPIONSHIP CURLING', 252, 28, 13, '#8fb8d4', 'left', 800);
  const mid = state.mode === 'tournament'
    ? `${LADDER[state.stage].round} vs ${LADDER[state.stage].opponent}`
    : state.mode === 'versus' ? 'Two players, one sheet' : `Quick match · ${DIFFICULTY[state.difficulty].label}`;
  text(g, mid, 640, 27, 16, '#cfe8f7', 'center', 700);
  text(g, `END ${Math.min(state.end, state.endsTotal)} / ${state.endsTotal}`, 1036, 27, 19, '#ffd94d', 'center', 900);
  text(g, state.muted ? 'MUTED (M)' : 'SOUND ON (M)', 1218, 27, 12, '#8fb8d4', 'right', 700);
}

function drawPanel(g, state) {
  const x = 1036, w = 224;
  g.fillStyle = 'rgba(10,24,42,0.94)'; roundRect(g, x, 64, w, 580, 14); g.fill();
  g.strokeStyle = 'rgba(120,180,220,0.35)'; g.lineWidth = 1.5; roundRect(g, x, 64, w, 580, 14); g.stroke();
  // Scoreboard.
  text(g, 'SCOREBOARD', x + w / 2, 88, 15, '#8fb8d4', 'center', 900);
  TEAMS.forEach((team, i) => {
    const y = 122 + i * 62;
    g.fillStyle = i === state.turnTeam && state.screen === 'play' ? 'rgba(255,217,77,0.16)' : 'rgba(255,255,255,0.05)';
    roundRect(g, x + 12, y - 26, w - 24, 54, 10); g.fill();
    g.fillStyle = team.colour; g.beginPath(); g.arc(x + 34, y, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 34, y, 6, 0, Math.PI * 2); g.fill();
    const name = i === 1 && state.mode === 'tournament' ? LADDER[state.stage].opponent.toUpperCase()
      : i === 1 && state.mode === 'versus' ? 'PLAYER 2' : team.name;
    text(g, name.slice(0, 14), x + 56, y - 9, 16, '#fff', 'left', 900);
    text(g, state.hammer === i ? 'HAMMER · throws last' : 'throws first', x + 56, y + 13, 11.5, state.hammer === i ? '#ffd94d' : '#8fb8d4', 'left', 700);
    text(g, String(state.scores[i]), x + w - 26, y, 36, '#fff', 'right', 900);
    // Stones still to throw, as pips.
    for (let p = 0; p < 8; p++) {
      g.fillStyle = p < state.stonesLeft[i] ? team.colour : 'rgba(255,255,255,0.14)';
      g.beginPath(); g.arc(x + 58 + p * 17, y + 24, 5.5, 0, Math.PI * 2); g.fill();
    }
  });
  // End-by-end strip.
  let ey = 268;
  text(g, 'ENDS', x + 16, ey, 12, '#8fb8d4', 'left', 900);
  state.endScores.forEach((pair, i) => {
    const ex = x + 16 + (i % 5) * 40, yy = ey + 24 + Math.floor(i / 5) * 40;
    g.fillStyle = 'rgba(255,255,255,0.07)'; roundRect(g, ex, yy - 15, 34, 32, 6); g.fill();
    text(g, `E${i + 1}`, ex + 17, yy - 6, 10, '#8fb8d4', 'center', 800);
    text(g, pair[0] ? String(pair[0]) : pair[1] ? String(pair[1]) : '0', ex + 17, yy + 8, 15,
      pair[0] ? TEAMS[0].light : pair[1] ? TEAMS[1].light : '#cfe8f7', 'center', 900);
  });
  // Lying shot.
  const ly = ey + 118;
  g.fillStyle = 'rgba(255,255,255,0.06)'; roundRect(g, x + 12, ly - 24, w - 24, 58, 10); g.fill();
  text(g, 'LYING SHOT', x + w / 2, ly - 10, 11, '#8fb8d4', 'center', 900);
  const lying = state.lying;
  if (lying && lying.team >= 0) {
    text(g, `${TEAMS[lying.team].name} count ${lying.points}`, x + w / 2, ly + 14, 19, TEAMS[lying.team].light, 'center', 900);
  } else {
    text(g, 'House is empty', x + w / 2, ly + 14, 17, '#cfe8f7', 'center', 800);
  }
  // Context help.
  const lines = state.helpLines || [];
  lines.slice(0, 7).forEach((line, i) => {
    text(g, line, x + 16, ly + 58 + i * 21, 12.5, i === 0 ? '#ffd94d' : '#b9d4e8', 'left', 650);
  });
  // Sweep heat.
  if (state.phase === 'slide' || state.phase === 'aiSlide') {
    const sy = 612;
    text(g, 'SWEEP HEAT', x + 16, sy - 12, 11, '#8fb8d4', 'left', 900);
    g.fillStyle = 'rgba(255,255,255,0.15)'; roundRect(g, x + 16, sy, w - 32, 11, 5); g.fill();
    g.fillStyle = state.sweepHeat > 0.75 ? '#e33f4e' : '#f2b705';
    roundRect(g, x + 16, sy, Math.max(6, (w - 32) * state.sweepHeat), 11, 5); g.fill();
  }
}

function drawBanner(g, state) {
  if (!state.banner) return;
  const a = Math.min(1, state.banner.life);
  g.save(); g.globalAlpha = a;
  g.fillStyle = 'rgba(8,18,32,0.88)';
  const w = Math.min(760, Math.max(340, state.banner.title.length * 21, (state.banner.sub || '').length * 8.6 + 48));
  roundRect(g, 536 - w / 2, 128, w, state.banner.sub ? 84 : 58, 14); g.fill();
  g.strokeStyle = '#ffd94d'; g.lineWidth = 2; roundRect(g, 536 - w / 2, 128, w, state.banner.sub ? 84 : 58, 14); g.stroke();
  text(g, state.banner.title, 536, state.banner.sub ? 156 : 157, 30, '#fff', 'center', 900);
  if (state.banner.sub) text(g, state.banner.sub, 536, 190, 15, '#cfe8f7', 'center', 650);
  g.restore();
}

function panel(g, x, y, w, h) {
  g.fillStyle = 'rgba(8,18,32,0.93)'; roundRect(g, x, y, w, h, 18); g.fill();
  g.strokeStyle = 'rgba(255,217,77,0.65)'; g.lineWidth = 2; roundRect(g, x, y, w, h, 18); g.stroke();
}

function drawTitle(g, state) {
  panel(g, 226, 118, 620, 512);
  text(g, 'BUTTON & BROOM', 536, 172, 52, '#fff', 'center', 900);
  text(g, 'Championship curling — draw, guard, take out, sweep it home.', 536, 210, 16.5, '#cfe8f7', 'center', 650);
  const rows = [
    ['Mode', state.mode === 'quick' ? 'Quick match vs AI' : state.mode === 'tournament' ? 'Tournament (3 matches)' : '2 players, same keyboard'],
    ['Rival skill', DIFFICULTY[state.difficulty].label],
    ['Ends', `${state.endsTotal} ends · 8 stones each`],
    ['Play', 'Start the match'],
  ];
  rows.forEach(([label, value], i) => {
    const y = 268 + i * 62;
    const selected = state.menuRow === i;
    g.fillStyle = selected ? 'rgba(255,217,77,0.2)' : 'rgba(255,255,255,0.06)';
    roundRect(g, 286, y - 25, 500, 52, 12); g.fill();
    if (selected) { g.strokeStyle = '#ffd94d'; g.lineWidth = 2; roundRect(g, 286, y - 25, 500, 52, 12); g.stroke(); }
    text(g, label.toUpperCase(), 312, y, 14, '#8fb8d4', 'left', 900);
    text(g, `${selected ? '‹ ' : ''}${value}${selected ? ' ›' : ''}`, 760, y, i === 3 ? 21 : 17, i === 3 ? '#ffd94d' : '#fff', 'right', 850);
  });
  text(g, '↑↓ choose · ←→ change · Enter play · H how to play', 536, 552, 15, '#b9d4e8', 'center', 700);
  text(g, 'Mouse aims · hold SPACE or mouse to charge weight · A/D set the turn', 536, 580, 15, '#b9d4e8', 'center', 700);
  text(g, 'While your stone slides, hold S or the mouse to sweep it farther and straighter.', 536, 606, 15, '#b9d4e8', 'center', 700);
}

function drawHelp(g) {
  panel(g, 196, 96, 680, 556);
  text(g, 'HOW CURLING WORKS HERE', 536, 138, 30, '#fff', 'center', 900);
  const lines = [
    'Two teams alternate throwing 8 stones each per end, from the hack',
    'toward the house. The team with hammer throws the last stone.',
    '',
    'AIM   Mouse (or ← →) sets the line. A / D choose in-turn or out-turn:',
    '      the stone curls that way as it slows, hooking late.',
    'WEIGHT  Hold SPACE or the mouse button; the meter fills and falls.',
    '      Release to deliver. Draw ≈ 45%, tee ≈ 52%, take-out ≈ 74%.',
    'SWEEP  Hold S or the mouse while your stone slides. Sweeping melts',
    '      the pebble: the stone runs farther and curls less. Watch heat.',
    '',
    'SCORING  Only the team lying closest to the button scores — one',
    'point for every stone nearer than the rivals’ best. Blank the end',
    'and hammer stays; score and hammer passes to the other team.',
    '',
    'FREE GUARD ZONE  For the first five stones, guards between the hog',
    'line and the tee cannot be removed. Break it and the guard is',
    'replaced and your shooter is taken off. A stone that fails to cross',
    'the far hog line, or leaves the sheet, is out of play.',
    '',
    'T preview · R replay last shot · P pause · M mute · Esc menu',
  ];
  lines.forEach((line, i) => text(g, line, 248, 182 + i * 21.5, 15.5, '#dceef7', 'left', 600));
  text(g, 'Press H or Esc to close', 536, 626, 15, '#ffd94d', 'center', 800);
}

function drawEndSummary(g, state) {
  panel(g, 286, 176, 500, 360);
  const last = state.endScores[state.endScores.length - 1] || [0, 0];
  text(g, `END ${state.endScores.length} COMPLETE`, 536, 228, 32, '#fff', 'center', 900);
  const msg = last[0] ? `You score ${last[0]}${state.hammer === 1 ? '' : ''}` : last[1] ? `${state.mode === 'versus' ? 'Player 2' : 'Rivals'} score ${last[1]}` : 'Blank end — no score';
  text(g, msg, 536, 272, 24, last[0] ? TEAMS[0].light : last[1] ? TEAMS[1].light : '#cfe8f7', 'center', 900);
  text(g, `${state.scores[0]}  —  ${state.scores[1]}`, 536, 330, 54, '#fff', 'center', 900);
  text(g, state.end > state.endsTotal ? 'That was the last end.' : `Hammer next end: ${state.hammer === 0 ? 'YOU' : state.mode === 'versus' ? 'PLAYER 2' : 'RIVALS'}`, 536, 382, 17, '#ffd94d', 'center', 800);
  if (state.stealNote) text(g, state.stealNote, 536, 414, 15, '#cfe8f7', 'center', 650);
  text(g, 'Press Enter for the next end', 536, 482, 17, '#b9d4e8', 'center', 750);
}

function drawMatchEnd(g, state) {
  panel(g, 246, 140, 580, 470);
  const won = state.scores[0] > state.scores[1];
  const tied = state.scores[0] === state.scores[1];
  text(g, state.tournamentWon ? 'CHAMPIONS!' : tied ? 'ALL SQUARE' : won ? 'YOU WIN THE MATCH' : 'RIVALS TAKE IT', 536, 202, 42, won || state.tournamentWon ? '#ffd94d' : '#fff', 'center', 900);
  text(g, `${state.scores[0]}  —  ${state.scores[1]}`, 536, 268, 64, '#fff', 'center', 900);
  // End-by-end table.
  state.endScores.forEach((pair, i) => {
    const x = 536 + (i - (state.endScores.length - 1) / 2) * 52;
    text(g, `E${i + 1}`, x, 330, 12, '#8fb8d4', 'center', 800);
    text(g, String(pair[0]), x, 356, 20, TEAMS[0].light, 'center', 900);
    text(g, String(pair[1]), x, 386, 20, TEAMS[1].light, 'center', 900);
  });
  const note = state.mode === 'tournament'
    ? state.tournamentWon ? 'Three matches, one trophy. The ice is yours.'
      : won ? `Through to the ${LADDER[state.stage + 1] ? LADDER[state.stage + 1].round : 'next round'}.`
        : 'Knocked out of the tournament. Run it back?'
    : tied ? 'Honours even. One more end would settle it — press Enter to play again.'
      : won ? 'Last-stone advantage, well spent.' : 'The hammer tells in the end. Rematch?';
  text(g, note, 536, 440, 16.5, '#cfe8f7', 'center', 650);
  text(g, state.mode === 'tournament' && won && !state.tournamentWon ? 'Enter: next match · Esc: menu' : 'Enter: play again · Esc: menu', 536, 540, 17, '#ffd94d', 'center', 800);
}

export function drawScene(g, state) {
  drawArena(g, state);
  drawSheet(g);
  drawBrushTrail(g, state);
  // Replay ghost path.
  if (state.replayPath && state.replayPath.length > 1) {
    g.strokeStyle = 'rgba(255,217,77,0.8)'; g.lineWidth = 3; g.setLineDash([2, 7]);
    g.beginPath();
    state.replayPath.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.stroke(); g.setLineDash([]);
  }
  const lying = state.lying;
  const countingIds = new Set(lying && lying.counting ? lying.counting.map((s) => s.id) : []);
  for (const s of state.stones) {
    if (!s.live) continue;
    drawStone(g, s, { shot: lying && lying.shotStone && lying.shotStone.id === s.id, counting: countingIds.has(s.id) });
  }
  drawAim(g, state);
  drawTopBar(g, state);
  drawPanel(g, state);
  drawBanner(g, state);
  if (state.screen === 'title') drawTitle(g, state);
  if (state.screen === 'endSummary') drawEndSummary(g, state);
  if (state.screen === 'matchEnd') drawMatchEnd(g, state);
  if (state.helpOpen) drawHelp(g);
  if (state.paused) {
    g.fillStyle = 'rgba(6,12,22,0.62)'; g.fillRect(0, 0, VIEW.w, VIEW.h);
    text(g, 'PAUSED', 640, 330, 54, '#fff', 'center', 900);
    text(g, 'P resume · R restart end · Esc menu', 640, 384, 18, '#cfe8f7', 'center', 700);
  }
  // Particles (ice spray on hits).
  for (const p of state.particles) {
    g.fillStyle = `rgba(255,255,255,${Math.max(0, p.life)})`;
    g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
  }
  if (state.shotLabel && state.screen === 'play' && !state.banner) {
    g.fillStyle = 'rgba(8,18,32,0.85)';
    const w = state.shotLabel.length * 10 + 36;
    roundRect(g, 536 - w / 2, 116, w, 34, 10); g.fill();
    text(g, state.shotLabel, 536, 133, 16, '#ffd94d', 'center', 850);
  }
}
