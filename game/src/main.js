// main.js — Banner of Ashes game flow: campaign state, initiative turn order,
// player input (mouse + keyboard), movement/attack/ability resolution with
// animation scheduling, enemy activations via ai.js, and win/lose checks.
// Rendering lives in render.js; rules maths in board.js and combat.js.
import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, MAPS, HEROES, CLASSES, ENEMY_NAMES } from './config.js';
import { reachableTiles, canHitFrom, terrainAt, unitAt, manhattan, key, threatTiles } from './board.js';
import { makeRng, resolveStrike, forecast, applyPoisonTick } from './combat.js';
import { planEnemyTurn } from './ai.js';
import { draw, tileCenter } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const rng = makeRng(Number(params.get('seed')) || 20261214);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const state = {
  screen: 'title', mapIndex: 0, map: MAPS[0], units: [], order: [], turnIdx: 0, round: 1,
  current: null, phase: 'move', reachable: null, movedFrom: null, hover: null, inspect: null,
  preview: null, promptLines: [], log: [], floats: [], particles: [], projectiles: [],
  buttons: [], mouse: { x: -1, y: -1 }, banner: null, shake: 0, showDanger: false,
  showHelp: false, muted: false, threat: null, stats: { kills: 0, damage: 0 },
  heroCarry: null, nextMapName: '', frozen: false,
};
let nextId = 1;
const jobs = [];               // scheduled callbacks {at, fn} — animation sequencing
const schedule = (ms, fn) => jobs.push({ at: performance.now() + ms, fn });

function makeUnit(name, cls, side, x, y, hpOverride) {
  const c = CLASSES[cls], center = tileCenter(x, y);
  return {
    id: nextId++, name, cls, side, x, y, px: center.px, py: center.py,
    hp: hpOverride ?? c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move,
    minRange: c.minRange, maxRange: c.maxRange, speed: c.speed, hit: c.hit,
    cooldown: 0, poison: 0, shieldWall: false, warCry: false, facing: side === 'hero' ? 1 : -1,
    flash: 0, deadAt: 0, moving: null, lunge: 0,
  };
}

function startMap(index) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.nextMapName = MAPS[index + 1] ? MAPS[index + 1].name.split('·')[1].trim() : '';
  state.units = [];
  HEROES.forEach((h, i) => {
    const [x, y] = state.map.heroes[i];
    const carry = state.heroCarry?.[h.name];
    const hp = carry == null ? undefined : Math.min(CLASSES[h.cls].hp, Math.max(6, Math.round(carry + CLASSES[h.cls].hp * 0.6)));
    state.units.push(makeUnit(h.name, h.cls, 'hero', x, y, hp));
  });
  const counts = {};
  for (const [cls, x, y] of state.map.enemies) {
    counts[cls] = (counts[cls] || 0) + 1;
    const base = ENEMY_NAMES[cls];
    const name = cls === 'warlord' || counts[cls] === 1 ? base : `${base} ${['', 'II', 'III'][counts[cls] - 1] || counts[cls]}`;
    state.units.push(makeUnit(name, cls, 'enemy', x, y));
  }
  state.round = 0;
  state.screen = 'battle';
  state.log = [`${state.map.name} — ${state.map.goal}`];
  state.floats = []; state.particles = []; state.projectiles = [];
  state.inspect = null; state.preview = null; state.movedFrom = null;
  nextRound();
  banner(state.map.name.toUpperCase());
}

function banner(text) { state.banner = { text, until: performance.now() + 1400 }; }
function log(line) { state.log.push(line); if (state.log.length > 30) state.log.shift(); }
function float(unit, text, color, size = 30) {
  state.floats.push({ x: unit.px, y: unit.py - 58, text, color, size, t0: performance.now() });
}
function burst(unit, color, n = 14) {
  for (let i = 0; i < n; i++) state.particles.push({
    x: unit.px, y: unit.py - 20, vx: (rng() - 0.5) * 7, vy: -rng() * 5 - 1,
    r: 2.5 + rng() * 3.5, color, t0: performance.now(), dur: 550 + rng() * 350,
  });
}

// Initiative: everyone acts once per round, fastest first (heroes win ties).
function nextRound() {
  state.round++;
  for (const u of state.units) u.warCry = false;
  state.order = state.units.filter(u => u.hp > 0)
    .sort((a, b) => b.speed - a.speed || (a.side === 'hero' ? -1 : 1) || a.id - b.id);
  state.turnIdx = -1;
  if (state.round > 1) { banner(`ROUND ${state.round}`); log(`— Round ${state.round} —`); }
  advanceTurn();
}

function advanceTurn() {
  if (checkEnd()) return;
  state.turnIdx++;
  while (state.turnIdx < state.order.length && state.order[state.turnIdx].hp <= 0) state.turnIdx++;
  if (state.turnIdx >= state.order.length) return nextRound();
  beginActivation(state.order[state.turnIdx]);
}

function beginActivation(unit) {
  state.current = unit;
  state.movedFrom = null;
  state.preview = null;
  state.inspect = null;
  unit.shieldWall = false;                       // Shield Wall lasts until your next turn
  if (unit.cooldown > 0) unit.cooldown--;
  const poison = applyPoisonTick(state, unit);
  if (poison) {
    float(unit, '☠ -3 poison', '#9fe870', 24);
    log(`${unit.name} suffers 3 poison damage.`);
    if (unit.hp <= 0) { killUnit(unit); return schedule(650, advanceTurn); }
  }
  if (unit.side === 'hero') {
    state.phase = 'move';
    state.reachable = reachableTiles(state, unit);
    state.hover = { x: unit.x, y: unit.y };
    setPrompt();
    sfx.turn();
    statusEl.textContent = `${unit.name}'s turn. Move, attack, use ${CLASSES[unit.cls].ability.name}, or wait.`;
  } else {
    state.phase = 'anim';
    setPrompt();
    schedule(520, () => runEnemy(unit));
  }
}

function setPrompt() {
  const cur = state.current;
  if (!cur) { state.promptLines = []; return; }
  if (cur.side === 'enemy') {
    state.promptLines = [`${cur.name} is acting…`, 'Watch the turn order — your heroes', 'act when their chip lights up.'];
  } else if (state.phase === 'move') {
    state.promptLines = [`${cur.name}'s turn — move!`,
      `Click a blue tile (MOVE ${cur.move}), or click a`,
      'red-outlined enemy to attack from here.'];
  } else if (state.phase === 'action') {
    state.promptLines = [`${cur.name} — choose an action`,
      'Click a red-outlined enemy to attack,',
      `★ ${CLASSES[cur.cls].ability.name}, or Wait.`];
  } else if (state.phase === 'target-ability') {
    const a = CLASSES[cur.cls].ability;
    state.promptLines = [`★ ${a.name} — pick a target`, a.desc, 'Esc to cancel.'];
  }
}

function endActivation(unit) {
  const t = terrainAt(state, unit.x, unit.y);
  if (unit.hp > 0 && t.hazard) {
    unit.hp = Math.max(0, unit.hp - t.hazard);
    float(unit, `🔥 -${t.hazard} ember burn`, '#ff9a4a', 23);
    log(`${unit.name} is burned by the ember vent (-${t.hazard}).`);
    burst(unit, '#ff8c3a', 10);
    if (unit.hp <= 0) killUnit(unit);
  }
  state.phase = 'anim';
  schedule(420, advanceTurn);
}

function killUnit(unit) {
  unit.deadAt = performance.now();
  float(unit, '☠ FALLEN', '#ff7a5c', 30);
  burst(unit, unit.side === 'enemy' ? '#c8452c' : '#7ab5e8', 20);
  log(`${unit.name} has fallen!`);
  if (unit.side === 'enemy') state.stats.kills++;
  sfx.death();
  state.shake = 5;
}

function checkEnd() {
  if (state.screen !== 'battle') return true;
  const foes = state.units.some(u => u.side === 'enemy' && u.hp > 0);
  const heroes = state.units.some(u => u.side === 'hero' && u.hp > 0);
  if (!foes) {
    state.heroCarry = Object.fromEntries(state.units.filter(u => u.side === 'hero').map(u => [u.name, u.hp]));
    state.screen = state.mapIndex >= MAPS.length - 1 ? 'campaign' : 'victory';
    sfx.victory();
    return true;
  }
  if (!heroes) { state.screen = 'defeat'; sfx.defeat(); return true; }
  return false;
}

// Slide a unit along a tile path, then call done().
function animateMove(unit, path, done) {
  if (!path || path.length < 2) { unit.x = path?.[0]?.x ?? unit.x; unit.y = path?.[0]?.y ?? unit.y; return done(); }
  unit.facing = path[path.length - 1].x >= unit.x ? 1 : -1;
  unit.moving = { path: path.map(p => tileCenter(p.x, p.y)), t0: performance.now(), dur: (path.length - 1) * 150, done };
  unit.x = path[path.length - 1].x; unit.y = path[path.length - 1].y;
  sfx.move();
}

function showEvents(attacker, events) {
  for (const ev of events) {
    if (ev.type === 'miss') { float(ev.unit, `MISS — ${ev.why}`, '#cfe6ff', 25); sfx.miss(); log(`${ev.from.name} missed ${ev.unit.name} (${ev.why})`); }
    else if (ev.type === 'hit' || ev.type === 'crit' || ev.type === 'counter') {
      ev.unit.flash = 1;
      float(ev.unit, ev.type === 'crit' ? `CRIT -${ev.amount}!` : `-${ev.amount}`,
        ev.type === 'crit' ? '#ffd84a' : ev.unit.side === 'hero' ? '#ff9a7a' : '#ffe9b0', ev.type === 'crit' ? 36 : 31);
      burst(ev.unit, ev.type === 'crit' ? '#ffd84a' : '#e86a4a', ev.type === 'crit' ? 18 : 11);
      if (ev.from.side === 'hero') state.stats.damage += ev.amount;
      log(ev.type === 'counter' ? `${ev.from.name} counters for ${ev.amount}!`
        : `${ev.from.name} hits ${ev.unit.name} for ${ev.amount}${ev.flank ? ' (flanking!)' : ''}${ev.type === 'crit' ? ' — CRITICAL!' : ''}`);
      if (ev.type === 'crit') { sfx.crit(); state.shake = 6; } else sfx.hurt();
    } else if (ev.type === 'death') killUnit(ev.unit);
  }
}

// Attack with lunge/projectile flavour, then finish the activation.
function performAttack(attacker, defender, opts = {}, after) {
  state.phase = 'anim';
  state.preview = null;
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const ranged = dist > 1;
  if (attacker.cls === 'archer' || attacker.cls === 'skirmisher') sfx.bow();
  else if (attacker.cls === 'mage' || attacker.cls === 'hexer') sfx.ember();
  else sfx.sword();
  if (ranged) {
    state.projectiles.push({
      x0: attacker.px, y0: attacker.py - 34, x1: defender.px, y1: defender.py - 30,
      t0: performance.now(), dur: 300 + dist * 70,
      color: attacker.cls === 'mage' ? '#ff8c3a' : attacker.cls === 'hexer' ? '#c89af0' : '#ffe9b0',
      r: attacker.cls === 'mage' || attacker.cls === 'hexer' ? 7 : 3.5,
    });
  } else {
    attacker.lunge = 1;
    attacker.px += (defender.px - attacker.px) * 0.32;
    attacker.py += (defender.py - attacker.py) * 0.32;
    schedule(190, () => { const c = tileCenter(attacker.x, attacker.y); attacker.px = c.px; attacker.py = c.py; });
  }
  schedule(ranged ? 330 + dist * 70 : 210, () => {
    const events = resolveStrike(state, attacker, defender, rng, opts);
    showEvents(attacker, events);
    if (opts.onHit && events.some(e => e.type === 'hit' || e.type === 'crit')) opts.onHit(defender);
    schedule(620, () => (after ? after() : endActivation(attacker)));
  });
}

function performAbility(unit, targetTile) {
  const ability = CLASSES[unit.cls].ability;
  unit.cooldown = ability.cooldown;
  state.phase = 'anim';
  state.preview = null;
  log(`${unit.name} uses ★ ${ability.name}!`);
  if (unit.cls === 'knight') {
    unit.shieldWall = true;
    float(unit, '🛡 SHIELD WALL', '#ffe9b0', 27); burst(unit, '#7ab5e8', 12); sfx.select();
    return schedule(600, () => endActivation(unit));
  }
  if (unit.cls === 'warlord') {
    for (const u of state.units) if (u.side === 'enemy' && u.hp > 0) u.warCry = true;
    float(unit, '📯 WAR CRY! +3 ATK', '#ff9a4a', 28); sfx.crit(); state.shake = 5;
    return schedule(650, () => endActivation(unit));
  }
  if (unit.cls === 'brute') {
    const foes = state.units.filter(u => u.side !== unit.side && u.hp > 0 && manhattan(u.x, u.y, unit.x, unit.y) === 1);
    sfx.sword(); state.shake = 6;
    for (const foe of foes) showEvents(unit, resolveStrike(state, unit, foe, rng, { noCounter: true, scale: 0.8 }));
    return schedule(700, () => endActivation(unit));
  }
  if (ability.kind === 'area') {
    const center = tileCenter(targetTile.x, targetTile.y);
    sfx.ember(); state.shake = 7;
    state.projectiles.push({ x0: unit.px, y0: unit.py - 40, x1: center.px, y1: center.py - 10,
      t0: performance.now(), dur: 380, color: unit.cls === 'mage' ? '#ff8c3a' : '#ffe9b0', r: 8 });
    return schedule(420, () => {
      const tiles = [targetTile, ...[[1,0],[-1,0],[0,1],[0,-1]].map(([dx, dy]) => ({ x: targetTile.x + dx, y: targetTile.y + dy }))];
      for (const t of tiles) {
        const c = tileCenter(t.x, t.y);
        state.particles.push(...Array.from({ length: 9 }, () => ({
          x: c.px, y: c.py - 14, vx: (rng() - 0.5) * 8, vy: -rng() * 6 - 1, r: 3 + rng() * 4,
          color: unit.cls === 'mage' ? '#ff8c3a' : '#d8c8a8', t0: performance.now(), dur: 600 })));
        const victim = unitAt(state, t.x, t.y);
        if (victim && victim.side !== unit.side) {
          showEvents(unit, resolveStrike(state, unit, victim, rng,
            { noCounter: true, ignoreDef: unit.cls === 'mage', scale: unit.cls === 'archer' ? 0.6 : 0.85 }));
        }
      }
      schedule(700, () => endActivation(unit));
    });
  }
  if (ability.kind === 'heal') {
    const ally = unitAt(state, targetTile.x, targetTile.y);
    if (ally) {
      const healed = Math.min(12, ally.maxHp - ally.hp);
      ally.hp += healed; ally.poison = 0;
      float(ally, `✚ +${healed} HP`, '#7ae89a', 30); burst(ally, '#7ae89a', 16);
      log(`${unit.name} mends ${ally.name} for ${healed} HP.`);
    }
    sfx.heal();
    return schedule(650, () => endActivation(unit));
  }
  if (ability.kind === 'teleport') {
    burst(unit, '#9a8ac8', 16); sfx.ember();
    unit.x = targetTile.x; unit.y = targetTile.y;
    const c = tileCenter(unit.x, unit.y); unit.px = c.px; unit.py = c.py;
    burst(unit, '#c8b8f0', 16);
    float(unit, '🌑 SHADOWSTEP', '#c8b8f0', 25);
    state.phase = 'action';            // teleport, then still strike
    state.movedFrom = state.movedFrom || { x: unit.x, y: unit.y };
    setPrompt();
    return;
  }
  if (ability.kind === 'attack') {
    const target = unitAt(state, targetTile.x, targetTile.y);
    if (!target) return endActivation(unit);
    return performAttack(unit, target, {
      onHit: (defender) => {
        if (unit.cls === 'skirmisher') { defender.poison = 2; float(defender, '☠ POISONED', '#9fe870', 24); log(`${defender.name} is poisoned!`); }
        if (unit.cls === 'hexer') {
          const drained = Math.min(6, unit.maxHp - unit.hp);
          unit.hp += drained; float(unit, `✚ +${drained} drained`, '#c89af0', 24);
        }
      },
    });
  }
  endActivation(unit);
}

function runEnemy(unit) {
  if (unit.hp <= 0 || checkEnd()) return;
  const plan = planEnemyTurn(state, unit);
  const act = () => {
    if (unit.hp <= 0) return endActivation(unit);
    if (plan.type === 'attack' && plan.target.hp > 0) performAttack(unit, plan.target);
    else if (plan.type === 'ability-attack' && plan.target.hp > 0) performAbility(unit, { x: plan.target.x, y: plan.target.y });
    else if (plan.type === 'ability-self') performAbility(unit);
    else { log(`${unit.name} waits, watching.`); endActivation(unit); }
  };
  if (plan.moveTo && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y)) animateMove(unit, plan.moveTo.path, () => schedule(180, act));
  else act();
}

// ---------- player input ----------
function refreshPreview() {
  state.preview = null;
  const cur = state.current;
  if (!cur || cur.side !== 'hero' || !state.hover) return;
  if (state.phase !== 'move' && state.phase !== 'action') return;
  const target = unitAt(state, state.hover.x, state.hover.y);
  if (target && target.side === 'enemy' && canHitFrom(state, cur, target))
    state.preview = { target, forecast: forecast(state, cur, target) };
}

function clickTile(x, y) {
  if (state.screen !== 'battle' || state.showHelp) return;
  const cur = state.current;
  if (!cur || cur.side !== 'hero' || state.phase === 'anim') return;
  const clicked = unitAt(state, x, y);
  if (clicked && clicked !== cur && state.phase !== 'target-ability') state.inspect = clicked;

  if (state.phase === 'target-ability') {
    const ability = CLASSES[cur.cls].ability;
    const d = manhattan(cur.x, cur.y, x, y);
    const ok = ability.kind === 'heal' ? clicked?.side === 'hero' && d <= ability.range
      : ability.kind === 'teleport' ? d <= ability.range && d > 0 && !clicked && !terrainAt(state, x, y).impassable
      : d <= ability.range && d >= 1;
    if (ok) { sfx.select(); performAbility(cur, { x, y }); }
    else {
      state.promptLines = [`★ ${ability.name} — out of range!`,
        `Range is ${ability.range} tiles from ${cur.name}.`,
        'Pick a closer tile, or Esc to cancel.'];
      sfx.miss();
    }
    return;
  }
  // attack a targetable enemy (from move or action phase)
  if (clicked && clicked.side === 'enemy' && canHitFrom(state, cur, clicked))
    return performAttack(cur, clicked);
  if (state.phase === 'move') {
    const node = state.reachable?.get(key(x, y));
    if (node) {
      state.movedFrom = { x: cur.x, y: cur.y };
      state.phase = 'anim';
      animateMove(cur, node.path, () => { state.phase = 'action'; setPrompt(); refreshPreview(); });
      sfx.select();
    }
  }
}

function clickButton(id) {
  const cur = state.current;
  if (id === 'help') { state.showHelp = !state.showHelp; return; }
  if (id === 'mute') { state.muted = !state.muted; setMuted(state.muted); return; }
  if (id === 'danger') {
    state.showDanger = !state.showDanger;
    state.threat = state.showDanger ? threatTiles(state, 'enemy') : null;
    log(state.showDanger ? '⚠ Danger zones shown: tiles ash-kin can strike.' : 'Danger zones hidden.');
    return;
  }
  if (id === 'next-map') { sfx.select(); return startMap(state.mapIndex + 1); }
  if (id === 'restart') {
    sfx.select();
    if (state.screen === 'defeat') return startMap(state.mapIndex);
    state.heroCarry = null; state.stats = { kills: 0, damage: 0 };
    return startMap(0);
  }
  if (!cur || cur.side !== 'hero' || state.phase === 'anim') return;
  if (id === 'wait') { log(`${cur.name} waits.`); sfx.select(); endActivation(cur); }
  else if (id === 'undo' && state.movedFrom && state.phase === 'action') {
    cur.x = state.movedFrom.x; cur.y = state.movedFrom.y;
    const c = tileCenter(cur.x, cur.y); cur.px = c.px; cur.py = c.py;
    state.movedFrom = null; state.phase = 'move';
    state.reachable = reachableTiles(state, cur); setPrompt(); sfx.select();
  } else if (id === 'ability' && cur.cooldown <= 0) {
    const ability = CLASSES[cur.cls].ability;
    if (ability.kind === 'self') performAbility(cur);
    else { state.phase = 'target-ability'; setPrompt(); sfx.select(); }
  } else if (id === 'attack') {
    const target = state.preview?.target ||
      state.units.find(u => u.side === 'enemy' && u.hp > 0 && canHitFrom(state, cur, u));
    if (target) { state.hover = { x: target.x, y: target.y }; refreshPreview(); performAttack(cur, target); }
  }
}

function toStage(ev) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / 1280, rect.height / 800);
  const ox = (rect.width - 1280 * scale) / 2, oy = (rect.height - 800 * scale) / 2;
  return { x: (ev.clientX - rect.left - ox) / scale, y: (ev.clientY - rect.top - oy) / scale };
}
function tileAtPoint(p) {
  const x = Math.floor((p.x - BOARD_X) / TILE), y = Math.floor((p.y - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

canvas.addEventListener('pointermove', (ev) => {
  state.mouse = toStage(ev);
  const t = tileAtPoint(state.mouse);
  if (t && (!state.hover || t.x !== state.hover.x || t.y !== state.hover.y)) {
    state.hover = t;
    const occ = unitAt(state, t.x, t.y);
    if (occ && occ !== state.current) state.inspect = occ;
    refreshPreview();
  }
});
canvas.addEventListener('pointerdown', (ev) => {
  const p = toStage(ev);
  state.mouse = p;
  if (state.screen === 'title') { state.heroCarry = null; state.stats = { kills: 0, damage: 0 }; startMap(0); return; }
  const btn = state.buttons.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn) return clickButton(btn.id);
  const t = tileAtPoint(p);
  if (t) { state.hover = t; refreshPreview(); clickTile(t.x, t.y); }
});

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (state.screen === 'title' && (k === 'enter' || k === ' ')) { state.heroCarry = null; startMap(0); return; }
  if (k === 'h') return clickButton('help');
  if (k === 'm') return clickButton('mute');
  if (k === 'd') return clickButton('danger');
  if (state.screen !== 'battle') {
    if (k === 'enter') clickButton(state.screen === 'victory' ? 'next-map' : 'restart');
    return;
  }
  const cur = state.current;
  const hover = state.hover || (cur ? { x: cur.x, y: cur.y } : { x: 0, y: 0 });
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: null, arrowright: [1, 0] };
  if (k === 'a' && !ev.shiftKey && state.phase !== 'move') return clickButton('attack');
  if (moves[k]) {
    ev.preventDefault();
    state.hover = { x: Math.max(0, Math.min(COLS - 1, hover.x + moves[k][0])), y: Math.max(0, Math.min(ROWS - 1, hover.y + moves[k][1])) };
    const occ = unitAt(state, state.hover.x, state.hover.y);
    if (occ && occ !== cur) state.inspect = occ;
    refreshPreview();
  } else if (k === 'enter') { if (state.hover) clickTile(state.hover.x, state.hover.y); }
  else if (k === ' ') { ev.preventDefault(); clickButton('wait'); }
  else if (k === 'escape') {
    if (state.phase === 'target-ability') { state.phase = state.movedFrom ? 'action' : 'move'; setPrompt(); }
    else if (state.showHelp) state.showHelp = false;
  } else if (k === 'tab') {
    ev.preventDefault();
    if (!cur) return;
    const targets = state.units.filter(u => u.side === 'enemy' && u.hp > 0 && canHitFrom(state, cur, u));
    if (!targets.length) return;
    const idx = targets.findIndex(u => state.hover && u.x === state.hover.x && u.y === state.hover.y);
    const next = targets[(idx + 1) % targets.length];
    state.hover = { x: next.x, y: next.y };
    refreshPreview();
  } else if (k === '1') clickButton('attack');
  else if (k === '2') clickButton('ability');
  else if (k === '3') clickButton('wait');
  else if (k === '4') clickButton('undo');
});

// ---------- frame loop ----------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function frame(now) {
  // letterbox the 1280x800 stage into the window
  const scale = Math.min(canvas.width / 1280, canvas.height / 800);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - 1280 * scale) / 2, (canvas.height - 800 * scale) / 2);
  if (!state.frozen) {
    for (let i = jobs.length - 1; i >= 0; i--)
      if (now >= jobs[i].at) { const job = jobs.splice(i, 1)[0]; job.fn(); }
    for (const u of state.units) {
      if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.06);
      if (u.moving) {
        const m = u.moving, t = Math.max(0, Math.min(1, (now - m.t0) / m.dur));
        const seg = t * (m.path.length - 1), i = Math.max(0, Math.min(m.path.length - 2, Math.floor(seg))), f = seg - i;
        u.px = m.path[i].px + (m.path[i + 1].px - m.path[i].px) * f;
        u.py = m.path[i].py + (m.path[i + 1].py - m.path[i].py) * f - Math.sin(f * Math.PI) * 7;
        if (t >= 1) { const done = m.done; u.moving = null; const c = tileCenter(u.x, u.y); u.px = c.px; u.py = c.py; done(); }
      }
    }
    state.floats = state.floats.filter(f => now - f.t0 < 1350);
    state.particles = state.particles.filter(p => now - p.t0 < p.dur);
    state.projectiles = state.projectiles.filter(p => now - p.t0 < p.dur);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 0.35);
  }
  draw(ctx, state, now);
  requestAnimationFrame(frame);
}

// Boot: title screen, or a staged screenshot scene.
const shot = params.get('shot');
if (shot) {
  const mapForShot = { cover: 0, ability: 1, boss: 2, victory: 0 }[shot] ?? 0;
  startMap(mapForShot);
  jobs.length = 0;                       // staged scenes don't run the AI clock
  applyShot(state, shot);
  state.frozen = true;
  if (shot === 'boss') { state.showDanger = true; state.threat = threatTiles(state, 'enemy'); }
}
requestAnimationFrame(frame);

// Handle for headless playtests (not used by the game itself).
window.__game = { state, startMap, clickTile, clickButton, tileCenter };
