// The rival drivers: each one chases a point ahead on the racing line, brakes for the bend
// it can see coming, and carries a little of its own skill and line. A light rubber band
// keeps the field close — a rival far ahead eases off, one far behind pushes a touch harder —
// so the race stays a race for all three laps instead of spreading out.

import { CAR } from './config.js';
import { pointAtDistance, sharpestBendAhead } from './track.js';
import { angleDifference } from './physics.js';

function clamp(value, min, max) {
  return value < min ? min : value > max ? value : value;
}

/**
 * One AI decision for `car`. `progressDistance` is how far along the track the car has
 * travelled in total (laps included); `playerProgress` is the same number for the player.
 * Returns { throttle, brake, steer } in the same shape the player's keys produce.
 */
export function driveAI(car, track, progressDistance, playerProgress, random, hot = false) {
  const speed = Math.hypot(car.vx, car.vy);
  // Look further ahead the faster the car goes, and aim a little to its own side of the road.
  // A hot driver looks closer and steers harder: late, sideways, spectacular.
  const lookahead = hot ? 50 + speed * 0.3 : 70 + speed * 0.38;
  const target = pointAtDistance(track, progressDistance + lookahead);
  const aimX = target.x + Math.cos(target.angle + Math.PI / 2) * car.lineOffset;
  const aimY = target.y + Math.sin(target.angle + Math.PI / 2) * car.lineOffset;
  const wantedAngle = Math.atan2(aimY - car.y, aimX - car.x);
  const steer = clamp(angleDifference(car.angle, wantedAngle) * (hot ? 4.5 : 2.4), -1, 1);

  // The bend ahead decides the speed: a hairpin wants an early lift, a sweeper wants full gas.
  // Corner speeds stay high enough that the rivals slide a little and the laps stay quick.
  const bend = sharpestBendAhead(track, target.index, 260);
  let targetSpeed = CAR.maxSpeed * car.driver.skill;
  if (bend > 0.0012) targetSpeed = Math.min(targetSpeed, 250 + (0.004 - bend) * 40000);
  if (bend > 0.004) targetSpeed = Math.min(targetSpeed, 235);
  targetSpeed = clamp(targetSpeed, 200, CAR.maxSpeed);
  if (hot) targetSpeed *= 1.06;

  // Rubber band: keep the pack within a few seconds of the player either way.
  const gap = playerProgress - progressDistance;
  if (gap > 500) targetSpeed *= 1.07;
  else if (gap < -500) targetSpeed *= 0.93;

  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed * 1.06 ? 1 : 0;
  return { throttle, brake, steer };
}

/** Give a rival its own line offset and a touch of wobble so the three do not stack up. */
export function seedRival(car, random) {
  car.lineOffset = (random() - 0.5) * 44;
  car.wobble = random() * Math.PI * 2;
}
