// The screenshot scenes behind ?shot=start|play|end. Each one plays the real race forward
// from a fresh grid for a fixed number of steps, the player's car steered by the same AI
// that drives the rivals, so the frame is what a short race really looks like and the same
// seed always gives the same frame.

import { STEP } from './config.js';
import { driveAI } from './ai.js';
import { angleDifference } from './physics.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, startCountdown, stepWorld } from './world.js';

const START_RACE_SECONDS = 0.8;
const PLAY_MAX_SECONDS = 40;
const PLAY_MIN_SECONDS = 12;
const END_LIMIT_SECONDS = 220;
const SAMPLE = STEP;

/** The player's car, driven by the rival AI, so the scenes need no human at the keys. */
function autopilotDrive(state, hot = false) {
  const player = state.player;
  return driveAI(player, state.track, player.progress, player.progress, undefined, hot);
}

/** Step the world `seconds` forward with the autopilot at the wheel. */
function simulate(state, seconds) {
  const steps = Math.round(seconds / SAMPLE);
  for (let index = 0; index < steps; index += 1) {
    stepWorld(state, autopilotDrive(state), null, SAMPLE);
    if (state.phase === PHASE_FINISHED) break;
  }
}

/**
 * Set `state` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best lap to show.
 */
export function stageShot(name, state) {
  startCountdown(state);
  if (name !== 'play' && name !== 'end') {
    // The start: lights out, GO, and the field launching off the line — a wide camera so
    // the whole circuit, the grid and the chequered line are in the one frame, close
    // enough that the four cars read as cars, not dots.
    state.zoomBoost = 1;
    simulate(state, 0.75 * 3 + START_RACE_SECONDS);
    state.cameraOverride = { x: 1340, y: 710, scale: 0.5 };
    return { screen: PHASE_RACING, best: 0 };
  }
  if (name === 'play') {
    // Mid-race: run to the hairpin, throw the car sideways through it on full lock so the
    // skid marks and smoke are in the frame, then let the autopilot gather it up again.
    // The camera zooms in for this shot so the cars — and the drift — fill the frame.
    state.zoomBoost = 1.3;
    const track = state.track;
    let hairpin = 0;
    let worstBend = 0;
    for (let i = 0; i < track.count; i += 1) {
      if (track.xs[i] < 700 && Math.abs(track.curvature[i]) > worstBend) {
        worstBend = Math.abs(track.curvature[i]);
        hairpin = i;
      }
    }
    const approach = (hairpin - 30 + track.count) % track.count;
    const steerDir = Math.sign(angleDifference(track.angle[hairpin], track.angle[(hairpin + 30) % track.count])) || 1;
    const maxSteps = Math.round(PLAY_MAX_SECONDS / SAMPLE);
    let driftStreak = 0;
    let sliding = false;
    let slideSteps = 0;
    let settleSteps = -1;
    for (let index = 0; index < maxSteps; index += 1) {
      let drive;
      if (settleSteps >= 0) {
        drive = autopilotDrive(state, true);
        settleSteps += 1;
        if (settleSteps > 12) break;
      } else if (sliding) {
        drive = { throttle: 1, brake: 0, steer: steerDir * 0.85 };
        slideSteps += 1;
        if (state.playerDrifting) driftStreak += 1;
        if (driftStreak > 12 || slideSteps > 30) {
          sliding = false;
          settleSteps = 0;
        }
      } else {
        drive = autopilotDrive(state, true);
        const dist = (approach - state.player.sample + track.count) % track.count;
        if (dist < 12) sliding = true;
      }
      stepWorld(state, drive, null, SAMPLE);
      if (index === Math.round(26 / SAMPLE) && !sliding && settleSteps < 0) break;
    }
    return { screen: PHASE_RACING, best: 0 };
  }
  // The end: the whole race, autopilot against the rivals, to the results panel.
  state.zoomBoost = 1;
  simulate(state, END_LIMIT_SECONDS);
  return { screen: state.phase === PHASE_FINISHED ? PHASE_FINISHED : PHASE_RACING, best: 0 };
}
