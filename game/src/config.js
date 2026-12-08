// Neon Cup Soccer — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle inside the stadium stands. Goals sit on its left/right edges. */
export const PITCH = { x: 96, y: 118, w: 1088, h: 484 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;

/** Goal mouth height and net depth behind the goal line. */
export const GOAL = { mouth: 156, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of playing time; the clock pauses for goal celebrations. */
export const MATCH_SECONDS = 120;

export const TEAMS = [
  { name: 'AZURE', short: 'AZU', color: '#2f7fe0', dark: '#1c5cb0', trim: '#cfe6ff', attack: 1 },
  { name: 'EMBER', short: 'EMB', color: '#e8542f', dark: '#b23a1d', trim: '#ffd9c2', attack: -1 },
];
/** Blue (team 0) attacks the right-hand goal; red (team 1) attacks the left. */
export const GOALKEEPER_COLOR = '#f2c94c';

export const PLAYER = {
  radius: 13,
  walk: 248,
  sprint: 338,
  accel: 1900,
  /** Seconds of sprinting from a full tank; regen per second while not sprinting. */
  staminaDrain: 26,
  staminaRegen: 15,
  /** Below this stamina the player runs slower. */
  tiredAt: 25,
  tiredFactor: 0.78,
  /** A tackle steals the ball when the tackler closes faster than this. */
  tackleSpeed: 300,
  /** Cooldown after losing or winning the ball before the same player can take it again. */
  takeCooldown: 0.35,
  /** Cooldown after kicking before the same player can kick again. */
  kickCooldown: 0.3,
};

export const BALL = {
  radius: 8,
  /** Rolling friction, exponential damping per second. */
  friction: 0.85,
  /** A ball slower than this can be trapped by a nearby player. */
  trapSpeed: 520,
  passSpeed: 430,
  shotMin: 520,
  shotMax: 980,
  /** Seconds to hold shoot for full power. */
  chargeTime: 0.7,
  /** Upward speed of a full-power shot; the ball's shadow stays on the ground. */
  liftMax: 300,
  gravity: 620,
};

export const AI = {
  /** Shoot when this close to the goal mouth centre (px). */
  shootRange: 320,
  /** Pass when an opponent is this close to the carrier (px). */
  pressRadius: 20,
  /** How far ahead a pass leads its receiver, in seconds. */
  passLead: 0.45,
  /** Goalkeeper's burst speed when diving for a shot. */
  gkDive: 470,
};

export const PALETTE = {
  backdrop: '#0b0e18',
  stands: '#141828',
  standLine: '#232840',
  pitchA: '#2f9e4f',
  pitchB: '#2a8f47',
  pitchEdge: '#1e6b34',
  line: '#eef3ea',
  net: '#dfe6ea',
  post: '#ffffff',
  ball: '#f4f6f0',
  ballMark: '#20242c',
  text: '#f2f5f7',
  muted: '#9aa3b2',
  gold: '#f2c94c',
  panel: '#171c2e',
  panelEdge: '#2b3350',
  banner: '#ffcf3d',
  confetti: ['#f2c94c', '#2f7fe0', '#e8542f', '#7be0a3', '#ffffff'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the last result is kept between visits (this browser only). */
export const RESULT_KEY = 'neon-cup-soccer.last';
