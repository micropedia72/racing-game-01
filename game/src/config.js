// Sunset Ridge Grand Prix — every tuning number, colour and track point in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size. The race world itself is 2600x1700 units.

export const FIELD = { width: 1280, height: 720 };

/** The world the track lives in (camera shows a slice of it). */
export const WORLD = { width: 2600, height: 1700 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const TOTAL_LAPS = 3;

/** Half the drivable width of the asphalt, in world units. */
export const TRACK_HALF_WIDTH = 62;

/**
 * The circuit's control points, in world units, in driving order. The shape is the track's
 * signature: a long start straight, a fast right sweeper, a top straight with an S-curve, a
 * tight left hairpin, then a run back down to the line.
 */
export const TRACK_POINTS = [
  [500, 1250], [1200, 1250], [1900, 1220], [2250, 1080],
  [2400, 800], [2350, 480], [2100, 260], [1750, 200],
  [1450, 260], [1200, 160], [900, 220], [650, 350],
  [480, 520], [520, 780], [400, 1050],
];

/** How far apart, in world units, the sampled centreline points sit. */
export const TRACK_SAMPLE_STEP = 8;

export const CAR = {
  length: 44,
  width: 22,
  /** px/s^2 of forward pull at full throttle. */
  accel: 540,
  /** px/s^2 of braking. */
  brake: 980,
  /** Top speed on asphalt, px/s (about 235 km/h on the HUD). */
  maxSpeed: 430,
  /** Top speed in reverse, px/s. */
  reverseMax: 130,
  /** Steering at full lock, rad/s, before the speed falloff. */
  steerRate: 2.9,
  /** How fast sideways slide is pulled back to the heading (grip). */
  grip: 7.0,
  /** Grip while drifting hard: low enough that the tail steps out. */
  driftGrip: 2.1,
  /** Rolling drag, per second. */
  drag: 0.35,
};

/** The four drivers: the player plus three rivals. Each one is a different machine, not
 * just a different colour: top speed, launch, grip and drift behaviour all differ, so the
 * field drives differently and the race is decided in different places for each car.
 *  - YOU: balanced — quick everywhere.
 *  - MIRA: grips the corners — fastest through bends, slowest on the straight.
 *  - DANTE: fastest on the straights — but slides wide, so he brakes earliest.
 *  - LUNA: launches hardest off the line — quick out of slow corners. */
export const DRIVERS = [
  { name: 'YOU', number: 7, color: '#ff7a1a', dark: '#c85a08', skill: 1.0, isPlayer: true,
    topSpeed: 430, accel: 580, grip: 7.4, driftGrip: 2.2, steerRate: 2.9, style: 'stripe',
    trait: 'Balanced — quick everywhere' },
  { name: 'MIRA', number: 12, color: '#19c2b8', dark: '#0e8a83', skill: 0.90, isPlayer: false,
    topSpeed: 405, accel: 575, grip: 7.6, driftGrip: 2.6, steerRate: 3.1, style: 'round',
    trait: 'Grips the corners — fastest through bends' },
  { name: 'DANTE', number: 23, color: '#8b5cf6', dark: '#6a3fd4', skill: 0.94, isPlayer: false,
    topSpeed: 458, accel: 520, grip: 6.2, driftGrip: 1.6, steerRate: 2.7, style: 'wing',
    trait: 'Fastest on the straights — slides wide' },
  { name: 'LUNA', number: 41, color: '#a3e635', dark: '#7cb518', skill: 1.0, isPlayer: false,
    topSpeed: 420, accel: 615, grip: 7.0, driftGrip: 2.0, steerRate: 3.0, style: 'twin',
    trait: 'Launches hardest off the line' },
];

export const PALETTE = {
  backdrop: '#1a2418',
  grass: '#3f8f3a',
  grassDark: '#357a31',
  grassLight: '#4da346',
  sand: '#c9a86a',
  asphalt: '#3a3f47',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d43d2a',
  kerbWhite: '#f2f2f2',
  centreLine: '#f7d54d',
  startLine: '#f2f2f2',
  text: '#f4f6f0',
  muted: '#c8d2c2',
  panel: 'rgba(16, 22, 16, 0.88)',
  panelEdge: '#f7d54d',
  hudShadow: 'rgba(0, 0, 0, 0.55)',
  smoke: 'rgba(220, 220, 220, 0.5)',
  skid: 'rgba(20, 20, 20, 0.55)',
  speedLine: 'rgba(255, 255, 255, 0.35)',
  lightRed: '#e5322a',
  lightOff: '#4a1512',
  lightGreen: '#2fd94a',
  brakeLight: '#ff2d20',
  brakeZone: '#ff5a3c',
  tyre: '#151515',
  tyreRing: '#e8e8e8',
  tree: '#2c6b2a',
  treeLight: '#3f8f3a',
  trunk: '#6b4a2a',
  standRoof: '#d43d2a',
  standBase: '#5a4632',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-ridge.best-lap-ms';
