// Ember Banner — movement reach and attack rings.
// Reach is a Dijkstra flood over terrain costs: forest and hills cost 2,
// rivers and walls never open, allies can be passed through but not
// stood on, and enemies block the tile outright.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});

  EB.manhattan = function manhattan(ax, ay, bx, by) {
    return Math.abs(ax - bx) + Math.abs(ay - by);
  };

  EB.tileKey = function tileKey(x, y) {
    return x + ',' + y;
  };

  // Returns a Map key "x,y" -> {x, y, cost, prevKey} for every tile the
  // unit can end its move on (including staying put, cost 0).
  EB.reachableTiles = function reachableTiles(state, unit) {
    const budget = EB.classOf(unit).move;
    const best = new Map();
    const startKey = EB.tileKey(unit.x, unit.y);
    best.set(startKey, { x: unit.x, y: unit.y, cost: 0, prevKey: null });
    // Small board: a simple repeated-relaxation frontier is plenty.
    let frontier = [best.get(startKey)];
    while (frontier.length) {
      const next = [];
      for (const node of frontier) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = node.x + dx;
          const ny = node.y + dy;
          if (!EB.isPassable(state, nx, ny)) continue;
          const occupant = EB.unitAt(state, nx, ny);
          if (occupant && occupant.side !== unit.side) continue;
          const cost = node.cost + EB.terrainAt(state, nx, ny).cost;
          if (cost > budget) continue;
          const key = EB.tileKey(nx, ny);
          const known = best.get(key);
          if (known && known.cost <= cost) continue;
          const entry = { x: nx, y: ny, cost: cost, prevKey: EB.tileKey(node.x, node.y) };
          best.set(key, entry);
          next.push(entry);
        }
      }
      frontier = next;
    }
    // Passing through an ally is fine; ending the move on one is not.
    for (const [key, node] of Array.from(best.entries())) {
      const occupant = EB.unitAt(state, node.x, node.y);
      if (occupant && occupant.id !== unit.id) best.delete(key);
    }
    return best;
  };

  // Tile-by-tile route from the unit to (x,y) inside a reachable map.
  EB.pathTo = function pathTo(reach, x, y) {
    const path = [];
    let node = reach.get(EB.tileKey(x, y));
    while (node) {
      path.unshift({ x: node.x, y: node.y });
      node = node.prevKey ? reach.get(node.prevKey) : null;
    }
    return path;
  };

  // Effective attack ring from a tile: hills stretch bows and spells.
  EB.effectiveRange = function effectiveRange(state, unit, fromX, fromY) {
    const cls = EB.classOf(unit);
    const terrain = EB.terrainAt(state, fromX, fromY);
    const bonus = cls.ranged && terrain ? terrain.rangeBonus : 0;
    return { min: cls.minRange, max: cls.maxRange + bonus };
  };

  EB.inAttackRange = function inAttackRange(state, unit, fromX, fromY, tx, ty) {
    const ring = EB.effectiveRange(state, unit, fromX, fromY);
    const d = EB.manhattan(fromX, fromY, tx, ty);
    return d >= ring.min && d <= ring.max;
  };

  // Every board tile inside the unit's attack ring from (fromX, fromY) —
  // the red overlay the player aims with.
  EB.attackRingTiles = function attackRingTiles(state, unit, fromX, fromY, ringOverride) {
    const ring = ringOverride || EB.effectiveRange(state, unit, fromX, fromY);
    const tiles = [];
    for (let y = 0; y < EB.BOARD_H; y++) {
      for (let x = 0; x < EB.BOARD_W; x++) {
        const d = EB.manhattan(fromX, fromY, x, y);
        if (d >= ring.min && d <= ring.max) tiles.push({ x: x, y: y });
      }
    }
    return tiles;
  };

  // Enemies this unit could hit if it stood on (fromX, fromY).
  EB.targetsFrom = function targetsFrom(state, unit, fromX, fromY, ringOverride) {
    const ring = ringOverride || EB.effectiveRange(state, unit, fromX, fromY);
    return EB.aliveUnits(state).filter((other) => {
      if (other.side === unit.side) return false;
      const d = EB.manhattan(fromX, fromY, other.x, other.y);
      return d >= ring.min && d <= ring.max;
    });
  };
})();
