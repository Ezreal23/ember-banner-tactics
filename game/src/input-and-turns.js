// Ember Banner — input, turn flow, animation, and screenshot scenes.
// One hero acts at a time in initiative order: move (blue reach), then
// attack (red ring, forecast on hover), use an ability, or wait.
// Enemies then take their turns in the same queue, animated step by
// step so the player can follow every decision the AI makes.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});
  const L = EB.LAYOUT;

  const params = new URLSearchParams(globalThis.location.search);
  const seed = parseInt(params.get('seed') || '20261213', 10) >>> 0;
  const shotName = params.get('shot');

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const view = {
    state: EB.newGame(seed),
    time: 0,
    mouse: null,
    hover: null,
    cursor: { x: 2, y: 6 },
    cursorVisible: false,
    mode: 'move', // 'move' | 'attack' | 'ability'
    reach: null,
    attackTiles: null,
    abilityTiles: null,
    targetIds: new Set(),
    healTargetIds: new Set(),
    pathPreview: null,
    novaPreview: null,
    forecast: null,
    panelUnit: null,
    terrainFocus: null,
    instruction: '',
    floaters: [],
    banner: null,
  };

  let busy = false; // an animation or enemy sequence is running
  const scheduled = []; // {at, fn}
  const tweens = []; // {unit, fromX, fromY, toX, toY, start, dur, done}
  let restartCount = 0;

  function schedule(delaySeconds, fn) {
    scheduled.push({ at: view.time + delaySeconds, fn: fn });
  }

  function addFloaters(events) {
    for (const ev of events) {
      if (!ev.text) continue;
      const color = ev.type === 'heal' ? '#8fe36a'
        : ev.type === 'miss' ? '#cfd8e3'
        : ev.type === 'crit' ? '#ffd97a'
        : ev.type === 'nova' ? '#ffb347'
        : ev.type === 'counter' ? '#ff9a8a' : '#ffffff';
      view.floaters.push({ x: ev.x, y: ev.y, text: ev.text, color: color,
        life: 1, big: ev.type === 'crit' });
      if (ev.type === 'hit') EB.sounds.hit();
      if (ev.type === 'crit') EB.sounds.crit();
      if (ev.type === 'miss') EB.sounds.miss();
      if (ev.type === 'heal') EB.sounds.heal();
      if (ev.type === 'nova') EB.sounds.nova();
    }
  }

  // --- Selection overlays -------------------------------------------------

  function refreshOverlays() {
    const state = view.state;
    const active = EB.activeUnit(state);
    view.reach = null;
    view.attackTiles = null;
    view.abilityTiles = null;
    view.targetIds = new Set();
    view.healTargetIds = new Set();
    view.pathPreview = null;
    view.novaPreview = null;
    if (!active || state.phase !== 'player' || busy) return;

    if (view.mode === 'ability') {
      const ring = EB.abilityRing(state, active);
      view.abilityTiles = EB.attackRingTiles(state, active,
        active.x, active.y, ring);
      const kind = EB.classOf(active).ability.kind;
      if (kind === 'piercing' || kind === 'cleave') {
        for (const t of EB.targetsFrom(state, active, active.x, active.y, ring)) {
          view.targetIds.add(t.id);
        }
      }
      if (kind === 'mend') {
        for (const ally of EB.aliveUnits(state, 'player')) {
          const d = EB.manhattan(active.x, active.y, ally.x, ally.y);
          if (d >= ring.min && d <= ring.max && ally.hp < ally.maxHp) {
            view.healTargetIds.add(ally.id);
          }
        }
      }
      return;
    }

    if (view.mode === 'move' && !active.hasMoved) {
      view.reach = EB.reachableTiles(state, active);
    }
    view.attackTiles = EB.attackRingTiles(state, active, active.x, active.y);
    for (const t of EB.targetsFrom(state, active, active.x, active.y)) {
      view.targetIds.add(t.id);
    }
  }

  function setInstructionForMode() {
    const active = EB.activeUnit(view.state);
    if (!active || view.state.phase !== 'player') return;
    const cls = EB.classOf(active);
    if (view.mode === 'move') {
      view.instruction = active.name + ' (' + cls.title + ') — click a blue tile to move ' +
        '(move ' + cls.move + '), or click a bracketed enemy to attack now.';
    } else if (view.mode === 'attack') {
      view.instruction = active.name + ' — click a bracketed enemy to attack ' +
        '(red = range ' + cls.minRange + '–' + cls.maxRange + '), Q for ' +
        cls.ability.name + ', Space to wait.';
    } else {
      view.instruction = active.name + ' — ' + cls.ability.name + ': ' +
        cls.ability.desc + ' Click a highlighted target, Esc to cancel.';
    }
  }

  function beginPlayerTurn() {
    const active = EB.activeUnit(view.state);
    view.mode = active.hasMoved ? 'attack' : 'move';
    view.panelUnit = active;
    view.forecast = null;
    view.cursor = { x: active.x, y: active.y };
    refreshOverlays();
    setInstructionForMode();
    EB.sounds.turn();
  }

  // --- Animation helpers ----------------------------------------------------

  function animatePath(unit, path, done) {
    if (!path || path.length <= 1) { done(); return; }
    let i = 1;
    const step = () => {
      if (i >= path.length) { done(); return; }
      const from = path[i - 1];
      const to = path[i];
      i++;
      EB.sounds.step();
      tweens.push({ unit: unit, fromX: from.x, fromY: from.y,
        toX: to.x, toY: to.y, start: view.time, dur: 0.17, done: step });
    };
    step();
  }

  function animateLunge(unit, target, done) {
    const dx = Math.sign(target.x - unit.x) * 13;
    const dy = Math.sign(target.y - unit.y) * 9;
    unit.lungeX = dx;
    unit.lungeY = dy;
    schedule(0.16, () => {
      unit.lungeX = 0;
      unit.lungeY = 0;
      done();
    });
  }

  // --- Ending turns -----------------------------------------------------------

  function afterAction() {
    const end = EB.checkEnd(view.state);
    if (end) { showEndBanner(end); return; }
    const next = EB.advanceTurn(view.state);
    if (!next) { showEndBanner(view.state.result); return; }
    if (next.side === 'player') {
      busy = false;
      beginPlayerTurn();
    } else {
      runEnemyTurn(next);
    }
  }

  function finishPlayerAction() {
    const active = EB.activeUnit(view.state);
    if (active) active.hasActed = true;
    view.forecast = null;
    busy = true;
    refreshOverlays();
    schedule(0.55, afterAction);
  }

  function runEnemyTurn(unit) {
    busy = true;
    view.panelUnit = unit;
    view.instruction = unit.name + ' (' + EB.classOf(unit).title +
      ') is acting… watch the turn order.';
    refreshOverlays();
    schedule(0.45, () => {
      const action = EB.enemyChooseAction(view.state, unit);
      animatePath(unit, action.path, () => {
        EB.applyMove(view.state, unit, action.moveTo.x, action.moveTo.y);
        unit.drawX = unit.x;
        unit.drawY = unit.y;
        const target = action.targetId
          ? EB.unitById(view.state, action.targetId) : null;
        if (target && target.hp > 0) {
          EB.sounds.swing();
          animateLunge(unit, target, () => {
            addFloaters(EB.resolveAttack(view.state, unit, target, {}));
            schedule(0.7, afterAction);
          });
        } else {
          EB.logEvent(view.state, unit.name + ' advances.');
          schedule(0.4, afterAction);
        }
      });
    });
  }

  function showEndBanner(end) {
    busy = false;
    const state = view.state;
    if (end === 'defeat') {
      EB.sounds.defeat();
      view.banner = {
        title: 'DEFEAT', titleColor: '#ff8a7a',
        subtitle: 'The banner falls at ' + state.map.name + '.',
        lines: ['Rounds survived: ' + state.round,
          'Enemies felled: ' + state.stats.kills,
          'Use the forest, the hills, and Mira’s Mend.'],
        buttonLabel: 'Try again', buttonSub: 'Enter',
      };
    } else if (end === 'mapclear') {
      EB.sounds.victory();
      view.banner = {
        title: 'MAP CLEAR!', titleColor: '#ffd97a',
        subtitle: 'Ember Ford is yours. The Ashen Keep awaits.',
        lines: ['Cleared in ' + state.round + ' rounds · ' +
            state.stats.kills + ' enemies felled',
          'The banner’s blessing restores your heroes.',
          'Next: defeat Captain Varg and his guard.'],
        buttonLabel: 'To the Ashen Keep ▸', buttonSub: 'Enter',
      };
    } else {
      EB.sounds.victory();
      view.banner = {
        title: 'VICTORY!', titleColor: '#ffd97a',
        subtitle: 'The Ember Banner flies over the Ashen Keep.',
        lines: ['Campaign won in ' + (state.stats.roundsPlayed + state.round) +
            ' rounds · ' + state.stats.kills + ' enemies felled',
          'Damage dealt by your heroes: ' + state.stats.damageDealt,
          'Every map ends — this one ends in triumph.'],
        buttonLabel: 'Play again', buttonSub: 'Enter',
      };
    }
    view.instruction = view.banner.subtitle;
    refreshOverlays();
  }

  function bannerButtonPressed() {
    const state = view.state;
    view.banner = null;
    if (state.result === 'mapclear') {
      EB.startMap(state, state.mapIndex + 1);
      const active = EB.activeUnit(state);
      if (active.side === 'player') beginPlayerTurn();
      else runEnemyTurn(active);
    } else {
      restartCount++;
      view.state = EB.newGame(seed + restartCount * 7919);
      const active = EB.activeUnit(view.state);
      if (active.side === 'player') beginPlayerTurn();
      else runEnemyTurn(active);
    }
  }

  // --- Player actions -----------------------------------------------------------

  function playerAttack(target) {
    const active = EB.activeUnit(view.state);
    busy = true;
    refreshOverlays();
    if (EB.classOf(active).ranged) EB.sounds.bow(); else EB.sounds.swing();
    animateLunge(active, target, () => {
      addFloaters(EB.resolveAttack(view.state, active, target, {}));
      finishPlayerAction();
    });
  }

  function playerAbility(target) {
    const active = EB.activeUnit(view.state);
    const result = EB.useAbility(view.state, active, target);
    if (!result.ok) {
      view.instruction = result.message + ' Esc to cancel.';
      return;
    }
    busy = true;
    refreshOverlays();
    addFloaters(result.events);
    finishPlayerAction();
  }

  function clickTile(x, y) {
    const state = view.state;
    if (view.banner || busy || state.phase !== 'player') return;
    const active = EB.activeUnit(state);
    const clicked = EB.unitAt(state, x, y);

    if (view.mode === 'ability') {
      const kind = EB.classOf(active).ability.kind;
      if (kind === 'cleave') { playerAbility(null); return; }
      if (kind === 'nova') {
        const ring = EB.abilityRing(state, active);
        if (EB.manhattan(active.x, active.y, x, y) <= ring.max) {
          playerAbility({ x: x, y: y });
        }
        return;
      }
      if (clicked && (view.targetIds.has(clicked.id) ||
          view.healTargetIds.has(clicked.id))) {
        playerAbility(clicked);
      }
      return;
    }

    if (clicked && clicked.side === 'enemy' && view.targetIds.has(clicked.id)) {
      playerAttack(clicked);
      return;
    }
    if (view.mode === 'move' && view.reach &&
        view.reach.has(EB.tileKey(x, y)) &&
        !(x === active.x && y === active.y)) {
      const path = EB.pathTo(view.reach, x, y);
      busy = true;
      refreshOverlays();
      animatePath(active, path, () => {
        EB.applyMove(state, active, x, y);
        active.drawX = x;
        active.drawY = y;
        busy = false;
        view.mode = 'attack';
        refreshOverlays();
        setInstructionForMode();
      });
      return;
    }
    if (clicked && clicked.id === active.id) {
      view.mode = 'attack';
      refreshOverlays();
      setInstructionForMode();
      return;
    }
    if (clicked) {
      view.panelUnit = clicked;
      EB.sounds.select();
      if (clicked.side === 'enemy') {
        view.instruction = clicked.name + ' is out of ' + active.name +
          '’s range — move closer, or pick another target.';
      }
    }
  }

  function updateHover(x, y) {
    const state = view.state;
    view.hover = { x: x, y: y };
    view.terrainFocus = { x: x, y: y };
    view.pathPreview = null;
    view.novaPreview = null;
    view.forecast = null;
    if (busy || view.banner) return;
    const active = EB.activeUnit(state);
    const hovered = EB.unitAt(state, x, y);
    if (hovered) view.panelUnit = hovered;
    else if (state.phase === 'player' && active) view.panelUnit = active;

    if (state.phase !== 'player' || !active) return;
    if (view.mode === 'move' && view.reach &&
        view.reach.has(EB.tileKey(x, y))) {
      view.pathPreview = EB.pathTo(view.reach, x, y);
    }
    if (view.mode === 'ability') {
      const kind = EB.classOf(active).ability.kind;
      if (kind === 'nova' &&
          EB.manhattan(active.x, active.y, x, y) <= 2) {
        view.novaPreview = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
          .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
          .filter((t) => EB.inBounds(t.x, t.y));
      }
      if (kind === 'piercing' && hovered && view.targetIds.has(hovered.id)) {
        view.forecast = { attacker: active, defender: hovered,
          title: '✦ PIERCING SHOT FORECAST',
          fc: EB.forecast(state, active, active.x, active.y, hovered,
            { ignoreCover: true, noCounter: true }) };
      }
      return;
    }
    if (hovered && hovered.side === 'enemy' && view.targetIds.has(hovered.id)) {
      view.forecast = { attacker: active, defender: hovered,
        fc: EB.forecast(state, active, active.x, active.y, hovered, {}) };
    }
  }

  // --- DOM wiring -----------------------------------------------------------------

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (L.width / rect.width),
      y: (event.clientY - rect.top) * (L.height / rect.height),
    };
  }

  function inRect(pos, rect) {
    return pos.x >= rect.x && pos.x <= rect.x + rect.w &&
      pos.y >= rect.y && pos.y <= rect.y + rect.h;
  }

  canvas.addEventListener('mousemove', (event) => {
    const pos = canvasPos(event);
    view.mouse = pos;
    const tx = Math.floor((pos.x - L.boardX) / L.tile);
    const ty = Math.floor((pos.y - L.boardY) / L.tile);
    if (EB.inBounds(tx, ty)) updateHover(tx, ty);
  });

  canvas.addEventListener('click', (event) => {
    EB.sounds.unlock();
    const pos = canvasPos(event);
    if (view.banner) {
      if (inRect(pos, EB.BANNER_BUTTON)) bannerButtonPressed();
      return;
    }
    if (inRect(pos, EB.BUTTONS.ability)) { toggleAbility(); return; }
    if (inRect(pos, EB.BUTTONS.wait)) { waitTurn(); return; }
    if (inRect(pos, EB.BUTTONS.restart)) { restartCampaign(); return; }
    const tx = Math.floor((pos.x - L.boardX) / L.tile);
    const ty = Math.floor((pos.y - L.boardY) / L.tile);
    if (EB.inBounds(tx, ty)) {
      view.cursor = { x: tx, y: ty };
      clickTile(tx, ty);
    }
  });

  function toggleAbility() {
    if (busy || view.state.phase !== 'player' || view.banner) return;
    view.mode = view.mode === 'ability' ? 'attack' : 'ability';
    EB.sounds.select();
    refreshOverlays();
    setInstructionForMode();
    if (view.mode === 'ability' &&
        EB.classOf(EB.activeUnit(view.state)).ability.kind === 'cleave') {
      view.instruction = 'Cleave: click anywhere on the board to strike ' +
        'every adjacent enemy. Esc to cancel.';
    }
  }

  function waitTurn() {
    if (busy || view.state.phase !== 'player' || view.banner) return;
    const active = EB.activeUnit(view.state);
    EB.logEvent(view.state, active.name + ' waits.');
    finishPlayerAction();
  }

  function restartCampaign() {
    restartCount++;
    view.state = EB.newGame(seed + restartCount * 7919);
    view.banner = null;
    busy = false;
    scheduled.length = 0;
    tweens.length = 0;
    const active = EB.activeUnit(view.state);
    if (active.side === 'player') beginPlayerTurn();
    else runEnemyTurn(active);
  }

  document.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key === 'Tab') {
      event.preventDefault();
      const heroes = EB.aliveUnits(view.state, 'player');
      if (!heroes.length) return;
      const current = heroes.findIndex((h) => view.panelUnit && h.id === view.panelUnit.id);
      const next = heroes[(current + 1) % heroes.length];
      view.panelUnit = next;
      view.cursor = { x: next.x, y: next.y };
      view.cursorVisible = true;
      updateHover(next.x, next.y);
      return;
    }
    if (view.banner) {
      if (key === 'Enter' || key === ' ') bannerButtonPressed();
      return;
    }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[key]) {
      event.preventDefault();
      view.cursorVisible = true;
      view.cursor.x = Math.max(0, Math.min(EB.BOARD_W - 1,
        view.cursor.x + arrows[key][0]));
      view.cursor.y = Math.max(0, Math.min(EB.BOARD_H - 1,
        view.cursor.y + arrows[key][1]));
      updateHover(view.cursor.x, view.cursor.y);
    } else if (key === 'Enter') {
      EB.sounds.unlock();
      clickTile(view.cursor.x, view.cursor.y);
    } else if (key === 'Escape') {
      if (view.mode === 'ability') {
        view.mode = 'attack';
        refreshOverlays();
        setInstructionForMode();
      }
    } else if (key === 'q' || key === 'Q') {
      toggleAbility();
    } else if (key === ' ') {
      event.preventDefault();
      waitTurn();
    } else if (key === 'm' || key === 'M') {
      view.instruction = EB.sounds.toggleMute() ? 'Sound muted.' : 'Sound on.';
    } else if (key === 'r' || key === 'R') {
      restartCampaign();
    }
  });

  // --- Screenshot scenes ---------------------------------------------------------
  // Deterministic mid-battle states, one per judged screenshot. Time is
  // frozen so the capture is identical on every run.

  function place(state, name, x, y, hp) {
    const unit = state.units.find((u) => u.name === name);
    unit.x = x; unit.y = y;
    unit.drawX = x; unit.drawY = y;
    if (hp !== undefined) unit.hp = hp;
    return unit;
  }

  function setOrder(state, namesInOrder, activeName, round) {
    state.order = namesInOrder.map(
      (name) => state.units.find((u) => u.name === name).id);
    state.turnPos = namesInOrder.indexOf(activeName);
    state.round = round;
    state.phase = 'player';
    state.result = null;
  }

  function setupShot(name) {
    const state = view.state;
    view.time = 1.35;
    if (name === 'cover') {
      place(state, 'Bram', 5, 4, 26);
      place(state, 'Lyra', 1, 4, 21);
      place(state, 'Cinder', 3, 5, 15);
      place(state, 'Mira', 2, 6, 23);
      place(state, 'Rusk', 6, 4, 14);
      place(state, 'Vetch', 7, 3, 22);
      place(state, 'Sable', 6, 5, 12);
      place(state, 'Morvain', 8, 2, 18);
      place(state, 'Ghor', 7, 6, 31);
      setOrder(state, ['Lyra', 'Sable', 'Mira', 'Bram', 'Morvain',
        'Cinder', 'Rusk', 'Vetch', 'Ghor'], 'Bram', 2);
      state.log = ['Lyra shoots Sable for 8.', 'Sable darts across the ford.',
        'Mira mends Cinder for 6.', 'Bram holds the bridge.'];
      view.mode = 'move';
      beginPlayerTurn();
      updateHover(6, 4); // forecast vs Rusk, bracketed
      view.instruction = 'Bram holds the bridge — blue: move reach · red: attack range. ' +
        'Hover shows the forecast; click Rusk to strike.';
    } else if (name === 'move') {
      place(state, 'Lyra', 1, 4, 19);
      place(state, 'Bram', 4, 4, 24);
      place(state, 'Cinder', 3, 6, 15);
      place(state, 'Mira', 2, 7, 21);
      place(state, 'Sable', 4, 5, 12);
      place(state, 'Rusk', 5, 4, 18);
      place(state, 'Vetch', 7, 3, 22);
      place(state, 'Morvain', 8, 2, 18);
      place(state, 'Ghor', 7, 6, 36);
      setOrder(state, ['Sable', 'Lyra', 'Mira', 'Cinder', 'Rusk',
        'Bram', 'Morvain', 'Vetch', 'Ghor'], 'Lyra', 2);
      state.log = ['Sable slips past the bridge!', 'Lyra takes the high hill.',
        'Hill: +1 bow range, +2 ATK.'];
      view.mode = 'move';
      beginPlayerTurn();
      updateHover(2, 3); // path preview into the pines
      view.instruction = 'Lyra on the hill: range 2–4. Blue = move reach (5), ' +
        'path previewed into forest cover (−20% to be hit).';
    } else if (name === 'attack') {
      place(state, 'Cinder', 5, 3, 13);
      place(state, 'Bram', 5, 4, 21);
      place(state, 'Lyra', 3, 4, 17);
      place(state, 'Mira', 4, 6, 20);
      place(state, 'Morvain', 7, 3, 13);
      place(state, 'Rusk', 6, 4, 9);
      place(state, 'Sable', 6, 5, 12);
      place(state, 'Vetch', 8, 4, 22);
      place(state, 'Ghor', 7, 6, 27);
      setOrder(state, ['Lyra', 'Sable', 'Mira', 'Cinder', 'Morvain',
        'Bram', 'Rusk', 'Vetch', 'Ghor'], 'Cinder', 3);
      state.log = ['Bram cleaves Rusk and Sable!', 'Mira mends Bram for 9.',
        'Cinder lines up the hexer…'];
      view.mode = 'attack';
      const cinder = EB.activeUnit(state);
      cinder.hasMoved = true;
      view.panelUnit = cinder;
      refreshOverlays();
      updateHover(7, 3); // forecast vs Morvain
      view.instruction = 'Cinder targets Morvain — the forecast shows damage, ' +
        'hit chance and the counter before you commit.';
    } else if (name === 'victory') {
      EB.startMap(state, 1);
      // Heroes stand in the top row around the banner, above the
      // victory panel, so the shot shows the squad that won.
      place(state, 'Bram', 4, 1, 19);
      place(state, 'Mira', 5, 1, 20);
      place(state, 'Lyra', 2, 1, 14);
      place(state, 'Cinder', 7, 1, 11);
      for (const enemy of EB.aliveUnits(state, 'enemy')) enemy.hp = 0;
      setOrder(state, ['Lyra', 'Sable', 'Mira', 'Capt. Varg', 'Cinder',
        'Bram', 'Morvain', 'Rusk', 'Vetch', 'Ghor'], 'Bram', 6);
      state.phase = 'over';
      state.result = 'victory';
      state.stats.kills = 11;
      state.stats.damageDealt = 148;
      state.stats.roundsPlayed = 4;
      state.log = ['Cinder’s nova scorches the guard!', 'Bram strikes Varg for 9 — Capt. Varg falls!',
        'The keep is yours.'];
      view.panelUnit = state.units.find((u) => u.name === 'Bram');
      view.terrainFocus = { x: 4, y: 0 };
      showEndBanner('victory');
    }
  }

  // --- Main loop ---------------------------------------------------------------------

  let lastTimestamp = null;
  function frame(timestamp) {
    if (!shotName) {
      if (lastTimestamp !== null) {
        view.time += Math.min(0.05, (timestamp - lastTimestamp) / 1000);
      }
      lastTimestamp = timestamp;
    }
    // Scheduled actions and movement tweens.
    for (let i = scheduled.length - 1; i >= 0; i--) {
      if (view.time >= scheduled[i].at) {
        const item = scheduled.splice(i, 1)[0];
        item.fn();
      }
    }
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tween = tweens[i];
      const t = Math.min(1, (view.time - tween.start) / tween.dur);
      tween.unit.drawX = tween.fromX + (tween.toX - tween.fromX) * t;
      tween.unit.drawY = tween.fromY + (tween.toY - tween.fromY) * t;
      if (t >= 1) {
        tweens.splice(i, 1);
        tween.done();
      }
    }
    for (const unit of view.state.units) {
      if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - 0.016);
    }
    view.floaters = view.floaters.filter((f) => (f.life -= 0.011) > 0);

    EB.drawBackground(ctx, view.time);
    EB.drawTopBar(ctx, view);
    EB.drawTurnOrder(ctx, view);
    EB.drawBoard(ctx, view);
    EB.drawPanel(ctx, view);
    EB.drawHintBar(ctx, view);
    EB.drawBanner(ctx, view);
    EB.drawVignette(ctx);

    if (shotName) globalThis.__shotReady = true;
    requestAnimationFrame(frame);
  }

  // Exposed for the headless smoke test (tools/smoke-browser.mjs).
  globalThis.__ember = view;

  if (shotName) {
    document.body.classList.add('shot');
    setupShot(shotName);
  } else {
    const active = EB.activeUnit(view.state);
    if (active.side === 'player') beginPlayerTurn();
    else runEnemyTurn(active);
  }
  requestAnimationFrame(frame);
})();
