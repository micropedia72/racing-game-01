// The race itself: the state machine (title → countdown → racing → finished), the cars'
// progress, lap times, skid marks and smoke. One `step` moves everything one fixed tick;
// the renderer only ever reads this state, it never changes it.

import { STEP, TOTAL_LAPS, WORLD } from './config.js';
import { buildTrack, nearestSample } from './track.js';
import { stepCar, rearWheelPositions } from './physics.js';
import { driveAI, seedRival } from './ai.js';
import { createCars, hasFinished, ordinal, positionOf, rankCars, updateCarProgress } from './cars.js';

/** Seconds each start light stays lit before the next one. */
const LIGHT_SECONDS = 0.75;
/** Seconds the race keeps running after the player finishes, before the results show. */
const FINISH_HOLD_SECONDS = 1.6;
/** Skid-mark segments kept at once; older ones are dropped. */
const MAX_SKID_MARKS = 1400;
/** Smoke puffs kept at once. */
const MAX_SMOKE = 320;

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';
export const PHASE_PAUSED = 'paused';

/** Format seconds as M:SS.mmm. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function createWorld(random) {
  const track = buildTrack();
  const state = {
    track,
    random,
    cars: createCars(track),
    skidMarks: [],
    smoke: [],
    grassBlobs: [],
    phase: PHASE_TITLE,
    raceTime: 0,
    countdownT: 0,
    lastLight: -1,
    finishHold: 0,
    lapFlash: null,
    results: null,
    playerDrifting: false,
    playerOffTrack: false,
    playerSpeed: 0,
    pausedFrom: null,
  };
  // Deterministic patches of darker and lighter grass, drawn under the track.
  for (let i = 0; i < 110; i += 1) {
    state.grassBlobs.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      r: 40 + random() * 130,
      shade: random() < 0.5 ? 'dark' : 'light',
    });
  }
  // Trackside dressing, all clear of the asphalt: trees, tyre stacks outside the corners
  // and a grandstand along the start straight, so the circuit reads as a place, not a
  // line on a lawn. Positions are seeded, so every run draws the same circuit.
  state.trees = [];
  for (let i = 0; i < 60 && state.trees.length < 24; i += 1) {
    const x = 80 + random() * (WORLD.width - 160);
    const y = 80 + random() * (WORLD.height - 160);
    if (x > 1750 && x < 2310 && y > 1400 && y < 1490) continue; // grandstand
    if (nearestSample(track, x, y, 0).distance < track.halfWidth + 100) continue;
    state.trees.push({ x, y, r: 26 + random() * 22 });
  }
  state.tyreStacks = [];
  for (const [x, y] of [[300, 780], [2450, 500], [2100, 1300], [700, 1500]]) {
    if (nearestSample(track, x, y, 0).distance > track.halfWidth + 50) {
      state.tyreStacks.push({ x, y });
    }
  }
  state.grandstand = { x: 1750, y: 1400, w: 560, h: 90 };
  for (const car of state.cars) {
    if (!car.driver.isPlayer) seedRival(car, random);
  }
  state.player = state.cars[0];
  return state;
}

/** Put every car back on the grid and clear the marks, smoke and times. */
export function resetRace(state, random) {
  const cars = createCars(state.track);
  state.cars = cars;
  state.player = cars[0];
  for (const car of cars) {
    if (!car.driver.isPlayer) seedRival(car, random);
  }
  state.skidMarks = [];
  state.smoke = [];
  state.raceTime = 0;
  state.countdownT = 0;
  state.lastLight = -1;
  state.finishHold = 0;
  state.lapFlash = null;
  state.results = null;
  state.playerDrifting = false;
  state.playerOffTrack = false;
  state.playerSpeed = 0;
}

export function startCountdown(state) {
  resetRace(state, state.random);
  state.phase = PHASE_COUNTDOWN;
}

function addSkidMark(state, car, wheel) {
  if (car.lastSkid) {
    state.skidMarks.push({
      x1: car.lastSkid.x,
      y1: car.lastSkid.y,
      x2: wheel.x,
      y2: wheel.y,
      life: 1,
    });
    if (state.skidMarks.length > MAX_SKID_MARKS) state.skidMarks.splice(0, state.skidMarks.length - MAX_SKID_MARKS);
  }
  car.lastSkid = wheel;
}

function addSmoke(state, x, y) {
  const random = state.random;
  state.smoke.push({
    x,
    y,
    vx: (random() - 0.5) * 24,
    vy: (random() - 0.5) * 24 - 12,
    life: 1,
    size: 7 + random() * 7,
  });
  if (state.smoke.length > MAX_SMOKE) state.smoke.splice(0, state.smoke.length - MAX_SMOKE);
}

/** Which start light is lit (0, 1, 2), or 3 once all three are out and the race is on. */
export function lightsLit(state) {
  if (state.phase === PHASE_RACING || state.phase === PHASE_FINISHED) return 3;
  if (state.phase !== PHASE_COUNTDOWN) return 0;
  return Math.min(3, Math.floor(state.countdownT / LIGHT_SECONDS) + 1);
}

function recordLapCrossing(state, car, crossed) {
  if (!crossed) return;
  if (car.lap === 1) {
    // First crossing is the start of lap 1, not a lap time. No flash here: the GO!
    // banner is already on screen for the first second of the race.
    car.lapStartTime = state.raceTime;
    return;
  }
  const lapTime = state.raceTime - car.lapStartTime;
  car.lapTimes.push(lapTime);
  if (lapTime < car.bestLap) car.bestLap = lapTime;
  car.lapStartTime = state.raceTime;
  if (car.driver.isPlayer) {
    if (car.lap <= TOTAL_LAPS) state.lapFlash = { text: `LAP ${car.lap}/${TOTAL_LAPS}`, until: state.raceTime + 2 };
    else state.lapFlash = { text: 'FINISH!', until: state.raceTime + 2 };
  }
}

function buildResults(state) {
  const ranked = rankCars(state.cars);
  const player = state.player;
  const standings = ranked.map((car, index) => ({
    name: car.driver.name,
    number: car.driver.number,
    color: car.driver.color,
    time: car.finished ? formatTime(car.finishTime) : `+${((ranked[0].progress - car.progress) / 300).toFixed(2)}s`,
    // Gap to the winner in seconds (null for the winner): a photo finish shows as a
    // tiny gap, never as two identical totals.
    gap: car.finished && index > 0 && ranked[0].finished
      ? car.finishTime - ranked[0].finishTime
      : null,
  }));
  state.results = {
    position: positionOf(player, state.cars),
    positionText: ordinal(positionOf(player, state.cars)),
    totalTime: formatTime(player.finishTime),
    bestLap: formatTime(player.bestLap),
    lapTimes: player.lapTimes.map(formatTime),
    standings,
  };
}

/**
 * Advance the race one fixed step. `drive` is the player's input; `audio` may be null (the
 * screenshot scenes run silent). Returns nothing; the state carries everything.
 */
export function stepWorld(state, drive, audio, dt = STEP) {
  if (state.phase === PHASE_COUNTDOWN) {
    state.countdownT += dt;
    const lit = lightsLit(state);
    if (lit !== state.lastLight) {
      state.lastLight = lit;
      if (audio) audio.countBeep(lit >= 3);
    }
    if (state.countdownT >= LIGHT_SECONDS * 3) {
      state.phase = PHASE_RACING;
      state.raceTime = 0;
      for (const car of state.cars) car.lapStartTime = 0;
    }
    return;
  }
  if (state.phase !== PHASE_RACING) return;

  state.raceTime += dt;
  const playerProgress = state.player.progress;

  for (const car of state.cars) {
    const near = nearestSample(state.track, car.x, car.y, car.sample);
    const offTrack = near.distance > state.track.halfWidth + 6;
    let input;
    if (car.driver.isPlayer) input = drive;
    else if (car.finished) input = { throttle: 0.35, brake: 0, steer: driveAI(car, state.track, car.progress, playerProgress).steer };
    else input = driveAI(car, state.track, car.progress, playerProgress);
    const result = stepCar(car, input, dt, state.track, offTrack);
    car.braking = result.braking;
    const crossed = updateCarProgress(car, state.track, near.index);
    recordLapCrossing(state, car, crossed);
    if (!car.finished && hasFinished(car)) {
      car.finished = true;
      car.finishTime = state.raceTime;
      if (car.driver.isPlayer && audio) audio.fanfare();
    }
    if (car.driver.isPlayer) {
      state.playerDrifting = result.drifting;
      state.playerOffTrack = result.offTrack;
      state.playerSpeed = result.speed;
    }
    // Drifting leaves a pair of skid marks and a puff of smoke from the rear wheels.
    if (result.drifting) {
      const wheels = rearWheelPositions(car);
      addSkidMark(state, car, wheels[0]);
      addSkidMark(state, car, wheels[1]);
      if (state.random() < 0.6) addSmoke(state, wheels[0].x, wheels[0].y);
    } else {
      car.lastSkid = null;
    }
  }

  // Skid marks fade slowly; smoke drifts up and thins out.
  for (const mark of state.skidMarks) mark.life -= dt * 0.03;
  while (state.skidMarks.length > 0 && state.skidMarks[0].life <= 0) state.skidMarks.shift();
  for (const puff of state.smoke) {
    puff.life -= dt * 1.1;
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
    puff.size += dt * 14;
  }
  state.smoke = state.smoke.filter((puff) => puff.life > 0);

  if (state.lapFlash && state.raceTime > state.lapFlash.until) state.lapFlash = null;

  if (state.player.finished) {
    state.finishHold += dt;
    if (state.finishHold >= FINISH_HOLD_SECONDS && state.phase === PHASE_RACING) {
      state.phase = PHASE_FINISHED;
      buildResults(state);
    }
  }
}
