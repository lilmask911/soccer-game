// Everything the eye sees: the stadium, the pitch, the players, the ball,
// the scoreboard and the phase panels. It only reads match state, never
// changes it. One file, one job: draw the game.
import { FIELD, PITCH, PITCH_CY, GOAL, TEAMS, PLAYER, BALL, PALETTE, FONT, GOALKEEPER_COLOR } from './config.js';
import { createRandom } from './random.js';
import { PHASE_TITLE, PHASE_PLAY, PHASE_GOAL, PHASE_PAUSED, PHASE_FULLTIME } from './world.js';

// The crowd is a fixed, seeded scatter of dots so the stands look the same
// every visit; the cheer is a wave driven by the match's crowd level.
const crowdRandom = createRandom(20261208);
const CROWD_COLORS = ['#54628c', '#8c6a54', '#5c8c6a', '#8c5468', '#6a6a8c', '#a08c6a', '#4a7a8c', '#7a5a8c'];
const crowdDots = [];
function addDots(count, x0, x1, y0, y1) {
  for (let i = 0; i < count; i += 1) {
    crowdDots.push({
      x: x0 + crowdRandom() * (x1 - x0),
      y: y0 + crowdRandom() * (y1 - y0),
      c: CROWD_COLORS[Math.floor(crowdRandom() * CROWD_COLORS.length)],
      ph: crowdRandom() * Math.PI * 2,
      s: 2.5 + crowdRandom() * 2,
    });
  }
}
addDots(420, 10, FIELD.width - 10, 10, PITCH.y - 26);
addDots(420, 10, FIELD.width - 10, PITCH.y + PITCH.h + 26, FIELD.height - 10);
addDots(70, 10, PITCH.x - 26, PITCH.y + 40, PITCH.y + PITCH.h - 40);
addDots(70, PITCH.x + PITCH.w + 26, FIELD.width - 10, PITCH.y + 40, PITCH.y + PITCH.h - 40);

let ballRot = 0;

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, time, crowd) {
  ctx.fillStyle = '#10142a';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  for (const d of crowdDots) {
    const bounce = Math.sin(time * 9 + d.ph) * crowd * 4;
    ctx.fillStyle = d.c;
    ctx.fillRect(d.x, d.y + bounce, d.s, d.s);
  }
}

function drawBoard(ctx, y, segments) {
  ctx.fillStyle = '#0d1530';
  ctx.fillRect(PITCH.x - 8, y, PITCH.w + 16, 14);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(PITCH.x - 8, y, PITCH.w + 16, 14);
  ctx.font = `bold 9px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const slice = (PITCH.w + 16) / segments.length;
  segments.forEach(([text, color], i) => {
    ctx.fillStyle = color;
    ctx.fillText(text, PITCH.x - 8 + slice * (i + 0.5), y + 7.5);
  });
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 11;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Goals: net boxes behind each goal line.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.w;
    const y0 = PITCH_CY - GOAL.mouth / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(x0, y0, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    for (let gx = x0 + 8; gx < x0 + GOAL.depth; gx += 8) {
      ctx.beginPath();
      ctx.moveTo(gx, y0);
      ctx.lineTo(gx, y0 + GOAL.mouth);
      ctx.stroke();
    }
    for (let gy = y0 + 8; gy < y0 + GOAL.mouth; gy += 8) {
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + GOAL.depth, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.post;
    ctx.lineWidth = 3;
    ctx.strokeRect(x0, y0, GOAL.depth, GOAL.mouth);
    ctx.fillStyle = PALETTE.post;
    for (const py of [y0, y0 + GOAL.mouth]) {
      ctx.beginPath();
      ctx.arc(side === 0 ? PITCH.x : PITCH.x + PITCH.w, py, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Lines.
  ctx.strokeStyle = PALETTE.line;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 2;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH_CY, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH_CY, 3, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [0, 1]) {
    const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 150;
    ctx.strokeRect(bx, PITCH_CY - 130, 150, 260);
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 64;
    ctx.strokeRect(gx, PITCH_CY - 85, 64, 170);
    const sx = side === 0 ? PITCH.x + 105 : PITCH.x + PITCH.w - 105;
    ctx.beginPath();
    ctx.arc(sx, PITCH_CY, 3, 0, Math.PI * 2);
    ctx.fill();
    const cx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const cy = side === 0 ? PITCH.y : PITCH.y;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, PITCH.y + PITCH.h, 12, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawBall(ctx, ball, dt) {
  const speed = Math.hypot(ball.vx, ball.vy);
  ballRot += (speed * dt) / BALL.radius * 0.4;
  // Trail on fast balls.
  for (let i = 0; i < ball.trail.length; i += 1) {
    const t = ball.trail[i];
    ctx.fillStyle = `rgba(244,246,240,${0.05 + (0.12 * i) / ball.trail.length})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // The shadow stays on the ground; the ball rises above it.
  const lift = Math.max(0, 1 - ball.z / 420);
  ctx.fillStyle = `rgba(0,0,0,${0.3 * lift})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 5, 9 * lift + 2, 3.5 * lift + 1, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z * 0.55;
  ctx.fillStyle = PALETTE.ball;
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ballMark;
  for (const a of [ballRot, ballRot + 2.4]) {
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 4.5, by + Math.sin(a) * 4.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayers(ctx, match, view) {
  const st = match.state;
  for (const p of st.players) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 11, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p === st.controlled) {
      const pulse = 18 + Math.sin(view.time * 6) * 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      // A small marker above the controlled player.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x - 6, p.y - 28);
      ctx.lineTo(p.x + 6, p.y - 28);
      ctx.lineTo(p.x, p.y - 21);
      ctx.closePath();
      ctx.fill();
      if (view.charging) {
        // Shot power bar.
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(p.x - 23, p.y - 40, 46, 7);
        ctx.fillStyle = `hsl(${45 - view.charge * 45} 100% 55%)`;
        ctx.fillRect(p.x - 22, p.y - 39, 44 * view.charge, 5);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x - 23, p.y - 40, 46, 7);
      } else if (p.stamina < 99) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(p.x - 15, p.y - 28, 30, 4);
        ctx.fillStyle = p.stamina > 50 ? '#7be0a3' : p.stamina > 25 ? '#ffd23f' : '#ff6b6b';
        ctx.fillRect(p.x - 15, p.y - 28, 30 * (p.stamina / 100), 4);
      }
    }
    const team = TEAMS[p.team];
    ctx.fillStyle = p.isGK ? GOALKEEPER_COLOR : team.color;
    ctx.strokeStyle = p.isGK ? '#8a6d1f' : team.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Facing tick on the rim.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + p.faceX * PLAYER.radius, p.y + p.faceY * PLAYER.radius);
    ctx.lineTo(p.x + p.faceX * (PLAYER.radius + 5), p.y + p.faceY * (PLAYER.radius + 5));
    ctx.stroke();
    ctx.fillStyle = p.isGK ? '#20242c' : '#ffffff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
  }
}

function drawConfetti(ctx, match) {
  for (const c of match.state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}

function possessionPct(match) {
  const [a, b] = match.state.stats.possTime;
  const total = a + b;
  if (total < 1) return [50, 50];
  return [Math.round((a / total) * 100), Math.round((b / total) * 100)];
}

function drawHUD(ctx, match) {
  const st = match.state;
  const cx = FIELD.width / 2;
  ctx.fillStyle = 'rgba(8,14,32,0.88)';
  roundRectPath(ctx, cx - 190, 8, 380, 54, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = `bold 17px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7db4ff';
  ctx.fillText('AZURE FC', cx - 174, 26);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ff9a7a';
  ctx.fillText('EMBER FC', cx + 174, 26);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillText(`${st.score[0]}  -  ${st.score[1]}`, cx, 26);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = `bold 15px ${FONT}`;
  const clock = match.clockText();
  ctx.fillText(st.phase === PHASE_FULLTIME ? 'FULL TIME' : clock, cx, 50);
  const [pa, pb] = possessionPct(match);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = `11px ${FONT}`;
  ctx.fillText(
    `SHOTS ${st.stats.shots[0]}-${st.stats.shots[1]}   ·   POSSESSION ${pa}%-${pb}%`,
    cx,
    76,
  );
}

function centerText(ctx, text, y, font, color, shadow) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (shadow) {
    ctx.shadowColor = shadow;
    ctx.shadowBlur = 24;
  } else {
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = color;
  ctx.fillText(text, FIELD.width / 2, y);
  ctx.shadowBlur = 0;
}

function drawTitle(ctx, match, view) {
  ctx.fillStyle = 'rgba(5,10,26,0.78)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  centerText(ctx, 'NEON CUP', 185, `900 84px ${FONT}`, '#ffffff', '#2f7fe0');
  centerText(ctx, 'SOCCER', 272, `900 84px ${FONT}`, PALETTE.gold, '#b8860b');
  centerText(ctx, '5-a-side arcade football  ·  Azure FC vs Ember FC', 330, `22px ${FONT}`, '#c8d0dc');
  ctx.fillStyle = 'rgba(23,28,46,0.92)';
  roundRectPath(ctx, 390, 352, 500, 168, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  const lines = [
    'MOVE — WASD or arrow keys',
    'SHOOT — hold SPACE, release to strike (steer up / down for a corner)',
    'PASS — X or J      SPRINT — Shift',
    'SWITCH PLAYER — Tab or Q',
    'PAUSE — P or Esc      RESTART — R      MUTE — M',
    'One 2:00 match. You are Azure FC (blue), attacking right.',
  ];
  ctx.font = `15px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8ecf2';
  lines.forEach((line, i) => ctx.fillText(line, 414, 380 + i * 24));
  const blink = 0.55 + 0.45 * Math.sin(view.time * 4);
  ctx.globalAlpha = blink;
  centerText(ctx, 'PRESS ENTER OR CLICK TO KICK OFF', 580, `bold 20px ${FONT}`, '#ffffff');
  ctx.globalAlpha = 1;
  if (view.lastResult) {
    const r = view.lastResult;
    const label = r.result === 'win' ? 'AZURE FC WIN' : r.result === 'lose' ? 'EMBER FC WIN' : 'DRAW';
    centerText(ctx, `Last result: ${label}  ${r.score[0]}-${r.score[1]}  ·  ${r.date}`, 616, `14px ${FONT}`, '#9aa3b2');
  }
  centerText(ctx, "Built for the make.fun 'Make the best soccer game' bounty", 662, `12px ${FONT}`, '#6b7484');
}

function drawGoal(ctx, match) {
  const st = match.state;
  const progress = 1 - st.goalTimer / 2.8;
  const scale = 1 + 0.55 * Math.exp(-progress * 5);
  const team = TEAMS[st.goalTeam];
  ctx.save();
  ctx.translate(FIELD.width / 2, 290);
  ctx.scale(scale, scale);
  ctx.font = `900 110px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = team.color;
  ctx.shadowBlur = 34;
  ctx.fillStyle = team.color;
  ctx.fillText('GOAL!', 0, 0);
  ctx.restore();
  ctx.shadowBlur = 0;
  centerText(ctx, `AZURE FC ${st.score[0]}  -  ${st.score[1]} EMBER FC`, 385, `bold 30px ${FONT}`, '#ffffff');
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(5,10,26,0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  centerText(ctx, 'PAUSED', 320, `900 64px ${FONT}`, '#ffffff');
  centerText(ctx, 'Press P to resume  ·  R to restart', 380, `20px ${FONT}`, '#c8d0dc');
}

function drawFulltime(ctx, match, view) {
  const st = match.state;
  ctx.fillStyle = 'rgba(5,10,26,0.82)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const color = st.result === 'win' ? '#7be0a3' : st.result === 'lose' ? '#ff8a8a' : '#ffffff';
  centerText(ctx, match.resultText(), 240, `900 72px ${FONT}`, color);
  centerText(ctx, `AZURE FC ${st.score[0]}  -  ${st.score[1]} EMBER FC`, 320, `bold 36px ${FONT}`, '#ffffff');
  const [pa, pb] = possessionPct(match);
  centerText(ctx, `Shots  ${st.stats.shots[0]} - ${st.stats.shots[1]}`, 385, `19px ${FONT}`, '#c8d0dc');
  centerText(
    ctx,
    `Passes completed  ${st.stats.completed[0]} - ${st.stats.completed[1]}`,
    415,
    `19px ${FONT}`,
    '#c8d0dc',
  );
  centerText(ctx, `Possession  ${pa}% - ${pb}%`, 445, `19px ${FONT}`, '#c8d0dc');
  const blink = 0.55 + 0.45 * Math.sin(view.time * 4);
  ctx.globalAlpha = blink;
  centerText(ctx, 'PRESS R TO PLAY AGAIN', 520, `bold 20px ${FONT}`, '#ffffff');
  ctx.globalAlpha = 1;
}

/** Draw one frame. view carries the frame time, the shot charge and the last result. */
export function render(ctx, match, view) {
  const st = match.state;
  ctx.save();
  if (st.shake > 0) {
    ctx.translate((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake);
  }
  drawStands(ctx, view.time, st.crowd);
  drawBoard(ctx, PITCH.y - 20, [
    ['NEON CUP', '#7dd3fc'],
    ['MAKE.FUN', '#ffffff'],
    ['AZURE FC', '#7db4ff'],
    ['EMBER FC', '#ff9a7a'],
    ['NEON CUP', '#7dd3fc'],
    ['MAKE.FUN', '#ffffff'],
  ]);
  drawBoard(ctx, PITCH.y + PITCH.h + 6, [
    ['NEON CUP SOCCER', '#ffffff'],
    ['AZURE FC', '#7db4ff'],
    ['EMBER FC', '#ff9a7a'],
    ['NEON CUP SOCCER', '#ffffff'],
  ]);
  drawPitch(ctx);
  drawBall(ctx, st.ball, view.dt);
  drawPlayers(ctx, match, view);
  drawConfetti(ctx, match);
  // A soft vignette to pull the eye to the pitch.
  const vignette = ctx.createRadialGradient(
    FIELD.width / 2,
    FIELD.height / 2,
    FIELD.height * 0.45,
    FIELD.width / 2,
    FIELD.height / 2,
    FIELD.height * 0.95,
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.restore();

  if (st.phase !== PHASE_TITLE) drawHUD(ctx, match);
  if (st.phase === PHASE_PLAY && st.freezeT > 0) {
    ctx.globalAlpha = Math.min(1, st.freezeT * 1.5);
    centerText(ctx, 'KICK OFF', 300, `900 46px ${FONT}`, '#ffffff', '#2f7fe0');
    ctx.globalAlpha = 1;
  }
  if (st.phase === PHASE_TITLE) drawTitle(ctx, match, view);
  else if (st.phase === PHASE_GOAL) drawGoal(ctx, match);
  else if (st.phase === PHASE_PAUSED) drawPaused(ctx);
  else if (st.phase === PHASE_FULLTIME) drawFulltime(ctx, match, view);
}
