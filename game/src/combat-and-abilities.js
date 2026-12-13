// Ember Banner — damage forecasts, resolved attacks, and hero abilities.
// The forecast is the contract: before you commit, the panel shows the
// exact damage, hit chance and counterattack, with the terrain reasons
// spelled out. A miss then explains itself instead of feeling rigged.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});

  EB.CRIT_CHANCE = 10;
  EB.CRIT_MULTIPLIER = 1.5;

  function sideBonus(state, unit) {
    // Bram's banner-guard aura: allies beside the knight soak 1 less.
    if (unit.side !== 'player' || unit.cls === 'knight') return 0;
    const knight = EB.aliveUnits(state, 'player').find((u) => u.cls === 'knight');
    if (!knight) return 0;
    return EB.manhattan(unit.x, unit.y, knight.x, knight.y) === 1 ? 1 : 0;
  }

  // One strike's numbers, from attacker standing at (ax, ay).
  function strikeNumbers(state, attacker, ax, ay, defender, options) {
    const opts = options || {};
    const atkCls = EB.classOf(attacker);
    const defCls = EB.classOf(defender);
    const atkTerrain = EB.terrainAt(state, ax, ay);
    const defTerrain = EB.terrainAt(state, defender.x, defender.y);
    const notes = [];

    let atk = atkCls.atk + (atkTerrain ? atkTerrain.atk : 0);
    if (atkTerrain && atkTerrain.atk) notes.push('Hill +2 ATK');
    if (opts.damageScale) atk = Math.round(atk * opts.damageScale);

    const aura = sideBonus(state, defender);
    const def = defCls.def + (defTerrain ? defTerrain.def : 0) + aura;
    if (defTerrain && defTerrain.def) {
      notes.push(defTerrain.name + ' +' + defTerrain.def + ' DEF');
    }
    if (aura) notes.push('Beside Bram +1 DEF');

    const damage = Math.max(1, atk - def);

    let hit = atkCls.ranged ? 88 : 92;
    const cover = opts.ignoreCover ? 0 : (defTerrain ? defTerrain.cover : 0);
    if (cover) {
      hit -= cover;
      notes.push(defTerrain.name + ' cover −' + cover + '% hit');
    }
    if (opts.ignoreCover && defTerrain && defTerrain.cover) {
      notes.push('Piercing ignores cover');
    }
    if (atkTerrain && atkTerrain.atk && atkCls.ranged) {
      hit += 8;
      notes.push('High ground +8% hit');
    }
    hit = Math.max(30, Math.min(100, hit));
    return { damage: damage, hit: hit, crit: EB.CRIT_CHANCE, notes: notes };
  }

  // Full forecast including the counterattack, if the defender would
  // survive and can reach back. Pure: reads state, changes nothing.
  EB.forecast = function forecast(state, attacker, ax, ay, defender, options) {
    const opts = options || {};
    const main = strikeNumbers(state, attacker, ax, ay, defender, opts);
    let counter = null;
    const survives = defender.hp > main.damage;
    if (!opts.noCounter && survives &&
        EB.inAttackRange(state, defender, defender.x, defender.y, ax, ay)) {
      counter = strikeNumbers(state, defender, defender.x, defender.y,
        Object.assign({}, attacker, { x: ax, y: ay }), {});
      counter.notes.push('Counterattack');
    }
    return {
      damage: main.damage, hit: main.hit, crit: main.crit,
      lethal: defender.hp <= main.damage,
      counter: counter, notes: main.notes,
    };
  };

  function applyStrike(state, rng, attacker, defender, numbers, events, label) {
    if (!rng.percent(numbers.hit)) {
      const coverNote = numbers.notes.find((n) => n.indexOf('cover') >= 0);
      events.push({ type: 'miss', unitId: defender.id, x: defender.x, y: defender.y,
        text: 'MISS' });
      EB.logEvent(state, attacker.name + ' misses ' + defender.name +
        (coverNote ? ' — ' + coverNote.toLowerCase() + '.' : '.'));
      return;
    }
    const crit = rng.percent(EB.CRIT_CHANCE);
    const damage = crit
      ? Math.round(numbers.damage * EB.CRIT_MULTIPLIER)
      : numbers.damage;
    defender.hp = Math.max(0, defender.hp - damage);
    defender.flash = 0.35;
    events.push({ type: crit ? 'crit' : 'hit', unitId: defender.id,
      x: defender.x, y: defender.y, damage: damage,
      text: (crit ? 'CRIT ' : '') + '−' + damage });
    if (attacker.side === 'player') state.stats.damageDealt += damage;
    EB.logEvent(state, (label || attacker.name + ' hits ') + defender.name +
      ' for ' + damage + (crit ? ' (critical!)' : '') +
      (defender.hp <= 0 ? ' — ' + defender.name + ' falls!' : '.'));
    if (defender.hp <= 0 && attacker.side === 'player') state.stats.kills++;
  }

  // A normal attack plus the counter, if any. Returns visual events.
  EB.resolveAttack = function resolveAttack(state, attacker, defender, options) {
    const opts = options || {};
    const events = [];
    const numbers = strikeNumbers(state, attacker, attacker.x, attacker.y,
      defender, opts);
    applyStrike(state, state.rng, attacker, defender, numbers, events);
    if (!opts.noCounter && defender.hp > 0 && attacker.hp > 0 &&
        EB.inAttackRange(state, defender, defender.x, defender.y,
          attacker.x, attacker.y)) {
      const back = strikeNumbers(state, defender, defender.x, defender.y,
        attacker, {});
      events.push({ type: 'counter', unitId: defender.id,
        x: defender.x, y: defender.y, text: 'COUNTER' });
      applyStrike(state, state.rng, defender, attacker, back, events,
        defender.name + ' counters ');
    }
    return events;
  };

  // --- Hero abilities -------------------------------------------------
  // Each returns {ok, events, message}. Target is a unit for piercing
  // and mend, a tile {x,y} for nova, and unused for cleave.

  EB.abilityRing = function abilityRing(state, unit) {
    const kind = EB.classOf(unit).ability.kind;
    if (kind === 'piercing') return { min: 2, max: 4 };
    if (kind === 'nova') return { min: 0, max: 2 };
    if (kind === 'mend') return { min: 0, max: 3 };
    return { min: 1, max: 1 }; // cleave: the tiles around Bram
  };

  EB.useAbility = function useAbility(state, unit, target) {
    const kind = EB.classOf(unit).ability.kind;
    const events = [];

    if (kind === 'cleave') {
      const victims = EB.aliveUnits(state, 'enemy').filter(
        (e) => EB.manhattan(unit.x, unit.y, e.x, e.y) === 1);
      if (!victims.length) {
        return { ok: false, events: events, message: 'No enemy beside Bram.' };
      }
      EB.logEvent(state, unit.name + ' cleaves in a burning arc!');
      for (const victim of victims) {
        const numbers = strikeNumbers(state, unit, unit.x, unit.y, victim,
          { damageScale: 0.7 });
        applyStrike(state, state.rng, unit, victim, numbers, events,
          unit.name + ' cleaves ');
      }
      return { ok: true, events: events };
    }

    if (kind === 'piercing') {
      if (!target || target.side !== 'enemy') {
        return { ok: false, events: events, message: 'Pick an enemy.' };
      }
      EB.logEvent(state, unit.name + ' looses a piercing shot!');
      const numbers = strikeNumbers(state, unit, unit.x, unit.y, target,
        { ignoreCover: true });
      applyStrike(state, state.rng, unit, target, numbers, events,
        unit.name + ' pierces ');
      return { ok: true, events: events };
    }

    if (kind === 'nova') {
      if (!target) return { ok: false, events: events, message: 'Pick a tile.' };
      const blast = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => ({ x: target.x + dx, y: target.y + dy }))
        .filter((t) => EB.inBounds(t.x, t.y));
      EB.logEvent(state, unit.name + ' calls down an ember nova!');
      for (const tile of blast) {
        events.push({ type: 'nova', x: tile.x, y: tile.y, text: '✦' });
        const victim = EB.unitAt(state, tile.x, tile.y);
        if (victim && victim.side === 'enemy') {
          victim.hp = Math.max(0, victim.hp - 8);
          victim.flash = 0.35;
          state.stats.damageDealt += 8;
          events.push({ type: 'hit', unitId: victim.id, x: tile.x, y: tile.y,
            damage: 8, text: '−8' });
          EB.logEvent(state, 'Nova scorches ' + victim.name + ' for 8' +
            (victim.hp <= 0 ? ' — ' + victim.name + ' falls!' : '.'));
          if (victim.hp <= 0) state.stats.kills++;
        }
      }
      return { ok: true, events: events };
    }

    if (kind === 'mend') {
      if (!target || target.side !== 'player') {
        return { ok: false, events: events, message: 'Pick an ally.' };
      }
      const healed = Math.min(13, target.maxHp - target.hp);
      target.hp += healed;
      events.push({ type: 'heal', unitId: target.id, x: target.x, y: target.y,
        damage: -healed, text: '+' + healed });
      EB.logEvent(state, unit.name + ' mends ' + target.name +
        ' for ' + healed + ' HP.');
      return { ok: true, events: events };
    }

    return { ok: false, events: events, message: 'Unknown ability.' };
  };
})();
