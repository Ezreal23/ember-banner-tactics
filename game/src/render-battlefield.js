// Ember Banner — battlefield rendering: terrain with texture, units as
// drawn figures with class silhouettes, and the range overlays.
// Everything is canvas paths; there are no image assets. Overlays are
// translucent fills with bright rims so the board stays readable under
// them, and every unit carries its name and HP bar on the tile.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});

  EB.LAYOUT = {
    width: 1200, height: 750,
    boardX: 24, boardY: 118, tile: 70,
    panelX: 740, panelW: 436,
    topH: 60, orderY: 66, orderH: 44,
  };
  const L = EB.LAYOUT;

  EB.tileCenter = function tileCenter(x, y) {
    return { cx: L.boardX + x * L.tile + L.tile / 2,
             cy: L.boardY + y * L.tile + L.tile / 2 };
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  EB.roundRect = roundRect;

  // --- Terrain ---------------------------------------------------------

  function drawGrassBase(ctx, x, y, px, py, warm) {
    const grad = ctx.createLinearGradient(px, py, px, py + L.tile);
    if (warm) { grad.addColorStop(0, '#7a8c46'); grad.addColorStop(1, '#5d7038'); }
    else { grad.addColorStop(0, '#6d8142'); grad.addColorStop(1, '#526633'); }
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, L.tile, L.tile);
    // Speckles and grass blades, stable per tile.
    for (let i = 0; i < 8; i++) {
      const hx = EB.tileHash(x, y, i * 3 + 1);
      const hy = EB.tileHash(x, y, i * 3 + 2);
      const sx = px + 5 + hx * (L.tile - 10);
      const sy = py + 8 + hy * (L.tile - 12);
      ctx.strokeStyle = i % 3 ? 'rgba(46,66,28,0.4)' : 'rgba(168,184,96,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 1, sy - 4, sx + 3, sy - 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx + 3, sy);
      ctx.quadraticCurveTo(sx + 4, sy - 3, sx + 6, sy - 5);
      ctx.stroke();
    }
    if (EB.tileHash(x, y, 77) > 0.72) {
      ctx.fillStyle = '#e8b34b';
      const fx = px + 12 + EB.tileHash(x, y, 78) * 44;
      const fy = py + 12 + EB.tileHash(x, y, 79) * 44;
      for (let p = 0; p < 5; p++) {
        ctx.beginPath();
        ctx.arc(fx + Math.cos(p * 1.256) * 3, fy + Math.sin(p * 1.256) * 3, 2.2, 0, 7);
        ctx.fill();
      }
    }
  }

  function drawPine(ctx, cx, cy, s, shade) {
    ctx.fillStyle = 'rgba(20,30,16,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx + 3 * s, cy + 16 * s, 13 * s, 4.5 * s, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#5a3d26';
    ctx.fillRect(cx - 2.4 * s, cy + 8 * s, 4.8 * s, 9 * s);
    const greens = shade ? ['#2c5230', '#35653a', '#40784a'] : ['#24482a', '#2e5c36', '#3a7044'];
    for (let tier = 0; tier < 3; tier++) {
      const w = (17 - tier * 4.4) * s;
      const top = cy - (24 - tier * 0) * s + tier * 9 * s - 6 * s;
      ctx.fillStyle = greens[tier];
      ctx.beginPath();
      ctx.moveTo(cx - w, top + 16 * s);
      ctx.quadraticCurveTo(cx - w * 0.4, top + 8 * s, cx, top);
      ctx.quadraticCurveTo(cx + w * 0.4, top + 8 * s, cx + w, top + 16 * s);
      ctx.quadraticCurveTo(cx, top + 11 * s, cx - w, top + 16 * s);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,214,140,0.25)';
    ctx.beginPath();
    ctx.arc(cx - 4 * s, cy - 20 * s, 3.4 * s, 0, 7);
    ctx.fill();
  }

  function drawTerrainTile(ctx, state, x, y, time) {
    const px = L.boardX + x * L.tile;
    const py = L.boardY + y * L.tile;
    const ch = state.grid[y][x];
    const warm = (x + y) % 2 === 0;

    if (ch === '~') {
      const grad = ctx.createLinearGradient(px, py, px + L.tile, py + L.tile);
      grad.addColorStop(0, '#2e6f8e');
      grad.addColorStop(0.55, '#3d8cae');
      grad.addColorStop(1, '#2a6282');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, L.tile, L.tile);
      ctx.strokeStyle = 'rgba(220,245,255,0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const wy = py + 14 + i * 20 + Math.sin(time * 1.6 + x + i * 2) * 2;
        ctx.beginPath();
        ctx.arc(px + 16 + (i % 2) * 22, wy, 9, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px + 44 - (i % 2) * 18, wy + 8, 7, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(px, py, 5, L.tile);
      ctx.fillRect(px + L.tile - 5, py, 5, L.tile);
      return;
    }

    if (ch === '#') {
      ctx.fillStyle = '#4c4a55';
      ctx.fillRect(px, py, L.tile, L.tile);
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const by = py + r * (L.tile / rows);
        const offset = r % 2 ? -14 : 0;
        for (let b = 0; b < 3; b++) {
          const bx = px + offset + b * 28;
          const shade = 0.9 + EB.tileHash(x * 9 + b, y * 9 + r, 5) * 0.25;
          ctx.fillStyle = 'rgb(' + Math.round(104 * shade) + ',' +
            Math.round(100 * shade) + ',' + Math.round(112 * shade) + ')';
          ctx.fillRect(bx + 1.5, by + 1.5, 25, L.tile / rows - 3);
          ctx.fillStyle = 'rgba(255,255,255,0.13)';
          ctx.fillRect(bx + 1.5, by + 1.5, 25, 3);
        }
      }
      ctx.fillStyle = 'rgba(20,18,28,0.35)';
      ctx.fillRect(px, py + L.tile - 7, L.tile, 7);
      return;
    }

    drawGrassBase(ctx, x, y, px, py, warm);

    if (ch === 'F') {
      drawPine(ctx, px + 20, py + 40, 0.95, false);
      drawPine(ctx, px + 48, py + 34, 1.1, true);
      drawPine(ctx, px + 34, py + 52, 0.8, false);
    } else if (ch === 'H') {
      ctx.fillStyle = '#8a7a4e';
      ctx.beginPath();
      ctx.ellipse(px + 35, py + 46, 31, 20, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#a08a58';
      ctx.beginPath();
      ctx.ellipse(px + 35, py + 44, 24, 15, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#b39d68';
      ctx.beginPath();
      ctx.ellipse(px + 35, py + 42, 15, 9.5, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,72,40,0.6)';
      ctx.lineWidth = 1.6;
      for (const r of [27, 19]) {
        ctx.beginPath();
        ctx.ellipse(px + 35, py + 45, r, r * 0.55, 0, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
      ctx.fillStyle = '#7d7466';
      for (let i = 0; i < 3; i++) {
        const rx = px + 14 + EB.tileHash(x, y, 40 + i) * 42;
        const ry = py + 46 + EB.tileHash(x, y, 50 + i) * 14;
        ctx.beginPath();
        ctx.ellipse(rx, ry, 5, 3.6, 0.4, 0, 7);
        ctx.fill();
      }
      // A small gold chevron: high ground, readable at a glance.
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.moveTo(px + 57, py + 8);
      ctx.lineTo(px + 65, py + 16);
      ctx.lineTo(px + 61, py + 16);
      ctx.lineTo(px + 61, py + 21);
      ctx.lineTo(px + 53, py + 21);
      ctx.lineTo(px + 53, py + 16);
      ctx.lineTo(px + 49, py + 16);
      ctx.closePath();
      ctx.fill();
    } else if (ch === '=') {
      // Pale planks and dark rails so the crossing reads instantly
      // against both water and grass, even under a range overlay.
      ctx.fillStyle = '#6e4c2a';
      ctx.fillRect(px, py + 4, L.tile, L.tile - 8);
      for (let p = 0; p < 5; p++) {
        const plankY = py + 7 + p * 11.5;
        ctx.fillStyle = p % 2 ? '#c49a63' : '#b38952';
        ctx.fillRect(px + 3, plankY, L.tile - 6, 9.5);
        ctx.fillStyle = 'rgba(60,38,16,0.8)';
        ctx.beginPath();
        ctx.arc(px + 9, plankY + 4.7, 1.8, 0, 7);
        ctx.arc(px + L.tile - 9, plankY + 4.7, 1.8, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(px, py + 1, L.tile, 6);
      ctx.fillRect(px, py + L.tile - 7, L.tile, 6);
      ctx.fillStyle = '#5f4126';
      for (const postX of [4, 32, 60]) {
        ctx.fillRect(px + postX, py - 1, 6, 10);
        ctx.fillRect(px + postX, py + L.tile - 9, 6, 10);
      }
    } else if (ch === 'r') {
      ctx.fillStyle = 'rgba(110,100,88,0.5)';
      ctx.beginPath();
      ctx.ellipse(px + 35, py + 40, 28, 18, 0, 0, 7);
      ctx.fill();
      for (let i = 0; i < 7; i++) {
        const rx = px + 10 + EB.tileHash(x, y, 60 + i) * 50;
        const ry = py + 18 + EB.tileHash(x, y, 70 + i) * 40;
        const s = 4 + EB.tileHash(x, y, 80 + i) * 7;
        ctx.fillStyle = i % 2 ? '#8d8478' : '#776e60';
        ctx.beginPath();
        ctx.moveTo(rx - s, ry + s * 0.6);
        ctx.lineTo(rx - s * 0.3, ry - s * 0.7);
        ctx.lineTo(rx + s * 0.7, ry - s * 0.4);
        ctx.lineTo(rx + s, ry + s * 0.6);
        ctx.closePath();
        ctx.fill();
      }
    } else if (ch === 'B') {
      const glow = ctx.createRadialGradient(px + 35, py + 38, 4, px + 35, py + 38, 36);
      glow.addColorStop(0, 'rgba(255,170,60,0.5)');
      glow.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px, py, L.tile, L.tile);
      ctx.strokeStyle = 'rgba(242,193,78,0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(px + 35, py + 56, 24, 8, 0, 0, 7);
      ctx.stroke();
      drawBannerPole(ctx, px + 35, py + 58, 1, time);
    }
  }

  function drawBannerPole(ctx, cx, baseY, s, time) {
    ctx.strokeStyle = '#4a3220';
    ctx.lineWidth = 3.4 * s;
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.lineTo(cx, baseY - 52 * s);
    ctx.stroke();
    const wave = Math.sin(time * 3.2) * 3 * s;
    const grad = ctx.createLinearGradient(cx, 0, cx + 30 * s, 0);
    grad.addColorStop(0, '#c94f30');
    grad.addColorStop(1, '#e8763a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 52 * s);
    ctx.quadraticCurveTo(cx + 16 * s, baseY - 50 * s + wave, cx + 31 * s, baseY - 45 * s + wave);
    ctx.quadraticCurveTo(cx + 17 * s, baseY - 41 * s + wave, cx, baseY - 37 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.arc(cx + 11 * s, baseY - 45 * s + wave * 0.5, 4.4 * s, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(cx, baseY - 54 * s, 3.4 * s, 0, 7);
    ctx.fill();
  }
  EB.drawBannerPole = drawBannerPole;

  // --- Unit figures ------------------------------------------------------

  // Draws one figure centred at (cx, cyFeet). scale 1 ≈ one tile tall.
  function drawUnitFigure(ctx, unit, cx, cyFeet, scale, time) {
    const cls = EB.classOf(unit);
    const s = scale * (unit.cls === 'brute' ? 1.18 : unit.cls === 'captain' ? 1.1 : 1);
    const facing = unit.side === 'player' ? 1 : -1;
    const bob = Math.sin(time * 2.4 + unit.id * 1.7) * 1.1 * s;
    const baseY = cyFeet + bob;
    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(facing * s, s);

    // Shadow and team ring.
    ctx.fillStyle = 'rgba(15,20,12,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 17, 5.5, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = unit.side === 'player' ? '#f2c14e' : '#e5484d';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 2, 17, 5.5, 0, 0, 7);
    ctx.stroke();

    // Captain's cape behind everything.
    if (unit.cls === 'captain') {
      ctx.fillStyle = '#5e1620';
      ctx.beginPath();
      ctx.moveTo(-6, -34);
      ctx.quadraticCurveTo(-20, -18, -17, 1);
      ctx.lineTo(-4, 1);
      ctx.quadraticCurveTo(-8, -18, -2, -32);
      ctx.closePath();
      ctx.fill();
    }

    // Cloak body: a tapered robe with a lit side and a shaded side.
    const bodyGrad = ctx.createLinearGradient(-13, 0, 13, 0);
    bodyGrad.addColorStop(0, cls.cloak);
    bodyGrad.addColorStop(0.55, cls.cloak);
    bodyGrad.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = cls.cloak;
    ctx.beginPath();
    const shoulder = unit.cls === 'brute' ? 15 : 10.5;
    ctx.moveTo(-shoulder, -30);
    ctx.quadraticCurveTo(-13, -12, -11.5, 0);
    ctx.lineTo(11.5, 0);
    ctx.quadraticCurveTo(13, -12, shoulder, -30);
    ctx.quadraticCurveTo(0, -35, -shoulder, -30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    // Trim V at the chest and a belt.
    ctx.strokeStyle = cls.trim;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, -31);
    ctx.lineTo(0, -23);
    ctx.lineTo(6, -31);
    ctx.stroke();
    ctx.fillStyle = 'rgba(30,20,12,0.85)';
    ctx.fillRect(-10, -14.5, 20, 3.6);
    ctx.fillStyle = cls.trim;
    ctx.fillRect(-2.4, -14.5, 4.8, 3.6);

    // Head.
    ctx.fillStyle = cls.skin;
    ctx.beginPath();
    ctx.arc(0, -38.5, 7.6, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,26,18,0.9)';
    ctx.beginPath();
    ctx.arc(2.6, -38.8, 1.25, 0, 7);
    ctx.fill();

    drawClassGear(ctx, unit, cls, time);

    if (unit.flash > 0) {
      ctx.fillStyle = 'rgba(255,60,50,' + Math.min(0.55, unit.flash) + ')';
      ctx.beginPath();
      ctx.ellipse(0, -22, 15, 24, 0, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawClassGear(ctx, unit, cls, time) {
    const steel = '#c8ccd4';
    const darkSteel = '#8b909c';
    if (unit.cls === 'knight' || unit.cls === 'captain') {
      // Helmet dome, visor slit, plume (knight) or horns (captain).
      ctx.fillStyle = unit.cls === 'knight' ? steel : darkSteel;
      ctx.beginPath();
      ctx.arc(0, -39.5, 8.6, Math.PI, 0);
      ctx.lineTo(8.6, -33);
      ctx.lineTo(-8.6, -33);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2c2f36';
      ctx.fillRect(0.5, -39, 7.4, 2.2);
      if (unit.cls === 'knight') {
        ctx.strokeStyle = '#e8763a';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(-1, -47.5);
        ctx.quadraticCurveTo(-9, -48, -12, -41);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#e8e0cc';
        ctx.lineWidth = 3.2;
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(dir * 7.5, -44);
          ctx.quadraticCurveTo(dir * 14, -46, dir * 15.5, -39);
          ctx.stroke();
        }
      }
      // Shield with the ember emblem, on the front arm.
      ctx.fillStyle = unit.cls === 'knight' ? '#8c3a24' : '#4e1a24';
      ctx.beginPath();
      ctx.moveTo(9, -30);
      ctx.lineTo(19, -30);
      ctx.lineTo(19, -16);
      ctx.quadraticCurveTo(19, -8, 14, -5.5);
      ctx.quadraticCurveTo(9, -8, 9, -16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = cls.trim;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(14, -25);
      ctx.quadraticCurveTo(17.5, -19, 14, -14.5);
      ctx.quadraticCurveTo(10.5, -19, 14, -25);
      ctx.fill();
      // Sword raised behind the shield.
      ctx.strokeStyle = steel;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-11, -24);
      ctx.lineTo(-19, -40);
      ctx.stroke();
      ctx.strokeStyle = '#6b4a2a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-13.5, -27.5);
      ctx.lineTo(-8.5, -21);
      ctx.stroke();
    } else if (unit.cls === 'archer') {
      // Pointed hood.
      ctx.fillStyle = '#2f5d3c';
      ctx.beginPath();
      ctx.moveTo(-8.6, -34);
      ctx.quadraticCurveTo(-8, -47, 1, -49);
      ctx.quadraticCurveTo(6, -52, 10, -49);
      ctx.quadraticCurveTo(8.4, -42, 8.6, -34);
      ctx.quadraticCurveTo(0, -38.5, -8.6, -34);
      ctx.closePath();
      ctx.fill();
      // Bow: a tall arc with string, arrow nocked.
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(9, -25, 15, -1.25, 1.25);
      ctx.stroke();
      const topX = 9 + Math.cos(-1.25) * 15;
      const topY = -25 + Math.sin(-1.25) * 15;
      const botY = -25 + Math.sin(1.25) * 15;
      ctx.strokeStyle = 'rgba(240,240,230,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.lineTo(topX, botY);
      ctx.stroke();
      ctx.strokeStyle = '#d9c9a3';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(topX - 3, -25);
      ctx.lineTo(24, -25);
      ctx.stroke();
      ctx.fillStyle = '#e8e0cc';
      ctx.beginPath();
      ctx.moveTo(24, -25);
      ctx.lineTo(19.5, -27.6);
      ctx.lineTo(19.5, -22.4);
      ctx.closePath();
      ctx.fill();
      // Quiver over the back shoulder.
      ctx.fillStyle = '#6b4a2a';
      ctx.save();
      ctx.translate(-10, -28);
      ctx.rotate(0.5);
      ctx.fillRect(-3, -8, 6, 17);
      ctx.restore();
      ctx.strokeStyle = '#d9e6a3';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-13, -38);
      ctx.lineTo(-10.5, -32);
      ctx.moveTo(-10, -39.5);
      ctx.lineTo(-8, -33);
      ctx.stroke();
    } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
      const hat = unit.cls === 'mage' ? '#4e2f78' : '#2c1f3d';
      // Tall bent hat / deep hood.
      ctx.fillStyle = hat;
      ctx.beginPath();
      ctx.moveTo(-9.5, -41);
      ctx.quadraticCurveTo(-3, -58, 3, -62);
      ctx.quadraticCurveTo(9, -58, 7, -50);
      ctx.quadraticCurveTo(11, -45, 9.5, -41);
      ctx.quadraticCurveTo(0, -45.5, -9.5, -41);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = cls.trim;
      ctx.fillRect(-9.5, -43.4, 19, 2.8);
      // Staff with a glowing orb.
      ctx.strokeStyle = '#5a3d26';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(14.5, -2);
      ctx.lineTo(12.5, -44);
      ctx.stroke();
      const pulse = 1 + Math.sin(time * 4 + unit.id) * 0.14;
      const orbColor = unit.cls === 'mage' ? '#ff9a3c' : '#b388eb';
      const glow = ctx.createRadialGradient(12.3, -48, 1, 12.3, -48, 13 * pulse);
      glow.addColorStop(0, orbColor);
      glow.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(12.3, -48, 13 * pulse, 0, 7);
      ctx.fill();
      ctx.fillStyle = orbColor;
      ctx.beginPath();
      ctx.arc(12.3, -48, 4.6 * pulse, 0, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(10.8, -49.6, 1.6, 0, 7);
      ctx.fill();
    } else if (unit.cls === 'cleric') {
      // Hair, gold circlet, sun-disc staff.
      ctx.fillStyle = '#3a2a1c';
      ctx.beginPath();
      ctx.arc(0, -40, 8.2, Math.PI * 0.95, Math.PI * 2.05);
      ctx.quadraticCurveTo(-9, -30, -7.5, -27);
      ctx.lineTo(-4.5, -27);
      ctx.quadraticCurveTo(-5.5, -36, 0, -36.5);
      ctx.quadraticCurveTo(5.5, -36, 4.5, -27);
      ctx.lineTo(7.5, -27);
      ctx.quadraticCurveTo(9, -30, 8.2, -40);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -41, 7.8, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = '#ffdf8a';
      ctx.beginPath();
      ctx.arc(0, -48.6, 2.6, 0, 7);
      ctx.fill();
      ctx.strokeStyle = '#8a6a34';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(14, -2);
      ctx.lineTo(13, -42);
      ctx.stroke();
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 2.2;
      for (let ray = 0; ray < 8; ray++) {
        const a = ray * Math.PI / 4 + time * 0.4;
        ctx.beginPath();
        ctx.moveTo(13 + Math.cos(a) * 5, -47 + Math.sin(a) * 5);
        ctx.lineTo(13 + Math.cos(a) * 8.4, -47 + Math.sin(a) * 8.4);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath();
      ctx.arc(13, -47, 4.6, 0, 7);
      ctx.fill();
    } else if (unit.cls === 'raider') {
      // Fur collar and a notched axe.
      ctx.fillStyle = '#6e6259';
      ctx.beginPath();
      ctx.ellipse(0, -31.5, 11.5, 5.5, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#3a2a1c';
      ctx.beginPath();
      ctx.arc(0, -41.5, 7.8, Math.PI, 0);
      ctx.lineTo(7.8, -38);
      ctx.quadraticCurveTo(0, -42, -7.8, -38);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6b4a2a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(10, -14);
      ctx.lineTo(17, -34);
      ctx.stroke();
      ctx.fillStyle = '#aab0ba';
      ctx.beginPath();
      ctx.moveTo(17, -38);
      ctx.quadraticCurveTo(26, -36, 25, -27);
      ctx.quadraticCurveTo(20, -29, 16.4, -29.5);
      ctx.closePath();
      ctx.fill();
    } else if (unit.cls === 'skirmisher') {
      // Scarf tails and twin daggers, slim and quick.
      ctx.strokeStyle = '#a8dadc';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(-4, -33);
      ctx.quadraticCurveTo(-14, -30 + Math.sin(time * 5) * 2, -17, -22);
      ctx.stroke();
      ctx.fillStyle = '#1f3d40';
      ctx.beginPath();
      ctx.arc(0, -40.5, 8.2, Math.PI * 0.9, Math.PI * 2.1);
      ctx.lineTo(8, -34);
      ctx.quadraticCurveTo(0, -38, -8, -34);
      ctx.closePath();
      ctx.fill();
      for (const [hx, hy, ang] of [[12, -20, 0.7], [-12, -18, -0.9]]) {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(ang);
        ctx.fillStyle = '#d7dce2';
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(2.4, 0);
        ctx.lineTo(-2.4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#4a3220';
        ctx.fillRect(-1.4, 0, 2.8, 5);
        ctx.restore();
      }
    } else if (unit.cls === 'brute') {
      // Bare arms, a spiked club, a scarred bald head.
      ctx.strokeStyle = cls.skin;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(13, -28);
      ctx.quadraticCurveTo(19, -18, 17, -10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-13, -28);
      ctx.quadraticCurveTo(-18, -18, -15, -9);
      ctx.stroke();
      ctx.strokeStyle = '#5f4126';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(17, -12);
      ctx.lineTo(23, -34);
      ctx.stroke();
      ctx.fillStyle = '#7d5830';
      ctx.beginPath();
      ctx.ellipse(24, -37, 6.4, 9, 0.35, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#c8ccd4';
      for (const [sx, sy] of [[20, -42], [27, -40], [24, -33]]) {
        ctx.beginPath();
        ctx.arc(sx, sy, 1.9, 0, 7);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(120,60,40,0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -44);
      ctx.lineTo(1, -37);
      ctx.stroke();
    }
  }
  EB.drawUnitFigure = drawUnitFigure;

  // Name plate + HP bar that ride with the unit on the board.
  function drawUnitPlate(ctx, unit, cx, cyFeet) {
    const w = 46;
    const hpFrac = Math.max(0, unit.hp / unit.maxHp);
    const barY = cyFeet - 66;
    ctx.fillStyle = 'rgba(12,14,18,0.78)';
    roundRect(ctx, cx - w / 2 - 2, barY - 2, w + 4, 10, 3);
    ctx.fill();
    ctx.fillStyle = '#3a3f47';
    ctx.fillRect(cx - w / 2, barY, w, 6);
    ctx.fillStyle = unit.side === 'player'
      ? (hpFrac > 0.35 ? '#7ac74f' : '#e8b34b')
      : (hpFrac > 0.35 ? '#e5484d' : '#ff8a5c');
    ctx.fillRect(cx - w / 2, barY, w * hpFrac, 6);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9.5px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(unit.hp + '/' + unit.maxHp, cx, barY + 3.4);

    ctx.font = 'bold 11.5px Arial, sans-serif';
    const label = unit.name;
    const tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = unit.side === 'player' ? 'rgba(70,44,14,0.85)' : 'rgba(62,18,22,0.85)';
    roundRect(ctx, cx - tw / 2, cyFeet + 5, tw, 15, 7);
    ctx.fill();
    ctx.strokeStyle = unit.side === 'player' ? 'rgba(242,193,78,0.7)' : 'rgba(229,72,77,0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fff6e0';
    ctx.fillText(label, cx, cyFeet + 12.8);
  }

  // --- Overlays and the board ---------------------------------------------

  function tileOverlay(ctx, x, y, fill, rim) {
    const px = L.boardX + x * L.tile;
    const py = L.boardY + y * L.tile;
    ctx.fillStyle = fill;
    ctx.fillRect(px + 1, py + 1, L.tile - 2, L.tile - 2);
    if (rim) {
      ctx.strokeStyle = rim;
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2.5, py + 2.5, L.tile - 5, L.tile - 5);
    }
  }

  function targetBrackets(ctx, cx, cy, size, color, time) {
    const pulse = size + Math.sin(time * 5) * 2.2;
    const arm = 11;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.2;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * pulse, cy + sy * pulse - sy * arm);
      ctx.lineTo(cx + sx * pulse, cy + sy * pulse);
      ctx.lineTo(cx + sx * pulse - sx * arm, cy + sy * pulse);
      ctx.stroke();
    }
  }
  EB.targetBrackets = targetBrackets;

  // view: {state, time, reach, attackTiles, abilityTiles, pathPreview,
  //        hover, cursor, selectedId, targetIds, novaPreview, floaters}
  EB.drawBoard = function drawBoard(ctx, view) {
    const state = view.state;
    const time = view.time;

    // Board frame with a warm rim.
    ctx.fillStyle = '#241a12';
    roundRect(ctx, L.boardX - 7, L.boardY - 7,
      EB.BOARD_W * L.tile + 14, EB.BOARD_H * L.tile + 14, 10);
    ctx.fill();
    ctx.strokeStyle = '#8a6238';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let y = 0; y < EB.BOARD_H; y++) {
      for (let x = 0; x < EB.BOARD_W; x++) drawTerrainTile(ctx, state, x, y, time);
    }

    // Grid lines.
    ctx.strokeStyle = 'rgba(24,30,18,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= EB.BOARD_W; x++) {
      ctx.moveTo(L.boardX + x * L.tile + 0.5, L.boardY);
      ctx.lineTo(L.boardX + x * L.tile + 0.5, L.boardY + EB.BOARD_H * L.tile);
    }
    for (let y = 0; y <= EB.BOARD_H; y++) {
      ctx.moveTo(L.boardX, L.boardY + y * L.tile + 0.5);
      ctx.lineTo(L.boardX + EB.BOARD_W * L.tile, L.boardY + y * L.tile + 0.5);
    }
    ctx.stroke();

    // Movement reach (blue) under attack ring (red) under units.
    if (view.reach) {
      for (const node of view.reach.values()) {
        if (node.cost === 0) continue;
        tileOverlay(ctx, node.x, node.y,
          'rgba(56,138,255,0.38)', 'rgba(170,216,255,0.85)');
      }
    }
    if (view.attackTiles) {
      for (const t of view.attackTiles) {
        // Where move reach and attack ring overlap, blue wins: layering
        // both fills turns the tile purple and muddies the legend.
        if (view.reach && view.reach.has(EB.tileKey(t.x, t.y))) continue;
        tileOverlay(ctx, t.x, t.y,
          'rgba(255,40,80,0.38)', 'rgba(255,130,150,0.8)');
      }
    }
    if (view.abilityTiles) {
      for (const t of view.abilityTiles) {
        tileOverlay(ctx, t.x, t.y,
          'rgba(255,170,50,0.30)', 'rgba(255,205,110,0.8)');
      }
    }
    if (view.novaPreview) {
      for (const t of view.novaPreview) {
        tileOverlay(ctx, t.x, t.y,
          'rgba(255,110,30,0.5)', 'rgba(255,220,150,0.95)');
      }
    }

    // Path preview: dotted route with an arrowhead at the destination.
    if (view.pathPreview && view.pathPreview.length > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.setLineDash([2, 9]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      view.pathPreview.forEach((step, i) => {
        const c = EB.tileCenter(step.x, step.y);
        if (i === 0) ctx.moveTo(c.cx, c.cy);
        else ctx.lineTo(c.cx, c.cy);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      view.pathPreview.forEach((step, i) => {
        if (i === 0) return;
        const c = EB.tileCenter(step.x, step.y);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(20,40,80,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.cx, c.cy, i === view.pathPreview.length - 1 ? 7 : 5.4, 0, 7);
        ctx.fill();
        ctx.stroke();
      });
      const end = view.pathPreview[view.pathPreview.length - 1];
      const c = EB.tileCenter(end.x, end.y);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, 13, 0, 7);
      ctx.stroke();
    }

    // Units, back row first so front figures overlap naturally.
    const sorted = EB.aliveUnits(state).slice()
      .sort((a, b) => a.drawY - b.drawY);
    for (const unit of sorted) {
      const cx = L.boardX + unit.drawX * L.tile + L.tile / 2 + unit.lungeX;
      const cyFeet = L.boardY + unit.drawY * L.tile + L.tile - 9 + unit.lungeY;
      const isActive = EB.activeUnit(state) && EB.activeUnit(state).id === unit.id;
      if (isActive && state.phase !== 'over') {
        const pulse = 1 + Math.sin(time * 4.5) * 0.08;
        ctx.strokeStyle = unit.side === 'player' ? '#ffd97a' : '#ff7a6e';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.ellipse(cx, cyFeet + 2, 24 * pulse, 9 * pulse, 0, 0, 7);
        ctx.stroke();
        // Bouncing marker over the active unit.
        ctx.fillStyle = unit.side === 'player' ? '#ffd97a' : '#ff7a6e';
        const my = cyFeet - 82 + Math.sin(time * 4.5) * 3;
        ctx.beginPath();
        ctx.moveTo(cx - 8, my);
        ctx.lineTo(cx + 8, my);
        ctx.lineTo(cx, my + 10);
        ctx.closePath();
        ctx.fill();
      }
      drawUnitFigure(ctx, unit, cx, cyFeet, 1.02, time);
      drawUnitPlate(ctx, unit, cx, cyFeet);
      if (view.targetIds && view.targetIds.has(unit.id)) {
        targetBrackets(ctx, cx, cyFeet - 26, 27, '#ff5040', time);
      }
      if (view.healTargetIds && view.healTargetIds.has(unit.id)) {
        targetBrackets(ctx, cx, cyFeet - 26, 27, '#7ac74f', time);
      }
    }

    // Hover and keyboard cursor.
    if (view.hover && EB.inBounds(view.hover.x, view.hover.y)) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(L.boardX + view.hover.x * L.tile + 2,
        L.boardY + view.hover.y * L.tile + 2, L.tile - 4, L.tile - 4);
    }
    if (view.cursor && view.cursorVisible) {
      const c = EB.tileCenter(view.cursor.x, view.cursor.y);
      targetBrackets(ctx, c.cx, c.cy, 31, '#ffe9a8', time);
    }

    // Floating combat text.
    for (const f of view.floaters || []) {
      const c = EB.tileCenter(f.x, f.y);
      const rise = (1 - f.life) * 44;
      ctx.globalAlpha = Math.min(1, f.life * 2.2);
      ctx.font = 'bold ' + (f.big ? 27 : 21) + 'px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(20,12,8,0.85)';
      const fy = c.cy - 34 - rise;
      ctx.strokeText(f.text, c.cx, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, c.cx, fy);
      ctx.globalAlpha = 1;
    }
  };
})();
