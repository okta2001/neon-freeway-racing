// NEON FREEWAY — a tiny seeded random source, so a screenshot seed always
// builds the same night: same skyline, same billboards, same traffic.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random float in [min, max). */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Random integer in [min, max]. */
export function rangeInt(random, min, max) {
  return Math.floor(range(random, min, max + 1));
}

/** One element of `list`, at random. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** Smooth ease-in-out between 0 and 1, for hills and curve ramps. */
export function easeInOut(a, b, t) {
  const e = t * t * (3 - 2 * t);
  return a + (b - a) * e;
}
