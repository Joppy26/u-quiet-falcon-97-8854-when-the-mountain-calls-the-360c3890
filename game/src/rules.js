// Rules: keyboard turns, bump combat, enemy intents you can read and answer,
// gear that answers specific dangers, and a storm-changed pass on the way home.

import { COLS, ROWS, GEAR, buildRun, isBlocked, makeEnemy, tileAt } from './world.js';
import { Rng } from './rng.js';

export function newGame(seed) {
  const run = buildRun(seed);
  const start = run.regions[0];
  const state = {
    run, seed,
    regionIndex: 0,
    player: {
      x: start.entry.x + 1, y: start.entry.y,
      hp: 24, maxHp: 24, stamina: 10, maxStamina: 10,
      gold: 0, potions: 2, stones: 3,
      gear: new Set(), lastDir: { x: 1, y: 0 }, flash: 0,
    },
    turn: 0, kills: 0, visited: new Set([1]),
    phase: 'climb', // climb -> return -> won | dead
    questDone: false, outcome: '',
    flareCooldown: 0,
    log: [],
    banner: '',
  };
  start.visited = true;
  say(state, 'The mountain calls. Nine regions up, one quest, then home.');
  say(state, run.clue);
  updateVisibility(state);
  planIntents(state);
  return state;
}

export function region(state) {
  return state.run.regions[state.regionIndex];
}

export function say(state, text, kind = 'info') {
  state.log.push({ text, kind });
  if (state.log.length > 40) state.log.shift();
}

export function hasGear(state, id) {
  return state.player.gear.has(id);
}

/** How far the adventurer can see: mist and storm shrink it, the lantern answers. */
export function sightRadius(state) {
  let r = hasGear(state, 'lantern') ? 10.5 : 6;
  if (state.regionIndex + 1 >= 4 && !hasGear(state, 'lantern')) r = 3.6;
  if (state.phase === 'return') r -= 1.2;
  return Math.max(3, r);
}

export function updateVisibility(state) {
  const reg = region(state);
  const { x, y } = state.player;
  const radius = sightRadius(state);
  state.visible = new Set();
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = Math.hypot(tx - x, ty - y * 1.0);
      if (d <= radius && lineOfSight(reg, x, y, tx, ty)) {
        state.visible.add(`${tx},${ty}`);
        reg.explored[ty][tx] = true;
      }
    }
  }
}

export function lineOfSight(reg, x0, y0, x1, y1) {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 200; guard++) {
    if (x === x1 && y === y1) return true;
    if (!(x === x0 && y === y0) && isBlocked(reg, x, y)) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return false;
}

function enemyAt(state, x, y) {
  return region(state).enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);
}

function damagePlayer(state, amount, source) {
  const p = state.player;
  p.hp -= amount;
  p.flash = 6;
  say(state, `The ${source} hits you for ${amount}. HP ${Math.max(0, p.hp)}/${p.maxHp}.`, 'bad');
  if (p.hp <= 0 && state.phase !== 'dead') {
    state.phase = 'dead';
    state.outcome = `Died in region ${state.regionIndex + 1} (${region(state).region === 9 ? 'Summit Shrine' : 'the pass'}), ` +
      `slain by the ${source}. The mountain keeps another name.`;
    say(state, 'You fall. The pass goes quiet.', 'bad');
  }
}

function damageEnemy(state, enemy, amount, how) {
  let dealt = amount;
  const silvered = hasGear(state, 'blade');
  if ((enemy.kind === 'wraith' || enemy.kind === 'beast') && !silvered) {
    dealt = 1;
    say(state, `Plain steel barely marks the ${enemy.name}. Silver would bite.`, 'warn');
  } else if ((enemy.kind === 'wraith' || enemy.kind === 'beast') && silvered) {
    dealt = amount + 2;
  }
  enemy.hp -= dealt;
  enemy.alert = true;
  enemy.flash = 6;
  if (enemy.hp <= 0) {
    state.kills++;
    say(state, `You ${how} the ${enemy.name} (${dealt}). It drops ${2 + (state.turn % 5)} gold.`, 'good');
    state.player.gold += 2 + (state.turn % 5);
    if (enemy.kind === 'beast') completeQuest(state, 'The Summit Beast crashes into the shrine stones, driven out for good.');
  } else {
    say(state, `You ${how} the ${enemy.name} for ${dealt}. (${enemy.hp} HP left)`);
  }
}

function completeQuest(state, line) {
  if (state.questDone) return;
  state.questDone = true;
  state.phase = 'return';
  state.banner = 'QUEST DONE - THE STORM TURNS. GET HOME.';
  say(state, line, 'good');
  say(state, 'Thunder rolls down the pass. Rockfalls, wraiths, worse footing: the way back has changed.', 'warn');
}

/** The return journey: storm rockfalls and fresh hunters, path kept passable. */
export function changeRegionForReturn(state, reg) {
  if (reg.changed) return;
  reg.changed = true;
  const rng = new Rng(state.seed, 900 + reg.region);
  let falls = 0;
  for (let tries = 0; tries < 220 && falls < 14; tries++) {
    const x = rng.int(2, COLS - 3);
    const y = rng.int(2, ROWS - 3);
    const t = reg.grid[y][x];
    if (t !== '.' && t !== ',') continue;
    if (Math.abs(x - state.player.x) + Math.abs(y - state.player.y) < 4) continue;
    reg.grid[y][x] = '#';
    if (!pathExists(reg)) { reg.grid[y][x] = t; continue; }
    falls++;
  }
  const hunters = reg.region >= 4 ? ['wraith', 'wolf'] : ['wolf', 'wraith'];
  for (const kind of hunters) {
    for (let tries = 0; tries < 200; tries++) {
      const x = rng.int(4, COLS - 5);
      const y = rng.int(3, ROWS - 4);
      if (isBlocked(reg, x, y)) continue;
      if (Math.abs(x - state.player.x) + Math.abs(y - state.player.y) < 12) continue;
      const e = makeEnemy(kind, x, y);
      e.alert = true;
      reg.enemies.push(e);
      break;
    }
  }
  say(state, `Region ${reg.region} has changed: ${falls} fresh rockfalls, storm hunters on your trail.`, 'warn');
}

function pathExists(reg) {
  const goal = reg.exit ?? reg.shrine;
  const seen = new Set([`${reg.entry.x},${reg.entry.y}`]);
  const queue = [reg.entry];
  while (queue.length) {
    const cur = queue.pop();
    if (cur.x === goal.x && cur.y === goal.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key) || isBlocked(reg, nx, ny)) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return false;
}

function enterRegion(state, index, fromGate) {
  state.regionIndex = index;
  const reg = region(state);
  reg.visited = true;
  state.visited.add(index + 1);
  const gate = fromGate === 'up' ? reg.entry : (reg.exit ?? reg.shrine);
  state.player.x = Math.min(COLS - 2, Math.max(1, gate.x + (fromGate === 'up' ? 1 : -1)));
  state.player.y = gate.y;
  if (isBlocked(reg, state.player.x, state.player.y)) {
    state.player.x = gate.x;
    state.player.y = gate.y;
  }
  if (state.phase === 'return') changeRegionForReturn(state, reg);
  say(state, `Region ${index + 1}/9: ${['', 'Pinefoot Gate', 'Goat Stair', 'Wolf Hollow', 'Mist Shelf', 'Iron Scree', "Widow's Cairn", 'Storm Teeth', 'Ember Hollow', 'Summit Shrine'][index + 1]}.`);
}

/** Pick up whatever the adventurer is standing on. */
function collect(state) {
  const reg = region(state);
  const p = state.player;
  const item = reg.items.find((i) => i.x === p.x && i.y === p.y);
  if (!item) return;
  reg.items = reg.items.filter((i) => i !== item);
  if (item.kind.startsWith('gear:')) {
    const gear = GEAR.find((g) => `gear:${g.id}` === item.kind);
    p.gear.add(gear.id);
    state.banner = `GEAR: ${gear.name.toUpperCase()} - answers ${gear.answers}.`;
    say(state, `You take the ${gear.name}. It answers ${gear.answers}.`, 'good');
  } else if (item.kind === 'gold') {
    const amount = 6 + (state.turn % 9);
    p.gold += amount;
    say(state, `+${amount} gold.`, 'good');
  } else if (item.kind === 'potion') {
    p.potions++;
    say(state, 'You pocket a healing draught. (H to drink)', 'good');
  } else if (item.kind === 'stones') {
    p.stones += 3;
    say(state, '+3 throwing stones. (T to throw)', 'good');
  } else if (item.kind === 'relic') {
    completeQuest(state, 'You lift the Sun Relic. Warm light spills between your fingers.');
  } else if (item.kind === 'curse') {
    if (hasGear(state, 'blade')) {
      completeQuest(state, 'Silver meets the Curse Stone and it splits with a scream of wind.');
    } else {
      reg.items.push(item);
      say(state, 'The Curse Stone shrugs off your hands. The clue said silver cracks it.', 'warn');
    }
  }
}

/** One player action. Returns true when a turn was spent. */
export function act(state, action) {
  if (state.phase === 'won' || state.phase === 'dead') return false;
  const p = state.player;
  const reg = region(state);
  state.banner = '';

  if (action.type === 'move') {
    const { dx, dy } = action;
    p.lastDir = { x: dx, y: dy };
    const nx = p.x + dx;
    const ny = p.y + dy;
    const foe = enemyAt(state, nx, ny);
    if (foe) {
      damageEnemy(state, foe, 3 + (state.turn % 3), 'strike');
    } else if (isBlocked(reg, nx, ny)) {
      say(state, tileAt(reg, nx, ny) === 'T' ? 'Pines block you. They also block arrows and lunges.' : 'Solid rock.');
      return false;
    } else {
      p.x = nx;
      p.y = ny;
      const tile = tileAt(reg, nx, ny);
      if (tile === '>' && state.regionIndex < 8) {
        enterRegion(state, state.regionIndex + 1, 'up');
      } else if (tile === '<') {
        if (state.regionIndex === 0) {
          if (state.questDone) {
            state.phase = 'won';
            state.outcome = 'You walk through Pinefoot Gate with the quest done and the storm behind you. The mountain called; you answered.';
            say(state, 'Home. The gate lanterns swing in the wind.', 'good');
          } else {
            say(state, 'The home gate. Not yet: the quest waits at region 9.', 'warn');
            p.x -= dx; p.y -= dy;
            return false;
          }
        } else {
          enterRegion(state, state.regionIndex - 1, 'down');
        }
      } else if (tile === '~' && !hasGear(state, 'crampons')) {
        const sx = p.x + dx;
        const sy = p.y + dy;
        if (!isBlocked(reg, sx, sy) && !enemyAt(state, sx, sy)) { p.x = sx; p.y = sy; }
        say(state, 'Ice! Without crampons you skid and bark your shins (-1 HP).', 'bad');
        p.hp -= 1;
        if (p.hp <= 0) damagePlayer(state, 0, 'ice');
      } else if (tile === '~') {
        say(state, 'Crampons bite the ice. Steady.');
      }
      collect(state);
    }
  } else if (action.type === 'wait') {
    say(state, 'You hold still, reading the pass.');
    p.stamina = Math.min(p.maxStamina, p.stamina + 2);
  } else if (action.type === 'potion') {
    if (p.potions <= 0) { say(state, 'No draughts left.', 'warn'); return false; }
    if (p.hp >= p.maxHp) { say(state, 'Already at full health.', 'warn'); return false; }
    p.potions--;
    p.hp = Math.min(p.maxHp, p.hp + 9);
    say(state, `You drink. Warmth spreads. HP ${p.hp}/${p.maxHp}.`, 'good');
  } else if (action.type === 'throw') {
    if (p.stones <= 0) { say(state, 'No stones left.', 'warn'); return false; }
    const targets = reg.enemies.filter((e) => e.hp > 0 &&
      Math.hypot(e.x - p.x, e.y - p.y) <= 6.5 && lineOfSight(reg, p.x, p.y, e.x, e.y));
    if (!targets.length) { say(state, 'No enemy in stone range with a clear line.', 'warn'); return false; }
    targets.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    p.stones--;
    damageEnemy(state, targets[0], 3, 'stone');
    for (const e of reg.enemies) {
      if (Math.hypot(e.x - p.x, e.y - p.y) <= 8) e.alert = true;
    }
    say(state, 'The clatter draws every ear in earshot. Noise is a choice too.', 'warn');
  } else if (action.type === 'shove') {
    const foes = reg.enemies.filter((e) => e.hp > 0 && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1);
    if (!foes.length) { say(state, 'Nothing adjacent to shove.', 'warn'); return false; }
    if (p.stamina < 2) { say(state, 'Too winded to shove. Wait (.) to breathe.', 'warn'); return false; }
    const foe = foes[0];
    p.stamina -= 2;
    const dx = Math.sign(foe.x - p.x);
    const dy = Math.sign(foe.y - p.y);
    const tx = foe.x + dx * 2;
    const ty = foe.y + dy * 2;
    foe.telegraph = null;
    if (!isBlocked(reg, tx, ty) && !enemyAt(state, tx, ty)) {
      foe.x = tx; foe.y = ty;
      say(state, `You shove the ${foe.name} back two paces. Its plan is ruined.`, 'good');
    } else {
      say(state, `You slam the ${foe.name} into the rock.`, 'good');
      damageEnemy(state, foe, 3, 'slam');
    }
  } else if (action.type === 'flare') {
    if (!hasGear(state, 'lantern')) { say(state, 'No lantern to flare. It waits in region 2.', 'warn'); return false; }
    if (state.flareCooldown > 0) { say(state, `The lantern needs ${state.flareCooldown} more turns to gather.`, 'warn'); return false; }
    state.flareCooldown = 6;
    let hit = 0;
    for (const e of reg.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 2.6) {
        e.stunned = 2; e.telegraph = null; hit++;
      }
    }
    say(state, hit ? `Ember flare! ${hit} foe(s) blinded for 2 turns.` : 'Ember flare lights the mist, hitting nothing.', 'good');
  } else {
    return false;
  }

  state.turn++;
  if (state.flareCooldown > 0) state.flareCooldown--;
  p.stamina = Math.min(p.maxStamina, p.stamina + 1);

  // Standing in storm scree without the cloak costs blood every turn.
  if (state.phase !== 'won' && tileAt(region(state), p.x, p.y) === '^' && !hasGear(state, 'cloak')) {
    say(state, 'Storm scree flays you. The Storm Cloak (region 5) would answer this.', 'bad');
    damagePlayer(state, 2, 'storm scree');
  }

  if (state.phase !== 'won' && state.phase !== 'dead') enemyTurn(state);
  updateVisibility(state);
  planIntents(state);
  return true;
}

function stepToward(state, enemy, tx, ty) {
  const reg = region(state);
  const options = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
    .map(([dx, dy]) => ({ x: enemy.x + dx, y: enemy.y + dy }))
    .filter((c) => {
      if (enemyAt(state, c.x, c.y)) return false;
      if (c.x === state.player.x && c.y === state.player.y) return false;
      if (enemy.kind === 'wraith') return c.x > 0 && c.y > 0 && c.x < COLS - 1 && c.y < ROWS - 1;
      return !isBlocked(reg, c.x, c.y);
    })
    .sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty));
  if (options.length && Math.hypot(options[0].x - tx, options[0].y - ty) < Math.hypot(enemy.x - tx, enemy.y - ty)) {
    enemy.x = options[0].x;
    enemy.y = options[0].y;
    return true;
  }
  return false;
}

function enemyTurn(state) {
  const reg = region(state);
  const p = state.player;
  for (const enemy of reg.enemies) {
    if (enemy.hp <= 0 || state.phase === 'dead') continue;
    if (enemy.flash > 0) enemy.flash--;
    const dist = Math.hypot(enemy.x - p.x, enemy.y - p.y);
    if (dist <= sightRadius(state) + 2 && lineOfSight(reg, enemy.x, enemy.y, p.x, p.y)) enemy.alert = true;
    if (!enemy.alert) continue;
    if (enemy.stunned > 0) { enemy.stunned--; continue; }

    // A telegraphed plan lands unless the player answered it: moved, broke the
    // line with pines or rock, shoved the foe, or blinded it with a flare.
    if (enemy.telegraph) {
      const t = enemy.telegraph;
      enemy.telegraph = null;
      if (t.kind === 'lunge' || t.kind === 'charge') {
        if (p.x === t.x && p.y === t.y) {
          enemy.x = t.x - t.dx; enemy.y = t.y - t.dy;
          damagePlayer(state, enemy.dmg + 1, enemy.name);
        } else {
          enemy.x = t.x; enemy.y = t.y;
          if (!isBlocked(reg, enemy.x, enemy.y)) say(state, `The ${enemy.name} ${t.kind}s through empty air. Sidestepped.`, 'good');
          else { enemy.x -= t.dx; enemy.y -= t.dy; say(state, `The ${enemy.name} crashes into cover.`, 'good'); }
        }
        continue;
      }
      if (t.kind === 'shoot') {
        if (lineOfSight(reg, enemy.x, enemy.y, p.x, p.y) && dist <= 8) {
          damagePlayer(state, enemy.dmg, 'cultist arrow');
        } else {
          say(state, 'The arrow thuds into pine and rock. Cover works.', 'good');
        }
        continue;
      }
    }

    if (Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y) === 1) {
      damagePlayer(state, enemy.dmg, enemy.name);
      continue;
    }
    if (enemy.kind === 'spider' && dist <= 3 && state.turn % 3 === 0) {
      say(state, 'The scree spider webs the trail behind you. Stamina drains.', 'warn');
      p.stamina = Math.max(0, p.stamina - 3);
    }
    stepToward(state, enemy, p.x, p.y);
    if (enemy.kind === 'wolf' && state.turn % 2 === 0) stepToward(state, enemy, p.x, p.y);
  }
  if (p.flash > 0) p.flash--;
}

/**
 * Readable intents: after every turn each alert foe declares its next move, so
 * an ordinary encounter is a choice - sidestep, shove, flare, stone, or strike.
 */
export function planIntents(state) {
  const reg = region(state);
  const p = state.player;
  for (const enemy of reg.enemies) {
    enemy.intent = '';
    if (enemy.hp <= 0 || !enemy.alert || enemy.stunned > 0) {
      if (enemy.stunned > 0) enemy.intent = 'blinded';
      continue;
    }
    const dx = p.x - enemy.x;
    const dy = p.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    const aligned = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);

    if ((enemy.kind === 'wolf' || enemy.kind === 'goat' || enemy.kind === 'beast') &&
        aligned && dist >= 2 && dist <= 4 && lineOfSight(reg, enemy.x, enemy.y, p.x, p.y)) {
      const sx = Math.sign(dx);
      const sy = Math.sign(dy);
      enemy.telegraph = { kind: enemy.kind === 'wolf' ? 'lunge' : 'charge', x: p.x, y: p.y, dx: sx, dy: sy };
      enemy.intent = enemy.kind === 'wolf' ? 'LUNGES at you next turn' : 'CHARGES at you next turn';
    } else if (enemy.kind === 'cultist' && dist >= 3 && dist <= 7.5 &&
        lineOfSight(reg, enemy.x, enemy.y, p.x, p.y)) {
      enemy.telegraph = { kind: 'shoot', x: p.x, y: p.y, dx: 0, dy: 0 };
      enemy.intent = 'AIMS an arrow at you';
    } else if (Math.abs(dx) + Math.abs(dy) === 1) {
      enemy.intent = `will hit for ${enemy.dmg}`;
    } else if (dist <= 9) {
      enemy.intent = enemy.kind === 'wraith' ? 'drifts through rock toward you' : 'closing in';
    }
  }
}

/** The most urgent visible foe, for the encounter panel. */
export function nearestThreat(state) {
  const reg = region(state);
  const p = state.player;
  const foes = reg.enemies.filter((e) => e.hp > 0 && e.alert &&
    state.visible && state.visible.has(`${e.x},${e.y}`));
  foes.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  return foes[0] ?? null;
}
