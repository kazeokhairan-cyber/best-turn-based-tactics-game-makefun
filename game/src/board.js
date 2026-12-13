// board.js — grid maths: terrain lookup, Dijkstra movement ranges with paths,
// attack-range rings, and line-of-sight. Pure functions over the game state.
import { COLS, ROWS, TERRAIN } from './config.js';

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const key = (x, y) => x + ',' + y;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const terrainAt = (state, x, y) => TERRAIN[state.map.rows[y][x]] || TERRAIN['.'];
export const unitAt = (state, x, y) => state.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;

// Dijkstra from a unit's tile: every tile it can reach this turn, with the cheapest
// path (for the slide animation) and remaining movement. Enemies block passage,
// allies can be passed through but not stopped on; forest/hill cost 2 to enter.
export function reachableTiles(state, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > (best.get(key(cur.x, cur.y))?.cost ?? 99)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(state, nx, ny);
      if (t.impassable) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;      // enemies block
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      if (cost < (best.get(key(nx, ny))?.cost ?? 99)) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(key(nx, ny), node);
        queue.push(node);
      }
    }
  }
  // Cannot end on another unit's tile.
  for (const [k, node] of best) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from a given tile: the min..max Manhattan ring,
// widened by +1 max range on a hill/watchtower for ranged classes.
export function attackRing(state, unit, fromX = unit.x, fromY = unit.y) {
  const bonus = unit.maxRange > 1 ? terrainAt(state, fromX, fromY).rangeBonus : 0;
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = manhattan(fromX, fromY, x, y);
    if (d >= unit.minRange && d <= unit.maxRange + bonus) tiles.push({ x, y });
  }
  return tiles;
}

export function canHitFrom(state, attacker, target, fromX = attacker.x, fromY = attacker.y) {
  const bonus = attacker.maxRange > 1 ? terrainAt(state, fromX, fromY).rangeBonus : 0;
  const d = manhattan(fromX, fromY, target.x, target.y);
  return d >= attacker.minRange && d <= attacker.maxRange + bonus && hasLineOfSight(state, fromX, fromY, target.x, target.y);
}

// Bresenham line; ruined walls block shots (melee adjacency always sees).
export function hasLineOfSight(state, ax, ay, bx, by) {
  if (manhattan(ax, ay, bx, by) <= 1) return true;
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx + dy, guard = 0;
  while ((x !== bx || y !== by) && guard++ < 40) {
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    if ((x !== bx || y !== by) && terrainAt(state, x, y).blocksSight) return false;
  }
  return true;
}

// Every tile threatened by a side next turn (move + range) — the danger overlay (key D).
export function threatTiles(state, side) {
  const set = new Set();
  for (const u of state.units) {
    if (u.hp <= 0 || u.side !== side) continue;
    for (const node of reachableTiles(state, u).values())
      for (const t of attackRing(state, u, node.x, node.y)) set.add(key(t.x, t.y));
  }
  return set;
}
