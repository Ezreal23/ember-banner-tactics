// Ember Banner — deterministic seeded random numbers.
// Every roll in the game (hit, crit, initiative jitter) comes from one
// mulberry32 stream, so a seed in the URL replays the same battle.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function nextFloat() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createRng(seed) {
    const nextFloat = mulberry32(seed);
    return {
      seed: seed >>> 0,
      next: nextFloat,
      // Integer in [0, n).
      int(n) {
        return Math.floor(nextFloat() * n);
      },
      // True with probability p (0..1).
      chance(p) {
        return nextFloat() < p;
      },
      // A percentage roll: true when roll < pct.
      percent(pct) {
        return nextFloat() * 100 < pct;
      },
      pick(list) {
        return list[Math.floor(nextFloat() * list.length)];
      },
    };
  }

  // Stable per-tile hash for terrain speckles: same tile, same decoration,
  // no matter when it is drawn.
  function tileHash(x, y, salt) {
    let h = (x * 374761393 + y * 668265263 + (salt || 0) * 974634211) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  EB.createRng = createRng;
  EB.tileHash = tileHash;
})();
