// NEON FREEWAY — the boot: a fixed-step loop, the screens, the sounds, and
// the deterministic ?shot= scenes the screenshots are taken from.
import { HEIGHT, MAX_SPEED, PLAYER_Z, STEP, WIDTH } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { renderGame } from './render.js';
import { stageShot } from './shots.js';
import {
  SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY,
  SCREEN_TITLE, createWorld, showMessage, startRace, stepWorld,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;

const world = createWorld(seed);
const audio = createAudio();
const input = createInput(canvas, () => audio.resume());

let now = 0;
let last = performance.now();
let accumulator = 0;
let previousLives = world.lives;
let previousLap = world.lap;
let previousNearMisses = world.nearMisses;

/** One frame of the live game: read input, step the world, draw it. */
function frame(time) {
  const dt = Math.min(0.1, (time - last) / 1000);
  last = time;
  now += dt;
  input.poll();

  if (input.take('mutePressed')) {
    const muted = audio.toggleMute();
    showMessage(world, muted ? 'MUTED' : 'SOUND ON', '', 0.8, now);
  }

  if (world.screen === SCREEN_TITLE) {
    world.position += 1100 * dt;
    world.player.z = world.position + PLAYER_Z;
    if (input.take('startPressed')) {
      audio.resume();
      audio.beep();
      startRace(world, now);
      previousLives = world.lives;
      previousLap = world.lap;
      previousNearMisses = world.nearMisses;
    }
  } else if (world.screen === SCREEN_PLAY || world.screen === SCREEN_COUNTDOWN) {
    // A nitro press or a click mid-race must not queue a restart later.
    input.take('startPressed');
    if (input.take('pausePressed') && world.screen === SCREEN_PLAY) {
      world.screen = SCREEN_PAUSE;
    }
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const beforeLap = world.lap;
      stepWorld(world, input, now);
      if (world.lap > beforeLap && world.lap <= 3) audio.chime();
      if (world.screen === SCREEN_FINISH) audio.fanfare();
    }
    if (world.lives < previousLives) {
      audio.crash();
      previousLives = world.lives;
    }
    if (world.lap > previousLap) previousLap = world.lap;
    if (world.nearMisses > previousNearMisses) {
      audio.whoosh();
      previousNearMisses = world.nearMisses;
    }
    audio.setEngine(world.player.speed / MAX_SPEED, world.player.offroad, world.player.braking);
  } else if (world.screen === SCREEN_PAUSE) {
    if (input.take('pausePressed') || input.take('startPressed')) world.screen = SCREEN_PLAY;
  } else if (world.screen === SCREEN_FINISH || world.screen === SCREEN_OVER) {
    if (input.take('startPressed')) {
      audio.beep();
      startRace(world, now);
      previousLives = world.lives;
      previousLap = world.lap;
      previousNearMisses = world.nearMisses;
    }
  }

  renderGame(ctx, world, now);
  requestAnimationFrame(frame);
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  canvas.style.width = `${Math.floor(WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(HEIGHT * scale)}px`;
}

if (shotName) {
  // A screenshot scene: stage it once, draw it once, stop. No loop, no audio.
  document.title = `NEON FREEWAY — shot ${shotName}`;
  stageShot(shotName, world);
  fitCanvas();
  renderGame(ctx, world, 4.2);
  window.__neonFreewayShot = shotName;
  window.__neonFreewayWorld = world;
} else {
  window.addEventListener('resize', fitCanvas);
  fitCanvas();
  requestAnimationFrame((time) => {
    last = time;
    requestAnimationFrame(frame);
  });
}
