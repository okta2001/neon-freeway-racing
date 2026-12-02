// NEON FREEWAY — the track: one closed loop of road segments with curves,
// hills, lamps and neon billboards, built from a seed so every run of the
// same seed races the same freeway.
import { SEGMENT_LENGTH, RUMBLE_LENGTH } from './config.js';
import { easeInOut, mulberry32, pick } from './random.js';

export const BILLBOARDS = [
  { text: 'NEON FREEWAY', sub: 'OUTRUN THE NIGHT', color: '#00f0ff' },
  { text: 'TURBO', sub: 'NITRO REFILLS EVERY LAP', color: '#ff2bd6' },
  { text: 'LAP 3', sub: 'FINISH LINE AHEAD', color: '#ffd319' },
  { text: 'NEAR MISS', sub: '+250 — THREAD THE GAP', color: '#7cff6b' },
  { text: 'MIDNIGHT GP', sub: 'NO BRAKES, NO MERCY', color: '#ff7a3c' },
  { text: 'FREEWAY 88', sub: 'STAY ON THE NEON', color: '#b78cff' },
];

/** One road segment: its curve, its height, and the sprites standing on it. */
export function makeSegment(index, curve, y) {
  return {
    index,
    curve,
    p1: { world: { x: 0, y, z: index * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (index + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],
    cars: [],
    color: Math.floor(index / RUMBLE_LENGTH) % 2 === 0 ? 'light' : 'dark',
  };
}

function addSegment(track, curve, y) {
  const segment = makeSegment(track.segments.length, curve, y);
  track.segments.push(segment);
  return segment;
}

/** A stretch of road: eases into a curve and a height, holds, then eases out. */
function addRoad(track, enter, hold, leave, curve, y) {
  const startY = track.lastY;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n += 1) {
    addSegment(track, easeInOut(0, curve, n / enter), easeInOut(startY, y, n / total));
  }
  for (let n = 0; n < hold; n += 1) {
    addSegment(track, curve, easeInOut(startY, y, (enter + n) / total));
  }
  for (let n = 0; n < leave; n += 1) {
    addSegment(track, easeInOut(curve, 0, n / leave), easeInOut(startY, y, (enter + hold + n) / total));
  }
  track.lastY = y;
}

function addStraight(track, length) {
  addRoad(track, length, length, length, 0, track.lastY);
}

/** Lamps down both sides and billboards that face the driver. */
function dressTrack(track, random) {
  const segments = track.segments;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (index % 7 === 0) {
      segment.sprites.push({ kind: 'lamp', side: index % 14 === 0 ? -1 : 1 });
    }
    if (index % 113 === 40) {
      const board = pick(random, BILLBOARDS);
      segment.sprites.push({ kind: 'billboard', side: random() < 0.5 ? -1 : 1, board });
    }
    if (index % 251 === 120) {
      segment.sprites.push({ kind: 'pylon', side: random() < 0.5 ? -1 : 1 });
    }
  }
  // The start/finish gantry stands on segment 0: the line that means something.
  segments[0].sprites.push({ kind: 'gantry', side: 0 });
}

/** Build the whole loop. Returns { segments, trackLength }. */
export function buildTrack(seed) {
  const random = mulberry32(seed);
  const track = { segments: [], lastY: 0 };
  addStraight(track, 60);
  addRoad(track, 50, 80, 50, 2, 0);
  addRoad(track, 40, 60, 40, 0, 28);
  addRoad(track, 50, 80, 50, -3, 28);
  addRoad(track, 40, 50, 40, 4, 0);
  addRoad(track, 40, 50, 40, -4, 0);
  addStraight(track, 90);
  addRoad(track, 60, 60, 60, 5, -24);
  addRoad(track, 40, 60, 40, 0, -24);
  addRoad(track, 60, 90, 60, -2, 0);
  addStraight(track, 70);
  addRoad(track, 30, 40, 30, 3, 12);
  addStraight(track, 40);
  dressTrack(track, random);
  return { segments: track.segments, trackLength: track.segments.length * SEGMENT_LENGTH };
}

/** The segment under world position `z` (the loop wraps). */
export function segmentAt(track, z) {
  const count = track.segments.length;
  const index = Math.floor(z / SEGMENT_LENGTH) % count;
  return track.segments[(index + count) % count];
}

/** Fraction of the way through the segment under `z`. */
export function segmentPercent(z) {
  return (z % SEGMENT_LENGTH) / SEGMENT_LENGTH;
}
