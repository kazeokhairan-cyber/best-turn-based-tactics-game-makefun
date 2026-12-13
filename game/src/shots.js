// shots.js — staged screenshot scenes (?shot=cover|ability|boss|victory). Each one
// arranges a real mid-battle state through the same state the game plays with, so
// the screenshots are honest renders: cover shows move + attack ranges, the damage
// preview and the turn-order strip; ability shows an Ember Nova blast area; boss
// shows map 3 against the Warlord; victory shows a map that ends.
import { reachableTiles, key } from './board.js';
import { forecast } from './combat.js';
import { tileCenter } from './render.js';

function place(state, name, x, y, hp) {
  const u = typeof name === 'object' ? name : state.units.find(v => v.name === name);
  if (!u) return null;
  u.x = x; u.y = y;
  const c = tileCenter(x, y); u.px = c.px; u.py = c.py;
  if (hp != null) u.hp = hp;
  return u;
}
function setOrder(state, currentName) {
  state.order = state.units.filter(u => u.hp > 0)
    .sort((a, b) => b.speed - a.speed || (a.side === 'hero' ? -1 : 1));
  state.turnIdx = state.order.findIndex(u => u.name === currentName);
  state.current = state.order[state.turnIdx];
  state.inspect = null;
}
function float(state, x, y, str, color, size = 30) {
  const c = tileCenter(x, y);
  state.floats.push({ x: c.px, y: c.py - 58, text: str, color, size, t0: performance.now() - 260 });
}

export function applyShot(state, name) {
  state.screen = 'battle';
  if (name === 'cover') {
    // Map 1 mid-battle: Wren the archer on a hill, move tiles + attack ring shown,
    // damage preview against a skirmisher across the bridge.
    state.round = 3;
    place(state, 'Bram', 5, 3, 24); place(state, 'Wren', 3, 3, 20); place(state, 'Sola', 2, 5, 15);
    place(state, 'Mira', 4, 4, 21); place(state, 'Nix', 6, 4, 18);
    place(state, 'Brute', 8, 3, 19); place(state, 'Skirmisher', 6, 3, 14);
    const foes = state.units.filter(u => u.side === 'enemy');
    place(state, foes[2], 8, 5, 19); place(state, 'Hexer', 9, 4, 17);
    if (foes[4]) { foes[4].hp = 0; foes[4].deadAt = 0; }
    state.stats.kills = 1; state.stats.damage = 47;
    setOrder(state, 'Wren');
    state.phase = 'move';
    state.reachable = reachableTiles(state, state.current);
    const target = state.units.find(u => u.name === 'Skirmisher');
    state.hover = { x: target.x, y: target.y };
    state.preview = { target, forecast: forecast(state, state.current, target) };
    state.promptLines = [];
    state.log = ['Round 3 — the bridge is contested!', 'Nix flanked the Brute for 9!', 'Hexer drained Mira for 6.', 'Wren draws her bow. Your move!'];
    float(state, 6, 4, '-4', '#ffd84a', 28);
    state.banner = null;
  } else if (name === 'ability') {
    // Map 2: Sola targets an Ember Nova into a cluster among the ruins.
    state.round = 4;
    place(state, 'Bram', 5, 3, 21); place(state, 'Wren', 3, 1, 16); place(state, 'Sola', 6, 4, 18);
    place(state, 'Mira', 4, 5, 19); place(state, 'Nix', 6, 5, 13);
    const foes = state.units.filter(u => u.side === 'enemy');
    place(state, foes[0], 8, 3, 22); place(state, foes[1], 7, 4, 12);
    place(state, 'Hexer', 8, 4, 17); place(state, foes[3], 9, 6, 19);
    if (foes[4]) place(state, foes[4], 10, 5, 11);
    if (foes[5]) { foes[5].hp = 0; foes[5].deadAt = 0; }
    state.stats.kills = 1; state.stats.damage = 63;
    setOrder(state, 'Sola');
    state.phase = 'target-ability';
    state.hover = { x: 8, y: 4 };
    state.preview = null;
    state.promptLines = ['★ Ember Nova — click a tile to blast', 'Hits the tile + neighbours, ignores DEF.', 'Three ash-kin are caught in the blast!'];
    state.log = ['Round 4 — embers stir under the ruins.', 'Bram holds the watchtower road.', 'Skirmisher poisoned Nix ☠', 'Sola raises her staff…'];
    float(state, 6, 5, '☠ poison', '#9fe870', 24);
    const nix = state.units.find(u => u.name === 'Nix'); if (nix) nix.poison = 2;
    state.banner = null;
  } else if (name === 'boss') {
    // Map 3: the party faces Varg the Ash Warlord; Bram's Shield Wall guards Mira,
    // danger zones on, preview shows the counterattack risk.
    state.round = 5;
    place(state, 'Bram', 7, 3, 26); place(state, 'Wren', 4, 2, 14); place(state, 'Sola', 4, 5, 12);
    place(state, 'Mira', 6, 3, 17); place(state, 'Nix', 7, 5, 16);
    const bram = state.units.find(u => u.name === 'Bram'); if (bram) { bram.shieldWall = true; bram.cooldown = 2; }
    const foes = state.units.filter(u => u.side === 'enemy');
    place(state, 'Varg', 8, 3, 38);
    if (foes[1]) place(state, foes[1], 9, 2, 20);
    if (foes[2]) { foes[2].hp = 0; foes[2].deadAt = 0; }
    place(state, 'Hexer', 10, 1, 13);
    if (foes[4]) place(state, foes[4], 9, 6, 15);
    if (foes[5]) place(state, foes[5], 6, 2, 9);
    if (foes[6]) { foes[6].hp = 0; foes[6].deadAt = 0; }
    const varg = state.units.find(u => u.name === 'Varg'); if (varg) varg.warCry = true;
    state.stats.kills = 2; state.stats.damage = 88;
    setOrder(state, 'Bram');
    state.phase = 'action';
    state.movedFrom = { x: 5, y: 4 };
    state.hover = { x: 8, y: 3 };
    state.preview = { target: varg, forecast: forecast(state, state.current, varg) };
    state.promptLines = [];
    state.log = ['📯 Varg\'s War Cry: ash-kin +3 ATK!', 'Wren shot the Skirmisher for 8!', 'Bram raises his Shield Wall 🛡', 'The Warlord is in reach…'];
    float(state, 7, 2, '-8', '#ffd84a', 28);
    state.banner = null;
  } else if (name === 'victory') {
    state.round = 6;
    place(state, 'Bram', 7, 3, 19); place(state, 'Wren', 5, 2, 20); place(state, 'Sola', 5, 5, 11);
    place(state, 'Mira', 6, 4, 21); place(state, 'Nix', 8, 4, 16);
    for (const u of state.units) if (u.side === 'enemy') { u.hp = 0; u.deadAt = 0; }
    state.stats.kills = 5; state.stats.damage = 96;
    setOrder(state, 'Bram');
    state.phase = 'anim';
    state.hover = null; state.preview = null;
    state.log = ['The last raider falls!', 'Verdant Crossing is free.'];
    state.screen = 'victory';
    state.banner = null;
  }
  // keep every unit's pixel position in sync after staging
  for (const u of state.units) { const c = tileCenter(u.x, u.y); u.px = c.px; u.py = c.py; }
  void key;
}
