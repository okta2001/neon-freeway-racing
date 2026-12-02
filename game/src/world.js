// NEON FREEWAY — the race itself: laps, the countdown, crashes, near misses
// and the score. One fixed step advances everything; the renderer only reads.
import {
  LAPS, LAP_BONUS_TIME, LAP_POINTS, MAX_SPEED, NEAR_MISS_MIN_SPEED,
  NEAR_MISS_POINTS, PLAYER_Z, SEGMENT_LENGTH, START_TIME, STEP,
} from './config.js';
import { mulberry32 } from './random.js';
import { buildTrack, segmentAt } from './track.js';
import { createPlayer, recoverPlayer, stepPlayer } from './player.js';
import { createTraffic, placeTrafficOnSegments, updateTraffic } from './traffic.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_FINISH = 'finish';
export const SCREEN_OVER = 'over';

/** A fresh race on a seeded track. */
export function createWorld(seed = 7) {
  const track = buildTrack(seed);
  const world = {
    seed,
    track,
    trackLength: track.trackLength,
    player: createPlayer(),
    traffic: createTraffic(seed, track.trackLength, 1),
    random: mulberry32(seed * 31 + 5),
    screen: SCREEN_TITLE,
    countdown: 0,
    lap: 1,
    position: 0, // total distance along the loop, for lap counting
    timeLeft: START_TIME,
    raceTime: 0,
    score: 0,
    lives: 3,
    topSpeed: 0,
    nearMisses: 0,
    bestLap: null,
    lapStartTime: 0,
    message: null, // { text, sub, until }
    banner: null, // { text, until } — the near-miss flash
    particles: [],
    shake: 0,
    flash: 0,
    finishedAt: null,
    best: 0,
  };
  placeTrafficOnSegments(world.traffic, world.track);
  return world;
}

/** Back to the start line, same seed, same night. */
export function resetWorld(world) {
  const best = world.best;
  const fresh = createWorld(world.seed);
  fresh.best = best;
  Object.assign(world, fresh);
}

export function showMessage(world, text, sub, seconds, now) {
  world.message = { text, sub: sub ?? '', until: now + seconds };
}

export function showBanner(world, text, seconds, now) {
  world.banner = { text, until: now + seconds, born: now };
}

function burst(world, kind, count) {
  for (let i = 0; i < count; i += 1) {
    world.particles.push({
      kind,
      x: 640 + (world.random() - 0.5) * 260,
      y: 560 + (world.random() - 0.5) * 60,
      vx: (world.random() - 0.5) * 520,
      vy: -world.random() * 420 - 60,
      life: 0.5 + world.random() * 0.5,
      age: 0,
    });
  }
}

/** The crash: lose a life, sparks, shake, and a crawl back onto the road. */
function crash(world, now) {
  if (world.player.invulnerable > 0 || world.screen !== SCREEN_PLAY) return;
  world.lives -= 1;
  world.shake = 14;
  world.flash = 0.55;
  burst(world, 'spark', 26);
  recoverPlayer(world.player);
  if (world.lives <= 0) {
    world.screen = SCREEN_OVER;
    world.finishedAt = now;
    showMessage(world, 'GAME OVER', `FINAL SCORE ${Math.floor(world.score)}`, 999, now);
  } else {
    showMessage(world, 'CRASH!', `${world.lives} ${world.lives === 1 ? 'LIFE' : 'LIVES'} LEFT`, 1.6, now);
  }
}

/** A traffic car just slid past: close and fast is a near miss. */
function checkPasses(world, now) {
  const player = world.player;
  for (const car of world.traffic) {
    const ahead = ((car.z - player.z) % world.trackLength + world.trackLength) % world.trackLength;
    const gap = Math.abs(car.offset - player.x);
    if (!car.passed && ahead > world.trackLength - SEGMENT_LENGTH * 2 && ahead < world.trackLength) {
      // The car crossed from ahead to behind this step.
      car.passed = true;
      if (gap > 0.36 && gap < 0.8 && player.speed > NEAR_MISS_MIN_SPEED) {
        world.score += NEAR_MISS_POINTS;
        world.nearMisses += 1;
        showBanner(world, `NEAR MISS +${NEAR_MISS_POINTS}`, 1.1, now);
        burst(world, 'spark', 10);
      }
    }
    if (ahead < SEGMENT_LENGTH * 4) car.passed = false;
  }
}

function checkCollisions(world, now) {
  const player = world.player;
  if (player.invulnerable > 0) return;
  const playerZ = player.z;
  const segment = segmentAt(world.track, playerZ);
  for (const car of segment.cars) {
    const dz = Math.abs(car.z - playerZ);
    if (dz < SEGMENT_LENGTH * 0.85 && Math.abs(car.offset - player.x) < 0.36) {
      crash(world, now);
      return;
    }
  }
}

function crossLapLine(world, previousPosition, now) {
  const lapsDone = Math.floor(previousPosition / world.trackLength);
  const lapsNow = Math.floor(world.position / world.trackLength);
  if (lapsNow <= lapsDone) return;
  const lapTime = world.raceTime - world.lapStartTime;
  if (world.bestLap === null || lapTime < world.bestLap) world.bestLap = lapTime;
  world.lapStartTime = world.raceTime;
  world.lap = lapsNow + 1;
  world.player.nitro = 100;
  if (world.lap > LAPS) {
    world.screen = SCREEN_FINISH;
    world.finishedAt = now;
    const bonus = Math.floor(world.timeLeft) * 10;
    world.score += bonus;
    if (world.score > world.best) world.best = Math.floor(world.score);
    showMessage(world, 'FINISH!', `TIME BONUS +${bonus}`, 999, now);
    return;
  }
  world.score += LAP_POINTS;
  world.timeLeft += LAP_BONUS_TIME;
  showMessage(
    world,
    world.lap === LAPS ? 'FINAL LAP!' : `LAP ${world.lap}/${LAPS}`,
    `+${LAP_BONUS_TIME}s  •  +${LAP_POINTS} PTS`,
    2.2,
    now,
  );
}

/** One fixed step while racing. `now` is the race clock in seconds. */
export function stepWorld(world, input, now) {
  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdown -= STEP;
    if (world.countdown <= 0) {
      world.screen = SCREEN_PLAY;
      showMessage(world, 'GO!', '', 0.9, now);
    }
    return;
  }
  if (world.screen !== SCREEN_PLAY) return;

  const previousPosition = world.position;
  stepPlayer(world.player, input, STEP, world.track);
  world.position += world.player.speed * STEP;
  world.raceTime += STEP;
  world.timeLeft -= STEP;
  world.score += (world.player.speed * STEP) / 90;
  if (world.player.speed > world.topSpeed) world.topSpeed = world.player.speed;

  updateTraffic(world.traffic, STEP, world.player.z, world.trackLength, world.lap, world.random);
  placeTrafficOnSegments(world.traffic, world.track);
  checkPasses(world, now);
  checkCollisions(world, now);
  crossLapLine(world, previousPosition, now);

  if (world.timeLeft <= 0 && world.screen === SCREEN_PLAY) {
    world.timeLeft = 0;
    world.screen = SCREEN_OVER;
    world.finishedAt = now;
    showMessage(world, 'TIME UP', `FINAL SCORE ${Math.floor(world.score)}`, 999, now);
  }
  if (world.screen === SCREEN_OVER && world.score > world.best) world.best = Math.floor(world.score);

  for (const particle of world.particles) {
    particle.age += STEP;
    particle.x += particle.vx * STEP;
    particle.y += particle.vy * STEP;
    particle.vy += 900 * STEP;
  }
  world.particles = world.particles.filter((p) => p.age < p.life);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - STEP * 30);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - STEP * 1.4);
}

/** The race position: 1 + every rival further along the loop than you. */
export function racePosition(world) {
  const playerTotal = world.position;
  let ahead = 0;
  for (const car of world.traffic) {
    if (car.total > playerTotal + 400) ahead += 1;
  }
  return ahead + 1;
}

/** km/h on the dial, from world speed. */
export function kmh(speed) {
  return Math.round((speed / MAX_SPEED) * 182);
}

/** Start the lights: 3-2-1 from the title screen. */
export function startRace(world, now) {
  resetWorld(world);
  world.screen = SCREEN_COUNTDOWN;
  world.countdown = 3.2;
  world.lapStartTime = 0;
  void now;
}
