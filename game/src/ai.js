// ai.js — enemy brain. For each activation it scores every reachable tile against
// every hero it could strike from there (expected damage, kill bonus, counter risk,
// terrain defence, focus on wounded heroes), then picks the best move + action.
// Hexers drain when hurt, skirmishers poison, the warlord rallies with War Cry.
import { reachableTiles, canHitFrom, terrainAt, manhattan } from './board.js';
import { forecast } from './combat.js';

export function planEnemyTurn(state, unit) {
  const heroes = state.units.filter(u => u.hp > 0 && u.side === 'hero');
  if (!heroes.length) return { type: 'wait' };

  // Warlord rallies once his guard is engaged.
  if (unit.cls === 'warlord' && unit.cooldown <= 0 &&
      heroes.some(h => manhattan(h.x, h.y, unit.x, unit.y) <= 5)) {
    return { type: 'ability-self' };
  }
  if (unit.cls === 'brute' && unit.cooldown <= 0 &&
      heroes.filter(h => manhattan(h.x, h.y, unit.x, unit.y) === 1).length >= 2) {
    return { type: 'ability-self' };
  }

  let best = null;
  for (const node of reachableTiles(state, unit).values()) {
    const terrainScore = terrainAt(state, node.x, node.y).def * 2 + terrainAt(state, node.x, node.y).evade / 10;
    for (const hero of heroes) {
      if (!canHitFrom(state, unit, hero, node.x, node.y)) continue;
      // Score from the destination tile: temporarily stand there for the forecast.
      const ox = unit.x, oy = unit.y; unit.x = node.x; unit.y = node.y;
      const f = forecast(state, unit, hero);
      unit.x = ox; unit.y = oy;
      let score = f.damage * (f.hitChance / 100) * 10 + terrainScore;
      if (f.kills) score += 120;                                   // finish them
      if (hero.hp <= hero.maxHp * 0.4) score += 25;                // focus the wounded
      if (hero.cls === 'cleric' || hero.cls === 'mage') score += 12; // hunt the fragile
      score -= f.counterDamage * (f.counterHit / 100) * 6;         // respect counters
      if (unit.hp <= unit.maxHp * 0.35) score -= f.counterDamage * 4; // stay alive
      if (!best || score > best.score) best = { score, node, target: hero };
    }
  }
  if (best) {
    const useAbility = unit.cooldown <= 0 &&
      ((unit.cls === 'hexer' && unit.hp < unit.maxHp) ||
       (unit.cls === 'skirmisher' && best.target.poison === 0));
    return { type: useAbility ? 'ability-attack' : 'attack', moveTo: best.node, target: best.target };
  }

  // Nobody in reach: advance toward the nearest hero, preferring safe terrain,
  // and don't end the turn standing in an ember vent.
  let bestMove = null;
  for (const node of reachableTiles(state, unit).values()) {
    const nearest = Math.min(...heroes.map(h => manhattan(node.x, node.y, h.x, h.y)));
    const t = terrainAt(state, node.x, node.y);
    const score = -nearest * 10 + t.def * 2 + t.evade / 10 - (t.hazard ? 40 : 0);
    if (!bestMove || score > bestMove.score) bestMove = { score, node };
  }
  if (bestMove && (bestMove.node.x !== unit.x || bestMove.node.y !== unit.y))
    return { type: 'move-wait', moveTo: bestMove.node };
  return { type: 'wait' };
}
