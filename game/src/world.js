// World generation: a seeded mountain pass of nine connected regions, one quest
// chosen by the seed, a clue that is always true, and gear placed before the
// danger it answers. Regions persist, so backtracking crosses the same ground.

import { Rng, compass } from './rng.js';

export const COLS = 54;
export const ROWS = 30;

export const REGION_NAMES = [
  'Pinefoot Gate', 'Goat Stair', 'Wolf Hollow', 'Mist Shelf', 'Iron Scree',
  "Widow's Cairn", 'Storm Teeth', 'Ember Hollow', 'Summit Shrine',
];

export const REGION_MOOD = [
  'Trailhead pines and the home gate.',
  'Switchbacks cut into loose stone.',
  'Howls bounce off black firs.',
  'Mist swallows the trail whole.',
  'Ice sheets over iron-dark scree.',
  'Cairns for climbers who turned back.',
  'Wind screams through stone teeth.',
  'Warm ash, old fires, watching eyes.',
  'The shrine. The quest ends here.',
];

/** Gear that gates danger: each piece is found before the region that needs it. */
export const GEAR = [
  { id: 'lantern', glyph: '(', name: 'Ember Lantern', region: 2, answers: 'mist-dark (r4+)' },
  { id: 'crampons', glyph: ']', name: 'Iron Crampons', region: 3, answers: 'ice sheets (r5+)' },
  { id: 'cloak', glyph: ')', name: 'Storm Cloak', region: 5, answers: 'storm scree (r6+)' },
  { id: 'blade', glyph: '/', name: 'Silver Blade', region: 6, answers: 'wraiths + beast' },
];

export const QUESTS = {
  relic: {
    title: 'Recover the Sun Relic',
    verb: 'Take the Sun Relic (*) from the Summit Shrine, then carry it home.',
  },
  curse: {
    title: 'Break the Summit Curse',
    verb: 'Shatter the Curse Stone (O) at the Summit Shrine, then get home.',
  },
  beast: {
    title: 'Drive Out the Summit Beast',
    verb: 'Slay the Summit Beast (B) at the shrine, then get home alive.',
  },
};

const ENEMY_TABLE = [
  ['wolf', 'wolf'],
  ['wolf', 'wolf', 'spider'],
  ['wolf', 'wolf', 'spider', 'goat'],
  ['wolf', 'spider', 'cultist', 'wolf'],
  ['goat', 'wolf', 'cultist', 'spider', 'goat'],
  ['cultist', 'wolf', 'wraith', 'goat', 'spider'],
  ['wraith', 'cultist', 'goat', 'wolf', 'wraith'],
  ['wraith', 'cultist', 'spider', 'goat', 'wraith', 'wolf'],
  ['cultist', 'wraith', 'wolf'],
];

export const ENEMY_KINDS = {
  wolf: { glyph: 'w', name: 'ridge wolf', hp: 6, dmg: 3, speed: 1 },
  goat: { glyph: 'g', name: 'ram goat', hp: 10, dmg: 4, speed: 1 },
  spider: { glyph: 's', name: 'scree spider', hp: 5, dmg: 2, speed: 1 },
  cultist: { glyph: 'c', name: 'storm cultist', hp: 7, dmg: 3, speed: 1 },
  wraith: { glyph: 'W', name: 'mist wraith', hp: 9, dmg: 3, speed: 1 },
  beast: { glyph: 'B', name: 'Summit Beast', hp: 28, dmg: 5, speed: 1 },
};

export function makeEnemy(kind, x, y) {
  const base = ENEMY_KINDS[kind];
  return {
    kind, x, y, hp: base.hp, maxHp: base.hp, dmg: base.dmg,
    glyph: base.glyph, name: base.name,
    alert: false, stunned: 0, intent: '', telegraph: null, flash: 0,
  };
}

function blankGrid(fill) {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(fill));
}

/** Carve a wandering two-wide trail from (x0,y0) to (x1,y1); always connected. */
function carveTrail(grid, rng, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  let guard = 0;
  while ((x !== x1 || y !== y1) && guard++ < 4000) {
    for (let dy = 0; dy <= 1; dy++) {
      for (let dx = 0; dx <= 1; dx++) {
        const tx = x + dx;
        const ty = y + dy;
        if (tx > 0 && ty > 0 && tx < COLS - 1 && ty < ROWS - 1) grid[ty][tx] = '.';
      }
    }
    if (x !== x1 && (y === y1 || rng.chance(0.62))) x += Math.sign(x1 - x);
    else if (y !== y1) y += Math.sign(y1 - y);
    else x += Math.sign(x1 - x);
  }
  grid[y1][x1] = '.';
}

function scatter(grid, rng, glyph, count, region) {
  let placed = 0;
  let guard = 0;
  while (placed < count && guard++ < count * 60) {
    const x = rng.int(1, COLS - 2);
    const y = rng.int(1, ROWS - 2);
    if (grid[y][x] === '#') continue;
    // Keep the trail's spine readable: hazards and cover sit off the main path.
    if (grid[y][x] === '.' && rng.chance(0.55)) continue;
    grid[y][x] = glyph;
    placed++;
    void region;
  }
}

function openFloor(grid, rng, minDistFrom, reachable = null, tries = 400) {
  for (let i = 0; i < tries; i++) {
    const x = rng.int(2, COLS - 3);
    const y = rng.int(2, ROWS - 3);
    if (grid[y][x] !== '.' && grid[y][x] !== ',') continue;
    if (reachable && !reachable.has(`${x},${y}`)) continue;
    if (minDistFrom && Math.abs(x - minDistFrom.x) + Math.abs(y - minDistFrom.y) < 9) continue;
    return { x, y };
  }
  return { x: COLS >> 1, y: ROWS >> 1 };
}

/** Every floor tile reachable from the entry gate without crossing rock or pine. */
function reachableFrom(grid, entry) {
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const cur = queue.pop();
    const key = `${cur.x},${cur.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const t = grid[ny][nx];
      if (t === '#' || t === 'T') continue;
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/** Build one region (1..9). The same seed and region always build the same map. */
export function buildRegion(seed, region, questKind) {
  const rng = new Rng(seed, region * 131);
  const grid = blankGrid('#');

  // Rooms and clearings punched into the rock.
  const rooms = [];
  const roomCount = rng.int(8, 10);
  for (let i = 0; i < roomCount; i++) {
    const w = rng.int(8, 14);
    const h = rng.int(5, 8);
    const x = rng.int(1, COLS - w - 1);
    const y = rng.int(1, ROWS - h - 1);
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) grid[yy][xx] = rng.chance(0.24) ? ',' : '.';
    }
  }

  const entry = { x: 1, y: rng.int(6, ROWS - 7) };
  const exit = region < 9 ? { x: COLS - 2, y: rng.int(6, ROWS - 7) } : null;
  const shrine = { x: COLS - 8, y: ROWS >> 1 };

  // Connect entry -> rooms -> exit/shrine so the pass is one connected route.
  const stops = [entry, ...rng.shuffle([...rooms]).map((r) => ({ x: r.cx, y: r.cy }))];
  stops.push(exit ?? shrine);
  for (let i = 0; i + 1 < stops.length; i++) {
    carveTrail(grid, rng, stops[i].x, stops[i].y, stops[i + 1].x, stops[i + 1].y);
  }
  grid[entry.y][entry.x] = '<';
  if (exit) grid[exit.y][exit.x] = '>';

  // Region dressing: pines low down, ice and storm scree higher up.
  scatter(grid, rng, 'T', region <= 4 ? 46 : 16, region);
  scatter(grid, rng, ',', 60, region);
  if (region >= 5) scatter(grid, rng, '~', 16 + region * 4, region);
  if (region >= 6) scatter(grid, rng, '^', 10 + region * 3, region);
  if (region >= 7) scatter(grid, rng, '#', 26, region);

  // Scatter may have choked the trail: re-carve the spine so the pass is
  // always connected, then only place things on reachable ground.
  for (let i = 0; i + 1 < stops.length; i++) {
    carveTrail(grid, rng, stops[i].x, stops[i].y, stops[i + 1].x, stops[i + 1].y);
  }
  grid[entry.y][entry.x] = '<';
  if (exit) grid[exit.y][exit.x] = '>';
  if (grid[entry.y][entry.x + 1] === '#' || grid[entry.y][entry.x + 1] === 'T') {
    grid[entry.y][entry.x + 1] = '.';
  }
  const reachable = reachableFrom(grid, entry);

  const items = [];
  const addItem = (kind, glyph, name, at) => {
    const spot = at ?? openFloor(grid, rng, entry, reachable);
    items.push({ kind, glyph, name, x: spot.x, y: spot.y });
    return spot;
  };

  for (const gear of GEAR) {
    if (gear.region === region) addItem(`gear:${gear.id}`, gear.glyph, gear.name);
  }
  addItem('potion', '!', 'healing draught');
  if (rng.chance(0.7)) addItem('potion', '!', 'healing draught');
  addItem('stones', 'o', 'throwing stones');
  const goldPiles = rng.int(2, 4);
  for (let i = 0; i < goldPiles; i++) addItem('gold', '$', 'gold coins');

  // The quest objective waits at the shrine in region 9.
  let objective = null;
  if (region === 9) {
    for (let yy = shrine.y - 3; yy <= shrine.y + 3; yy++) {
      for (let xx = shrine.x - 4; xx <= shrine.x + 4; xx++) {
        if (xx > 0 && yy > 0 && xx < COLS - 1 && yy < ROWS - 1) grid[yy][xx] = '.';
      }
    }
    if (questKind === 'relic') objective = addItem('relic', '*', 'Sun Relic', shrine);
    if (questKind === 'curse') objective = addItem('curse', 'O', 'Curse Stone', shrine);
    grid[entry.y][entry.x] = '<';
  }

  const enemies = [];
  for (const kind of ENEMY_TABLE[region - 1]) {
    const spot = openFloor(grid, rng, entry, reachable);
    enemies.push(makeEnemy(kind, spot.x, spot.y));
  }
  if (region === 9 && questKind === 'beast') {
    enemies.push(makeEnemy('beast', shrine.x, shrine.y));
  }

  return {
    region, grid, entry, exit, shrine, items, enemies,
    objective: objective ? { x: objective.x, y: objective.y } : (region === 9 ? shrine : null),
    explored: blankGrid(false),
    changed: false, visited: false,
  };
}

/** The whole run: quest, clue and nine regions, all fixed by the seed. */
export function buildRun(seed) {
  const rng = new Rng(seed, 7);
  const questKind = rng.pick(['relic', 'curse', 'beast']);
  const regions = [];
  for (let r = 1; r <= 9; r++) regions.push(buildRegion(seed, r, questKind));

  const summit = regions[8];
  const obj = summit.objective ?? summit.shrine;
  const where = compass(obj.x - (COLS >> 1), obj.y - (ROWS >> 1));
  const gearTruth = {
    relic: 'Wraiths guard it; only silver bites them deep.',
    curse: 'The stone shrugs off bare hands; silver cracks it.',
    beast: 'Its hide turns plain steel; silver draws blood.',
  }[questKind];
  const clue = `True clue: ${QUESTS[questKind].title.replace(/^(Recover|Break|Drive Out) /, '')} ` +
    `waits in the ${where} of the Summit Shrine (region 9). ${gearTruth}`;

  return { seed, questKind, quest: QUESTS[questKind], clue, regions };
}

export function tileAt(region, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return '#';
  return region.grid[y][x];
}

export function isBlocked(region, x, y) {
  const t = tileAt(region, x, y);
  return t === '#' || t === 'T';
}
