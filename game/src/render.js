// Drawing only: the world's state and the current screen in, pixels out. A camera follows
// the player's car (pulling back a little as it goes faster, shaking a little at top speed),
// the track is painted from its sampled centreline, and the HUD and panels sit on top.
// Text that holds a number is rebuilt only when the number changes, so a frame allocates
// almost nothing.

import { FIELD, FONT, PALETTE, TOTAL_LAPS, WORLD } from './config.js';
import { formatTime } from './world.js';
import { drawHud } from './hud.js';
import { CAR } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_FINISHED = 'finished';
export const SCREEN_PAUSED = 'paused';

/** Kerb blocks are drawn where the road bends harder than this (radians per unit). */
const KERB_CURVATURE = 0.0016;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let kerbCache = null;
  let kerbTrack = null;
  const bestLabel = cachedLabel('Best lap ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.fitScale = Math.min(width / FIELD.width, height / FIELD.height);
    view.fitX = (width - FIELD.width * view.fitScale) / 2;
    view.fitY = (height - FIELD.height * view.fitScale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = '700') {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  /** Red/white kerb blocks along both edges of the bends, computed once per track. */
  function kerbBlocks(track) {
    if (kerbTrack === track && kerbCache) return kerbCache;
    const blocks = [];
    const n = track.count;
    for (let i = 0; i < n; i += 1) {
      if (Math.abs(track.curvature[i]) < KERB_CURVATURE) continue;
      for (const side of [-1, 1]) {
        const nx = Math.cos(track.angle[i] + Math.PI / 2) * side;
        const ny = Math.sin(track.angle[i] + Math.PI / 2) * side;
        const j = (i + 2) % n;
        blocks.push({
          x1: track.xs[i] + nx * track.halfWidth,
          y1: track.ys[i] + ny * track.halfWidth,
          x2: track.xs[j] + nx * track.halfWidth,
          y2: track.ys[j] + ny * track.halfWidth,
          color: Math.floor(i / 6) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite,
        });
      }
    }
    kerbCache = blocks;
    kerbTrack = track;
    return blocks;
  }

  function drawGrass(state) {
    context.fillStyle = PALETTE.grass;
    // Far beyond the world so the camera never shows the backdrop at the edges.
    context.fillRect(-1400, -1400, WORLD.width + 2800, WORLD.height + 2800);
    for (const blob of state.grassBlobs) {
      context.fillStyle = blob.shade === 'dark' ? PALETTE.grassDark : PALETTE.grassLight;
      context.beginPath();
      context.ellipse(blob.x, blob.y, blob.r, blob.r * 0.6, blob.r % 3, 0, Math.PI * 2);
      context.fill();
    }
    // Sand traps outside the hairpin and the fast sweeper.
    context.fillStyle = PALETTE.sand;
    context.beginPath();
    context.ellipse(380, 560, 150, 90, 0.5, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(2280, 950, 170, 80, -0.4, 0, Math.PI * 2);
    context.fill();
  }

  function strokeCentreline(track, width, color) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.beginPath();
    for (let i = 0; i <= track.count; i += 1) {
      const idx = i % track.count;
      if (i === 0) context.moveTo(track.xs[idx], track.ys[idx]);
      else context.lineTo(track.xs[idx], track.ys[idx]);
    }
    context.closePath();
    context.stroke();
  }

  function drawStartLine(track) {
    const angle = track.angle[0];
    const nx = Math.cos(angle + Math.PI / 2);
    const ny = Math.sin(angle + Math.PI / 2);
    const fx = Math.cos(angle);
    const fy = Math.sin(angle);
    const cols = 8;
    const rows = 2;
    const cellW = (track.halfWidth * 2) / cols;
    const cellH = 12;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const across = -track.halfWidth + c * cellW;
        const along = r * cellH - cellH;
        const cx = track.xs[0] + fx * along + nx * across;
        const cy = track.ys[0] + fy * along + ny * across;
        context.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f2f2f2';
        context.save();
        context.translate(cx + (fx * cellH) / 2 + (nx * cellW) / 2, cy + (fy * cellH) / 2 + (ny * cellW) / 2);
        context.rotate(angle);
        context.fillRect(-cellH / 2, -cellW / 2, cellH, cellW);
        context.restore();
      }
    }
  }

  function drawTrack(state) {
    const track = state.track;
    // White edge, then asphalt, then the dashed centre line.
    strokeCentreline(track, track.halfWidth * 2 + 10, PALETTE.asphaltEdge);
    strokeCentreline(track, track.halfWidth * 2, PALETTE.asphalt);
    context.save();
    context.setLineDash([26, 34]);
    strokeCentreline(track, 3, PALETTE.centreLine);
    context.restore();
    // Kerbs on the bends.
    context.lineCap = 'butt';
    for (const block of kerbBlocks(track)) {
      context.strokeStyle = block.color;
      context.lineWidth = 10;
      context.beginPath();
      context.moveTo(block.x1, block.y1);
      context.lineTo(block.x2, block.y2);
      context.stroke();
    }
    drawStartLine(track);
    // Skid marks, fading with age.
    for (const mark of state.skidMarks) {
      context.strokeStyle = `rgba(20, 20, 20, ${0.55 * mark.life})`;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(mark.x1, mark.y1);
      context.lineTo(mark.x2, mark.y2);
      context.stroke();
    }
    // Smoke puffs.
    for (const puff of state.smoke) {
      context.fillStyle = `rgba(220, 220, 220, ${0.45 * puff.life})`;
      context.beginPath();
      context.arc(puff.x, puff.y, puff.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCar(car) {
    const len = CAR.length;
    const wid = CAR.width;
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Wheels.
    context.fillStyle = '#141414';
    context.fillRect(-len * 0.32, -wid / 2 - 3, 12, 6);
    context.fillRect(len * 0.28, -wid / 2 - 3, 12, 6);
    context.fillRect(-len * 0.32, wid / 2 - 3, 12, 6);
    context.fillRect(len * 0.28, wid / 2 - 3, 12, 6);
    // Body: nose, cockpit, spoiler, stripe — the silhouette that tells cars apart.
    context.fillStyle = car.driver.color;
    context.beginPath();
    context.roundRect(-len / 2, -wid / 2, len, wid, 6);
    context.fill();
    context.fillStyle = car.driver.dark;
    context.beginPath();
    context.moveTo(len / 2, -wid / 2 + 4);
    context.lineTo(len / 2 + 7, -4);
    context.lineTo(len / 2 + 7, 4);
    context.lineTo(len / 2, wid / 2 - 4);
    context.closePath();
    context.fill();
    context.fillStyle = '#1d2733';
    context.beginPath();
    context.roundRect(-4, -wid / 2 + 5, 14, wid - 10, 4);
    context.fill();
    context.fillStyle = car.driver.dark;
    context.fillRect(-len / 2 - 3, -wid / 2 - 1, 5, wid + 2);
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    context.fillRect(-len / 2 + 4, -2, len - 14, 4);
    // Headlights.
    context.fillStyle = '#ffe9a8';
    context.beginPath();
    context.arc(len / 2 + 3, -6, 2.4, 0, Math.PI * 2);
    context.arc(len / 2 + 3, 6, 2.4, 0, Math.PI * 2);
    context.fill();
    // Number on the roof, readable from above.
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(-1, 0, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#111111';
    context.font = '800 10px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(car.driver.number), -1, 0.5);
    // The player's car gets a white ring so it is findable at a glance.
    if (car.driver.isPlayer) {
      context.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      context.lineWidth = 2;
      context.beginPath();
      context.roundRect(-len / 2 - 4, -wid / 2 - 4, len + 8, wid + 8, 8);
      context.stroke();
    }
    context.restore();
  }

  function drawSpeedLines(state) {
    const speed = state.playerSpeed;
    if (speed < 300) return;
    const strength = Math.min((speed - 300) / 130, 1);
    context.save();
    context.strokeStyle = `rgba(255, 255, 255, ${0.35 * strength})`;
    context.lineWidth = 3;
    for (let i = 0; i < 14; i += 1) {
      const seed = i * 137.5 + state.raceTime * 1400;
      const side = i % 2 === 0 ? 0 : 1;
      const x = side === 0 ? (seed % 90) : FIELD.width - (seed % 90);
      const y = (seed * 1.7) % FIELD.height;
      const len = 30 + (i % 4) * 14;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + (side === 0 ? -len : len), y + len * 0.25);
      context.stroke();
    }
    context.restore();
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const lineHeight = 32;
    const height = 150 + lines.length * lineHeight + 66;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 72, 46, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 128 + index * lineHeight, 21, PALETTE.muted, 'center', '600');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 23, PALETTE.centreLine, 'center', '700');
  }

  function drawTitle(state, best) {
    const lines = [
      '3 laps around Sunset Ridge. Brake early, drift the hairpin,',
      'and beat Mira, Dante and Luna to the chequered line.',
      'Steer with ← → or A D.  Accelerate with ↑ or W.',
      'Brake with ↓ or S.  Pause with P.',
      best > 0 ? bestLabel(best) : '',
    ];
    drawPanel('SUNSET RIDGE GP', lines, 'Press SPACE or click to start the race');
  }

  function drawResults(state) {
    const results = state.results;
    const width = 680;
    const rows = results.standings.length;
    const height = 210 + rows * 36 + 120;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    text('RACE FINISHED', FIELD.width / 2, y + 66, 42, PALETTE.text, 'center', '800');
    text(`You finished ${results.positionText}`, FIELD.width / 2, y + 112, 28, PALETTE.centreLine, 'center', '800');
    text(`Total ${results.totalTime}    Best lap ${results.bestLap}`, FIELD.width / 2, y + 150, 20, PALETTE.muted, 'center', '600');
    for (let i = 0; i < rows; i += 1) {
      const row = results.standings[i];
      const ry = y + 186 + i * 36;
      context.fillStyle = row.color;
      context.fillRect(x + 40, ry - 16, 18, 18);
      text(`${i + 1}.  #${row.number} ${row.name}`, x + 72, ry, 20, i === 0 ? PALETTE.text : PALETTE.muted, 'left', i === 0 ? '800' : '600');
      text(row.time, x + width - 40, ry, 20, PALETTE.text, 'right', '700');
    }
    const lapLine = results.lapTimes.map((t, i) => `L${i + 1} ${t}`).join('    ');
    text(lapLine, FIELD.width / 2, y + height - 58, 18, PALETTE.muted, 'center', '600');
    text('Press SPACE or click to race again', FIELD.width / 2, y + height - 28, 20, PALETTE.centreLine, 'center', '700');
  }

  /** Where the camera looks: ahead of the player, pulling back and shaking with speed. */
  function cameraFor(state) {
    if (state.cameraOverride) return state.cameraOverride;
    const player = state.player;
    const speed = state.playerSpeed;
    const scale = 0.64 - Math.min(speed / 430, 1) * 0.09;
    const lookAhead = 90;
    let cx = player.x + Math.cos(player.angle) * lookAhead;
    let cy = player.y + Math.sin(player.angle) * lookAhead;
    const shake = speed > 310 ? (speed - 310) / 120 : 0;
    cx += Math.sin(state.raceTime * 47) * shake * 5;
    cy += Math.cos(state.raceTime * 39) * shake * 5;
    return { x: cx, y: cy, scale };
  }

  /** Paint one frame: the world through the camera, then the HUD or a panel. */
  function draw(state, screen, best) {
    // Backdrop.
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Camera: fit the 1280x720 field, then the world camera inside it.
    const cam = cameraFor(state);
    const s = view.fitScale * cam.scale;
    const ox = view.fitX + FIELD.width * view.fitScale / 2 - cam.x * s;
    const oy = view.fitY + FIELD.height * view.fitScale / 2 - cam.y * s;
    context.setTransform(s, 0, 0, s, ox, oy);
    drawGrass(state);
    drawTrack(state);
    for (const car of state.cars) drawCar(car);
    // HUD and panels live in logical screen space.
    context.setTransform(view.fitScale, 0, 0, view.fitScale, view.fitX, view.fitY);
    drawSpeedLines(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_FINISHED) drawResults(state);
    else {
      drawHud(context, state);
      if (screen === SCREEN_PAUSED) drawPanel('Paused', ['The race is waiting for you.'], 'Press P to resume');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
