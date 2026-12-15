// Screenshot scenes behind ?shot=cover|encounter|return|end. Each stages a real
// run state (gear carried, foes alerted, intents declared) and lets the normal
// renderer draw it, so every frame is the game itself, never a mock-up.

import { COLS, ROWS, makeEnemy } from './world.js';
import { changeRegionForReturn, planIntents, region, say, updateVisibility } from './rules.js';

function reveal(state) {
  const reg = region(state);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) reg.explored[y][x] = true;
  }
}

/** Clear a readable arena around (cx, cy) and stand the adventurer in it. */
function arena(state, cx, cy) {
  const reg = region(state);
  for (let y = cy - 5; y <= cy + 5; y++) {
    for (let x = cx - 8; x <= cx + 8; x++) {
      if (x < 1 || y < 1 || x >= COLS - 1 || y >= ROWS - 1) continue;
      if (reg.grid[y][x] === '>' || reg.grid[y][x] === '<') continue;
      reg.grid[y][x] = (x + y) % 5 === 0 ? ',' : '.';
    }
  }
  // Pine cover to break arrow lines, scree and ice at the edges.
  reg.grid[cy - 3][cx + 4] = 'T';
  reg.grid[cy - 2][cx + 4] = 'T';
  reg.grid[cy + 3][cx - 5] = 'T';
  reg.grid[cy + 4][cx + 6] = state.regionIndex >= 4 ? '~' : ',';
  reg.grid[cy - 4][cx - 6] = state.regionIndex >= 5 ? '^' : 'T';
  state.player.x = cx;
  state.player.y = cy;
  reg.enemies = [];
  reveal(state);
}

function placeFoe(state, kind, dx, dy, hp) {
  const foe = makeEnemy(kind, state.player.x + dx, state.player.y + dy);
  foe.alert = true;
  if (hp) foe.hp = hp;
  region(state).enemies.push(foe);
  return foe;
}

function drop(state, kind, glyph, name, dx, dy) {
  region(state).items.push({ kind, glyph, name, x: state.player.x + dx, y: state.player.y + dy });
}

function finish(state, logLines) {
  state.log = [];
  for (const [text, kind] of logLines) say(state, text, kind);
  updateVisibility(state);
  planIntents(state);
  return 'play';
}

export function stageShot(name, state) {
  const p = state.player;

  if (name === 'encounter') {
    state.regionIndex = 5; // region 6, Widow's Cairn
    state.visited = new Set([1, 2, 3, 4, 5, 6]);
    p.gear = new Set(['lantern', 'crampons', 'cloak']);
    p.hp = 13; p.gold = 87; p.potions = 1; p.stones = 2; p.stamina = 7;
    state.turn = 286; state.kills = 11;
    arena(state, 27, 15);
    placeFoe(state, 'goat', 4, 0, 7);      // charging down the row
    placeFoe(state, 'wraith', -4, -3, 9);  // drifting through rock
    placeFoe(state, 'cultist', 7, -1, 5);  // aiming past the pines
    placeFoe(state, 'wolf', -5, 3, 4);
    drop(state, 'gear:blade', '/', 'Silver Blade', 2, 2);
    drop(state, 'potion', '!', 'healing draught', -2, 3);
    drop(state, 'gold', '$', 'gold coins', 3, -2);
    state.banner = 'GEAR IN SIGHT: SILVER BLADE ( / )';
    return finish(state, [
      ['Region 6/9: Widow\'s Cairn. Cairns for climbers who turned back.', 'info'],
      ['The ram goat paws the scree. It CHARGES next turn - sidestep or shove (F).', 'warn'],
      ['Silver glints by the cairn. Wraiths fear it; take it before the shrine.', 'good'],
    ]);
  }

  if (name === 'return') {
    state.regionIndex = 2; // region 3, Wolf Hollow, storm-changed
    state.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    p.gear = new Set(['lantern', 'crampons', 'cloak', 'blade']);
    p.hp = 15; p.gold = 164; p.potions = 2; p.stones = 1; p.stamina = 8;
    state.turn = 512; state.kills = 23;
    state.questDone = true;
    state.phase = 'return';
    arena(state, 27, 15);
    changeRegionForReturn(state, region(state));
    region(state).enemies = region(state).enemies.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) > 7);
    placeFoe(state, 'wraith', 4, -4, 6);
    placeFoe(state, 'wolf', -4, 0, 6); // lunging down the row
    placeFoe(state, 'wolf', 3, 4, 3);
    drop(state, 'gold', '$', 'gold coins', -3, -3);
    state.banner = 'QUEST DONE - THE STORM TURNS. GET HOME.';
    return finish(state, [
      ['You lift the Sun Relic. Warm light spills between your fingers.', 'good'],
      ['Region 3 has changed: fresh rockfalls, storm hunters on your trail.', 'warn'],
      ['The ridge wolf LUNGES next turn. Home gate is west, two regions down.', 'warn'],
    ]);
  }

  if (name === 'end') {
    state.regionIndex = 0;
    state.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    p.gear = new Set(['lantern', 'crampons', 'cloak', 'blade']);
    p.hp = 11; p.gold = 218; p.potions = 1; p.stones = 0;
    state.turn = 587; state.kills = 27;
    state.questDone = true;
    state.phase = 'won';
    state.outcome = 'You walk through Pinefoot Gate with the Sun Relic warm in your pack and the storm breaking behind you. The mountain called; you answered.';
    arena(state, 14, 15);
    state.log = [];
    say(state, 'Home. The gate lanterns swing in the wind.', 'good');
    updateVisibility(state);
    return 'end';
  }

  // Cover: mid-action in region 4, Mist Shelf, lantern lit, wolf mid-lunge plan.
  state.regionIndex = 3;
  state.visited = new Set([1, 2, 3, 4]);
  p.gear = new Set(['lantern', 'crampons']);
  p.hp = 18; p.gold = 64; p.potions = 2; p.stones = 3; p.stamina = 9;
  state.turn = 174; state.kills = 6;
  arena(state, 26, 15);
  placeFoe(state, 'wolf', 4, 0, 5);       // LUNGES next turn, same row
  placeFoe(state, 'cultist', 3, -5, 7);   // AIMS past pine cover
  placeFoe(state, 'spider', -3, 4, 5);
  placeFoe(state, 'wolf', -6, -3, 6);
  drop(state, 'gold', '$', 'gold coins', 2, -2);
  drop(state, 'potion', '!', 'healing draught', -2, -3);
  drop(state, 'stones', 'o', 'throwing stones', 5, 3);
  state.banner = '';
  return finish(state, [
    ['Region 4/9: Mist Shelf. Your Ember Lantern holds the mist back.', 'info'],
    ['The ridge wolf LUNGES at you next turn - sidestep, shove (F) or strike first.', 'warn'],
    ['A storm cultist aims past the pines. Break its line or close the distance.', 'warn'],
  ]);
}
