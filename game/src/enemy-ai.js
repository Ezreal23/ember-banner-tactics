// Ember Banner — enemy decision-making.
// Every enemy scores each tile it can reach against each hero it could
// hit from there: expected damage, a kill bonus, a wounded-target bonus,
// minus the counterattack it would eat, plus a taste for cover and high
// ground. With nobody in reach it advances on the nearest hero — and
// the skirmisher deliberately angles for the softest target.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});

  function tileAppeal(state, unit, x, y) {
    const terrain = EB.terrainAt(state, x, y);
    let score = terrain.def * 1.6 + terrain.cover * 0.06;
    if (EB.classOf(unit).ranged) score += terrain.atk * 1.2 + terrain.rangeBonus * 2;
    return score;
  }

  function attackScore(state, unit, x, y, target) {
    const fc = EB.forecast(state, unit, x, y, target, {});
    let score = fc.damage * (fc.hit / 100) * 3;
    if (fc.lethal && fc.hit >= 60) score += 26; // finish them
    score += (1 - target.hp / target.maxHp) * 9; // prefer the wounded
    if (target.cls === 'cleric' || target.cls === 'mage') score += 4;
    if (fc.counter) score -= fc.counter.damage * (fc.counter.hit / 100) * 1.7;
    return score;
  }

  // Returns {path, moveTo:{x,y}, targetId|null}. Pure choice: the caller
  // animates the path, then resolves the attack if targetId is set.
  EB.enemyChooseAction = function enemyChooseAction(state, unit) {
    const reach = EB.reachableTiles(state, unit);
    const heroes = EB.aliveUnits(state, 'player');
    let best = null;

    for (const node of reach.values()) {
      const targets = EB.targetsFrom(state, unit, node.x, node.y);
      for (const target of targets) {
        const score = attackScore(state, unit, node.x, node.y, target) +
          tileAppeal(state, unit, node.x, node.y) - node.cost * 0.15;
        if (!best || score > best.score) {
          best = { score: score, moveTo: { x: node.x, y: node.y },
                   targetId: target.id };
        }
      }
    }
    if (best) {
      best.path = EB.pathTo(reach, best.moveTo.x, best.moveTo.y);
      return best;
    }

    // Nobody reachable: close the distance. Skirmishers hunt the
    // weakest hero; everyone else takes the nearest.
    let quarry = heroes[0];
    for (const hero of heroes) {
      if (unit.cls === 'skirmisher') {
        if (hero.hp < quarry.hp) quarry = hero;
      } else if (EB.manhattan(unit.x, unit.y, hero.x, hero.y) <
                 EB.manhattan(unit.x, unit.y, quarry.x, quarry.y)) {
        quarry = hero;
      }
    }
    let bestAdvance = null;
    for (const node of reach.values()) {
      const dist = EB.manhattan(node.x, node.y, quarry.x, quarry.y);
      const score = -dist * 4 + tileAppeal(state, unit, node.x, node.y) -
        node.cost * 0.1;
      if (!bestAdvance || score > bestAdvance.score) {
        bestAdvance = { score: score, moveTo: { x: node.x, y: node.y },
                        targetId: null };
      }
    }
    bestAdvance.path = EB.pathTo(reach, bestAdvance.moveTo.x, bestAdvance.moveTo.y);
    return bestAdvance;
  };
})();
