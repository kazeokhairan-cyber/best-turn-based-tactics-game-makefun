// config.js — Banner of Ashes data: unit classes, terrain rules, and the 3-map campaign.
// Everything the balance hangs on lives here so combat.js and ai.js read one source of truth.

export const COLS = 12, ROWS = 8, TILE = 66;
export const BOARD_X = 24, BOARD_Y = 118;           // board top-left inside the 1280x800 stage
export const PANEL_X = 840;                          // right-hand command panel

// Terrain: move cost to enter, defence bonus, evade (hit% taken away), range bonus for
// ranged units standing on it, and whether it blocks line of sight / movement outright.
export const TERRAIN = {
  '.': { name: 'Meadow',  cost: 1, def: 0, evade: 0,  rangeBonus: 0, color: '#7fa653', dark: '#6d9245' },
  'F': { name: 'Forest',  cost: 2, def: 2, evade: 20, rangeBonus: 0, color: '#4a7a3d', dark: '#3c6631' },
  'H': { name: 'Hill',    cost: 2, def: 1, evade: 10, rangeBonus: 1, color: '#b09a5e', dark: '#9a8450' },
  'W': { name: 'River',   cost: 99, def: 0, evade: 0, rangeBonus: 0, color: '#3e7ca6', dark: '#336a8f', impassable: true },
  'B': { name: 'Bridge',  cost: 1, def: 0, evade: 0,  rangeBonus: 0, color: '#9a7248', dark: '#85613c' },
  '#': { name: 'Ruined wall', cost: 99, def: 0, evade: 0, rangeBonus: 0, color: '#6e6259', dark: '#5b5149', impassable: true, blocksSight: true },
  'T': { name: 'Watchtower', cost: 1, def: 3, evade: 15, rangeBonus: 1, color: '#a88f66', dark: '#937c55' },
  'A': { name: 'Ash field', cost: 1, def: 0, evade: 0, rangeBonus: 0, color: '#8a7a6a', dark: '#77675a' },
  'E': { name: 'Ember vent', cost: 1, def: 0, evade: 0, rangeBonus: 0, color: '#7a5540', dark: '#684734', hazard: 3 },
};

// Unit classes. minRange/maxRange make archers dead up close and mages safe at distance;
// speed sets the initiative (turn) order; ability is the class's signature move.
export const CLASSES = {
  knight: { label: 'Knight', hp: 30, atk: 9,  def: 5, move: 4, minRange: 1, maxRange: 1, speed: 5,  hit: 92,
            ability: { name: 'Shield Wall', desc: '+4 DEF & guard adjacent allies until next turn', cooldown: 3, kind: 'self' } },
  archer: { label: 'Archer', hp: 20, atk: 8,  def: 2, move: 4, minRange: 2, maxRange: 3, speed: 8,  hit: 90,
            ability: { name: 'Volley', desc: 'Rain arrows on a 3x3 area (60% damage)', cooldown: 3, kind: 'area', range: 3 } },
  mage:   { label: 'Ember Mage', hp: 18, atk: 11, def: 1, move: 3, minRange: 1, maxRange: 2, speed: 6, hit: 88,
            ability: { name: 'Ember Nova', desc: 'Blast a tile + neighbours, ignores DEF', cooldown: 3, kind: 'area', range: 2 } },
  cleric: { label: 'Dawn Cleric', hp: 21, atk: 6, def: 3, move: 4, minRange: 1, maxRange: 2, speed: 7, hit: 90,
            ability: { name: 'Mend', desc: 'Heal an ally for 12 HP (range 2)', cooldown: 2, kind: 'heal', range: 2 } },
  rogue:  { label: 'Rogue', hp: 22, atk: 9,  def: 2, move: 6, minRange: 1, maxRange: 1, speed: 10, hit: 95,
            ability: { name: 'Shadowstep', desc: 'Teleport up to 4 tiles, then strike', cooldown: 3, kind: 'teleport', range: 4 } },
  brute:  { label: 'Ash Brute', hp: 28, atk: 9, def: 3, move: 3, minRange: 1, maxRange: 1, speed: 4, hit: 85,
            ability: { name: 'Cleave', desc: 'Hit all adjacent foes', cooldown: 3, kind: 'self' } },
  skirmisher: { label: 'Skirmisher', hp: 19, atk: 8, def: 2, move: 5, minRange: 1, maxRange: 2, speed: 9, hit: 90,
            ability: { name: 'Poison Dart', desc: 'Damage + poison 3/turn', cooldown: 3, kind: 'attack', range: 2 } },
  hexer:  { label: 'Hexer', hp: 17, atk: 9, def: 1, move: 3, minRange: 1, maxRange: 2, speed: 6, hit: 88,
            ability: { name: 'Soul Drain', desc: 'Damage that heals the hexer', cooldown: 3, kind: 'attack', range: 2 } },
  warlord:{ label: 'Ash Warlord', hp: 46, atk: 13, def: 5, move: 4, minRange: 1, maxRange: 1, speed: 7, hit: 92,
            ability: { name: 'War Cry', desc: '+3 ATK to all ash-kin for a round', cooldown: 4, kind: 'self' } },
};

// The five heroes who carry through the campaign (healed 60% between maps).
export const HEROES = [
  { name: 'Bram', cls: 'knight' }, { name: 'Wren', cls: 'archer' }, { name: 'Sola', cls: 'mage' },
  { name: 'Mira', cls: 'cleric' }, { name: 'Nix',  cls: 'rogue' },
];

// Three maps that end: rout the enemy force. Terrain strings are 12 wide, 8 tall.
export const MAPS = [
  {
    name: 'Map 1 · Verdant Crossing', goal: 'Rout the ash-kin raiders holding the bridge.',
    rows: [
      '..F....W..F.',
      '.F..H..W....',
      '....F..B..H.',
      '.H.....B.F..',
      '..F....B....',
      '....##.W..F.',
      '.F..##.W.H..',
      '..H....W..F.',
    ],
    heroes: [[1, 3], [0, 2], [0, 5], [1, 5], [2, 4]],
    enemies: [ ['brute', 8, 3], ['skirmisher', 9, 2], ['skirmisher', 9, 5], ['hexer', 10, 4], ['brute', 10, 3] ],
  },
  {
    name: 'Map 2 · Ember Ruins', goal: 'Clear the ruins. Ember vents burn anyone who ends a turn on them.',
    rows: [
      '.F..#...E.F.',
      '...#..H...#.',
      '.H...EE..F..',
      '..#..T...#..',
      '.F...EE...H.',
      '...#....#...',
      '.H..#..F..E.',
      '..F....#..F.',
    ],
    heroes: [[1, 3], [0, 1], [0, 6], [1, 5], [2, 4]],
    enemies: [ ['brute', 8, 3], ['skirmisher', 9, 1], ['hexer', 10, 2], ['skirmisher', 9, 6], ['hexer', 10, 5], ['brute', 9, 4] ],
  },
  {
    name: 'Map 3 · The Ashen Throne', goal: 'Defeat Varg, the Ash Warlord, and his guard.',
    rows: [
      'A..F..##..FA',
      '.A...#TT#..A',
      '..H..#..#H..',
      '.F....EE..F.',
      '...##....##.',
      '.H..F..F..H.',
      '..A...EE..A.',
      '.F..A....F..',
    ],
    heroes: [[1, 3], [0, 2], [0, 5], [1, 5], [2, 4]],
    enemies: [ ['warlord', 9, 3], ['brute', 8, 2], ['brute', 8, 5], ['hexer', 10, 1], ['skirmisher', 9, 6], ['skirmisher', 7, 3], ['hexer', 10, 6] ],
  },
];

export const ENEMY_NAMES = { brute: 'Brute', skirmisher: 'Skirmisher', hexer: 'Hexer', warlord: 'Varg' };
