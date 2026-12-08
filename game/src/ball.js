// The ball: rolling friction, shots that rise off the ground, posts, walls and
// the goal line. The ball either belongs to a player (dribbling at their feet)
// or flies free. One file, one job: where the ball goes.
import { PITCH, PITCH_CY, GOAL, BALL } from './config.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH_CY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
    lastTouch: -1,
    /** True while a shot is flying (a goalkeeper save counts from it). */
    shot: false,
    /** The team that last passed it, for completed-pass stats. */
    passTeam: -1,
    trail: [],
  };
}

export function resetBall(ball) {
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH_CY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = -1;
  ball.shot = false;
  ball.passTeam = -1;
  ball.trail.length = 0;
}

/** Kick the ball free: angle in radians, power in px/s, lift as upward speed. */
export function kickBall(ball, player, angle, power, lift) {
  ball.owner = null;
  ball.vx = Math.cos(angle) * power;
  ball.vy = Math.sin(angle) * power;
  ball.vz = lift;
  ball.lastTouch = player.team;
  ball.shot = lift > 60 || power > BALL.shotMin;
  ball.passTeam = -1;
}

function postBounce(ball, postX, postY) {
  const dx = ball.x - postX;
  const dy = ball.y - postY;
  const dist = Math.hypot(dx, dy);
  const min = BALL.radius + 5;
  if (dist > 0.01 && dist < min) {
    const nx = dx / dist;
    const ny = dy / dist;
    const into = ball.vx * nx + ball.vy * ny;
    if (into < 0) {
      ball.vx -= 2 * into * nx;
      ball.vy -= 2 * into * ny;
      ball.vx *= 0.7;
      ball.vy *= 0.7;
    }
    ball.x = postX + nx * min;
    ball.y = postY + ny * min;
    return true;
  }
  return false;
}

/**
 * One fixed step. Returns 'goal-0' / 'goal-1' when the ball crosses a goal
 * line inside the mouth (the number is the scoring team), 'out-0' / 'out-1'
 * when it crosses outside the mouth (the number is the team whose goal kick
 * it is), or null.
 */
export function updateBall(ball, dt) {
  if (ball.owner) {
    // Dribbling: the ball rides just ahead of its owner's feet.
    const o = ball.owner;
    ball.x = o.x + o.faceX * 20;
    ball.y = o.y + o.faceY * 20;
    ball.z = 0;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.vz = 0;
    return null;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 70 ? -ball.vz * 0.45 : 0;
    }
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 7) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }

  // Top and bottom walls bounce; the goal lines are open.
  if (ball.y < PITCH.y + BALL.radius) {
    ball.y = PITCH.y + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.6;
  } else if (ball.y > PITCH.y + PITCH.h - BALL.radius) {
    ball.y = PITCH.y + PITCH.h - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.6;
  }

  // The posts at each end of the mouth.
  const top = PITCH_CY - GOAL.mouth / 2;
  const bottom = PITCH_CY + GOAL.mouth / 2;
  postBounce(ball, PITCH.x, top);
  postBounce(ball, PITCH.x, bottom);
  postBounce(ball, PITCH.x + PITCH.w, top);
  postBounce(ball, PITCH.x + PITCH.w, bottom);

  // Goal lines.
  if (ball.x < PITCH.x - GOAL.depth) {
    if (ball.y > top && ball.y < bottom) return 'goal-1';
    return 'out-0';
  }
  if (ball.x > PITCH.x + PITCH.w + GOAL.depth) {
    if (ball.y > top && ball.y < bottom) return 'goal-0';
    return 'out-1';
  }
  return null;
}
