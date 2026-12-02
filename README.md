# NEON FREEWAY

[![make.fun](https://img.shields.io/badge/make.fun-best--racing--game-orange)](https://make.fun/c/best-racing-game-20261202-2000)

A neon night-highway racer, built for the make.fun
*best-racing-game-20261202-2000* competition. Outrun the night on a winding
freeway under a purple sky: thread through traffic for near-miss bonuses,
save your nitro for the straights, brake early for the bends, and beat the
clock across 3 laps to the checkered gantry.

Every sprite is vector-drawn neon, every sound is a tiny WebAudio synth — no
assets, no network, just `game/index.html`.

## Play

Open `game/index.html` in a desktop browser, or serve the folder with any static
server and visit it (`node serve.ts` serves it on http://localhost:8080).

- **Steer:** ← → or A / D, or hold the mouse and move it
- **Gas:** ↑ or W · **Brake:** ↓ or S
- **Nitro:** Space (refills every lap)
- **Pause:** P · **Mute:** M · **Start / retry:** Enter

## The race

- **3 laps** of one winding loop, with a minimap, a lap counter and a
  checkpoint clock — finish a lap to bank +30s and +1000 points.
- **Traffic:** ten cars in six silhouettes, each with its own cruising speed.
  Pass one close and fast for a **NEAR MISS +250**.
- **3 lives:** a crash costs one and drops you back on the road crawling,
  with two seconds of grace. Run out of lives, or out of time, and it is
  game over.
- **Position:** your live rank against the field, from the distance you have
  covered against theirs.

## Screenshots

The four shots under `screenshots/` are deterministic scenes of the game's own
code (`?shot=start|race|nearmiss|finish&seed=7`): the title over the start
line, a busy mid-race moment, a near miss, and the finish.
