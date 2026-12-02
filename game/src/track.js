// The circuit: a closed Catmull-Rom spline through the control points, sampled every few
// world units into a centreline. Everything else — cars, AI, lap counting, the minimap —
// reads the track through this module: a point at a distance, the tangent there, how sharp
// the road is ahead, and how far a car is from the middle of the road.

import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLE_STEP } from './config.js';

/** Catmull-Rom point between p1 and p2, with p0 before and p3 after, at t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: arrays of x, y, tangent angle and curvature per sample. */
export function buildTrack() {
  const points = TRACK_POINTS;
  const count = points.length;
  const dense = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let step = 0; step < 24; step += 1) dense.push(catmullRom(p0, p1, p2, p3, step / 24));
  }
  // Resample the dense curve by arc length so samples sit evenly along the road.
  const cum = [0];
  for (let i = 1; i <= dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const totalLength = cum[dense.length];
  const sampleCount = Math.floor(totalLength / TRACK_SAMPLE_STEP);
  const xs = [];
  const ys = [];
  for (let s = 0; s < sampleCount; s += 1) {
    const d = s * TRACK_SAMPLE_STEP;
    let lo = 0;
    let hi = dense.length;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid;
      else hi = mid;
    }
    const a = dense[lo];
    const b = dense[(lo + 1) % dense.length];
    const segLen = cum[lo + 1] - cum[lo];
    const t = segLen > 0 ? (d - cum[lo]) / segLen : 0;
    xs.push(a[0] + (b[0] - a[0]) * t);
    ys.push(a[1] + (b[1] - a[1]) * t);
  }
  const n = xs.length;
  const angle = new Array(n);
  const curvature = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = i;
    const b = (i + 1) % n;
    angle[i] = Math.atan2(ys[b] - ys[a], xs[b] - xs[a]);
  }
  for (let i = 0; i < n; i += 1) {
    let turn = angle[(i + 1) % n] - angle[i];
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    curvature[i] = turn / TRACK_SAMPLE_STEP;
  }
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const b = (i + 1) % n;
    length += Math.hypot(xs[b] - xs[i], ys[b] - ys[i]);
  }
  return { xs, ys, angle, curvature, count: n, length, halfWidth: TRACK_HALF_WIDTH };
}

/** Wrap an index into the centreline's range. */
function wrap(track, i) {
  return ((i % track.count) + track.count) % track.count;
}

/** The centreline point at a distance (world units) along the track from the start line. */
export function pointAtDistance(track, distance) {
  const index = Math.floor(distance / TRACK_SAMPLE_STEP);
  const frac = distance / TRACK_SAMPLE_STEP - index;
  const a = wrap(track, index);
  const b = wrap(track, index + 1);
  return {
    x: track.xs[a] + (track.xs[b] - track.xs[a]) * frac,
    y: track.ys[a] + (track.ys[b] - track.ys[a]) * frac,
    angle: track.angle[a],
    index: a,
  };
}

/** The sharpest bend, in radians per unit, over the next `ahead` units from `index`. */
export function sharpestBendAhead(track, index, ahead) {
  const steps = Math.ceil(ahead / TRACK_SAMPLE_STEP);
  let worst = 0;
  for (let k = 0; k < steps; k += 1) {
    const bend = Math.abs(track.curvature[wrap(track, index + k)]);
    if (bend > worst) worst = bend;
  }
  return worst;
}

/**
 * The nearest centreline sample to (x, y), searching around `hint` first (cars move a little
 * each step, so the answer is almost always nearby) and falling back to a full scan.
 * Returns { index, distance } where distance is the sideways gap from the centreline.
 */
export function nearestSample(track, x, y, hint) {
  const window = 48;
  let best = -1;
  let bestDist = Infinity;
  const scan = (from, to) => {
    for (let i = from; i <= to; i += 1) {
      const idx = wrap(track, i);
      const dx = track.xs[idx] - x;
      const dy = track.ys[idx] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = idx;
      }
    }
  };
  if (hint >= 0) scan(hint - window, hint + window);
  // If the best local match is far away, the hint was stale: scan the whole track.
  if (best < 0 || bestDist > (TRACK_HALF_WIDTH * 3) ** 2) {
    bestDist = Infinity;
    scan(0, track.count - 1);
  }
  return { index: best, distance: Math.sqrt(bestDist) };
}

/** True when (x, y) is off the asphalt (further than the half-width from the centreline). */
export function isOffTrack(track, x, y, hint) {
  return nearestSample(track, x, y, hint).distance > track.halfWidth + 6;
}
