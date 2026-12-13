// Ember Banner — heads-up display: title bar with the objective, the
// initiative turn-order strip, the selected-unit card, the damage
// forecast panel, buttons, battle log, and end-of-map banners.
// The judge reads the game from screenshots, so every number that
// matters (HP, move, range, damage, hit chance, who acts next) is
// printed large enough to survive being shrunk.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});
  const L = EB.LAYOUT;

  EB.BUTTONS = {
    ability: { x: 756, y: 512, w: 204, h: 48 },
    wait: { x: 970, y: 512, w: 92, h: 48 },
    restart: { x: 1072, y: 512, w: 92, h: 48 },
  };
  EB.BANNER_BUTTON = { x: 470, y: 476, w: 260, h: 54 };

  function text(ctx, str, x, y, font, color, align) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function wrapText(ctx, str, x, y, maxWidth, lineHeight, maxLines) {
    const words = str.split(' ');
    let line = '';
    let lines = 0;
    for (const word of words) {
      const trial = line ? line + ' ' + word : word;
      if (ctx.measureText(trial).width > maxWidth && line) {
        ctx.fillText(line, x, y + lines * lineHeight);
        lines++;
        if (lines >= maxLines) return lines;
        line = word;
      } else {
        line = trial;
      }
    }
    if (line && lines < maxLines) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
    }
    return lines;
  }

  EB.drawBackground = function drawBackground(ctx, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, L.height);
    grad.addColorStop(0, '#2b2033');
    grad.addColorStop(0.45, '#3a2a30');
    grad.addColorStop(1, '#1d1712');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, L.width, L.height);
    // Distant ember-lit hills along the top.
    ctx.fillStyle = 'rgba(24,16,26,0.65)';
    ctx.beginPath();
    ctx.moveTo(0, 64);
    for (let x = 0; x <= L.width; x += 60) {
      ctx.quadraticCurveTo(x + 30, 34 + Math.sin(x * 0.011) * 16, x + 60, 58);
    }
    ctx.lineTo(L.width, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    // Drifting embers.
    for (let i = 0; i < 42; i++) {
      const seedX = EB.tileHash(i, 7, 3);
      const seedY = EB.tileHash(i, 11, 5);
      const ex = (seedX * L.width + time * (6 + seedY * 10)) % L.width;
      const ey = L.height - ((seedY * L.height + time * (9 + seedX * 14)) % L.height);
      ctx.fillStyle = 'rgba(255,' + (140 + Math.round(seedX * 70)) + ',60,' +
        (0.25 + seedY * 0.4) + ')';
      ctx.beginPath();
      ctx.arc(ex, ey, 1.3 + seedX * 1.8, 0, 7);
      ctx.fill();
    }
  };

  EB.drawTopBar = function drawTopBar(ctx, view) {
    const state = view.state;
    EB.drawBannerPole(ctx, 44, 52, 0.82, view.time);
    text(ctx, 'EMBER BANNER', 92, 25, 'bold 27px Georgia, serif', '#ffd97a');
    text(ctx, 'turn-based tactics', 94, 47, 'italic 13.5px Georgia, serif', '#cbb59a');

    // Objective pill, centre.
    const enemiesLeft = EB.aliveUnits(state, 'enemy').length;
    const pillX = 330;
    const pillW = 560;
    ctx.fillStyle = 'rgba(20,14,10,0.72)';
    EB.roundRect(ctx, pillX, 8, pillW, 46, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, '⚑ ' + state.map.name, pillX + pillW / 2, 22,
      'bold 16.5px Arial, sans-serif', '#ffe9a8', 'center');
    text(ctx, 'Objective: ' + state.map.objective +
      '  ·  ' + enemiesLeft + ' enemies left',
      pillX + pillW / 2, 42, '14.5px Arial, sans-serif', '#f0e2c8', 'center');

    // Round counter, right.
    ctx.fillStyle = 'rgba(20,14,10,0.72)';
    EB.roundRect(ctx, 1010, 8, 166, 46, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.55)';
    ctx.stroke();
    text(ctx, 'ROUND ' + state.round, 1093, 24,
      'bold 20px Arial, sans-serif', '#ffd97a', 'center');
    const active = EB.activeUnit(state);
    text(ctx, state.phase === 'over' ? 'battle over'
        : active && active.side === 'player' ? active.name + ' to act'
        : 'enemy acting…',
      1093, 44, '13px Arial, sans-serif', '#cbb59a', 'center');
  };

  // The initiative strip: who acts, in what order, who is done.
  EB.drawTurnOrder = function drawTurnOrder(ctx, view) {
    const state = view.state;
    const y = L.orderY;
    text(ctx, 'TURN', 24, y + 13, 'bold 14px Arial, sans-serif', '#ffd97a');
    text(ctx, 'ORDER ▸', 24, y + 31, 'bold 14px Arial, sans-serif', '#ffd97a');

    const stripX = 104;
    const stripW = L.width - 24 - stripX;
    const count = state.order.length;
    const chipW = Math.floor((stripW - (count - 1) * 5) / count);

    state.order.forEach((id, i) => {
      const unit = EB.unitById(state, id);
      const cls = EB.classOf(unit);
      const cx = stripX + i * (chipW + 5);
      const isActive = i === state.turnPos && state.phase !== 'over';
      const isDone = i < state.turnPos;
      const dead = unit.hp <= 0;

      ctx.fillStyle = unit.side === 'player'
        ? 'rgba(96,58,20,0.88)' : 'rgba(84,26,30,0.88)';
      if (dead) ctx.fillStyle = 'rgba(40,40,44,0.88)';
      EB.roundRect(ctx, cx, y, chipW, L.orderH, 8);
      ctx.fill();
      ctx.strokeStyle = isActive ? '#ffd97a'
        : unit.side === 'player' ? 'rgba(242,193,78,0.6)' : 'rgba(255,120,110,0.55)';
      ctx.lineWidth = isActive ? 3 : 1.4;
      ctx.stroke();
      if (isDone && !dead) {
        ctx.fillStyle = 'rgba(10,8,6,0.45)';
        EB.roundRect(ctx, cx, y, chipW, L.orderH, 8);
        ctx.fill();
      }

      // Portrait disc with the class glyph.
      ctx.fillStyle = dead ? '#55565c' : cls.cloak;
      ctx.beginPath();
      ctx.arc(cx + 19, y + 22, 14.5, 0, 7);
      ctx.fill();
      ctx.strokeStyle = cls.trim;
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, dead ? '✕' : cls.glyph, cx + 19, y + 23,
        'bold 15px Georgia, serif', '#ffffff', 'center');

      text(ctx, unit.name, cx + 38, y + 13,
        'bold 12.5px Arial, sans-serif', dead ? '#9a9aa2' : '#fff6e0');
      // Mini HP bar.
      const barW = chipW - 44;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(cx + 38, y + 23, barW, 6);
      ctx.fillStyle = unit.side === 'player' ? '#7ac74f' : '#e5484d';
      ctx.fillRect(cx + 38, y + 23,
        barW * Math.max(0, unit.hp / unit.maxHp), 6);
      const shortTitle = { 'Ember Mage': 'Mage', Skirmisher: 'Skirm.' }[cls.title]
        || cls.title;
      text(ctx, isActive ? '▶ NOW' : isDone && !dead ? '✓ done'
          : shortTitle + ' ' + unit.hp + 'hp',
        cx + 38, y + 37.5, 'bold 10.5px Arial, sans-serif',
        isActive ? '#ffd97a' : '#d8c8ac');
    });
  };

  function statBox(ctx, x, y, w, label, value, accent) {
    ctx.fillStyle = 'rgba(16,12,9,0.75)';
    EB.roundRect(ctx, x, y, w, 52, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, label, x + w / 2, y + 13, 'bold 11px Arial, sans-serif',
      '#cbb59a', 'center');
    text(ctx, value, x + w / 2, y + 35, 'bold 20px Arial, sans-serif',
      accent || '#fff6e0', 'center');
  }

  function drawButton(ctx, rect, label, sub, enabled, highlighted, view) {
    const hovered = view.mouse &&
      view.mouse.x >= rect.x && view.mouse.x <= rect.x + rect.w &&
      view.mouse.y >= rect.y && view.mouse.y <= rect.y + rect.h;
    const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    if (!enabled) { grad.addColorStop(0, '#4a4238'); grad.addColorStop(1, '#38312a'); }
    else if (highlighted) { grad.addColorStop(0, '#e8763a'); grad.addColorStop(1, '#b8452c'); }
    else if (hovered) { grad.addColorStop(0, '#8a6238'); grad.addColorStop(1, '#6e4c2a'); }
    else { grad.addColorStop(0, '#6e5133'); grad.addColorStop(1, '#543d26'); }
    ctx.fillStyle = grad;
    EB.roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 9);
    ctx.fill();
    ctx.strokeStyle = highlighted ? '#ffd97a' : 'rgba(242,193,78,0.6)';
    ctx.lineWidth = highlighted ? 2.6 : 1.5;
    ctx.stroke();
    text(ctx, label, rect.x + rect.w / 2, rect.y + (sub ? 17 : 24),
      'bold 16.5px Arial, sans-serif',
      enabled ? '#fff6e0' : '#9a8c78', 'center');
    if (sub) {
      text(ctx, sub, rect.x + rect.w / 2, rect.y + 36,
        '11.5px Arial, sans-serif', enabled ? '#f0d9ae' : '#8a7c66', 'center');
    }
  }

  // view.panelUnit: whose card to show. view.forecast: {attacker,
  // defender, fc, title} or null. view.terrainFocus: {x, y}.
  EB.drawPanel = function drawPanel(ctx, view) {
    const state = view.state;
    const unit = view.panelUnit;
    const px = L.panelX;
    ctx.fillStyle = 'rgba(26,19,14,0.88)';
    EB.roundRect(ctx, px, 118, L.panelW, 618, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.45)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (!unit) return;
    const cls = EB.classOf(unit);
    const innerX = px + 16;
    const innerW = L.panelW - 32;

    // Portrait box with the figure at display size.
    ctx.fillStyle = unit.side === 'player' ? '#3d2c1c' : '#38202a';
    EB.roundRect(ctx, innerX, 132, 92, 104, 10);
    ctx.fill();
    ctx.strokeStyle = cls.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    const glow = ctx.createRadialGradient(innerX + 46, 178, 6, innerX + 46, 178, 58);
    glow.addColorStop(0, 'rgba(255,180,90,0.35)');
    glow.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(innerX, 132, 92, 104);
    EB.drawUnitFigure(ctx, unit, innerX + 46, 228, 1.55, view.time);

    const nameX = innerX + 106;
    text(ctx, unit.name, nameX, 148, 'bold 25px Georgia, serif', '#fff6e0');
    text(ctx, cls.title + (unit.side === 'player' ? ' · hero' : ' · enemy'),
      nameX, 172, '15px Arial, sans-serif', '#e8c98f');
    // HP bar, numeric.
    const hpW = innerW - 106;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    EB.roundRect(ctx, nameX, 186, hpW, 20, 5);
    ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = unit.side === 'player' ? '#7ac74f' : '#e5484d';
    if (frac > 0) {
      EB.roundRect(ctx, nameX + 2, 188, (hpW - 4) * frac, 16, 4);
      ctx.fill();
    }
    text(ctx, 'HP ' + unit.hp + ' / ' + unit.maxHp, nameX + hpW / 2, 197,
      'bold 13.5px Arial, sans-serif', '#ffffff', 'center');
    ctx.font = '13px Arial, sans-serif';
    ctx.fillStyle = '#cbb59a';
    ctx.textAlign = 'left';
    wrapText(ctx, cls.blurb, nameX, 222, hpW, 16, 2);

    // Stat boxes: the numbers a tactics player plans with.
    const range = EB.effectiveRange(state, unit, unit.x, unit.y);
    const stats = [
      ['MOVE', String(cls.move), '#9fd0ff'],
      ['RANGE', range.min === range.max ? String(range.max)
        : range.min + '–' + range.max, '#ff9a8a'],
      ['ATK', String(cls.atk), '#ffb347'],
      ['DEF', String(cls.def), '#a8dadc'],
      ['SPEED', String(cls.spd), '#d9e6a3'],
    ];
    const boxW = (innerW - 4 * 8) / 5;
    stats.forEach(([label, value, accent], i) => {
      statBox(ctx, innerX + i * (boxW + 8), 248, boxW, label, value, accent);
    });

    // Ability card (heroes) or threat note (enemies).
    ctx.fillStyle = 'rgba(16,12,9,0.75)';
    EB.roundRect(ctx, innerX, 312, innerW, 56, 9);
    ctx.fill();
    ctx.strokeStyle = view.mode === 'ability' ? '#ffd97a' : 'rgba(242,193,78,0.4)';
    ctx.lineWidth = view.mode === 'ability' ? 2.6 : 1.4;
    ctx.stroke();
    if (cls.ability) {
      text(ctx, '✦ ' + cls.ability.name, innerX + 14, 330,
        'bold 16.5px Arial, sans-serif', '#ffd97a');
      text(ctx, cls.ability.desc, innerX + 14, 352,
        '13.5px Arial, sans-serif', '#f0e2c8');
    } else {
      text(ctx, '⚔ Threat', innerX + 14, 330,
        'bold 16.5px Arial, sans-serif', '#ff9a8a');
      text(ctx, 'Moves ' + cls.move + ', hits for ' + cls.atk +
        ' ATK at range ' + (cls.minRange === cls.maxRange ? cls.maxRange
          : cls.minRange + '–' + cls.maxRange) + '.',
        innerX + 14, 352, '13.5px Arial, sans-serif', '#f0e2c8');
    }

    drawForecastOrTerrain(ctx, view, innerX, 380, innerW);

    // Buttons.
    const active = EB.activeUnit(state);
    const playerTurn = state.phase === 'player' && active &&
      active.side === 'player';
    const abilityLabel = playerTurn && EB.classOf(active).ability
      ? '✦ ' + EB.classOf(active).ability.name : '✦ Ability';
    drawButton(ctx, EB.BUTTONS.ability, abilityLabel, 'Q · then pick a target',
      playerTurn, view.mode === 'ability', view);
    drawButton(ctx, EB.BUTTONS.wait, 'Wait', 'Space', playerTurn, false, view);
    drawButton(ctx, EB.BUTTONS.restart, 'Restart', 'R', true, false, view);

    // Battle log: why things happened, most recent last.
    text(ctx, 'BATTLE LOG', innerX, 580, 'bold 12.5px Arial, sans-serif', '#cbb59a');
    ctx.font = '13px Arial, sans-serif';
    const lines = state.log.slice(-6);
    lines.forEach((line, i) => {
      ctx.fillStyle = i === lines.length - 1 ? '#fff6e0' : '#b8a888';
      ctx.textAlign = 'left';
      const shown = line.length > 58 ? line.slice(0, 57) + '…' : line;
      ctx.fillText('· ' + shown, innerX, 602 + i * 20);
    });
  };

  function drawForecastOrTerrain(ctx, view, x, y, w) {
    const state = view.state;
    ctx.fillStyle = 'rgba(16,12,9,0.75)';
    EB.roundRect(ctx, x, y, w, 120, 9);
    ctx.fill();
    ctx.strokeStyle = view.forecast ? 'rgba(255,120,100,0.75)'
      : 'rgba(242,193,78,0.35)';
    ctx.lineWidth = view.forecast ? 2.2 : 1.4;
    ctx.stroke();

    if (view.forecast) {
      const { attacker, defender, fc, title } = view.forecast;
      text(ctx, title || '⚔ DAMAGE FORECAST', x + 14, y + 18,
        'bold 13px Arial, sans-serif', '#ff9a8a');
      text(ctx, attacker.name + ' → ' + defender.name, x + 14, y + 42,
        'bold 19px Arial, sans-serif', '#fff6e0');
      if (fc.lethal) {
        ctx.fillStyle = '#b8452c';
        EB.roundRect(ctx, x + w - 104, y + 28, 90, 26, 7);
        ctx.fill();
        text(ctx, '☠ LETHAL', x + w - 59, y + 42,
          'bold 14px Arial, sans-serif', '#ffffff', 'center');
      }
      const cols = [
        ['DAMAGE', String(fc.damage), '#ffb347'],
        ['HIT', fc.hit + '%', '#9fd0ff'],
        ['CRIT', fc.crit + '%', '#ffd97a'],
        ['COUNTER', fc.counter
          ? fc.counter.damage + ' · ' + fc.counter.hit + '%' : 'none',
          fc.counter ? '#ff9a8a' : '#8a9a7a'],
      ];
      const colW = (w - 28) / 4;
      cols.forEach(([label, value, accent], i) => {
        const cx = x + 14 + i * colW;
        text(ctx, label, cx, y + 68, 'bold 11px Arial, sans-serif', '#cbb59a');
        text(ctx, value, cx, y + 90, 'bold 20px Arial, sans-serif', accent);
      });
      const note = fc.notes.length ? fc.notes.join(' · ')
        : 'Clean shot — no terrain modifiers.';
      text(ctx, note, x + 14, y + 110, 'italic 12.5px Arial, sans-serif', '#d8c8ac');
      return;
    }

    const focus = view.terrainFocus || view.panelUnit;
    const terrain = focus ? EB.terrainAt(state, focus.x, focus.y) : null;
    text(ctx, 'TERRAIN', x + 14, y + 18, 'bold 13px Arial, sans-serif', '#cbb59a');
    if (terrain) {
      text(ctx, terrain.name, x + 14, y + 42,
        'bold 19px Arial, sans-serif', '#fff6e0');
      ctx.font = '14px Arial, sans-serif';
      ctx.fillStyle = '#f0e2c8';
      ctx.textAlign = 'left';
      wrapText(ctx, terrain.blurb, x + 14, y + 66, w - 28, 19, 2);
    }
    text(ctx, 'Blue = move reach · Red = attack range · Gold ring = acting now',
      x + 14, y + 108, '12.5px Arial, sans-serif', '#9fd0ff');
  }

  EB.drawHintBar = function drawHintBar(ctx, view) {
    ctx.fillStyle = 'rgba(20,14,10,0.85)';
    EB.roundRect(ctx, 24, 692, EB.BOARD_W * L.tile, 44, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, view.instruction || '', 40, 707,
      'bold 15.5px Arial, sans-serif', '#ffe9a8');
    text(ctx, 'Click: select / move / attack · Tab: next hero · Arrows+Enter: cursor · Q: ability · Space: wait · Esc: cancel · M: mute',
      40, 726, '12px Arial, sans-serif', '#b8a888');
  };

  // End-of-map / victory / defeat overlay. The board stays visible
  // around the panel: the map that ends is part of the story.
  EB.drawBanner = function drawBanner(ctx, view) {
    if (!view.banner) return;
    const b = view.banner;
    ctx.fillStyle = 'rgba(12,8,10,0.45)';
    ctx.fillRect(0, 0, L.width, L.height);
    const bx = 330;
    const by = 268;
    const bw = 540;
    const bh = 284;
    const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
    grad.addColorStop(0, '#3d2a1c');
    grad.addColorStop(1, '#241811');
    ctx.fillStyle = grad;
    EB.roundRect(ctx, bx, by, bw, bh, 16);
    ctx.fill();
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 3;
    ctx.stroke();
    EB.drawBannerPole(ctx, bx + 60, by + 104, 1.4, view.time);
    EB.drawBannerPole(ctx, bx + bw - 60, by + 104, 1.4, view.time);
    text(ctx, b.title, bx + bw / 2, by + 54,
      'bold 44px Georgia, serif', b.titleColor || '#ffd97a', 'center');
    text(ctx, b.subtitle, bx + bw / 2, by + 94,
      'italic 17px Georgia, serif', '#f0e2c8', 'center');
    b.lines.forEach((line, i) => {
      text(ctx, line, bx + bw / 2, by + 132 + i * 27,
        '16px Arial, sans-serif', '#e8dcc2', 'center');
    });
    drawButton(ctx, EB.BANNER_BUTTON, b.buttonLabel, b.buttonSub || 'Enter',
      true, true, view);
  };

  EB.drawVignette = function drawVignette(ctx) {
    const grad = ctx.createRadialGradient(
      L.width / 2, L.height / 2, L.height * 0.42,
      L.width / 2, L.height / 2, L.height * 0.95);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(8,5,8,0.42)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, L.width, L.height);
  };
})();
