// Seeded randomness: one small deterministic generator drives the whole pass, so a
// seed always rebuilds the same nine regions, the same quest and the same clue.

/** Hash a numeric seed and a salt into a 32-bit state. */
export function hashSeed(seed, salt = 0) {
  let h = (seed >>> 0) ^ Math.imul(salt + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return (h ^ (h >>> 15)) >>> 0;
}

/** A mulberry32 generator with the handful of helpers world-building needs. */
export class Rng {
  constructor(seed, salt = 0) {
    this.state = hashSeed(seed, salt) || 1;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [lo, hi], both ends included. */
  int(lo, hi) {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  chance(p) {
    return this.next() < p;
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
}

/** Compass word for a delta, used to phrase the quest's true clue. */
export function compass(dx, dy) {
  const ns = dy < -2 ? 'north' : dy > 2 ? 'south' : '';
  const ew = dx < -2 ? 'west' : dx > 2 ? 'east' : '';
  if (ns && ew) return `${ns}${ew}`;
  return ns || ew || 'heart';
}
