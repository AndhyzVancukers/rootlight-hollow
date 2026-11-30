// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Day, dusk and night each paint the clearing in their own light; at night a
// lit campfire is the only warm circle in the dark. Flat shapes and canvas text for the
// HUD and the panels — no image assets, nothing fetched.
import { BARRICADE, DAY, FIELD, FIRE, FONT, PALETTE, PLAYER, WOLF } from './config.js';
import { KIND_BUSH, KIND_ROCK, KIND_TREE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const TAU = Math.PI * 2;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function mix(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  const veil = document.createElement('canvas');
  veil.width = FIELD.width;
  veil.height = FIELD.height;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  /** 0 = full day, 1 = full night; dusk blends between them over 6 seconds. */
  function darkness(state) {
    const t = state.time;
    if (t < DAY.daylight) return 0;
    if (t < DAY.daylight + 6) return (t - DAY.daylight) / 6;
    return 1;
  }

  function skyColors(d) {
    if (d < 0.5) return { sky: mix(PALETTE.daySky, PALETTE.duskSky, d * 2), grass: mix(PALETTE.grassDay, PALETTE.grassDusk, d * 2) };
    return { sky: mix(PALETTE.duskSky, PALETTE.nightSky, (d - 0.5) * 2), grass: mix(PALETTE.grassDusk, PALETTE.grassNight, (d - 0.5) * 2) };
  }

  function drawClearing(state, d, now) {
    const colors = skyColors(d);
    context.fillStyle = colors.sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun by day, moon by night, both riding the same arc across the sky band
    // between the HUD bar and the grass, so they are never hidden behind the HUD.
    const arcT = state.time / DAY.seconds;
    const sunX = 120 + arcT * (FIELD.width - 240);
    const sunY = 128 - Math.sin(arcT * Math.PI) * 24;
    if (d < 0.9) {
      context.fillStyle = d < 0.5 ? '#fff3b0' : '#f7c873';
      context.beginPath();
      context.arc(sunX, sunY, 26, 0, TAU);
      context.fill();
    } else {
      context.fillStyle = '#e8ecf2';
      context.beginPath();
      context.arc(sunX, sunY, 20, 0, TAU);
      context.fill();
      context.fillStyle = colors.sky;
      context.beginPath();
      context.arc(sunX - 8, sunY - 4, 17, 0, TAU);
      context.fill();
    }
    // Stars fade in with the dark, only in the sky band above the grass.
    if (d > 0.4) {
      context.fillStyle = `rgba(255,255,255,${((d - 0.4) * 0.9).toFixed(2)})`;
      for (let i = 0; i < 40; i += 1) {
        const sx = (i * 173 + 41) % FIELD.width;
        const sy = 96 + ((i * 97 + 23) % 40);
        context.fillRect(sx, sy, 2, 2);
      }
    }
    // Grass with a few darker tufts.
    context.fillStyle = colors.grass;
    context.fillRect(0, 140, FIELD.width, FIELD.height - 140);
    context.fillStyle = d > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 60; i += 1) {
      const gx = (i * 211 + 37) % FIELD.width;
      const gy = 160 + ((i * 131 + 11) % (FIELD.height - 200));
      context.fillRect(gx, gy, 14, 3);
    }
    // The treeline hems the clearing in on three sides.
    context.fillStyle = d > 0.5 ? PALETTE.treeDark : PALETTE.tree;
    for (let x = 0; x < FIELD.width; x += 46) {
      drawPine(x + 14, 108, 1);
      drawPine(x + 30, 100, 0.8);
    }
    for (let y = 140; y < FIELD.height; y += 52) {
      drawPine(18, y, 0.9);
      drawPine(FIELD.width - 18, y + 20, 0.9);
    }
    void now;
  }

  function drawPine(x, y, s) {
    context.beginPath();
    context.moveTo(x, y - 34 * s);
    context.lineTo(x - 16 * s, y + 6 * s);
    context.lineTo(x + 16 * s, y + 6 * s);
    context.closePath();
    context.fill();
  }

  function drawResource(r, d, now) {
    if (r.hits <= 0) {
      // A stump or a picked-bare bush still shows where it was.
      if (r.kind === KIND_TREE) {
        context.fillStyle = PALETTE.trunk;
        context.beginPath();
        context.arc(r.x, r.y, 10, 0, TAU);
        context.fill();
      }
      return;
    }
    const sway = Math.sin(now / 900 + r.sway) * 2;
    if (r.kind === KIND_TREE) {
      context.fillStyle = PALETTE.trunk;
      context.fillRect(r.x - 4, r.y - 6, 8, 22);
      context.fillStyle = d > 0.5 ? PALETTE.treeDark : PALETTE.tree;
      context.beginPath();
      context.moveTo(r.x + sway, r.y - 46);
      context.lineTo(r.x - 22 + sway, r.y + 2);
      context.lineTo(r.x + 22 + sway, r.y + 2);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(r.x + sway, r.y - 58);
      context.lineTo(r.x - 15 + sway, r.y - 22);
      context.lineTo(r.x + 15 + sway, r.y - 22);
      context.closePath();
      context.fill();
      if (r.hits < r.maxHits) {
        context.fillStyle = '#fff';
        text(`${r.hits}/${r.maxHits}`, r.x, r.y - 64, 13, PALETTE.text, 'center');
      }
    } else if (r.kind === KIND_ROCK) {
      context.fillStyle = d > 0.5 ? PALETTE.rockDark : PALETTE.rock;
      context.beginPath();
      context.moveTo(r.x - 20, r.y + 10);
      context.lineTo(r.x - 12, r.y - 14);
      context.lineTo(r.x + 10, r.y - 16);
      context.lineTo(r.x + 20, r.y + 8);
      context.closePath();
      context.fill();
      if (r.hits < r.maxHits) text(`${r.hits}/${r.maxHits}`, r.x, r.y - 24, 13, PALETTE.text, 'center');
    } else {
      context.fillStyle = d > 0.5 ? '#2a5c2e' : PALETTE.bush;
      context.beginPath();
      context.arc(r.x - 10, r.y, 13, 0, TAU);
      context.arc(r.x + 10, r.y, 13, 0, TAU);
      context.arc(r.x, r.y - 8, 14, 0, TAU);
      context.fill();
      context.fillStyle = PALETTE.berry;
      for (let i = 0; i < r.hits; i += 1) {
        const bx = r.x - 10 + (i % 3) * 10;
        const by = r.y - 10 + Math.floor(i / 3) * 10;
        context.beginPath();
        context.arc(bx, by, 4, 0, TAU);
        context.fill();
      }
    }
  }

  function drawFire(f, d, now) {
    const flicker = Math.sin(now / 90) * 3 + Math.sin(now / 47) * 2;
    const glow = context.createRadialGradient(f.x, f.y, 8, f.x, f.y, FIRE.lightRadius);
    glow.addColorStop(0, 'rgba(255,170,60,0.34)');
    glow.addColorStop(1, 'rgba(255,170,60,0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(f.x, f.y, FIRE.lightRadius, 0, TAU);
    context.fill();
    context.fillStyle = '#5d5a52';
    context.beginPath();
    context.arc(f.x - 12, f.y + 8, 6, 0, TAU);
    context.arc(f.x + 12, f.y + 8, 6, 0, TAU);
    context.arc(f.x, f.y + 12, 6, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.fire;
    context.beginPath();
    context.moveTo(f.x - 12, f.y + 8);
    context.quadraticCurveTo(f.x - 6, f.y - 22 - flicker, f.x, f.y - 30 - flicker);
    context.quadraticCurveTo(f.x + 6, f.y - 22 - flicker, f.x + 12, f.y + 8);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.moveTo(f.x - 6, f.y + 8);
    context.quadraticCurveTo(f.x - 3, f.y - 8 - flicker, f.x, f.y - 14 - flicker);
    context.quadraticCurveTo(f.x + 3, f.y - 8 - flicker, f.x + 6, f.y + 8);
    context.closePath();
    context.fill();
    void d;
  }

  function drawBarricade(b) {
    context.fillStyle = '#7a5a34';
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(b.x + i * 16 - 5, b.y - BARRICADE.radius);
      context.lineTo(b.x + i * 16, b.y - BARRICADE.radius - 12);
      context.lineTo(b.x + i * 16 + 5, b.y - BARRICADE.radius);
      context.closePath();
      context.fill();
      context.fillRect(b.x + i * 16 - 3, b.y - BARRICADE.radius, 6, BARRICADE.radius * 2);
    }
    context.fillStyle = '#5d4326';
    context.fillRect(b.x - 26, b.y - 4, 52, 6);
    if (b.hp < BARRICADE.hp) text(`${b.hp}/${BARRICADE.hp}`, b.x, b.y - BARRICADE.radius - 18, 13, PALETTE.text, 'center');
  }

  function drawWolf(w, d, now) {
    const bob = Math.sin(now / 160 + w.x) * 2;
    context.fillStyle = d > 0.5 ? '#454a55' : WOLF.wolf;
    context.beginPath();
    context.ellipse(w.x, w.y + bob, 20, 12, 0, 0, TAU);
    context.fill();
    context.beginPath();
    context.arc(w.x + 18, w.y - 6 + bob, 9, 0, TAU);
    context.fill();
    context.beginPath();
    context.moveTo(w.x + 12, w.y - 12 + bob);
    context.lineTo(w.x + 15, w.y - 22 + bob);
    context.lineTo(w.x + 19, w.y - 12 + bob);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(w.x - 18, w.y - 2 + bob);
    context.lineTo(w.x - 28, w.y - 10 + bob);
    context.lineTo(w.x - 26, w.y + 2 + bob);
    context.closePath();
    context.fill();
    context.fillStyle = WOLF.wolfEye;
    context.beginPath();
    context.arc(w.x + 21, w.y - 8 + bob, 2.5, 0, TAU);
    context.fill();
    if (w.hp < WOLF.hp) text(`${w.hp}/${WOLF.hp}`, w.x, w.y - 30, 13, PALETTE.text, 'center');
  }

  function drawPlayer(state, now) {
    const p = state.player;
    const blink = p.hurtTimer > 0 && Math.floor(p.hurtTimer * 12) % 2 === 0;
    const bob = Math.sin(now / 180) * 1.5;
    context.save();
    context.translate(p.x, p.y + bob);
    if (blink) context.globalAlpha = 0.45;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(0, 14, 16, 6, 0, 0, TAU);
    context.fill();
    // Body: a hooded forager in a mustard cloak.
    context.fillStyle = PALETTE.playerDark;
    context.beginPath();
    context.arc(0, 0, PLAYER.radius, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.arc(0, -2, PLAYER.radius - 5, 0, TAU);
    context.fill();
    // Face, turned toward the aim.
    const fx = Math.cos(p.angle) * 6;
    const fy = Math.sin(p.angle) * 6;
    context.fillStyle = '#f2d0a4';
    context.beginPath();
    context.arc(fx, fy - 2, 7, 0, TAU);
    context.fill();
    // The axe, raised while swinging.
    const swing = p.swing > 0 ? Math.sin((p.swing / 0.22) * Math.PI) * -1.1 : 0;
    const axeAngle = p.angle + swing;
    const hx = Math.cos(axeAngle) * 24;
    const hy = Math.sin(axeAngle) * 24;
    context.strokeStyle = '#6b4a2f';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(Math.cos(p.angle) * 10, Math.sin(p.angle) * 10);
    context.lineTo(hx, hy);
    context.stroke();
    context.fillStyle = '#c9ced6';
    context.beginPath();
    context.arc(hx, hy, 7, 0, TAU);
    context.fill();
    context.restore();
  }

  function drawHud(state, best) {
    const d = darkness(state);
    // Top bar.
    context.fillStyle = 'rgba(12,15,20,0.82)';
    context.fillRect(0, 0, FIELD.width, 92);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 92, FIELD.width, 2);
    // Health.
    text('HP', 24, 30, 20, PALETTE.text, 'left', 'top');
    bar(64, 16, 180, 20, state.health / PLAYER.maxHealth, PALETTE.health);
    text(`${Math.ceil(state.health)}`, 252, 30, 20, PALETTE.text, 'left', 'top');
    // Hunger.
    text('Hunger', 24, 62, 20, PALETTE.text, 'left', 'top');
    bar(104, 48, 180, 20, state.hunger / PLAYER.maxHunger, PALETTE.hunger);
    text(`${Math.ceil(state.hunger)}`, 292, 62, 20, PALETTE.text, 'left', 'top');
    // Day and time dial.
    const dayLabel = `Day ${state.day} / ${DAY.total}`;
    text(dayLabel, FIELD.width / 2, 26, 24, PALETTE.text, 'center', 'top');
    const dialX = FIELD.width / 2;
    const dialY = 62;
    context.strokeStyle = PALETTE.muted;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(dialX, dialY, 13, 0, TAU);
    context.stroke();
    const hand = (state.time / DAY.seconds) * TAU - Math.PI / 2;
    context.strokeStyle = d > 0.5 ? '#e8ecf2' : '#f7c873';
    context.beginPath();
    context.moveTo(dialX, dialY);
    context.lineTo(dialX + Math.cos(hand) * 11, dialY + Math.sin(hand) * 11);
    context.stroke();
    text(d > 0.5 ? 'Night' : d > 0 ? 'Dusk' : 'Day', dialX + 24, 62, 20, PALETTE.text, 'left', 'top');
    // Score.
    text(`Score ${state.score}`, FIELD.width - 24, 30, 22, PALETTE.text, 'right', 'top');
    text(`Best ${best}`, FIELD.width - 24, 62, 18, PALETTE.muted, 'right', 'top');
    // Inventory strip, bottom left.
    const inv = [
      ['Wood', state.wood, '#a9805a'],
      ['Stone', state.stone, '#9aa0a8'],
      ['Berries', state.berries, PALETTE.berry],
      ['Fires', state.fires.length, PALETTE.fire],
    ];
    let ix = 24;
    for (const [label, value, color] of inv) {
      context.fillStyle = 'rgba(12,15,20,0.82)';
      context.fillRect(ix, FIELD.height - 52, 132, 36);
      context.fillStyle = color;
      context.beginPath();
      context.arc(ix + 18, FIELD.height - 34, 7, 0, TAU);
      context.fill();
      text(`${label} ${value}`, ix + 32, FIELD.height - 34, 18, PALETTE.text, 'left', 'middle');
      ix += 144;
    }
    // Controls hint, bottom right.
    text('WASD move · Click/Space chop · C fire · V barricade · Q eat berry · P pause', FIELD.width - 24, FIELD.height - 34, 16, PALETTE.muted, 'right', 'middle');
    // The message line.
    if (state.messageTimer > 0) {
      context.font = `18px ${FONT}`;
      const w = context.measureText(state.message).width + 28;
      context.fillStyle = 'rgba(12,15,20,0.7)';
      context.fillRect((FIELD.width - w) / 2, 104, w, 32);
      text(state.message, FIELD.width / 2, 126, 18, PALETTE.text, 'center', 'middle');
    }
    // Night cold warning.
    if (d > 0.5) {
      const near = state.fires.some((f) => Math.hypot(state.player.x - f.x, state.player.y - f.y) < FIRE.warmRadius);
      text(near ? 'Warm by the fire' : 'Cold! Get to the firelight!', FIELD.width / 2, FIELD.height - 66, 18, near ? PALETTE.muted : '#ff8a7a', 'center', 'middle');
    }
  }

  function bar(x, y, w, h, frac, color) {
    context.fillStyle = PALETTE.barBack;
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, w * frac), h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, w, h);
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = 150 + lines.length * 34 + 70;
    const x = (FIELD.width - 620) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10,12,16,0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, 620, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, 620, height);
    text(title, FIELD.width / 2, y + 76, 46, accent ?? PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 128 + i * 34, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.fireCore, 'center');
  }

  /** Paint one frame: the clearing, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, now) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const d = darkness(state);
    drawClearing(state, d, now);
    for (const r of state.resources) drawResource(r, d, now);
    for (const b of state.barricades) drawBarricade(b);
    for (const f of state.fires) drawFire(f, d, now);
    for (const w of state.wolves) drawWolf(w, d, now);
    drawPlayer(state, now);
    // Night darkens everything except the firelight: a dark veil painted on its own
    // canvas, with holes cut at the fires and the player, then laid over the field.
    if (d > 0.05) {
      const vctx = veil.getContext('2d');
      vctx.setTransform(1, 0, 0, 1, 0, 0);
      vctx.clearRect(0, 0, FIELD.width, FIELD.height);
      vctx.fillStyle = `rgba(8,12,26,${(d * 0.62).toFixed(2)})`;
      vctx.fillRect(0, 0, FIELD.width, FIELD.height);
      vctx.globalCompositeOperation = 'destination-out';
      for (const f of state.fires) {
        const hole = vctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, FIRE.lightRadius);
        hole.addColorStop(0, 'rgba(0,0,0,1)');
        hole.addColorStop(0.7, 'rgba(0,0,0,0.85)');
        hole.addColorStop(1, 'rgba(0,0,0,0)');
        vctx.fillStyle = hole;
        vctx.beginPath();
        vctx.arc(f.x, f.y, FIRE.lightRadius, 0, TAU);
        vctx.fill();
      }
      const px = state.player.x;
      const py = state.player.y;
      const lamp = vctx.createRadialGradient(px, py, 8, px, py, 90);
      lamp.addColorStop(0, 'rgba(0,0,0,0.9)');
      lamp.addColorStop(1, 'rgba(0,0,0,0)');
      vctx.fillStyle = lamp;
      vctx.beginPath();
      vctx.arc(px, py, 90, 0, TAU);
      vctx.fill();
      vctx.globalCompositeOperation = 'source-over';
      context.drawImage(veil, 0, 0);
    }
    if (screen === SCREEN_TITLE) {
      drawPanel('Rootlight Hollow', [
        'Survive 3 nights in the clearing.',
        'Chop wood, mine stone, pick berries by day.',
        'Build a campfire before dark — wolves fear its light,',
        'and the cold bites anyone outside it.',
      ], 'Press Space or click to begin', PALETTE.fireCore);
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The wolves will wait. The cold will not.'], 'Press P to keep surviving');
    } else if (screen === SCREEN_OVER) {
      drawPanel('The hollow keeps you', [
        `You lasted ${state.daysSurvived} ${state.daysSurvived === 1 ? 'night' : 'nights'} · Score ${state.score}`,
        `Best ${best} · Wood ${state.wood} · Stone ${state.stone} · Wolves driven off ${state.wolvesDriven}`,
      ], 'Press Space or click to try again', PALETTE.health);
    } else if (screen === SCREEN_WON) {
      drawPanel('Dawn breaks — you survived!', [
        `Three nights in Rootlight Hollow · Score ${state.score}`,
        `Best ${best} · Wolves driven off ${state.wolvesDriven} · Things built ${state.built}`,
      ], 'Press Space or click to play again', PALETTE.fireCore);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
