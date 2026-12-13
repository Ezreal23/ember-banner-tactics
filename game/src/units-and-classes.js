// Ember Banner — unit classes. Four heroes who combine (a knight who
// cleaves a knot of raiders, an archer who ignores cover, a mage whose
// nova punishes clumps, a cleric who keeps the line standing) against
// five kinds of enemy with silhouettes you can tell apart at a glance.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});

  // range is a ring: minRange..maxRange in Manhattan tiles. An archer
  // cannot shoot the raider in her face — that gap is a tactic.
  EB.CLASSES = {
    knight: {
      title: 'Knight', glyph: 'K', hp: 32, move: 4, minRange: 1, maxRange: 1,
      atk: 11, def: 5, spd: 5, ranged: false,
      cloak: '#b8452c', trim: '#f2c14e', skin: '#e8b48c',
      ability: { name: 'Cleave', kind: 'cleave',
        desc: 'Strike every adjacent enemy for 70% damage.' },
      blurb: 'Armoured anchor. Holds the bridge, cleaves crowds.',
    },
    archer: {
      title: 'Archer', glyph: 'A', hp: 21, move: 5, minRange: 2, maxRange: 3,
      atk: 10, def: 2, spd: 8, ranged: true,
      cloak: '#3e7a4e', trim: '#d9e6a3', skin: '#d99e73',
      ability: { name: 'Piercing Shot', kind: 'piercing',
        desc: 'Range 2–4, ignores forest cover.' },
      blurb: 'Fast, long reach, helpless up close. Hills love her.',
    },
    mage: {
      title: 'Ember Mage', glyph: 'M', hp: 19, move: 4, minRange: 1, maxRange: 2,
      atk: 13, def: 1, spd: 6, ranged: true,
      cloak: '#6b3fa0', trim: '#ff9a3c', skin: '#f0c8a0',
      ability: { name: 'Ember Nova', kind: 'nova',
        desc: 'Blast a plus-shaped area within 2 tiles for 8 damage.' },
      blurb: 'Fragile artillery. Punishes enemies who stand together.',
    },
    cleric: {
      title: 'Cleric', glyph: 'C', hp: 23, move: 5, minRange: 1, maxRange: 1,
      atk: 7, def: 3, spd: 7, ranged: false,
      cloak: '#e8e0cc', trim: '#c9a227', skin: '#c98a5e',
      ability: { name: 'Mend', kind: 'mend',
        desc: 'Heal an ally within 3 tiles for 13 HP.' },
      blurb: 'Keeps heroes alive. Her mace still argues back.',
    },
    raider: {
      title: 'Raider', glyph: 'R', hp: 22, move: 4, minRange: 1, maxRange: 1,
      atk: 9, def: 3, spd: 6, ranged: false,
      cloak: '#4a4e69', trim: '#9a8c98', skin: '#d99e73',
      ability: null, blurb: 'Axe for hire. Comes straight at you.',
    },
    skirmisher: {
      title: 'Skirmisher', glyph: 'S', hp: 17, move: 6, minRange: 1, maxRange: 1,
      atk: 8, def: 2, spd: 9, ranged: false,
      cloak: '#2e5e63', trim: '#a8dadc', skin: '#e8b48c',
      ability: null, blurb: 'Very fast. Circles round to your cleric.',
    },
    hexer: {
      title: 'Hexer', glyph: 'H', hp: 18, move: 4, minRange: 1, maxRange: 2,
      atk: 11, def: 1, spd: 6, ranged: true,
      cloak: '#3d2c4e', trim: '#b388eb', skin: '#cbb8d9',
      ability: null, blurb: 'Curses from two tiles away. Rush him.',
    },
    brute: {
      title: 'Brute', glyph: 'B', hp: 36, move: 3, minRange: 1, maxRange: 1,
      atk: 12, def: 4, spd: 3, ranged: false,
      cloak: '#5c4033', trim: '#c08552', skin: '#b07a4f',
      ability: null, blurb: 'Slow wall of meat. Kite him or cleave him.',
    },
    captain: {
      title: 'Captain', glyph: 'V', hp: 40, move: 4, minRange: 1, maxRange: 1,
      atk: 13, def: 5, spd: 7, ranged: false,
      cloak: '#7a1f2b', trim: '#e8e0cc', skin: '#d99e73',
      ability: null, blurb: 'Varg holds the banner. End him, end it.',
    },
  };

  let nextId = 1;

  EB.createUnit = function createUnit(clsKey, side, x, y, name) {
    const cls = EB.CLASSES[clsKey];
    return {
      id: nextId++,
      cls: clsKey,
      name: name,
      side: side, // 'player' | 'enemy'
      x: x, y: y,
      hp: cls.hp, maxHp: cls.hp,
      initiative: 0,
      hasMoved: false,
      hasActed: false,
      // Draw position in tile units; eases toward x,y for animation.
      drawX: x, drawY: y,
      flash: 0, // red hit flash, seconds remaining
      lungeX: 0, lungeY: 0,
    };
  };

  EB.classOf = function classOf(unit) {
    return EB.CLASSES[unit.cls];
  };

  EB.isAlive = function isAlive(unit) {
    return unit.hp > 0;
  };

  EB.unitAt = function unitAt(state, x, y) {
    for (const u of state.units) {
      if (u.hp > 0 && u.x === x && u.y === y) return u;
    }
    return null;
  };

  EB.aliveUnits = function aliveUnits(state, side) {
    return state.units.filter(
      (u) => u.hp > 0 && (side === undefined || u.side === side));
  };

  EB.unitById = function unitById(state, id) {
    return state.units.find((u) => u.id === id) || null;
  };
})();
