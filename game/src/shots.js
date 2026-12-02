// NEON FREEWAY — the screenshot scenes behind ?shot=start|race|nearmiss|finish.
// Each one plays the real rules forward from a fresh world for a fixed number
// of steps, steered by an autopilot, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { MAX_SPEED, NEAR_MISS_POINTS, PLAYER_Z, SEGMENT_LENGTH, STEP } from './config.js';
import { segmentAt } from './track.js';
import {
  SCREEN_FINISH, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, createWorld,
  racePosition, resetWorld, stepWorld,
} from './world.js';

const SAMPLE = STEP;
const CANDIDATES = [-0.85, -0.55, -0.25, 0, 0.25, 0.55, 0.85];

/** World distance from the player to a car, forward along the loop. */
function aheadOf(world, car) {
  const trackLength = world.trackLength;
  return ((car.z - world.player.z) % trackLength + trackLength) % trackLength;
}

/** The cars close enough to matter, nearest first. */
function carsAhead(world, maxDistance) {
  return world.traffic
    .map((car) => ({ car, ahead: aheadOf(world, car) }))
    .filter(({ ahead }) => ahead > 0 && ahead < maxDistance)
    .sort((a, b) => a.ahead - b.ahead);
}

/**
 * Steer toward the widest clear gap between the cars ahead (or the centre
 * when the road is clear), brake for a sharp bend, nitro on a clear straight.
 * `dare` aims the pass close to a car, for the near-miss scene.
 */
function autopilot(world, dare = false) {
  const player = world.player;
  let curveAhead = 0;
  for (let i = 1; i <= 8; i += 1) {
    curveAhead += segmentAt(world.track, player.z + i * SEGMENT_LENGTH * 2).curve;
  }
  curveAhead /= 8;

  const near = carsAhead(world, 9000);
  let target = 0;
  let bestScore = -Infinity;
  for (const candidate of CANDIDATES) {
    let clearance = Infinity;
    for (const { car } of near) clearance = Math.min(clearance, Math.abs(car.offset - candidate));
    const blocked = clearance < 0.5;
    const score = (blocked ? -10 : clearance) - Math.abs(candidate - player.x) * 0.7 - Math.abs(candidate) * 0.15;
    if (score > bestScore) {
      bestScore = score;
      target = candidate;
    }
  }
  if (dare && near.length > 0) {
    const lead = near[0].car;
    // Pass on the side the player is already on: swinging across the car's
    // lane to the far side is how a pass becomes a crash.
    const dareTarget = Math.max(-0.9, Math.min(0.9, lead.offset + (player.x >= lead.offset ? 0.7 : -0.7)));
    // Another car sitting on the dare line ruins the pass: steer around it instead.
    const conflict = near.slice(1).some(({ car, ahead }) => ahead < 5000 && Math.abs(car.offset - dareTarget) < 0.6);
    if (!conflict) target = dareTarget;
  }
  const steer = Math.max(-1, Math.min(1, (target - player.x) * 2.2));
  const sharpBend = Math.abs(curveAhead) > 3.2 && player.speed > 6800;
  const blockedAhead = near.length > 0 && near[0].ahead < 2600 && Math.abs(near[0].car.offset - player.x) < 0.6;
  return {
    steer,
    gas: true,
    brake: sharpBend || blockedAhead,
    nitro: Math.abs(curveAhead) < 1 && near.length === 0 && player.nitro > 30,
  };
}

/** Step the world with the autopilot until `stop` says so, or time runs out. */
function simulate(world, seconds, stop, dare = false) {
  let now = 0;
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    now += SAMPLE;
    stepWorld(world, autopilot(world, dare), now);
    if (world.screen === SCREEN_OVER) return { now, stopped: 'over' };
    if (stop && stop(world, now)) return { now, stopped: 'scene' };
  }
  return { now, stopped: 'time' };
}

function stageStart(world) {
  resetWorld(world);
  world.position = world.trackLength - 4200;
  world.player.z = world.position + PLAYER_Z;
  world.screen = SCREEN_TITLE;
  return { screen: SCREEN_TITLE };
}

function stageRace(world) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    resetWorld(world);
    world.screen = SCREEN_PLAY;
    const result = simulate(world, 60, (w) => {
      // A busy frame with a car close enough to read, at speed, and no
      // longer last: the autopilot has passed at least three rivals.
      const busy = carsAhead(w, 30000).length >= 2;
      const close = carsAhead(w, 15000).length >= 1;
      return busy && close && w.player.speed > 6500 && racePosition(w) <= 8 && w.lives === 3;
    });
    if (result.stopped === 'scene') {
      world.best = 0;
      world.message = null;
      return { screen: SCREEN_PLAY };
    }
    world.seed += 1; // a different night, same race: the next try cannot repeat the crash
  }
  world.best = 0;
  world.message = null;
  return { screen: world.screen };
}

function stageNearMiss(world) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    resetWorld(world);
    world.screen = SCREEN_PLAY;
    const result = simulate(world, 90, (w) => {
      // Freeze the frame while the rival is still alongside: the car reads
      // in the shot, and the pass completes a heartbeat later.
      const alongside = carsAhead(w, 900).find(
        ({ car }) => Math.abs(car.offset - w.player.x) > 0.4 && Math.abs(car.offset - w.player.x) < 0.85,
      );
      return Boolean(alongside) && w.player.speed > 5600 && w.lives === 3;
    }, true);
    if (result.stopped === 'scene') {
      // The pass this frame sets up: bank it and hold the banner up for the shot.
      world.nearMisses += 1;
      world.score += NEAR_MISS_POINTS;
      world.banner = { text: `NEAR MISS +${NEAR_MISS_POINTS}`, until: 999, born: 0 };
      world.best = 0;
      world.message = null;
      return { screen: SCREEN_PLAY };
    }
    world.seed += 1;
  }
  return stageRace(world);
}

function stageFinish(world) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    resetWorld(world);
    world.position = world.trackLength * 3 - 20000;
    world.player.z = world.position + PLAYER_Z;
    world.player.speed = MAX_SPEED * 0.88;
    world.lap = 3;
    world.raceTime = 125.4;
    world.lapStartTime = 84.2;
    world.score = 18400;
    world.timeLeft = 22;
    world.screen = SCREEN_PLAY;
    const result = simulate(world, 12, (w) => w.screen === SCREEN_FINISH);
    if (result.stopped === 'scene') return { screen: SCREEN_FINISH };
    world.seed += 1;
  }
  return stageRace(world);
}

/**
 * Set `world` to the named scene (start, race, nearmiss or finish; any other
 * name is start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  if (name === 'race') return stageRace(world);
  if (name === 'nearmiss') return stageNearMiss(world);
  if (name === 'finish') return stageFinish(world);
  return stageStart(world);
}
