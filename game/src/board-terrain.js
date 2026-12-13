// Ember Banner — the two battle maps and what each terrain tile does.
// Terrain is the plan: forest hides you, hills extend a bow, the river
// and the keep walls funnel everyone through ground they did not choose.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});

  EB.BOARD_W = 10;
  EB.BOARD_H = 8;

  // cost: movement points to enter. def: damage soaked while standing
  // there. cover: hit-chance penalty for anyone shooting in. atk and
  // rangeBonus: what high ground hands the unit standing on it.
  EB.TERRAIN = {
    '.': { name: 'Embergrass', cost: 1, def: 0, cover: 0, atk: 0, rangeBonus: 0,
           blurb: 'Open ground. No bonus, no cover.' },
    F: { name: 'Pine Forest', cost: 2, def: 2, cover: 20, atk: 0, rangeBonus: 0,
         blurb: 'Cover: −20% to be hit, +2 DEF. Costs 2 to enter.' },
    H: { name: 'High Hill', cost: 2, def: 1, cover: 0, atk: 2, rangeBonus: 1,
         blurb: 'High ground: +2 ATK, +1 range for bows & spells, +1 DEF.' },
    '~': { name: 'River', cost: Infinity, def: 0, cover: 0, atk: 0, rangeBonus: 0,
           blurb: 'Impassable. Cross at the bridge.' },
    '=': { name: 'Old Bridge', cost: 1, def: 0, cover: 0, atk: 0, rangeBonus: 0,
           blurb: 'The only dry crossing. Everyone knows it.' },
    '#': { name: 'Keep Wall', cost: Infinity, def: 0, cover: 0, atk: 0, rangeBonus: 0,
           blurb: 'Impassable stone.' },
    B: { name: 'Ember Banner', cost: 1, def: 2, cover: 0, atk: 0, rangeBonus: 0,
         blurb: 'Hold the banner: +2 DEF while you stand here.' },
    r: { name: 'Rubble', cost: 2, def: 1, cover: 10, atk: 0, rangeBonus: 0,
         blurb: 'Broken stone: −10% to be hit, +1 DEF. Costs 2.' },
  };

  EB.MAPS = [
    {
      name: 'Map 1 · Ember Ford',
      objective: 'Defeat all 5 raiders',
      intro: 'Raiders hold the far bank. Cross the bridge, use the pines.',
      rows: [
        '..F..~.F..',
        '.F.H.~..F.',
        '....F~.H..',
        '..F..=..F.',
        '.H...=....',
        '....F~.F.H',
        '.F...~....',
        '..B..~.F..',
      ],
      playerSpawns: [
        { cls: 'knight', name: 'Bram', x: 3, y: 6 },
        { cls: 'archer', name: 'Lyra', x: 1, y: 7 },
        { cls: 'mage', name: 'Cinder', x: 3, y: 7 },
        { cls: 'cleric', name: 'Mira', x: 2, y: 7 },
      ],
      enemySpawns: [
        { cls: 'raider', name: 'Rusk', x: 7, y: 3 },
        { cls: 'raider', name: 'Vetch', x: 8, y: 4 },
        { cls: 'skirmisher', name: 'Sable', x: 6, y: 5 },
        { cls: 'hexer', name: 'Morvain', x: 8, y: 2 },
        { cls: 'brute', name: 'Ghor', x: 7, y: 6 },
      ],
    },
    {
      name: 'Map 2 · The Ashen Keep',
      objective: 'Defeat Captain Varg and his guard',
      intro: 'The banner flies over the courtyard. Take the keep back.',
      rows: [
        '##..B...##',
        '#..r..r..#',
        '..F....F..',
        '.H.####.H.',
        '....##....',
        '.F..rr..F.',
        '..H....H..',
        '....FF....',
      ],
      playerSpawns: [
        { cls: 'knight', name: 'Bram', x: 4, y: 7 },
        { cls: 'archer', name: 'Lyra', x: 3, y: 7 },
        { cls: 'mage', name: 'Cinder', x: 6, y: 7 },
        { cls: 'cleric', name: 'Mira', x: 5, y: 7 },
      ],
      enemySpawns: [
        { cls: 'captain', name: 'Capt. Varg', x: 5, y: 1 },
        { cls: 'brute', name: 'Ghor', x: 4, y: 2 },
        { cls: 'hexer', name: 'Morvain', x: 7, y: 2 },
        { cls: 'skirmisher', name: 'Sable', x: 2, y: 4 },
        { cls: 'raider', name: 'Rusk', x: 7, y: 4 },
        { cls: 'raider', name: 'Vetch', x: 6, y: 4 },
      ],
    },
  ];

  EB.inBounds = function inBounds(x, y) {
    return x >= 0 && y >= 0 && x < EB.BOARD_W && y < EB.BOARD_H;
  };

  EB.terrainAt = function terrainAt(state, x, y) {
    if (!EB.inBounds(x, y)) return null;
    return EB.TERRAIN[state.grid[y][x]];
  };

  EB.terrainCharAt = function terrainCharAt(state, x, y) {
    return EB.inBounds(x, y) ? state.grid[y][x] : null;
  };

  EB.isPassable = function isPassable(state, x, y) {
    const t = EB.terrainAt(state, x, y);
    return !!t && t.cost !== Infinity;
  };
})();
