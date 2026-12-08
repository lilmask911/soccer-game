// Keyboard and pointer input. Held keys give a steering vector; one-shot presses
// (confirm, pass, shoot, switch, pause, restart, mute) are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost and
// never counted twice. Shooting charges while Space is held and fires on release.
export const ACTION_CONFIRM = 1;
export const ACTION_PASS = 2;
export const ACTION_PAUSE = 4;
export const ACTION_SWITCH = 8;
export const ACTION_RESTART = 16;
export const ACTION_MUTE = 32;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SHOOT = new Set(['Space', 'KeyK']);
const PASS = new Set(['KeyX', 'KeyJ']);
const SWITCH = new Set(['Tab', 'KeyQ']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;
  let shootPressedAt = 0;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) {
        shootHeld = true;
        shootPressedAt = performance.now();
      }
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SWITCH.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWITCH;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (SPRINT.has(event.code)) {
      held.add(event.code);
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (SHOOT.has(event.code)) shootHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    shootHeld = false;
  });
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    target.__click = { x: event.clientX, y: event.clientY };
  });

  function has(set) {
    for (const code of set) if (held.has(code)) return true;
    return false;
  }

  return {
    /** Steering vector, -1..1 on each axis, from the held movement keys. */
    vector() {
      const x = (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0);
      const y = (has(DOWN) ? 1 : 0) - (has(UP) ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    sprinting() {
      return has(SPRINT);
    },
    /** True while the shoot key is held, for the charge bar. */
    charging() {
      return shootHeld;
    },
    /** Seconds the shoot key has been held (0 when not held). */
    chargeSeconds() {
      return shootHeld ? (performance.now() - shootPressedAt) / 1000 : 0;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last pointer click on the canvas, if any (consumed on read). */
    takeClick() {
      const click = target.__click ?? null;
      target.__click = null;
      return click;
    },
  };
}
