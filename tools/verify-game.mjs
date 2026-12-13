// Ember Banner — headless verification of the pure game logic.
// Loads the same source files the browser loads (minus rendering and
// input) into Node and asserts the tactics rules actually hold:
// terrain costs, blocking, ranges, forecast math, abilities, enemy AI
// legality, a full simulated campaign, and seed determinism.
// Run: node tools/verify-game.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const logicFiles = [
  'seeded-rng.js', 'board-terrain.js', 'units-and-classes.js',
  'pathfinding.js', 'combat-and-abilities.js', 'enemy-ai.js',
  'game-state.js',
];
for (const file of logicFiles) {
  vm.runInThisContext(readFileSync(join(root, 'game/src', file), 'utf8'),
    { filename: file });
}
const EB = globalThis.EB;

let passed = 0;
let failed = 0;
function check(label, condition) {
  if (condition) { passed++; }
  else { failed++; console.error('FAIL: ' + label); }
}
function eq(label, actual, expected) {
  check(label + ' (got ' + actual + ', want ' + expected + ')',
    actual === expected);
}
function byName(state, name) {
  return state.units.find((u) => u.name === name);
}

// --- Maps are well-formed ------------------------------------------------
for (const map of EB.MAPS) {
  eq(map.name + ' has 8 rows', map.rows.length, 8);
  check(map.name + ' rows are 10 wide',
    map.rows.every((row) => row.length === 10));
  const occupied = new Set();
  for (const spawn of [...map.playerSpawns, ...map.enemySpawns]) {
    const ch = map.rows[spawn.y][spawn.x];
    check(map.name + ' spawn ' + spawn.name + ' on passable ' + ch,
      EB.TERRAIN[ch].cost !== Infinity);
    const key = spawn.x + ',' + spawn.y;
    check(map.name + ' spawn ' + spawn.name + ' not stacked',
      !occupied.has(key));
    occupied.add(key);
  }
}

// --- Movement reach respects terrain and bodies ---------------------------
{
  const state = EB.newGame(42);
  const bram = byName(state, 'Bram'); // knight, move 4, at (3,6)
  const reach = EB.reachableTiles(state, bram);
  check('knight can stay put', reach.has('3,6'));
  check('river tile is never reachable', !reach.has('5,6'));
  check('knight can seize the bridge on turn one', reach.has('5,4'));
  check('cannot end on ally Cinder', !reach.has('3,7'));
  check('plain costs 1, forest beyond it costs 2 more',
    reach.get('2,6').cost === 1 && reach.get('1,6').cost === 3);
  const lyra = byName(state, 'Lyra'); // archer move 5 at (1,7)
  const lyraReach = EB.reachableTiles(state, lyra);
  check('archer reaches the hill (1,4)', lyraReach.has('1,4'));
  check('archer cannot cross the river', !lyraReach.has('6,7'));
  // Enemy bodies block: put a raider on the bridge, Bram cannot pass.
  const rusk = byName(state, 'Rusk');
  rusk.x = 5; rusk.y = 4;
  bram.x = 4; bram.y = 4;
  const blocked = EB.reachableTiles(state, bram);
  check('enemy on bridge blocks the tile', !blocked.has('5,4'));
  check('path to a reachable tile starts at the unit',
    EB.pathTo(blocked, 4, 3)[0].x === 4);
}

// --- Ranges: the archer ring and hill bonus --------------------------------
{
  const state = EB.newGame(42);
  const lyra = byName(state, 'Lyra');
  check('archer cannot shoot adjacent', !EB.inAttackRange(state, lyra, 1, 7, 1, 6));
  check('archer shoots at 3', EB.inAttackRange(state, lyra, 1, 7, 1, 4));
  check('archer cannot shoot at 4 on flat ground',
    !EB.inAttackRange(state, lyra, 1, 7, 1, 3));
  check('hill stretches archer range to 4',
    EB.inAttackRange(state, lyra, 1, 4, 1, 0));
  const bram = byName(state, 'Bram');
  check('knight range is exactly 1',
    EB.inAttackRange(state, bram, 2, 6, 2, 5) &&
    !EB.inAttackRange(state, bram, 2, 6, 2, 4));
}

// --- Forecast math: cover, hills, counters, lethal --------------------------
{
  const state = EB.newGame(7);
  const lyra = byName(state, 'Lyra');
  const sable = byName(state, 'Sable');
  // Sable in the pines at (2,3); Lyra shoots from (2,5), distance 2.
  sable.x = 2; sable.y = 3;
  lyra.x = 2; lyra.y = 5;
  const intoForest = EB.forecast(state, lyra, 2, 5, sable, {});
  eq('forest cover cuts hit to 68', intoForest.hit, 68);
  eq('forest def soaks damage (10-2-2)', intoForest.damage, 6);
  check('forecast explains the cover',
    intoForest.notes.some((n) => n.includes('cover')));
  const piercing = EB.forecast(state, lyra, 2, 5, sable,
    { ignoreCover: true, noCounter: true });
  eq('piercing ignores cover (hit 88)', piercing.hit, 88);

  const bram = byName(state, 'Bram');
  const rusk = byName(state, 'Rusk');
  bram.x = 5; bram.y = 4; rusk.x = 6; rusk.y = 4; rusk.hp = 14;
  const duel = EB.forecast(state, bram, 5, 4, rusk, {});
  eq('knight damage 11-3', duel.damage, 8);
  eq('melee hit 92', duel.hit, 92);
  check('surviving raider counters', duel.counter !== null);
  eq('counter damage 9-5', duel.counter.damage, 4);
  rusk.hp = 8;
  const lethal = EB.forecast(state, bram, 5, 4, rusk, {});
  check('lethal forecast flagged', lethal.lethal);
  check('no counter from the dead', lethal.counter === null);

  const cinder = byName(state, 'Cinder');
  const morvain = byName(state, 'Morvain');
  cinder.x = 5; cinder.y = 3; morvain.x = 7; morvain.y = 3; morvain.hp = 13;
  const spell = EB.forecast(state, cinder, 5, 3, morvain, {});
  eq('mage damage 13-1', spell.damage, 12);
  // 11 ATK - 1 DEF - 1 for standing beside Bram (banner-guard aura).
  eq('hexer counters at range 2 for 9 (aura)', spell.counter.damage, 9);
}

// --- Abilities ----------------------------------------------------------------
{
  const state = EB.newGame(99);
  const bram = byName(state, 'Bram');
  const rusk = byName(state, 'Rusk');
  const sable = byName(state, 'Sable');
  bram.x = 5; bram.y = 4;
  rusk.x = 6; rusk.y = 4; rusk.hp = 22;
  sable.x = 5; sable.y = 5; sable.hp = 17;
  const cleave = EB.useAbility(state, bram, null);
  check('cleave succeeds with two adjacent enemies', cleave.ok);
  check('cleave hurt both (or explained a miss)',
    rusk.hp < 22 || sable.hp < 17 || state.log.some((l) => l.includes('miss')));

  const cinder = byName(state, 'Cinder');
  cinder.x = 4; cinder.y = 4;
  rusk.x = 6; rusk.y = 4; rusk.hp = 20;
  sable.x = 6; sable.y = 5; sable.hp = 17;
  const nova = EB.useAbility(state, cinder, { x: 6, y: 4 });
  check('nova succeeds', nova.ok);
  eq('nova deals exactly 8 to centre', rusk.hp, 12);
  eq('nova deals exactly 8 to the plus arm', sable.hp, 9);

  const mira = byName(state, 'Mira');
  bram.hp = 10;
  const mend = EB.useAbility(state, mira, bram);
  check('mend succeeds', mend.ok);
  eq('mend heals 13', bram.hp, 23);
  bram.hp = bram.maxHp - 3;
  EB.useAbility(state, mira, bram);
  eq('mend caps at max HP', bram.hp, bram.maxHp);
}

// --- Turn order, dead skipping, win/lose ---------------------------------------
{
  const state = EB.newGame(1234);
  eq('order holds every unit', state.order.length, state.units.length);
  const initiatives = state.order.map((id) => EB.unitById(state, id).initiative);
  check('order is sorted by initiative',
    initiatives.every((v, i) => i === 0 || initiatives[i - 1] >= v));
  // Kill everyone except one hero and one enemy: turns alternate between them.
  const heroes = EB.aliveUnits(state, 'player');
  const enemies = EB.aliveUnits(state, 'enemy');
  heroes.slice(1).forEach((u) => { u.hp = 0; });
  enemies.slice(1).forEach((u) => { u.hp = 0; });
  check('battle not over with 1v1', EB.checkEnd(state) === null);
  let guard = 0;
  let sawRoundWrap = false;
  const startRound = state.round;
  while (guard++ < 30) {
    const next = EB.advanceTurn(state);
    if (!next) break;
    check('advance lands on a living unit', next.hp > 0);
    if (state.round > startRound) sawRoundWrap = true;
  }
  check('rounds wrap around', sawRoundWrap);
  enemies[0].hp = 0;
  eq('last enemy down = mapclear on map 1', EB.checkEnd(state), 'mapclear');
  EB.advanceTurn(state);
  check('hero HP carried for map 2', state.heroHpCarry !== null);
  EB.startMap(state, 1);
  eq('map 2 has 6 enemies', EB.aliveUnits(state, 'enemy').length, 6);
  EB.aliveUnits(state, 'enemy').forEach((u) => { u.hp = 0; });
  eq('clearing the keep = victory', EB.checkEnd(state), 'victory');
  EB.aliveUnits(state, 'player').forEach((u) => { u.hp = 0; });
  eq('no heroes standing = defeat', EB.checkEnd(state), 'defeat');
}

// --- Full simulated campaign: AI legality + the battle ends ---------------------
function heroPolicy(state, hero) {
  // A simple competent hero: mend the wounded, else hit the weakest
  // reachable enemy, else advance toward the nearest enemy.
  if (hero.cls === 'cleric') {
    const wounded = EB.aliveUnits(state, 'player')
      .filter((a) => a.hp < a.maxHp - 6 &&
        EB.manhattan(hero.x, hero.y, a.x, a.y) <= 3)
      .sort((a, b) => a.hp - b.hp)[0];
    if (wounded) { EB.useAbility(state, hero, wounded); return; }
  }
  const reach = EB.reachableTiles(state, hero);
  let best = null;
  for (const node of reach.values()) {
    for (const target of EB.targetsFrom(state, hero, node.x, node.y)) {
      const fc = EB.forecast(state, hero, node.x, node.y, target, {});
      const score = fc.damage * fc.hit / 100 + (fc.lethal ? 20 : 0) -
        (fc.counter ? fc.counter.damage * 0.6 : 0);
      if (!best || score > best.score) {
        best = { score, x: node.x, y: node.y, target };
      }
    }
  }
  if (best) {
    EB.applyMove(state, hero, best.x, best.y);
    EB.resolveAttack(state, hero, best.target, {});
    return;
  }
  const enemies = EB.aliveUnits(state, 'enemy');
  let advance = null;
  for (const node of reach.values()) {
    const dist = Math.min(...enemies.map(
      (e) => EB.manhattan(node.x, node.y, e.x, e.y)));
    if (!advance || dist < advance.dist) {
      advance = { dist, x: node.x, y: node.y };
    }
  }
  if (advance) EB.applyMove(state, hero, advance.x, advance.y);
}

function simulateCampaign(seed) {
  const state = EB.newGame(seed);
  let actions = 0;
  let aiLegal = true;
  while (actions < 600) {
    const end = EB.checkEnd(state);
    if (end === 'mapclear') {
      EB.advanceTurn(state); // records carry-over
      EB.startMap(state, 1);
      continue;
    }
    if (end) return { result: end, actions, aiLegal, state };
    const active = EB.activeUnit(state);
    if (active.side === 'enemy') {
      const reach = EB.reachableTiles(state, active);
      const action = EB.enemyChooseAction(state, active);
      if (!reach.has(action.moveTo.x + ',' + action.moveTo.y)) aiLegal = false;
      if (action.targetId) {
        const target = EB.unitById(state, action.targetId);
        if (!EB.inAttackRange(state, active,
            action.moveTo.x, action.moveTo.y, target.x, target.y)) {
          aiLegal = false;
        }
      }
      EB.applyMove(state, active, action.moveTo.x, action.moveTo.y);
      if (action.targetId) {
        const target = EB.unitById(state, action.targetId);
        if (target.hp > 0) EB.resolveAttack(state, active, target, {});
      }
    } else {
      heroPolicy(state, active);
    }
    actions++;
    EB.advanceTurn(state);
  }
  return { result: 'timeout', actions, aiLegal, state };
}

{
  const outcomes = {};
  for (const seed of [1, 7, 42, 20261213, 555, 9001]) {
    const run = simulateCampaign(seed);
    outcomes[run.result] = (outcomes[run.result] || 0) + 1;
    check('seed ' + seed + ' campaign ends (' + run.result +
      ' in ' + run.actions + ' actions)', run.result !== 'timeout');
    check('seed ' + seed + ' enemy AI always legal', run.aiLegal);
  }
  console.log('simulated campaign outcomes:', JSON.stringify(outcomes));
}

// --- Determinism: same seed, same battle -----------------------------------------
{
  const a = simulateCampaign(20261213);
  const b = simulateCampaign(20261213);
  eq('same seed same result', a.result, b.result);
  eq('same seed same action count', a.actions, b.actions);
  eq('same seed same final log length', a.state.log.length, b.state.log.length);
  eq('same seed same kills', a.state.stats.kills, b.state.stats.kills);
  const rngA = EB.createRng(5);
  const rngB = EB.createRng(5);
  check('rng streams match',
    [0, 0, 0, 0, 0].every(() => rngA.next() === rngB.next()));
}

console.log(passed + ' assertions passed, ' + failed + ' failed');
if (failed) process.exit(1);
