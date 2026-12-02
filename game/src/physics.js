// Arcade car physics: one job — turn throttle, brake and steering into motion. The car has a
// velocity vector, not just a speed along its nose: steering swings the nose, grip pulls the
// velocity back toward the nose, and when the driver steers hard at speed the grip lets go and
// the tail steps out into a drift. Off the asphalt the car drags and loses top speed, so the
// racing line matters and cutting a corner costs time.

import { CAR } from './config.js';

/** Smallest signed angle from `from` to `to`, in (-PI, PI]. */
export function angleDifference(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? value : value;
}

/**
 * Advance one car one step. `drive` is { throttle: 0..1, brake: 0..1, steer: -1..1 }.
 * The car's handling comes from its driver (top speed, launch, grip, drift), so the four
 * cars genuinely drive differently. Returns { drifting, offTrack, speed, braking } for
 * the effects (skid marks, smoke, sound, brake lights) to read.
 */
export function stepCar(car, drive, dt, track, offTrack) {
  const H = car.driver;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  const lateralSpeed = -car.vx * forwardY + car.vy * forwardX;

  // Steering: full lock only at low speed, easing off as the car goes faster; no steering
  // while (nearly) stopped, and a little reverse steering when rolling backwards.
  const speedFactor = clamp(Math.abs(forwardSpeed) / 130, 0, 1) * (forwardSpeed < 0 ? -1 : 1);
  const speedFalloff = 1 - Math.min(Math.abs(forwardSpeed) / H.topSpeed, 1) * 0.45;
  car.angle += drive.steer * H.steerRate * speedFactor * speedFalloff * dt;

  // Throttle and brake along the (new) nose.
  const newForwardX = Math.cos(car.angle);
  const newForwardY = Math.sin(car.angle);
  const topSpeed = offTrack ? H.topSpeed * 0.45 : H.topSpeed;
  if (drive.throttle > 0) {
    const pull = H.accel * drive.throttle * dt;
    const along = car.vx * newForwardX + car.vy * newForwardY;
    if (along < topSpeed) {
      car.vx += newForwardX * pull;
      car.vy += newForwardY * pull;
    }
  }
  if (drive.brake > 0) {
    const along = car.vx * newForwardX + car.vy * newForwardY;
    if (along > 0) {
      const slow = Math.min(CAR.brake * drive.brake * dt, along);
      car.vx -= newForwardX * slow;
      car.vy -= newForwardY * slow;
    } else if (along > -CAR.reverseMax) {
      car.vx -= newForwardX * CAR.accel * 0.6 * drive.brake * dt;
      car.vy -= newForwardY * CAR.accel * 0.6 * drive.brake * dt;
    }
  }

  // Rolling drag, plus a heavy drag off the asphalt.
  const drag = 1 - (CAR.drag + (offTrack ? 1.4 : 0)) * dt;
  car.vx *= drag;
  car.vy *= drag;

  // Grip: pull the sideways slide back toward the nose. Hard steering at speed breaks the
  // grip, so the car slides — that is the drift, and it is what leaves skid marks. Each
  // driver holds the road differently: high grip keeps the tail planted, low grip steps out.
  const hardSteer = Math.abs(drive.steer) > 0.65 && Math.abs(forwardSpeed) > 150;
  const grip = hardSteer ? H.driftGrip : H.grip;
  const keep = Math.exp(-grip * dt);
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);
  const fwd = car.vx * fwdX + car.vy * fwdY;
  const lat = -car.vx * fwdY + car.vy * fwdX;
  const newLat = lat * keep;
  car.vx = fwdX * fwd + -fwdY * newLat;
  car.vy = fwdY * fwd + fwdX * newLat;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const speed = Math.hypot(car.vx, car.vy);
  const drifting = hardSteer && Math.abs(newLat) > 40 && speed > 150;
  return { drifting, offTrack, speed, braking: drive.brake > 0 };
}

/** Rear-wheel world positions, where skid marks and smoke come from. */
export function rearWheelPositions(car) {
  const back = CAR.length * 0.32;
  const half = CAR.width * 0.5;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const px = -fx * back;
  const py = -fy * back;
  return [
    { x: car.x + px - fy * half, y: car.y + py + fx * half },
    { x: car.x + px + fy * half, y: car.y + py - fx * half },
  ];
}
