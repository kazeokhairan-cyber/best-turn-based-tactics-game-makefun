// combat.js — damage maths and resolution: hit chance with terrain evade, crits,
// flanking, guarding knights, counterattacks, poison, and the forecast the UI shows
// before you commit (so a miss always explains itself: "MISS — forest cover!").
import { terrainAt, manhattan } from './board.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Effective defence: class DEF + terrain + Shield Wall + a guarding adjacent knight.
export function defenceOf(state, unit) {
  let def = unit.def + terrainAt(state, unit.x, unit.y).def + (unit.shieldWall ? 4 : 0);
  const guarded = state.units.some(u => u.hp > 0 && u !== unit && u.side === unit.side &&
    u.cls === 'knight' && u.shieldWall && manhattan(u.x, u.y, unit.x, unit.y) === 1);
  return def + (guarded ? 2 : 0);
}

// Flanking: an ally of the attacker standing on the far side of the defender.
export function isFlanking(state, attacker, defender) {
  return state.units.some(u => u.hp > 0 && u !== attacker && u.side === attacker.side &&
    Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) === 1 &&
    (u.x - defender.x) === -(attacker.x - defender.x) && (u.y - defender.y) === -(attacker.y - defender.y) &&
    manhattan(attacker.x, attacker.y, defender.x, defender.y) === 1);
}

// The forecast shown in the damage-preview panel before any attack is confirmed.
export function forecast(state, attacker, defender, opts = {}) {
  const t = terrainAt(state, defender.x, defender.y);
  const flank = isFlanking(state, attacker, defender);
  const atk = attacker.atk + (attacker.warCry ? 3 : 0) + (flank ? 2 : 0);
  const raw = opts.ignoreDef ? atk : atk - defenceOf(state, defender);
  const damage = Math.max(1, Math.round(raw * (opts.scale || 1)));
  const hitChance = Math.max(35, Math.min(100, attacker.hit - t.evade + (flank ? 10 : 0)));
  const critChance = attacker.cls === 'rogue' ? 25 : 10;
  const counter = !opts.noCounter && defender.hp > 0 &&
    manhattan(attacker.x, attacker.y, defender.x, defender.y) >= defender.minRange &&
    manhattan(attacker.x, attacker.y, defender.x, defender.y) <= defender.maxRange;
  return {
    damage, hitChance, critChance, flank,
    terrainName: t.name, evade: t.evade,
    kills: damage >= defender.hp,
    counterDamage: counter ? Math.max(1, defender.atk + (defender.warCry ? 3 : 0) - defenceOf(state, attacker)) : 0,
    counterHit: counter ? Math.max(35, Math.min(100, defender.hit - terrainAt(state, attacker.x, attacker.y).evade)) : 0,
  };
}

// Resolve one strike. Returns an event list the renderer turns into lunges,
// projectiles, floating numbers and log lines. rng is injected for determinism.
export function resolveStrike(state, attacker, defender, rng, opts = {}) {
  const f = forecast(state, attacker, defender, opts);
  const events = [];
  if (rng() * 100 >= f.hitChance) {
    events.push({ type: 'miss', unit: defender, from: attacker,
      why: f.evade > 0 ? `${f.terrainName} cover!` : 'dodged!' });
  } else {
    const crit = rng() * 100 < f.critChance;
    const dmg = crit ? Math.round(f.damage * 1.6) : f.damage;
    defender.hp = Math.max(0, defender.hp - dmg);
    events.push({ type: crit ? 'crit' : 'hit', unit: defender, from: attacker, amount: dmg, flank: f.flank });
    if (defender.hp <= 0) events.push({ type: 'death', unit: defender });
  }
  // Counterattack if the defender survived, is in range, and this wasn't an area blast.
  if (defender.hp > 0 && f.counterDamage > 0 && !opts.noCounter) {
    if (rng() * 100 < f.counterHit) {
      attacker.hp = Math.max(0, attacker.hp - f.counterDamage);
      events.push({ type: 'counter', unit: attacker, from: defender, amount: f.counterDamage });
      if (attacker.hp <= 0) events.push({ type: 'death', unit: attacker });
    } else {
      events.push({ type: 'miss', unit: attacker, from: defender, why: 'counter dodged!' });
    }
  }
  return events;
}

export function applyPoisonTick(state, unit) {
  if (unit.poison > 0 && unit.hp > 0) {
    unit.hp = Math.max(0, unit.hp - 3);
    unit.poison--;
    return { type: 'poison', unit, amount: 3 };
  }
  return null;
}
