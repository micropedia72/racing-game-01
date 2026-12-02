// The cars themselves: where they start on the grid, how far along the track each one has
// travelled, which lap that means, and who is winning. Progress is the single number the
// race is decided by: laps times track length, plus the distance along the current lap.

import { CAR, DRIVERS, TOTAL_LAPS } from './config.js';
import { pointAtDistance } from './track.js';

/** A fresh car for a driver, placed on the grid behind the start line. */
export function createCar(driver, gridSlot, track) {
  const row = Math.floor(gridSlot / 2);
  const side = gridSlot % 2 === 0 ? -1 : 1;
  // Grid slots sit behind the line: each row 70 units back, staggered across the road.
  const back = 46 + row * 72;
  const spot = pointAtDistance(track, -back);
  const nx = Math.cos(spot.angle + Math.PI / 2);
  const ny = Math.sin(spot.angle + Math.PI / 2);
  return {
    driver,
    x: spot.x + nx * side * 30,
    y: spot.y + ny * side * 30,
    angle: spot.angle,
    vx: 0,
    vy: 0,
    // Lap 0 until the car crosses the line to start lap 1; the sample is the grid spot's
    // own, so the first progress update adds (almost) nothing.
    sample: spot.index,
    lap: 0,
    progress: -back,
    lapStartTime: 0,
    lapTimes: [],
    bestLap: Infinity,
    finished: false,
    finishTime: 0,
    lineOffset: 0,
    wobble: 0,
    lastSkid: null,
    braking: false,
  };
}

/** The four cars for a race: the player on pole, rivals behind, in grid order. */
export function createCars(track) {
  return DRIVERS.map((driver, index) => createCar(driver, index, track));
}

/**
 * Refresh a car's lap and progress from its nearest centreline sample. Progress is
 * accumulated from the sample-to-sample change (with the wrap at the line handled), so a
 * car sitting on the grid behind the line correctly counts as a few units short of lap one.
 * Returns true when the car just crossed the line forward into a new lap.
 */
export function updateCarProgress(car, track, sampleIndex) {
  const n = track.count;
  const prev = car.sample;
  let delta = sampleIndex - prev;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  car.sample = sampleIndex;
  car.progress += delta * (track.length / n);
  const lap = Math.floor(car.progress / track.length) + 1;
  const crossed = lap > car.lap;
  car.lap = lap;
  return crossed;
}

/** Rank the cars by progress (finished cars first, by finish time), most ahead first. */
export function rankCars(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

/** 1-based position of `car` among the field, from its progress. */
export function positionOf(car, cars) {
  return rankCars(cars).indexOf(car) + 1;
}

/** Ordinal text for a position: 1st, 2nd, 3rd, 4th. */
export function ordinal(position) {
  if (position === 1) return '1st';
  if (position === 2) return '2nd';
  if (position === 3) return '3rd';
  return `${position}th`;
}

/** True once the car has crossed the line after its last lap. */
export function hasFinished(car) {
  return car.lap > TOTAL_LAPS;
}

/** Car length in world units, for the renderer. */
export function carLength() {
  return CAR.length;
}
