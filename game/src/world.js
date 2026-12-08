// The match itself: phases, the clock, goals, kick-offs, possession, stats,
// control switching and the crowd. Players and the ball are handled by their
// own modules; this file decides what a match means. One file, one job.
import { FIELD, PITCH, PITCH_CX, PITCH_CY, GOAL, MATCH_SECONDS, TEAMS, PLAYER, BALL, AI } from './config.js';
import { createTeams, resetPositions, updatePlayers, moveControlled, decideCarrierAction } from './players.js';
import { createBall, resetBall, kickBall, updateBall } from './ball.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_SAVE = 16;
export const EVENT_KICKOFF = 32;
export const EVENT_WHISTLE = 64;

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';
export const PHASE_PAUSED = 'paused';

const CONFETTI_COLORS = ['#2f9dff', '#ff4d4d', '#ffd23f', '#7CFC00', '#ffffff', '#ff8ce8'];

export function createMatch(random) {
  const players = createTeams();
  const ball = createBall();
  const state = {
    players,
    ball,
    score: [0, 0],
    clock: MATCH_SECONDS,
    phase: PHASE_TITLE,
    goalTeam: -1,
    goalTimer: 0,
    freezeT: 0,
    kickoffTeam: 0,
    /** The blue player the human drives; null in the title attract mode. */
    controlled: null,
    switchCd: 0,
    possession: -1,
    stats: { shots: [0, 0], passes: [0, 0], completed: [0, 0], possTime: [0, 0] },
    crowd: 0.25,
    shake: 0,
    confetti: [],
    message: '',
    result: null,
    elapsed: 0,
  };
  resetPositions(players, 0);
  const fw = players[4];
  ball.owner = fw;

  function spawnConfetti(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      state.confetti.push({
        x: x + (random() - 0.5) * 120,
        y: y + (random() - 0.5) * 60,
        vx: (random() - 0.5) * 320,
        vy: -80 - random() * 260,
        size: 4 + random() * 6,
        rot: random() * Math.PI,
        vr: (random() - 0.5) * 8,
        color: CONFETTI_COLORS[Math.floor(random() * CONFETTI_COLORS.length)],
      });
    }
  }

  function doKickoff(kickoffTeam) {
    state.kickoffTeam = kickoffTeam;
    const forward = resetPositions(players, kickoffTeam);
    resetBall(ball);
    ball.owner = forward;
    state.phase = PHASE_PLAY;
    state.freezeT = 0.9;
    state.message = 'KICK OFF';
    state.goalTeam = -1;
  }

  function startMatch() {
    state.score = [0, 0];
    state.clock = MATCH_SECONDS;
    state.stats = { shots: [0, 0], passes: [0, 0], completed: [0, 0], possTime: [0, 0] };
    state.confetti.length = 0;
    state.result = null;
    state.possession = -1;
    state.crowd = 0.3;
    state.shake = 0;
    state.controlled = players[4];
    doKickoff(0);
    return EVENT_WHISTLE | EVENT_KICKOFF;
  }

  function finishMatch() {
    state.phase = PHASE_FULLTIME;
    state.result =
      state.score[0] > state.score[1] ? 'win' : state.score[0] < state.score[1] ? 'lose' : 'draw';
    state.message = 'FULL TIME';
    state.crowd = 1;
    return EVENT_WHISTLE | EVENT_FULLTIME;
  }

  function onGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.goalTeam = scoringTeam;
    state.phase = PHASE_GOAL;
    state.goalTimer = 2.8;
    state.crowd = 1;
    state.shake = 12;
    const gx = TEAMS[scoringTeam].attack === 1 ? PITCH.x + PITCH.w : PITCH.x;
    spawnConfetti(gx, PITCH_CY, 110);
    state.message = 'GOAL!';
    return EVENT_GOAL;
  }

  function onOut(defendingTeam) {
    // Goal kick: the ball goes to the defending team's goalkeeper.
    const gk = players[defendingTeam * 5];
    resetBall(ball);
    ball.owner = gk;
    state.possession = defendingTeam;
    // Give the keeper a moment, then the AI plays it out.
    gk.decideCd = 0.8;
    return 0;
  }

  /** Kick the ball toward a point: used by shots and passes alike. */
  function kickToward(player, targetX, targetY, power, lift) {
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    kickBall(ball, player, Math.atan2(dy, dx), power, lift);
    player.kickCd = PLAYER.kickCooldown;
  }

  function shootPlayer(player, power, aimY) {
    const gx = TEAMS[player.team].attack === 1 ? PITCH.x + PITCH.w : PITCH.x;
    const dist = Math.hypot(gx - player.x, PITCH_CY - player.y);
    const shotPower = BALL.shotMin + (BALL.shotMax - BALL.shotMin) * power;
    kickToward(player, gx, aimY, shotPower, BALL.liftMax * power);
    state.stats.shots[player.team] += 1;
    state.crowd = Math.min(1, state.crowd + 0.25);
    return EVENT_KICK;
  }

  function passPlayer(player, target) {
    const dist = Math.hypot(target.x - player.x, target.y - player.y);
    const power = Math.min(620, 240 + dist * 1.15);
    kickToward(player, target.x + target.vx * 0.2, target.y + target.vy * 0.2, power, 0);
    ball.shot = false;
    ball.passTeam = player.team;
    state.stats.passes[player.team] += 1;
    return EVENT_PASS;
  }

  function bestPassTarget(player) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== player.team || mate === player) continue;
      const forward = (mate.x - player.x) * TEAMS[player.team].attack;
      let open = Infinity;
      for (const foe of players) {
        if (foe.team === player.team) continue;
        open = Math.min(open, Math.hypot(foe.x - mate.x, foe.y - mate.y));
      }
      const score = forward * 1.6 + open - Math.hypot(mate.x - player.x, mate.y - player.y) * 0.3;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  /**
   * The human releases a charged shot. aimSteer (-1..1) comes from the held
   * movement keys: up picks the top corner, down the bottom corner.
   */
  function shootControlled(power, aimSteer = 0) {
    const c = state.controlled;
    if (!c || ball.owner !== c || state.phase !== PHASE_PLAY) return 0;
    const aimY = PITCH_CY + (c.y - PITCH_CY) * 0.15 + aimSteer * GOAL.mouth * 0.35;
    return shootPlayer(c, power, aimY);
  }

  /** The human passes to the best-placed teammate. */
  function passControlled() {
    const c = state.controlled;
    if (!c || ball.owner !== c || state.phase !== PHASE_PLAY) return 0;
    const target = bestPassTarget(c);
    if (!target) return 0;
    return passPlayer(c, target);
  }

  /** The human lunges at the ball carrier: a burst plus a wider steal window. */
  function lungeControlled() {
    const c = state.controlled;
    if (!c || state.phase !== PHASE_PLAY || ball.owner === c) return 0;
    const dx = ball.x - c.x;
    const dy = ball.y - c.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 4 && dist < 220) {
      c.vx += (dx / dist) * 420;
      c.vy += (dy / dist) * 420;
      c.lungeT = 0.3;
      c.takeCd = 0;
    }
    return 0;
  }

  /** Cycle the human's control to the next blue outfield player. */
  function switchControlled() {
    if (state.phase !== PHASE_PLAY) return 0;
    const blues = players.filter((p) => p.team === 0 && !p.isGK);
    blues.sort(
      (a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y),
    );
    const current = blues.indexOf(state.controlled);
    state.controlled = blues[(current + 1) % blues.length];
    state.switchCd = 0.35;
    return 0;
  }

  /** A loose ball close to a player is trapped; a shot into the keeper is a save. */
  function tryTraps() {
    if (ball.owner) return 0;
    // A ball still in the air cannot be trapped.
    if (ball.z > 40) return 0;
    let events = 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.trapSpeed) return 0;
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.takeCd > 0) continue;
      const reach = p.isGK ? 30 : 24;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < reach && d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (!best) return 0;
    if (ball.shot && best.isGK) {
      events |= EVENT_SAVE;
      state.crowd = Math.min(1, state.crowd + 0.4);
    }
    if (ball.passTeam === best.team && ball.passTeam >= 0) {
      state.stats.completed[ball.passTeam] += 1;
    }
    ball.owner = best;
    // A fresh trap buys a short grace period before anyone can steal it.
    best.takeCd = 0.3;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
    ball.shot = false;
    ball.passTeam = -1;
    ball.lastTouch = best.team;
    state.possession = best.team;
    return events;
  }

  /** A defender close to the carrier wins the ball over a fraction of a
   * second; a lunge wins it almost at once. dt scales the chance per step. */
  function trySteals(dt) {
    const carrier = ball.owner;
    if (!carrier || carrier.takeCd > 0) return;
    for (const foe of players) {
      if (foe.team === carrier.team || foe.takeCd > 0) continue;
      const d = Math.hypot(foe.x - carrier.x, foe.y - carrier.y);
      const foeSpeed = Math.hypot(foe.vx, foe.vy);
      const lunging = foe.lungeT > 0;
      const reach = lunging ? 34 : 24;
      if (d < reach && (foeSpeed > 150 || lunging)) {
        // A carrier at full sprint is harder to dispossess.
        const carSpeed = Math.hypot(carrier.vx, carrier.vy);
        const rate = lunging ? 9 : carSpeed > 280 ? 0.5 : 1.2;
        if (random() < rate * dt) {
          ball.owner = foe;
          carrier.takeCd = PLAYER.takeCooldown;
          foe.takeCd = 0.2;
          ball.lastTouch = foe.team;
          state.possession = foe.team;
          return;
        }
      }
    }
  }

  /** A goalkeeper close to a fast shot parries it away from the goal. */
  function trySave() {
    if (!ball.shot || ball.owner || ball.z > 60) return 0;
    for (const gk of [players[0], players[5]]) {
      const dir = TEAMS[gk.team].attack;
      const lineX = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
      const headingAtGoal = dir === 1 ? ball.vx < -50 : ball.vx > 50;
      if (!headingAtGoal) continue;
      const distToLine = dir === 1 ? ball.x - lineX : lineX - ball.x;
      if (distToLine > 110 || distToLine < -GOAL.depth) continue;
      const d = Math.hypot(gk.x - ball.x, gk.y - ball.y);
      if (d < 36) {
        const away = dir === 1 ? 1 : -1;
        ball.vx = away * (220 + random() * 160);
        ball.vy = (random() - 0.5) * 420;
        ball.vz = 90 + random() * 90;
        ball.shot = false;
        ball.lastTouch = gk.team;
        gk.takeCd = 0.3;
        state.crowd = Math.min(1, state.crowd + 0.4);
        return EVENT_SAVE;
      }
    }
    return 0;
  }

  /** The nearest blue outfield player becomes the human's player. */
  function autoSwitch() {
    if (state.switchCd > 0) return;
    const blues = players.filter((p) => p.team === 0 && !p.isGK);
    blues.sort(
      (a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y),
    );
    const nearest = blues[0];
    if (ball.owner && ball.owner.team === 0 && !ball.owner.isGK) {
      state.controlled = ball.owner;
    } else if (nearest !== state.controlled) {
      const controlledD = Math.hypot(state.controlled.x - ball.x, state.controlled.y - ball.y);
      const nearestD = Math.hypot(nearest.x - ball.x, nearest.y - ball.y);
      if (nearestD < controlledD - 120) state.controlled = nearest;
    }
  }

  function updateConfetti(dt) {
    for (let i = state.confetti.length - 1; i >= 0; i -= 1) {
      const c = state.confetti[i];
      c.vy += 420 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.y > FIELD.height + 20) state.confetti.splice(i, 1);
    }
  }

  function step(dt, input) {
    let events = 0;
    state.elapsed += dt;
    if (state.switchCd > 0) state.switchCd -= dt;
    state.crowd = Math.max(0.18, state.crowd - dt * 0.06);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
    updateConfetti(dt);

    if (state.phase === PHASE_FULLTIME || state.phase === PHASE_PAUSED) return 0;

    if (state.phase === PHASE_TITLE) {
      // Attract mode: the AI plays both sides behind the title panel.
      updatePlayers({ players, ball, random }, dt, null);
      const result = updateBall(ball, dt);
      if (result && result.startsWith('goal')) {
        resetBall(ball);
        const fw = players[Math.floor(random() * 2) * 5 + 4];
        ball.owner = fw;
      } else if (result && result.startsWith('out')) {
        const gk = players[(result === 'out-0' ? 0 : 1) * 5];
        resetBall(ball);
        ball.owner = gk;
      }
      tryTraps();
      trySteals(dt);
      return 0;
    }

    if (state.phase === PHASE_GOAL) {
      state.goalTimer -= dt;
      if (state.goalTimer <= 0) {
        if (state.clock <= 0) return finishMatch();
        doKickoff(state.goalTeam === 0 ? 1 : 0);
        return EVENT_KICKOFF;
      }
      return 0;
    }

    // PHASE_PLAY.
    if (state.freezeT > 0) {
      state.freezeT -= dt;
      return 0;
    }
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      return finishMatch();
    }

    // The human's player.
    if (state.controlled && input) {
      moveControlled(state.controlled, input.vector.x, input.vector.y, input.sprinting(), dt);
    }
    updatePlayers({ players, ball, random }, dt, state.controlled);

    // The ball: goals, goal kicks, saves, traps, steals.
    const result = updateBall(ball, dt);
    if (result === 'goal-0') events |= onGoal(0);
    else if (result === 'goal-1') events |= onGoal(1);
    else if (result === 'out-0') events |= onOut(0);
    else if (result === 'out-1') events |= onOut(1);
    else events |= trySave();

    if (state.phase === PHASE_PLAY) {
      events |= tryTraps();
      trySteals(dt);
      // AI carriers decide what to do with the ball.
      const carrier = ball.owner;
      if (carrier && carrier.team === 1 && carrier.decideCd <= 0) {
        const action = decideCarrierAction(carrier, { players, ball, random });
        if (action && action.kind === 'shoot') events |= shootPlayer(carrier, action.power, action.aimY);
        else if (action && action.kind === 'pass') events |= passPlayer(carrier, action.target);
      }
      // A blue keeper with the ball plays it out after a beat.
      const blueGk = players[0];
      if (ball.owner === blueGk && blueGk.decideCd <= 0) {
        const target = bestPassTarget(blueGk);
        if (target) events |= passPlayer(blueGk, target);
        blueGk.decideCd = 1.2;
      }
      if (ball.owner) {
        state.stats.possTime[ball.owner.team] += dt;
        state.possession = ball.owner.team;
      }
      autoSwitch();
    }
    return events;
  }

  function clockText() {
    const total = Math.max(0, Math.ceil(state.clock));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  function resultText() {
    if (state.result === 'win') return 'AZURE FC WIN!';
    if (state.result === 'lose') return 'EMBER FC WIN';
    return 'DRAW';
  }

  return {
    state,
    random,
    startMatch,
    doKickoff,
    finishMatch,
    step,
    shootControlled,
    passControlled,
    lungeControlled,
    switchControlled,
    clockText,
    resultText,
  };
}
