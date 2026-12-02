// The heads-up display, drawn in screen space over the race: lap, position, race time, a
// big speed readout, the track minimap, the start lights and the lap flashes. Everything
// here sits off the road so the track stays readable.

import { FIELD, PALETTE, TOTAL_LAPS } from './config.js';
import { formatTime, lightsLit } from './world.js';
import { ordinal, positionOf } from './cars.js';

const MINIMAP = { x: 24, y: FIELD.height - 24 - 148, width: 232, height: 148 };
/** The track's bounding box in world units, for the minimap's fit. */
const MAP_BOUNDS = { minX: 240, minY: 120, maxX: 2440, maxY: 1300 };

function shadowText(ctx, value, x, y, size, color, align, weight = '700') {
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.hudShadow;
  ctx.fillText(value, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

/** px/s on the road, as the km/h the speedometer shows. */
export function speedKmh(speed) {
  return Math.round(speed * 0.55);
}

function drawLapCounter(ctx, state) {
  const lap = Math.min(Math.max(state.player.lap, 1), TOTAL_LAPS);
  shadowText(ctx, `LAP ${lap}/${TOTAL_LAPS}`, 24, 52, 40, PALETTE.text, 'left', '800');
  const best = state.player.bestLap;
  shadowText(ctx, `BEST ${formatTime(best)}`, 24, 82, 18, PALETTE.muted, 'left', '600');
}

function drawPositionAndTime(ctx, state) {
  const position = positionOf(state.player, state.cars);
  shadowText(ctx, `${ordinal(position)} / ${state.cars.length}`, FIELD.width / 2, 52, 40, PALETTE.text, 'center', '800');
  shadowText(ctx, formatTime(state.raceTime), FIELD.width / 2, 84, 20, PALETTE.muted, 'center', '600');
  shadowText(ctx, 'SUNSET RIDGE GP', FIELD.width / 2, 108, 13, PALETTE.centreLine, 'center', '700');
}

function drawSpeedometer(ctx, state) {
  const kmh = speedKmh(state.playerSpeed);
  const x = FIELD.width - 24;
  shadowText(ctx, String(kmh), x, FIELD.height - 36, 64, PALETTE.text, 'right', '800');
  shadowText(ctx, 'km/h', x, FIELD.height - 8, 18, PALETTE.muted, 'right', '600');
  // A thin speed bar under the number, filling as the car approaches top speed.
  const barWidth = 190;
  const barX = x - barWidth;
  const barY = FIELD.height - 96;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(barX, barY, barWidth, 8);
  ctx.fillStyle = state.playerOffTrack ? '#d43d2a' : PALETTE.centreLine;
  ctx.fillRect(barX, barY, barWidth * Math.min(state.playerSpeed / 430, 1), 8);
  if (state.playerOffTrack) shadowText(ctx, 'OFF TRACK', x, barY - 8, 16, '#ff8a7a', 'right', '700');
}

function drawMinimap(ctx, state) {
  const { x, y, width, height } = MINIMAP;
  const scale = Math.min(width / (MAP_BOUNDS.maxX - MAP_BOUNDS.minX), height / (MAP_BOUNDS.maxY - MAP_BOUNDS.minY));
  const toMapX = (wx) => x + (wx - MAP_BOUNDS.minX) * scale;
  const toMapY = (wy) => y + (wy - MAP_BOUNDS.minY) * scale;
  ctx.fillStyle = 'rgba(10, 16, 10, 0.55)';
  ctx.fillRect(x - 8, y - 8, width + 16, height + 16);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const track = state.track;
  for (let i = 0; i < track.count; i += 4) {
    const px = toMapX(track.xs[i]);
    const py = toMapY(track.ys[i]);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  // The start line tick on the map.
  ctx.strokeStyle = PALETTE.centreLine;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(toMapX(track.xs[0]), toMapY(track.ys[0]) - 7);
  ctx.lineTo(toMapX(track.xs[0]), toMapY(track.ys[0]) + 7);
  ctx.stroke();
  // One dot per car; the player gets a white ring.
  for (const car of state.cars) {
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.arc(toMapX(car.x), toMapY(car.y), car.driver.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.driver.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toMapX(car.x), toMapY(car.y), 8.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawStartLights(ctx, state) {
  if (state.phase !== 'countdown') return;
  const lit = lightsLit(state);
  const cy = 150;
  const gap = 64;
  const cx = FIELD.width / 2 - gap;
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.beginPath();
    ctx.arc(cx + i * gap, cy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < lit ? PALETTE.lightRed : PALETTE.lightOff;
    ctx.beginPath();
    ctx.arc(cx + i * gap, cy, 21, 0, Math.PI * 2);
    ctx.fill();
  }
  shadowText(ctx, 'GET READY', FIELD.width / 2, cy + 62, 20, PALETTE.text, 'center', '700');
}

function drawGoBanner(ctx, state) {
  if (state.phase !== 'racing' || state.raceTime > 1.2) return;
  shadowText(ctx, 'GO!', FIELD.width / 2, 210, 84, PALETTE.lightGreen, 'center', '800');
}

function drawLapFlash(ctx, state) {
  if (!state.lapFlash) return;
  shadowText(ctx, state.lapFlash.text, FIELD.width / 2, 250, 56, PALETTE.centreLine, 'center', '800');
}

/** Paint the whole HUD over the current frame. */
export function drawHud(ctx, state) {
  drawLapCounter(ctx, state);
  drawPositionAndTime(ctx, state);
  drawSpeedometer(ctx, state);
  drawMinimap(ctx, state);
  drawStartLights(ctx, state);
  drawGoBanner(ctx, state);
  drawLapFlash(ctx, state);
}
