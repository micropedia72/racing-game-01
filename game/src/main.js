// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between five screens: title, countdown, racing, finished and paused.
//
// ?seed=N fixes the race. ?shot=start|play|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_PAUSED, PHASE_RACING, PHASE_TITLE, resetRace, startCountdown, stepWorld } from './world.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACING, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createWorld(createRandom(seed));
/** Debug handle: the live race state, readable from the console. */
window.__race = state;
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let pausedFrom = PHASE_TITLE;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function beginRace() {
    audio.unlock();
    startCountdown(state);
    screen = SCREEN_COUNTDOWN;
    announce('Lights out soon. Three laps of Sunset Ridge.');
  }

  function finishRace() {
    screen = SCREEN_FINISHED;
    const bestLapMs = Math.round(state.player.bestLap * 1000);
    if (bestLapMs > 0 && (best === 0 || bestLapMs < best)) {
      best = bestLapMs;
      saveBest(best);
    }
    announce(`Race finished. You finished ${state.results.positionText} in ${state.results.totalTime}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_FINISHED) beginRace();
      else if (screen === SCREEN_PAUSED) {
        screen = pausedFrom;
        announce('Racing.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_RACING || screen === SCREEN_COUNTDOWN) {
        pausedFrom = screen;
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = pausedFrom;
        announce('Racing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const wasFinished = state.phase === PHASE_FINISHED;
    stepWorld(state, input.drive(), audio);
    audio.engine(state.playerSpeed, input.drive().throttle, state.playerDrifting);
    if (state.phase === PHASE_FINISHED && !wasFinished) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACING) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACING)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_RACING || screen === SCREEN_COUNTDOWN)) {
      pausedFrom = screen;
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Ridge Grand Prix. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
