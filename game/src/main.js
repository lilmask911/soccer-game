// The loop: read input, step the match, draw it, make the sounds. Staging
// hooks for screenshots live here too: ?shot=title|play|goal|fulltime&seed=N
// drives an autopilot so the four screenshots show real gameplay.
import { PITCH, PITCH_CY, GOAL, STEP, TEAMS, BALL, RESULT_KEY } from './config.js';
import { createRandom } from './random.js';
import {
  createInput,
  ACTION_CONFIRM,
  ACTION_PASS,
  ACTION_PAUSE,
  ACTION_SWITCH,
  ACTION_RESTART,
  ACTION_MUTE,
} from './input.js';
import { createAudio } from './audio.js';
import {
  createMatch,
  PHASE_TITLE,
  PHASE_PLAY,
  PHASE_PAUSED,
  PHASE_FULLTIME,
  EVENT_GOAL,
  EVENT_FULLTIME,
  EVENT_KICK,
  EVENT_PASS,
  EVENT_SAVE,
  EVENT_KICKOFF,
  EVENT_WHISTLE,
} from './world.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const announceEl = document.getElementById('announce');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot');

const random = createRandom(seed);
const match = createMatch(random);
const input = createInput(canvas);
const audio = createAudio();

let lastResult = null;
try {
  lastResult = JSON.parse(localStorage.getItem(RESULT_KEY) || 'null');
} catch {
  lastResult = null;
}

let time = 0;
let prevCharging = false;
let lastCharge = 0;
let resultSaved = false;
let autopilot = false;
let autopilotGoal = false;

function announce(text) {
  if (announceEl) announceEl.textContent = text;
}

function handleEvents(events) {
  if (!events) return;
  const st = match.state;
  if (events & EVENT_GOAL) {
    audio.cheer();
    audio.whistle('goal');
    announce(`Goal! ${TEAMS[st.goalTeam].name} ${st.score[0]}-${st.score[1]}`);
  }
  if (events & EVENT_FULLTIME) {
    audio.whistle('fulltime');
    announce(`Full time: ${match.resultText()} ${st.score[0]}-${st.score[1]}`);
  }
  if (events & EVENT_KICKOFF) audio.whistle('kickoff');
  else if (events & EVENT_WHISTLE) audio.whistle('kickoff');
  if (events & EVENT_KICK) audio.kick(0.8);
  if (events & EVENT_PASS) audio.kick(0.35);
  if (events & EVENT_SAVE) audio.cheer();
}

/** The demo driver: chase the ball, dribble at the goal, shoot in range. */
function autopilotVector() {
  const st = match.state;
  const c = st.controlled;
  if (!c) return { x: 0, y: 0 };
  const ball = st.ball;
  const gx = TEAMS[0].attack === 1 ? PITCH.x + PITCH.w : PITCH.x;
  let tx;
  let ty;
  if (ball.owner === c) {
    const dist = Math.hypot(gx - c.x, PITCH_CY - c.y);
    if (dist < 300) {
      // Aim at the corner farthest from the red keeper, like a decent player.
      const redGk = match.state.players[5];
      const aimSteer = autopilotGoal ? -1 : redGk.y > PITCH_CY ? -1 : 1;
      match.shootControlled(0.9, aimSteer);
      return { x: 0, y: 0 };
    }
    tx = gx;
    ty = PITCH_CY + (c.y - PITCH_CY) * 0.3;
  } else if (ball.owner && ball.owner.team === 0) {
    tx = c.homeX + 140;
    ty = c.homeY;
  } else {
    tx = ball.x + ball.vx * 0.15;
    ty = ball.y + ball.vy * 0.15;
  }
  const dx = tx - c.x;
  const dy = ty - c.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function stepInput() {
  if (match.state.phase !== PHASE_PLAY) return { vector: { x: 0, y: 0 }, sprinting: () => false };
  if (autopilot) return { vector: autopilotVector(), sprinting: () => true };
  return { vector: input.vector(), sprinting: () => input.sprinting() };
}

function tick(dt) {
  const actions = input.takeActions();
  const click = input.takeClick();
  if (actions || click) audio.unlock();
  if (actions & ACTION_MUTE) audio.setMuted(!audio.isMuted());
  const st = match.state;
  const phase = st.phase;

  if (phase === PHASE_TITLE) {
    if ((actions & ACTION_CONFIRM) || click) {
      const events = match.startMatch();
      audio.click();
      handleEvents(events);
      announce('Match started. Azure FC versus Ember FC.');
    }
  } else if (phase === PHASE_PLAY) {
    if (actions & ACTION_PAUSE) {
      st.phase = PHASE_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_RESTART) {
      handleEvents(match.startMatch());
    } else {
      if (actions & ACTION_PASS) handleEvents(match.passControlled());
      if (actions & ACTION_SWITCH) match.switchControlled();
      const charging = input.charging();
      if (charging) lastCharge = Math.min(1, input.chargeSeconds() / BALL.chargeTime);
      if (charging && !prevCharging && st.ball.owner !== st.controlled) match.lungeControlled();
      if (!charging && prevCharging && st.ball.owner === st.controlled) {
        const power = 0.25 + 0.75 * lastCharge;
        handleEvents(match.shootControlled(power, input.vector().y));
      }
      prevCharging = charging;
    }
  } else if (phase === PHASE_PAUSED) {
    if ((actions & ACTION_PAUSE) || (actions & ACTION_CONFIRM)) {
      st.phase = PHASE_PLAY;
      announce('Resumed.');
    } else if (actions & ACTION_RESTART) {
      handleEvents(match.startMatch());
    }
  } else if (phase === PHASE_FULLTIME) {
    if ((actions & ACTION_RESTART) || (actions & ACTION_CONFIRM)) {
      handleEvents(match.startMatch());
    }
  }

  handleEvents(match.step(dt, stepInput()));

  if (st.phase === PHASE_FULLTIME && !resultSaved) {
    resultSaved = true;
    lastResult = { result: st.result, score: [...st.score], date: new Date().toISOString().slice(0, 10) };
    try {
      localStorage.setItem(RESULT_KEY, JSON.stringify(lastResult));
    } catch {
      // Private browsing or a blocked store: the game plays on without it.
    }
  }
  if (st.phase !== PHASE_FULLTIME) resultSaved = false;
}

// Screenshot staging: start the match right away and set the scene.
if (shot === 'play' || shot === 'goal' || shot === 'fulltime') {
  match.startMatch();
  autopilot = shot !== 'fulltime';
  if (shot === 'goal') {
    // The blue forward, close to the red goal, off-centre: the autopilot's
    // corner shot beats the keeper and the GOAL! banner follows. The kickoff
    // freeze is stretched so the shot still flies after the screenshot
    // driver has loaded the page and started watching.
    autopilotGoal = true;
    const fw = match.state.players[4];
    fw.x = PITCH.x + PITCH.w - 240;
    fw.y = PITCH_CY + 90;
    match.state.ball.owner = fw;
    // The ball rides at the forward's feet: without this its position stays
    // at the centre from the kickoff reset and the shot flies off-target.
    match.state.ball.x = fw.x + fw.faceX * 20;
    match.state.ball.y = fw.y + fw.faceY * 20;
    match.state.freezeT = 1.8;
  }
  if (shot === 'fulltime') {
    match.state.clock = 1.2;
    match.state.score = [2, 1];
    // Plausible stats for the staged result screen.
    match.state.stats.shots = [6, 4];
    match.state.stats.passes = [18, 15];
    match.state.stats.completed = [13, 10];
    match.state.stats.possTime = [64, 56];
  }
}

let last = performance.now();
let acc = 0;
function frame(now) {
  const raw = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += raw;
  acc += raw;
  let n = 0;
  while (acc >= STEP && n < 5) {
    tick(STEP);
    acc -= STEP;
    n += 1;
  }
  if (n === 5) acc = 0;
  const st = match.state;
  const charging = input.charging() && st.ball.owner === st.controlled && st.phase === PHASE_PLAY;
  render(ctx, match, { time, dt: raw, charge: lastCharge, charging, lastResult });
  if (!window.__ready) window.__ready = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// The screenshot driver and the play-test harness read the live match here.
window.__match = match;
window.__shot = shot;
