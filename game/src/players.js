// Teams, formations and the AI that drives every player the human does not.
// One file, one job: where players stand, how they move, and what the
// computer-controlled ones decide. The match rules live in world.js.
import { PITCH, PITCH_CX, PITCH_CY, GOAL, PLAYER, AI, TEAMS } from './config.js';

const FORMATION = [
  { role: 'GK', fx: 0.05, fy: 0.5 },
  { role: 'DF', fx: 0.2, fy: 0.26 },
  { role: 'DF', fx: 0.2, fy: 0.74 },
  { role: 'MF', fx: 0.4, fy: 0.5 },
  { role: 'FW', fx: 0.6, fy: 0.5 },
];
const NUMBERS = [1, 2, 4, 8, 9];

/** Home position for a formation slot, mirrored for the red team. */
function homeFor(team, slot) {
  const f = FORMATION[slot];
  const fx = team === 0 ? f.fx : 1 - f.fx;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + f.fy * PITCH.h };
}

export function createTeams() {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let slot = 0; slot < FORMATION.length; slot += 1) {
      const home = homeFor(team, slot);
      players.push({
        team,
        role: FORMATION[slot].role,
        num: NUMBERS[slot],
        isGK: FORMATION[slot].role === 'GK',
        x: home.x,
        y: home.y,
        vx: 0,
        vy: 0,
        stamina: 100,
        homeX: home.x,
        homeY: home.y,
        faceX: TEAMS[team].attack,
        faceY: 0,
        tx: home.x,
        ty: home.y,
        sprint: false,
        kickCd: 0,
        takeCd: 0,
        lungeT: 0,
        decideCd: 0,
        diveT: 0,
      });
    }
  }
  return players;
}

/** Put every player on its formation spot; the kickoff team's forward starts on the ball. */
export function resetPositions(players, kickoffTeam) {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = 100;
    p.kickCd = 0;
    p.takeCd = 0;
    p.lungeT = 0;
    p.decideCd = 0;
    p.diveT = 0;
    p.faceX = TEAMS[p.team].attack;
    p.faceY = 0;
  }
  const forward = players[kickoffTeam * 5 + 4];
  forward.x = PITCH_CX - TEAMS[kickoffTeam].attack * 26;
  forward.y = PITCH_CY;
  return forward;
}

function clampToPitch(p, dt) {
  const r = PLAYER.radius;
  if (p.isGK) {
    // A goalkeeper stays in the box in front of their own goal.
    const dir = TEAMS[p.team].attack;
    const lineX = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const minX = Math.min(lineX, lineX + dir * 120);
    const maxX = Math.max(lineX, lineX + dir * 120);
    p.x = Math.min(maxX, Math.max(minX, p.x));
    p.y = Math.min(PITCH_CY + GOAL.mouth / 2 + 70, Math.max(PITCH_CY - GOAL.mouth / 2 - 70, p.y));
  } else {
    p.x = Math.min(PITCH.x + PITCH.w - r, Math.max(PITCH.x + r, p.x));
    p.y = Math.min(PITCH.y + PITCH.h - r, Math.max(PITCH.y + r, p.y));
  }
}

/** Accelerate a player toward its target at its speed, then integrate. */
function moveToward(p, dt) {
  const dx = p.tx - p.x;
  const dy = p.ty - p.y;
  const dist = Math.hypot(dx, dy);
  const tired = p.stamina < PLAYER.tiredAt ? PLAYER.tiredFactor : 1;
  // A diving goalkeeper bursts faster than any outfield sprint.
  const baseSpeed =
    p.isGK && p.diveT > 0 ? AI.gkDive : p.sprint && p.stamina > 0 ? PLAYER.sprint : PLAYER.walk;
  const maxSpeed = baseSpeed * tired;
  let wantX = 0;
  let wantY = 0;
  if (dist > 4) {
    wantX = (dx / dist) * maxSpeed;
    wantY = (dy / dist) * maxSpeed;
  }
  p.vx += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, wantX - p.vx));
  p.vy += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, wantY - p.vy));
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 24) {
    p.faceX = p.vx / speed;
    p.faceY = p.vy / speed;
  }
  if (p.sprint && speed > 120) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  else p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegen * dt);
  if (p.kickCd > 0) p.kickCd -= dt;
  if (p.takeCd > 0) p.takeCd -= dt;
  if (p.lungeT > 0) p.lungeT -= dt;
  if (p.decideCd > 0) p.decideCd -= dt;
  if (p.diveT > 0) p.diveT -= dt;
  clampToPitch(p, dt);
}

/** Push overlapping players apart so the pack never collapses into one dot. */
function separate(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function nearestOpponent(player, players) {
  let best = null;
  let bestD = Infinity;
  for (const other of players) {
    if (other.team === player.team) continue;
    const d = Math.hypot(other.x - player.x, other.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return { player: best, dist: bestD };
}

function goalX(team) {
  // The goal this team attacks.
  return TEAMS[team].attack === 1 ? PITCH.x + PITCH.w : PITCH.x;
}

function ownGoalX(team) {
  return TEAMS[team].attack === 1 ? PITCH.x : PITCH.x + PITCH.w;
}

/** The teammate a carrier should pass to: forward progress plus space. */
function bestPassTarget(carrier, world) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== carrier.team || mate === carrier) continue;
    const forward = (mate.x - carrier.x) * TEAMS[carrier.team].attack;
    const open = nearestOpponent(mate, world.players).dist;
    const score = forward * 2.8 + open - Math.hypot(mate.x - carrier.x, mate.y - carrier.y) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * What an AI player wants to do this step: a target to run to, whether to
 * sprint, and (for the ball carrier only) a kick decision. Returns null for
 * a carrier that should keep dribbling.
 */
export function decideCarrierAction(carrier, world) {
  if (carrier.decideCd > 0) return null;
  // A goalkeeper with the ball distributes it, never dribbles upfield.
  if (carrier.isGK) {
    const target = bestPassTarget(carrier, world);
    if (target) {
      carrier.decideCd = 0.7;
      return { kind: 'pass', target };
    }
    return null;
  }
  const ball = world.ball;
  const gx = goalX(carrier.team);
  const dx = gx - carrier.x;
  const dy = PITCH_CY - carrier.y;
  const dist = Math.hypot(dx, dy);
  // How wide the shot is: 0 dead-centre, near PI/2 from the corner. The
  // absolute direction would read PI for a team attacking left, so the
  // angle is measured from the horizontal, not from the compass.
  const angle = Math.atan2(Math.abs(dy), Math.abs(dx));
  const pressure = nearestOpponent(carrier, world.players).dist;
  // Shoot when close with a workable angle; the further out, the harder the hit.
  if (dist < AI.shootRange && angle < 1.05) {
    carrier.decideCd = 0.7;
    const power = Math.min(1, 0.55 + dist / 420);
    const aimY = PITCH_CY + (carrier.y > PITCH_CY ? -1 : 1) * (GOAL.mouth * 0.22) * (0.5 + world.random() * 0.5);
    return { kind: 'shoot', power, aimY };
  }
  // Pass when pressed: pick the teammate with the best mix of forward progress and space.
  if (pressure < AI.pressRadius) {
    const target = bestPassTarget(carrier, world);
    if (target) {
      carrier.decideCd = 0.7;
      return { kind: 'pass', target };
    }
  }
  return null;
}

function think(player, world, controlled) {
  const ball = world.ball;
  const players = world.players;
  const attack = TEAMS[player.team].attack;
  const carrier = ball.owner;
  const myBall = carrier !== null && carrier.team === player.team;
  const oppBall = carrier !== null && carrier.team !== player.team;

  if (player.isGK) {
    // Track the ball along the line; dive when a shot is flying at the goal.
    // The keeper is fast but not instant: a well-placed corner beats the dive.
    const lineX = ownGoalX(player.team);
    const diving =
      ball.owner === null &&
      ball.shot &&
      Math.sign(ball.vx) === -attack &&
      Math.abs(ball.vx) > 380 &&
      Math.abs(ball.x - lineX) < 340;
    player.tx = lineX + attack * 26;
    player.ty = Math.min(PITCH_CY + GOAL.mouth / 2 + 40, Math.max(PITCH_CY - GOAL.mouth / 2 - 40, ball.y));
    player.sprint = diving;
    player.diveT = diving ? 0.25 : player.diveT;
    return;
  }

  if (carrier === player) {
    // Dribble at the goal, steering around the nearest opponent.
    const gx = goalX(player.team);
    let tx = gx;
    let ty = PITCH_CY + (player.y - PITCH_CY) * 0.35;
    const foe = nearestOpponent(player, players);
    if (foe.player && foe.dist < 60) {
      const side = player.y < foe.player.y ? -1 : 1;
      ty += side * 70;
    }
    player.tx = tx;
    player.ty = ty;
    // A carrier with the ball runs at the goal; stamina is the only brake.
    player.sprint = true;
    return;
  }

  if (myBall) {
    // Support: hold a shifted formation spot, spread off the carrier.
    const shift = 0.35;
    player.tx = player.homeX + (ball.x - player.homeX) * shift;
    player.ty = player.homeY + (ball.y - player.homeY) * shift;
    const cd = Math.hypot(carrier.x - player.x, carrier.y - player.y);
    if (cd < 70) {
      player.tx += (player.x - carrier.x) * 0.8;
      player.ty += (player.y - carrier.y) * 0.8;
    }
    player.sprint = false;
    return;
  }

  if (oppBall) {
    // Press with the nearest one; the rest drop goal-side.
    const sorted = players
      .filter((p) => p.team === player.team && !p.isGK && p !== controlled)
      .sort((a, b) => Math.hypot(a.x - carrier.x, a.y - carrier.y) - Math.hypot(b.x - carrier.x, b.y - carrier.y));
    const pressing = sorted[0] === player;
    if (pressing) {
      player.tx = carrier.x + carrier.vx * 0.25;
      player.ty = carrier.y + carrier.vy * 0.25;
      player.sprint = true;
    } else {
      const gx = ownGoalX(player.team);
      player.tx = (ball.x + gx) / 2 + (player.homeX - PITCH_CX) * 0.35;
      player.ty = (ball.y + PITCH_CY) / 2 + (player.homeY - PITCH_CY) * 0.35;
      player.sprint = false;
    }
    return;
  }

  // Loose ball: the nearest AI player chases it, unless the human is closer to it.
  const d = Math.hypot(ball.x - player.x, ball.y - player.y);
  let closest = true;
  for (const mate of players) {
    if (mate.team !== player.team || mate.isGK || mate === player) continue;
    if (Math.hypot(ball.x - mate.x, ball.y - mate.y) < d - 10) closest = false;
  }
  if (controlled && controlled.team === player.team) {
    const dc = Math.hypot(ball.x - controlled.x, ball.y - controlled.y);
    if (dc < d - 60) closest = false;
  }
  if (closest) {
    player.tx = ball.x + ball.vx * 0.18;
    player.ty = ball.y + ball.vy * 0.18;
    player.sprint = true;
  } else {
    player.tx = player.homeX + (ball.x - player.homeX) * 0.2;
    player.ty = player.homeY + (ball.y - player.homeY) * 0.2;
    player.sprint = false;
  }
}

/** Move every player except the human-controlled one, by their AI. */
export function updatePlayers(world, dt, controlled) {
  for (const p of world.players) {
    if (p === controlled) continue;
    think(p, world, controlled);
    moveToward(p, dt);
  }
  separate(world.players);
}

/** Move the human-controlled player from the input vector. */
export function moveControlled(player, vx, vy, sprint, dt) {
  const tired = player.stamina < PLAYER.tiredAt ? PLAYER.tiredFactor : 1;
  const maxSpeed = (sprint && player.stamina > 0 ? PLAYER.sprint : PLAYER.walk) * tired;
  const wantX = vx * maxSpeed;
  const wantY = vy * maxSpeed;
  player.sprint = sprint && (vx !== 0 || vy !== 0);
  player.vx += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, wantX - player.vx));
  player.vy += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, wantY - player.vy));
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 24) {
    player.faceX = player.vx / speed;
    player.faceY = player.vy / speed;
  }
  if (player.sprint && speed > 120) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  else player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
  if (player.kickCd > 0) player.kickCd -= dt;
  if (player.takeCd > 0) player.takeCd -= dt;
  if (player.lungeT > 0) player.lungeT -= dt;
  if (player.decideCd > 0) player.decideCd -= dt;
  clampToPitch(player, dt);
}
