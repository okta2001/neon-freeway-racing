// NEON FREEWAY — the player's car: speed, steering, nitro and the off-road.
// Pure physics on a state object, so the autopilot can drive the same code.
import {
  ACCEL, BRAKE, CENTRIFUGAL, DECEL, MAX_SPEED, NITRO_SPEED,
  OFFROAD_DECEL, OFFROAD_LIMIT, PLAYER_Z, SEGMENT_LENGTH,
} from './config.js';
import { segmentAt, segmentPercent } from './track.js';

export function createPlayer() {
  return {
    x: 0, // lateral position: -1..1 is the road, beyond it the shoulder
    z: PLAYER_Z,
    speed: 0,
    steer: 0, // smoothed visual tilt, -1..1
    nitro: 100, // meter, 0..100; refills a little every lap
    boosting: false,
    braking: false,
    offroad: false,
    invulnerable: 0, // seconds of grace after a crash
    distance: 0, // total metres raced, for the score
  };
}

/** One fixed step of driving. `input` is { steer, gas, brake, nitro }. */
export function stepPlayer(player, input, dt, track) {
  const segment = segmentAt(track, player.z);
  const speedPercent = player.speed / MAX_SPEED;
  const maxSpeed = input.nitro && player.nitro > 0 ? NITRO_SPEED : MAX_SPEED;
  player.boosting = Boolean(input.nitro && player.nitro > 0 && player.speed > MAX_SPEED * 0.4);

  if (input.gas) player.speed += ACCEL * dt;
  else if (input.brake) player.speed += BRAKE * dt;
  else player.speed += DECEL * dt;
  player.braking = Boolean(input.brake);

  // The road pulls the car outward on a bend; steering fights it.
  const dx = dt * 2.1 * speedPercent;
  player.x += input.steer * dx;
  player.x -= dx * speedPercent * segment.curve * CENTRIFUGAL;

  player.offroad = Math.abs(player.x) > 1;
  if (player.offroad && player.speed > OFFROAD_LIMIT) player.speed += OFFROAD_DECEL * dt;
  if (player.boosting) player.nitro = Math.max(0, player.nitro - dt * 26);
  else player.nitro = Math.min(100, player.nitro + dt * 1.5);

  player.speed = Math.max(0, Math.min(player.speed, maxSpeed));
  player.x = Math.max(-2.4, Math.min(2.4, player.x));
  player.steer += (input.steer - player.steer) * Math.min(1, dt * 10);

  const startZ = player.z;
  player.z += player.speed * dt;
  player.distance += player.speed * dt;
  if (player.invulnerable > 0) player.invulnerable -= dt;
  return { startZ, segment, percent: segmentPercent(player.z + PLAYER_Z) };
}

/** Drop the car back on the road after a crash, crawling, briefly untouchable. */
export function recoverPlayer(player) {
  player.speed = MAX_SPEED * 0.22;
  player.x = 0;
  player.invulnerable = 2.2;
}
