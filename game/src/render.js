// render.js — draws the whole stage on one canvas: header, grid board with move/attack
// overlays, unit figures with HP bars, the initiative turn-order strip, the command
// panel (unit card, damage preview, action buttons, battle log), and the title /
// victory / defeat / help screens. Buttons are registered into state.buttons for input.
import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, CLASSES } from './config.js';
import { terrainAt, unitAt, key, attackRing, manhattan } from './board.js';
import { forecast } from './combat.js';
import { drawTerrainTile, drawUnitFigure } from './art.js';

export const tileCenter = (x, y) => ({ px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 });

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = 'rgba(32,24,18,0.92)') {
  ctx.fillStyle = fill; rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(216,184,74,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size, color = '#f2e8d5', align = 'left', weight = '600', font = 'system-ui, sans-serif') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function button(ctx, state, id, x, y, w, h, label, enabled = true, accent = false) {
  const hover = state.mouse.x >= x && state.mouse.x <= x + w && state.mouse.y >= y && state.mouse.y <= y + h;
  ctx.fillStyle = !enabled ? 'rgba(70,60,50,0.55)' : accent ? (hover ? '#c8452c' : '#a83a24') : (hover ? '#5a4632' : '#453526');
  rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = enabled ? 'rgba(232,200,120,0.8)' : 'rgba(160,145,125,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 17, enabled ? '#fff6e0' : '#9a8d7a', 'center', '700');
  if (enabled) state.buttons.push({ id, x, y, w, h });
}

export function draw(ctx, state, time) {
  state.buttons = [];
  // backdrop: dusk gradient + distant hills
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#2b1d16'); g.addColorStop(0.55, '#1d150f'); g.addColorStop(1, '#120d0a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = 'rgba(200,110,50,0.10)';
  ctx.beginPath(); ctx.arc(1120, 70, 150, 0, Math.PI * 2); ctx.fill();

  if (state.screen === 'title') return drawTitle(ctx, state, time);
  drawHeader(ctx, state);
  drawBoard(ctx, state, time);
  drawTurnOrder(ctx, state, time);
  drawPanel(ctx, state, time);
  if (state.banner && time < state.banner.until) drawBanner(ctx, state, time);
  if (state.screen === 'victory' || state.screen === 'campaign') drawEndScreen(ctx, state, true, time);
  if (state.screen === 'defeat') drawEndScreen(ctx, state, false, time);
  if (state.showHelp) drawHelp(ctx, state);
}

function drawHeader(ctx, state) {
  // banner ribbon + title (readable at thumbnail size — this is the cover)
  ctx.fillStyle = '#7a2418'; ctx.fillRect(0, 0, 1280, 104);
  ctx.fillStyle = '#93301f'; ctx.fillRect(0, 0, 1280, 8);
  ctx.fillStyle = '#d8b84a'; ctx.fillRect(0, 104, 1280, 3);
  text(ctx, '⚔ BANNER OF ASHES', 28, 40, 44, '#ffe9b0', 'left', '800', 'Georgia, serif');
  text(ctx, `${state.map.name} — ${state.map.goal}`, 30, 82, 18, '#f5d9b8', 'left', '600');
  const foes = state.units.filter(u => u.side === 'enemy' && u.hp > 0).length;
  const heroes = state.units.filter(u => u.side === 'hero' && u.hp > 0).length;
  text(ctx, `ROUND ${state.round}`, 965, 34, 26, '#ffe9b0', 'center', '800');
  text(ctx, `Heroes ${heroes}  ·  Ash-kin ${foes}`, 965, 68, 18, '#f5d9b8', 'center', '700');
  button(ctx, state, 'help', 1168, 14, 88, 36, '? Help');
  button(ctx, state, 'mute', 1168, 56, 88, 36, state.muted ? '♪ Off' : '♪ Sound');
  button(ctx, state, 'danger', 1072, 56, 88, 36, '⚠ Danger');
}

function drawBoard(ctx, state, time) {
  const bw = COLS * TILE, bh = ROWS * TILE;
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  // frame
  ctx.fillStyle = '#3a2a1c'; rr(ctx, BOARD_X - 8, BOARD_Y - 8, bw + 16, bh + 16, 10); ctx.fill();
  ctx.strokeStyle = '#d8b84a'; ctx.lineWidth = 2; ctx.stroke();

  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
    drawTerrainTile(ctx, state.map.rows[y][x], BOARD_X + x * TILE, BOARD_Y + y * TILE, TILE, x, y, time);

  const cur = state.current;
  const playerTurn = cur && cur.side === 'hero' && cur.hp > 0 && state.screen === 'battle';

  // enemy threat overlay (danger zones)
  if (state.showDanger && state.threat) {
    ctx.fillStyle = 'rgba(220,50,40,0.13)';
    for (const k of state.threat) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }

  // movement range (blue) + attack range ring (red) — both visible at once
  if (playerTurn && (state.phase === 'move' || state.phase === 'action')) {
    if (state.phase === 'move' && state.reachable) {
      for (const node of state.reachable.values()) {
        ctx.fillStyle = 'rgba(70,150,255,0.34)';
        ctx.fillRect(BOARD_X + node.x * TILE + 2, BOARD_Y + node.y * TILE + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = 'rgba(150,205,255,0.75)'; ctx.lineWidth = 1.5;
        ctx.strokeRect(BOARD_X + node.x * TILE + 2.5, BOARD_Y + node.y * TILE + 2.5, TILE - 5, TILE - 5);
      }
    }
    for (const t of attackRing(state, cur)) {
      ctx.fillStyle = 'rgba(255,60,45,0.24)';
      ctx.fillRect(BOARD_X + t.x * TILE + 5, BOARD_Y + t.y * TILE + 5, TILE - 10, TILE - 10);
      ctx.strokeStyle = 'rgba(255,110,90,0.8)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(BOARD_X + t.x * TILE + 5.5, BOARD_Y + t.y * TILE + 5.5, TILE - 11, TILE - 11);
    }
    // path preview to hovered reachable tile
    const hov = state.hover;
    if (state.phase === 'move' && hov && state.reachable?.has(key(hov.x, hov.y))) {
      const path = state.reachable.get(key(hov.x, hov.y)).path;
      ctx.fillStyle = '#ffe9b0';
      for (const p of path.slice(1)) {
        const c = tileCenter(p.x, p.y);
        ctx.beginPath(); ctx.arc(c.px, c.py, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8a6a20'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
  }
  // ability targeting area
  if (playerTurn && state.phase === 'target-ability' && state.hover) {
    const kind = CLASSES[cur.cls].ability.kind;
    const tiles = kind === 'area'
      ? [{ x: state.hover.x, y: state.hover.y }, ...[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy]) => ({ x: state.hover.x + dx, y: state.hover.y + dy }))]
      : [state.hover];
    for (const t of tiles) {
      if (t.x < 0 || t.y < 0 || t.x >= COLS || t.y >= ROWS) continue;
      ctx.fillStyle = kind === 'heal' ? 'rgba(90,230,140,0.45)' : 'rgba(255,140,40,0.5)';
      ctx.fillRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 2;
      ctx.strokeRect(BOARD_X + t.x * TILE + 2.5, BOARD_Y + t.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
  }

  // grid lines
  ctx.strokeStyle = 'rgba(20,14,8,0.35)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= COLS; x++) { ctx.moveTo(BOARD_X + x * TILE, BOARD_Y); ctx.lineTo(BOARD_X + x * TILE, BOARD_Y + bh); }
  for (let y = 0; y <= ROWS; y++) { ctx.moveTo(BOARD_X, BOARD_Y + y * TILE); ctx.lineTo(BOARD_X + bw, BOARD_Y + y * TILE); }
  ctx.stroke();

  // hover / keyboard cursor
  if (state.hover && state.screen === 'battle') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(BOARD_X + state.hover.x * TILE + 2, BOARD_Y + state.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }

  // units, back row first
  const sorted = [...state.units].sort((a, b) => a.py - b.py);
  for (const u of sorted) {
    const dead = u.hp <= 0;
    if (dead && time - (u.deadAt || 0) > 700) continue;
    const c = { px: u.px, py: u.py };
    // side ring: gold = acting now, blue hero, red enemy; dimmed once acted this round
    const acted = state.order.indexOf(u) < state.turnIdx && state.screen === 'battle';
    ctx.globalAlpha = dead ? Math.max(0, 1 - (time - (u.deadAt || 0)) / 700) : acted && u !== cur ? 0.72 : 1;
    ctx.strokeStyle = u === cur && state.screen === 'battle' ? '#ffd84a' : u.side === 'hero' ? 'rgba(90,170,255,0.95)' : 'rgba(255,80,60,0.95)';
    ctx.lineWidth = u === cur ? 4 : 3;
    ctx.beginPath(); ctx.ellipse(c.px, c.py + 22, 26, 11, 0, 0, Math.PI * 2); ctx.stroke();
    if (u === cur && state.screen === 'battle') {
      const bounce = Math.abs(Math.sin(time / 220)) * 7;
      ctx.fillStyle = '#ffd84a';
      ctx.beginPath(); ctx.moveTo(c.px - 10, c.py - 66 - bounce); ctx.lineTo(c.px + 10, c.py - 66 - bounce); ctx.lineTo(c.px, c.py - 52 - bounce); ctx.closePath(); ctx.fill();
    }
    const bob = dead ? 0 : Math.sin(time / 420 + u.id * 1.7) * 2;
    drawUnitFigure(ctx, u, c.px, c.py + 24, u.cls === 'warlord' ? 74 : 62, u.facing, bob, u.flash);
    if (!dead) {
      // HP bar + numbers
      const w = 52, ratio = u.hp / u.maxHp;
      ctx.fillStyle = 'rgba(10,8,6,0.75)'; rr(ctx, c.px - w / 2, c.py - 46, w, 11, 4); ctx.fill();
      ctx.fillStyle = ratio > 0.5 ? '#5fd35f' : ratio > 0.25 ? '#e8b83a' : '#e8452c';
      if (ratio > 0) { rr(ctx, c.px - w / 2 + 1.5, c.py - 44.5, (w - 3) * ratio, 8, 3); ctx.fill(); }
      text(ctx, `${u.hp}`, c.px, c.py - 40, 11, '#ffffff', 'center', '800');
      text(ctx, u.name, c.px, c.py + 40, 13, u.side === 'hero' ? '#cfe6ff' : '#ffc9b8', 'center', '700');
      if (u.poison > 0) text(ctx, '☠', c.px + 30, c.py - 40, 14, '#9fe870', 'center', '800');
      if (u.shieldWall) text(ctx, '🛡', c.px - 30, c.py - 40, 14, '#ffe9b0', 'center', '800');
    }
    ctx.globalAlpha = 1;
  }

  // targetable enemies pulse
  if (playerTurn && (state.phase === 'move' || state.phase === 'action')) {
    for (const u of state.units) {
      if (u.side !== 'enemy' || u.hp <= 0) continue;
      const d = manhattan(cur.x, cur.y, u.x, u.y);
      if (d < cur.minRange || d > cur.maxRange + 1) continue;
      const c = tileCenter(u.x, u.y);
      ctx.strokeStyle = `rgba(255,60,40,${0.65 + Math.sin(time / 160) * 0.35})`; ctx.lineWidth = 3.5;
      ctx.strokeRect(c.px - TILE / 2 + 3, c.py - TILE / 2 + 3, TILE - 6, TILE - 6);
    }
  }

  // projectiles
  for (const p of state.projectiles) {
    const t = Math.min(1, (time - p.t0) / p.dur);
    const x = p.x0 + (p.x1 - p.x0) * t, y = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * 46;
    ctx.strokeStyle = p.color; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (p.x1 - p.x0) * 0.06, y + 8); ctx.stroke();
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  // particles
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - (time - p.t0) / p.dur);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x + p.vx * (time - p.t0) / 16, p.y + p.vy * (time - p.t0) / 16 + (time - p.t0) ** 2 / 9000, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floating combat text — damage, MISS with reason, crits, heals
  for (const f of state.floats) {
    const age = (time - f.t0) / 1300;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age * age;
    ctx.font = `800 ${f.size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,10,5,0.85)';
    const yy = f.y - age * 52;
    ctx.strokeText(f.text, f.x, yy); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, yy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawTurnOrder(ctx, state, time) {
  const y = 680;
  text(ctx, 'TURN ORDER →', 28, y + 16, 16, '#d8b84a', 'left', '800');
  text(ctx, 'fastest first', 28, y + 40, 13.5, '#b8a888', 'left', '500');
  text(ctx, 'blue heroes · red ash-kin', 28, y + 60, 12, '#8a7d68', 'left', '500');
  const chipW = 58, startX = 196;
  state.order.forEach((u, i) => {
    const x = startX + i * (chipW + 6);
    if (x + chipW > 832) return;
    const isCur = i === state.turnIdx && state.screen === 'battle';
    const done = i < state.turnIdx || u.hp <= 0;
    ctx.fillStyle = isCur ? '#7a5a18' : u.side === 'hero' ? 'rgba(38,66,104,0.92)' : 'rgba(96,36,28,0.92)';
    rr(ctx, x, y - 4, chipW, 72, 9); ctx.fill();
    ctx.strokeStyle = isCur ? '#ffd84a' : 'rgba(216,184,74,0.4)'; ctx.lineWidth = isCur ? 3.5 : 1.5; ctx.stroke();
    ctx.globalAlpha = done ? 0.38 : 1;
    drawUnitFigure(ctx, u, x + chipW / 2, y + 42, 42, 1, 0, 0);
    ctx.globalAlpha = 1;
    text(ctx, (u.hp <= 0 ? '✕ ' : '') + u.name.replace('Skirmisher', 'Skirm.'), x + chipW / 2, y + 57, 11.5, done ? '#8a7d68' : '#fff2d8', 'center', '700');
    if (isCur) text(ctx, '▼ NOW', x + chipW / 2, y - 16, 13, '#ffd84a', 'center', '800');
  });
  text(ctx, 'Click a blue tile to move · click a red-outlined enemy to attack · Arrows+Enter, Space=Wait, D=danger, H=help, M=mute',
    28, 776, 14.5, '#a89878', 'left', '500');
}

function unitCard(ctx, state, u, x, y, w) {
  const cls = CLASSES[u.cls];
  drawUnitFigure(ctx, u, x + 58, y + 88, 78, 1, 0, 0);
  text(ctx, u.name, x + 92, y + 22, 26, u.side === 'hero' ? '#cfe6ff' : '#ffc9b8', 'left', '800');
  text(ctx, cls.label + (u.side === 'enemy' ? ' · ash-kin' : ' · hero'), x + 92, y + 50, 16, '#d8c8a8', 'left', '600');
  // HP bar
  const ratio = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, x + 92, y + 64, w - 108, 18, 6); ctx.fill();
  ctx.fillStyle = ratio > 0.5 ? '#5fd35f' : ratio > 0.25 ? '#e8b83a' : '#e8452c';
  if (ratio > 0) { rr(ctx, x + 93.5, y + 65.5, (w - 111) * ratio, 15, 5); ctx.fill(); }
  text(ctx, `HP ${u.hp}/${u.maxHp}`, x + 92 + (w - 108) / 2, y + 73, 14, '#ffffff', 'center', '800');
  const stats = [['MOVE', u.move], ['RANGE', u.minRange === u.maxRange ? u.maxRange : `${u.minRange}–${u.maxRange}`],
    ['ATK', u.atk + (u.warCry ? 3 : 0)], ['DEF', u.def], ['SPEED', u.speed], ['HIT', u.hit + '%']];
  stats.forEach(([label, val], i) => {
    const sx = x + 14 + (i % 3) * ((w - 28) / 3), sy = y + 102 + Math.floor(i / 3) * 33;
    ctx.fillStyle = 'rgba(255,240,210,0.08)'; rr(ctx, sx, sy - 14, (w - 40) / 3, 30, 6); ctx.fill();
    text(ctx, `${label} `, sx + 8, sy + 1, 13.5, '#b8a888', 'left', '700');
    text(ctx, `${val}`, sx + (w - 40) / 3 - 8, sy + 1, 17, '#fff2d8', 'right', '800');
  });
  const cd = u.cooldown > 0 ? ` (ready in ${u.cooldown})` : ' (ready!)';
  text(ctx, `★ ${cls.ability.name}${cd}`, x + 14, y + 172, 16.5, '#ffd84a', 'left', '800');
  text(ctx, cls.ability.desc, x + 14, y + 194, 14.5, '#e8dcc2', 'left', '500');
  const status = [u.poison > 0 ? `☠ poisoned (${u.poison})` : '', u.shieldWall ? '🛡 Shield Wall' : '', u.warCry ? '📯 War Cry +3 ATK' : ''].filter(Boolean).join('   ');
  if (status) text(ctx, status, x + 14, y + 216, 14.5, '#9fe870', 'left', '700');
}

function drawPanel(ctx, state, time) {
  const x = PANEL_X, w = 416;
  panel(ctx, x, BOARD_Y, w, 528);
  const cur = state.current;
  const shown = state.inspect && state.inspect.hp > 0 ? state.inspect : cur;
  if (shown) unitCard(ctx, state, shown, x, BOARD_Y + 6, w);

  // context box: damage preview when hovering a target, else the phase prompt
  const cy = BOARD_Y + 234;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, x + 12, cy, w - 24, 98, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(216,184,74,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  const preview = state.preview;
  if (preview && cur) {
    const f = preview.forecast, target = preview.target;
    text(ctx, `⚔ ${cur.name} → ${target.name}`, x + 26, cy + 22, 20, '#ffe9b0', 'left', '800');
    text(ctx, `DMG ${f.damage}${f.kills ? '  ☠ KILL!' : ''}`, x + 26, cy + 52, 21, f.kills ? '#ff7a5c' : '#ffffff', 'left', '800');
    text(ctx, `HIT ${f.hitChance}%`, x + 176, cy + 52, 20, '#ffffff', 'left', '800');
    text(ctx, `CRIT ${f.critChance}%`, x + 284, cy + 52, 20, '#ffd84a', 'left', '800');
    const notes = [f.flank ? 'flanking +2 DMG' : '', f.evade ? `${f.terrainName} cover −${f.evade}% hit` : '',
      f.counterDamage ? `counter: ${f.counterDamage} dmg @ ${f.counterHit}%` : 'no counterattack'].filter(Boolean).join(' · ');
    text(ctx, notes, x + 26, cy + 82, 15.5, '#e8dcc2', 'left', '600');
  } else {
    const lines = state.promptLines || [];
    lines.slice(0, 3).forEach((line, i) =>
      text(ctx, line, x + 26, cy + 26 + i * 28, i === 0 ? 19 : 15.5, i === 0 ? '#ffe9b0' : '#e8dcc2', 'left', i === 0 ? '800' : '500'));
  }

  // action buttons
  const by = cy + 108, bw = (w - 36) / 2;
  const heroTurn = cur && cur.side === 'hero' && state.screen === 'battle' && state.phase !== 'anim';
  const ability = cur ? CLASSES[cur.cls].ability : null;
  const canAttack = heroTurn && state.units.some(u => u.side === 'enemy' && u.hp > 0 &&
    manhattan(cur.x, cur.y, u.x, u.y) >= cur.minRange && manhattan(cur.x, cur.y, u.x, u.y) <= cur.maxRange + 1);
  button(ctx, state, 'attack', x + 12, by, bw, 43, '⚔ Attack [A]', !!canAttack, true);
  button(ctx, state, 'ability', x + 24 + bw, by, bw, 43,
    ability ? `★ ${ability.name}` : '★ Ability', !!(heroTurn && cur.cooldown <= 0));
  button(ctx, state, 'wait', x + 12, by + 51, bw, 43, '⏳ Wait [Space]', !!heroTurn);
  button(ctx, state, 'undo', x + 24 + bw, by + 51, bw, 43, '↩ Undo move', !!(heroTurn && state.movedFrom && state.phase === 'action'));

  // hovered terrain + battle log
  const ly = by + 108;
  if (state.hover) {
    const t = terrainAt(state, state.hover.x, state.hover.y);
    const occ = unitAt(state, state.hover.x, state.hover.y);
    const bits = [t.name, t.impassable ? 'impassable' : `move cost ${t.cost}`,
      t.def ? `+${t.def} DEF` : '', t.evade ? `${t.evade}% evade` : '',
      t.rangeBonus ? '+1 range' : '', t.hazard ? `burns ${t.hazard} HP` : '', occ ? `· ${occ.name}` : ''].filter(Boolean).join(' · ');
    text(ctx, '⌖ ' + bits, x + 14, ly, 15, '#cfe6ff', 'left', '600');
  }
  state.log.slice(-3).forEach((line, i) =>
    text(ctx, line, x + 14, ly + 24 + i * 20, 14.5, i === 2 ? '#f2e8d5' : '#a89878', 'left', '500'));
}

function drawBanner(ctx, state, time) {
  const remain = (state.banner.until - time) / 1400;
  ctx.globalAlpha = Math.min(1, remain * 2);
  ctx.fillStyle = 'rgba(20,12,8,0.72)'; ctx.fillRect(0, 330, 1280, 92);
  ctx.fillStyle = '#d8b84a'; ctx.fillRect(0, 330, 1280, 3); ctx.fillRect(0, 419, 1280, 3);
  text(ctx, state.banner.text, 640, 376, 52, '#ffe9b0', 'center', '800', 'Georgia, serif');
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, state, time) {
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#3a2118'); g.addColorStop(0.6, '#241610'); g.addColorStop(1, '#160f0a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = '#e8862a'; ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.arc(640, 560, 120, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#1d130c';
  ctx.beginPath(); ctx.moveTo(0, 800); ctx.lineTo(0, 620); ctx.quadraticCurveTo(320, 520, 640, 610);
  ctx.quadraticCurveTo(960, 700, 1280, 600); ctx.lineTo(1280, 800); ctx.closePath(); ctx.fill();
  text(ctx, '⚔ BANNER OF ASHES', 640, 130, 84, '#ffe9b0', 'center', '800', 'Georgia, serif');
  text(ctx, 'A turn-based tactics campaign in three maps', 640, 196, 28, '#f5d9b8', 'center', '600');
  text(ctx, 'Five heroes. One ash-choked vale. Every move, range and counter previewed before you commit.',
    640, 238, 20, '#d8c8a8', 'center', '500');
  const heroes = ['knight', 'archer', 'mage', 'cleric', 'rogue'];
  heroes.forEach((cls, i) => {
    const fake = { cls, side: 'hero', name: '', hp: 1, maxHp: 1, id: i };
    drawUnitFigure(ctx, fake, 400 + i * 120, 470 + Math.sin(time / 500 + i) * 4, 118, 1, 0, 0);
    text(ctx, CLASSES[cls].label, 400 + i * 120, 492, 16, '#ffe9b0', 'center', '700');
  });
  const pulse = 0.75 + Math.sin(time / 300) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '▶  CLICK OR PRESS ENTER TO BEGIN THE CAMPAIGN', 640, 566, 30, '#ffd84a', 'center', '800');
  ctx.globalAlpha = 1;
  text(ctx, 'Map 1 Verdant Crossing  ·  Map 2 Ember Ruins  ·  Map 3 The Ashen Throne', 640, 622, 20, '#f5d9b8', 'center', '600');
  text(ctx, 'Mouse or arrows+Enter · Space wait · D danger zones · H help · M mute', 640, 664, 18, '#b8a888', 'center', '500');
  text(ctx, 'Forest gives cover, hills extend range, rivers block, ember vents burn. Flank for +2 damage.',
    640, 700, 18, '#b8a888', 'center', '500');
}

function drawEndScreen(ctx, state, won, time) {
  ctx.fillStyle = 'rgba(10,6,4,0.66)'; ctx.fillRect(0, 0, 1280, 800);
  const campaignDone = state.screen === 'campaign';
  panel(ctx, 340, 190, 600, 400, 'rgba(36,26,18,0.97)');
  text(ctx, campaignDone ? '🏆 THE VALE IS FREE!' : won ? '★ VICTORY!' : '☠ DEFEAT', 640, 262, 58,
    won ? '#ffd84a' : '#ff7a5c', 'center', '800', 'Georgia, serif');
  text(ctx, campaignDone ? 'Varg has fallen — the banner flies again!'
    : won ? `${state.map.name} is yours — heroes healed, press on!`
    : 'The banner falls… rise and try a new formation.',
    640, 318, 17.5, '#f5d9b8', 'center', '500');
  const heroesUp = state.units.filter(u => u.side === 'hero' && u.hp > 0).length;
  const rows = [['Rounds fought', state.round], ['Ash-kin defeated', state.stats.kills],
    ['Heroes standing', `${heroesUp} / 5`], ['Damage dealt', state.stats.damage]];
  rows.forEach(([label, val], i) => {
    text(ctx, label, 470, 372 + i * 36, 20, '#d8c8a8', 'left', '600');
    text(ctx, `${val}`, 810, 372 + i * 36, 22, '#ffe9b0', 'right', '800');
  });
  if (won && !campaignDone) button(ctx, state, 'next-map', 490, 528, 300, 54, `▶ Next: ${state.nextMapName}`, true, true);
  else button(ctx, state, 'restart', 490, 528, 300, 54, won ? '↻ Play the campaign again' : '↻ Retry this map', true, true);
}

function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(10,6,4,0.78)'; ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 290, 110, 700, 580, 'rgba(36,26,18,0.98)');
  text(ctx, 'HOW TO PLAY', 640, 158, 40, '#ffe9b0', 'center', '800', 'Georgia, serif');
  const lines = [
    'Units act in TURN ORDER (fastest first) — watch the strip below the board.',
    'On a hero\'s turn: click a BLUE tile to move, then attack a red-outlined',
    'enemy, use the ★ ability, or Wait. Hover an enemy to preview damage,',
    'hit %, crit % and the counterattack before you commit.',
    '',
    'Terrain matters: Forest +2 DEF & 20% evade · Hill +1 range for ranged',
    'units · Watchtower +3 DEF · River & walls block · Ember vents burn 3 HP.',
    'Flank an enemy (ally on the far side) for +2 damage and +10% hit.',
    'Archers cannot shoot adjacent foes. Knights guard allies with Shield Wall.',
    '',
    'Keys: Arrow keys move the cursor · Enter confirm · Space wait · A attack hovered',
    'Tab cycle targets · D danger zones · H help · M mute · Esc cancel',
    '',
    'Rout the ash-kin on all three maps. Heroes heal 60% between maps.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 212 + i * 30, 19, '#f2e8d5', 'center', '500'));
  button(ctx, state, 'help', 540, 624, 200, 48, 'Close [H]', true, true);
}
