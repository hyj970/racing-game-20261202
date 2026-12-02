// Car physics: one arcade model shared by the player and the AI rivals.
// Speed, heading and a little drift: the velocity direction chases the heading,
// so a hard turn at speed slides the tail out and scrubs speed off.
import { CIRCUIT, CIRCUIT_LENGTH, TRACK_HALF_WIDTH, isOnTrack, nearestSampleIndex } from './track.js';

export const CAR_LENGTH = 44;
export const CAR_WIDTH = 22;

const ACCEL = 420; // px/s^2 on the throttle
const BRAKE = 780;
const REVERSE_MAX = 170;
const TOP_SPEED = 560; // px/s on asphalt
const OFFROAD_TOP_SPEED = 250;
const DRAG = 0.55; // per second, rolling drag
const GRIP = 7.5; // how fast velocity aligns with heading (lower = more drift)

export function createCar({ x, y, angle, color, name, isPlayer = false }) {
  return {
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,
    color, name, isPlayer,
    offTrack: false,
    drifting: false,
    sampleIndex: 0,
    prevSampleIndex: 0,
    lap: 1,
    progress: 0, // lap * CIRCUIT_LENGTH + sampleIndex, for ranking
    checkpointsHit: 0,
    finished: false,
    finishTime: null,
  };
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// One physics step for a driven car. `input` is { throttle, brake, steer }
// with steer in [-1, 1]. Returns nothing; mutates the car in place.
export function stepCarPhysics(car, input, dt) {
  const near = nearestSampleIndex(car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.offTrack = near.distance > TRACK_HALF_WIDTH;

  const topSpeed = car.offTrack ? OFFROAD_TOP_SPEED : TOP_SPEED;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;

  // Throttle / brake / reverse along the heading.
  let accel = 0;
  if (input.throttle > 0) accel += ACCEL * input.throttle;
  if (input.brake > 0) {
    accel -= forwardSpeed > 20 ? BRAKE * input.brake : ACCEL * 0.6 * input.brake;
  }
  let newForward = forwardSpeed + accel * dt;
  newForward -= newForward * DRAG * dt;
  if (newForward > topSpeed) newForward = topSpeed;
  if (newForward < -REVERSE_MAX) newForward = -REVERSE_MAX;
  if (!input.throttle && !input.brake) {
    // Coast down gently when no pedal is pressed.
    newForward *= Math.max(0, 1 - 0.9 * dt);
    if (Math.abs(newForward) < 4) newForward = 0;
  }

  // Steering bites harder the faster the car goes, and fades at a standstill.
  const speedFactor = Math.min(1, Math.abs(newForward) / 220);
  const steerRate = 2.9 * speedFactor * (newForward < 0 ? -1 : 1);
  const oldAngle = car.angle;
  car.angle = normalizeAngle(car.angle + input.steer * steerRate * dt);

  // Velocity follows the heading with a grip lag: that lag is the drift.
  const targetVx = Math.cos(car.angle) * newForward;
  const targetVy = Math.sin(car.angle) * newForward;
  const blend = Math.min(1, GRIP * dt);
  car.vx += (targetVx - car.vx) * blend;
  car.vy += (targetVy - car.vy) * blend;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Drift reads as sideways slide: lateral speed versus forward speed.
  const lateral = Math.abs(car.vx * -Math.sin(car.angle) + car.vy * Math.cos(car.angle));
  car.drifting = lateral > 90 && Math.abs(newForward) > 200;
  car.speed = Math.hypot(car.vx, car.vy);

  // Off-track gravel scrubs speed hard.
  if (car.offTrack) {
    car.vx *= Math.max(0, 1 - 1.4 * dt);
    car.vy *= Math.max(0, 1 - 1.4 * dt);
    car.speed = Math.hypot(car.vx, car.vy);
  }
  return { angleDelta: normalizeAngle(car.angle - oldAngle) };
}

// --- AI rivals -----------------------------------------------------------

// An AI driver steers toward a look-ahead point on the racing line and lifts
// off the throttle for tight corners. Each rival has its own cruising speed
// and wobble so the field spreads out instead of driving in a train.
export function createRivalDriver(car, cruiseSpeed, wobbleSeed) {
  return { car, cruiseSpeed, wobbleSeed, targetSpeed: cruiseSpeed };
}

export function stepRivalDriver(driver, dt, raceTime) {
  const { car } = driver;
  const lookAhead = 14 + Math.floor(car.speed / 40);
  const target = CIRCUIT[(car.sampleIndex + lookAhead) % CIRCUIT_LENGTH];
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = normalizeAngle(desired - car.angle);

  // Corner ahead? Ease off: check how much the line turns in the next stretch.
  const ahead = CIRCUIT[(car.sampleIndex + 40) % CIRCUIT_LENGTH];
  const turnAhead = Math.abs(normalizeAngle(ahead.angle - CIRCUIT[car.sampleIndex].angle));
  let targetSpeed = driver.cruiseSpeed * (turnAhead > 0.55 ? 0.55 : turnAhead > 0.3 ? 0.78 : 1);
  // A little sinusoidal wobble keeps rivals human-looking and the pack close.
  targetSpeed *= 1 + 0.06 * Math.sin(raceTime * 0.7 + driver.wobbleSeed);

  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 60 ? 1 : 0;
  stepCarPhysics(car, { throttle, brake, steer }, dt);
}

// --- Lap / checkpoint bookkeeping ----------------------------------------

// Call once per frame for any car that is racing. `onLap` fires with the new
// lap number when a full circuit is completed; `onFinish` fires at race end.
export function updateLapProgress(car, totalLaps, onLap, onFinish) {
  if (car.finished) return;
  const prevIndex = car.prevSampleIndex;
  const near = nearestSampleIndex(car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.prevSampleIndex = near.index;

  // Crossing the start line means the index wraps from the high end to 0.
  const crossedStart = prevIndex > CIRCUIT_LENGTH - 80 && near.index < 80;
  if (crossedStart && car.checkpointsHit >= 3) {
    car.lap += 1;
    car.checkpointsHit = 0;
    if (car.lap > totalLaps) {
      car.finished = true;
      onFinish?.(car);
    } else {
      onLap?.(car, car.lap);
    }
  }

  // Checkpoints must be passed in order: 25%, 50%, 75% of the loop.
  const marks = [
    Math.floor(CIRCUIT_LENGTH * 0.25),
    Math.floor(CIRCUIT_LENGTH * 0.5),
    Math.floor(CIRCUIT_LENGTH * 0.75),
  ];
  const next = marks[car.checkpointsHit];
  if (next !== undefined) {
    const dist = (near.index - next + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
    if (dist < 40) car.checkpointsHit += 1;
  }

  // Progress along the race, measured from the start line: a car gridded just
  // behind the line counts as slightly negative on lap 1, not almost a lap up.
  let relIndex = car.sampleIndex;
  if (car.lap === 1 && relIndex > CIRCUIT_LENGTH * 0.9) relIndex -= CIRCUIT_LENGTH;
  car.progress = (car.lap - 1) * CIRCUIT_LENGTH + relIndex;
  if (car.finished) car.progress = totalLaps * CIRCUIT_LENGTH;
}

// Rank cars by progress (lap first, then distance along the loop).
export function racePositions(cars) {
  return [...cars].sort((a, b) => b.progress - a.progress);
}
