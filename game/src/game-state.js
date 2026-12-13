// Ember Banner — battle state and the turn-order engine.
// Initiative mixes heroes and enemies into one visible queue (speed
// plus a seeded jitter rolled once per map), so the strip at the top
// of the screen is the real order the battle will follow.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});

  EB.logEvent = function logEvent(state, text) {
    state.log.push(text);
    if (state.log.length > 40) state.log.shift();
  };

  EB.newGame = function newGame(seed) {
    const state = {
      seed: seed >>> 0,
      rng: EB.createRng(seed),
      mapIndex: 0,
      map: null,
      grid: [],
      units: [],
      order: [], // unit ids in initiative order
      turnPos: 0,
      round: 1,
      phase: 'player', // 'player' | 'enemy' | 'anim' | 'over'
      result: null, // 'mapclear' | 'victory' | 'defeat'
      log: [],
      stats: { kills: 0, damageDealt: 0, roundsPlayed: 0 },
      heroHpCarry: null,
    };
    EB.startMap(state, 0);
    return state;
  };

  EB.startMap = function startMap(state, mapIndex) {
    const map = EB.MAPS[mapIndex];
    state.mapIndex = mapIndex;
    state.map = map;
    state.grid = map.rows.map((row) => row.split(''));
    state.units = [];
    state.round = 1;
    state.result = null;

    for (const spawn of map.playerSpawns) {
      const unit = EB.createUnit(spawn.cls, 'player', spawn.x, spawn.y, spawn.name);
      if (state.heroHpCarry && state.heroHpCarry[spawn.name] !== undefined) {
        // Between maps the banner's blessing restores a third of the
        // missing health, and the fallen get back up at half.
        const carried = state.heroHpCarry[spawn.name];
        unit.hp = carried <= 0
          ? Math.ceil(unit.maxHp / 2)
          : Math.min(unit.maxHp, carried + Math.ceil((unit.maxHp - carried) / 3));
      }
      state.units.push(unit);
    }
    for (const spawn of map.enemySpawns) {
      state.units.push(EB.createUnit(spawn.cls, 'enemy', spawn.x, spawn.y, spawn.name));
    }

    for (const unit of state.units) {
      // Heroes carry the banner's momentum: a small initiative edge so
      // the player usually plans before the enemy answers.
      unit.initiative = EB.classOf(unit).spd * 10 +
        (unit.side === 'player' ? 12 : 0) + state.rng.int(9);
      unit.hasMoved = false;
      unit.hasActed = false;
    }
    state.order = state.units.slice()
      .sort((a, b) => b.initiative - a.initiative || a.id - b.id)
      .map((u) => u.id);
    state.turnPos = 0;
    state.phase = EB.activeUnit(state).side === 'player' ? 'player' : 'enemy';
    EB.logEvent(state, map.name + ' — ' + map.objective + '.');
    EB.logEvent(state, map.intro);
  };

  EB.activeUnit = function activeUnit(state) {
    return EB.unitById(state, state.order[state.turnPos]);
  };

  // 'mapclear' when the last enemy falls on map 1, 'victory' after the
  // keep, 'defeat' when no hero stands. Null while the battle runs.
  EB.checkEnd = function checkEnd(state) {
    if (EB.aliveUnits(state, 'player').length === 0) return 'defeat';
    if (EB.aliveUnits(state, 'enemy').length === 0) {
      return state.mapIndex >= EB.MAPS.length - 1 ? 'victory' : 'mapclear';
    }
    return null;
  };

  // Advance to the next living unit; wraps into a new round. Returns
  // the new active unit, or null when the battle has ended.
  EB.advanceTurn = function advanceTurn(state) {
    const end = EB.checkEnd(state);
    if (end) {
      state.result = end;
      state.phase = 'over';
      if (end === 'mapclear') {
        state.heroHpCarry = {};
        for (const hero of state.units.filter((u) => u.side === 'player')) {
          state.heroHpCarry[hero.name] = hero.hp;
        }
      }
      return null;
    }
    for (let step = 0; step < state.order.length; step++) {
      state.turnPos++;
      if (state.turnPos >= state.order.length) {
        state.turnPos = 0;
        state.round++;
        state.stats.roundsPlayed++;
        for (const unit of state.units) {
          unit.hasMoved = false;
          unit.hasActed = false;
        }
      }
      const unit = EB.activeUnit(state);
      if (unit && unit.hp > 0) {
        unit.hasMoved = false;
        unit.hasActed = false;
        state.phase = unit.side === 'player' ? 'player' : 'enemy';
        return unit;
      }
    }
    return null;
  };

  // Move a unit along a path the caller already validated.
  EB.applyMove = function applyMove(state, unit, x, y) {
    unit.x = x;
    unit.y = y;
    unit.hasMoved = true;
  };
})();
