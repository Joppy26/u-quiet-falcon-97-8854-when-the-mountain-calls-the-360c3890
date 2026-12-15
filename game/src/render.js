// Rendering: the whole game is coloured ASCII on canvas - a framed map, a quest
// panel that names seed, region, quest, clue and gear, and a readable log.

import { COLS, ROWS, GEAR, REGION_NAMES, REGION_MOOD } from './world.js';
import { hasGear, nearestThreat, region, sightRadius } from './rules.js';

export const VIEW = { width: 1280, height: 720 };
const MAP = { x: 18, y: 66, tileW: 16, tileH: 18 };
const SIDE = { x: 898, y: 62, w: 368 };
const MONO = '"DejaVu Sans Mono", "Courier New", monospace';

const TILE_STYLE = {
  '#': { fg: '#93a7dd', bg: '#26315e' },
  '.': { fg: '#b9c8ee', bg: '#1b2450' },
  ',': { fg: '#7fd6a4', bg: '#16352a' },
  'T': { fg: '#3dff8e', bg: '#123d24' },
  '~': { fg: '#9be7ff', bg: '#12344d' },
  '^': { fg: '#ffb454', bg: '#33200f' },
  '>': { fg: '#ffd166', bg: '#3a2c07' },
  '<': { fg: '#7df9ff', bg: '#0b2e3a' },
};
const ENEMY_COLORS = {
  wolf: '#ff8fa3', goat: '#f4a261', spider: '#c77dff',
  cultist: '#ff5964', wraith: '#b8f7ff', beast: '#ff2e63',
};
const ITEM_COLORS = { gold: '#ffd60a', potion: '#ff70a6', stones: '#ced4da', relic: '#ffe66d', curse: '#e0aaff' };

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = '#121a36';
  ctx.strokeStyle = '#46589b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  if (title) {
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 13px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 12, y + 20);
  }
}

function wrap(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return y + lines * lineHeight;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, y + lines * lineHeight);
    lines++;
  }
  return y + lines * lineHeight;
}

function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = '#232c52';
  ctx.fillRect(x, y, w, 13);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, 13);
  ctx.strokeStyle = '#46589b';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, 13);
  ctx.fillStyle = '#eef2ff';
  ctx.font = `bold 11px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + 11);
}

function drawMap(ctx, state, now) {
  const reg = region(state);
  const p = state.player;
  panel(ctx, 12, 60, 876, 552, null);

  // Lantern light: a warm pool around the adventurer.
  const px = MAP.x + p.x * MAP.tileW + MAP.tileW / 2;
  const py = MAP.y + p.y * MAP.tileH + MAP.tileH / 2;
  const glowR = sightRadius(state) * MAP.tileW;
  const glow = ctx.createRadialGradient(px, py, 8, px, py, glowR);
  glow.addColorStop(0, state.phase === 'return' ? 'rgba(255,120,90,0.20)' : 'rgba(255,209,102,0.18)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(14, 62, 872, 548);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const seen = state.visible.has(`${tx},${ty}`);
      const explored = reg.explored[ty][tx];
      const cx = MAP.x + tx * MAP.tileW + MAP.tileW / 2;
      const cy = MAP.y + ty * MAP.tileH + MAP.tileH / 2;
      if (!explored) {
        ctx.fillStyle = '#0a0f24';
        ctx.fillRect(MAP.x + tx * MAP.tileW, MAP.y + ty * MAP.tileH, MAP.tileW, MAP.tileH);
        continue;
      }
      const tile = reg.grid[ty][tx];
      const style = TILE_STYLE[tile] ?? TILE_STYLE['.'];
      ctx.fillStyle = seen ? style.bg : '#141c42';
      ctx.fillRect(MAP.x + tx * MAP.tileW, MAP.y + ty * MAP.tileH, MAP.tileW, MAP.tileH);
      ctx.globalAlpha = seen ? 1 : 0.62;
      ctx.fillStyle = style.fg;
      ctx.font = `bold ${tile === '#' || tile === 'T' ? 16 : 14}px ${MONO}`;
      const glyph = tile === '.' ? '·' : tile === ',' ? '"' : tile;
      ctx.fillText(glyph, cx, cy + 1);
      ctx.globalAlpha = 1;
    }
  }

  // Items, with a gentle bob so loot reads as loot.
  for (const item of reg.items) {
    if (!state.visible.has(`${item.x},${item.y}`)) continue;
    const cx = MAP.x + item.x * MAP.tileW + MAP.tileW / 2;
    const cy = MAP.y + item.y * MAP.tileH + MAP.tileH / 2 + Math.sin(now / 300 + item.x) * 1.2;
    const isGear = item.kind.startsWith('gear:');
    ctx.fillStyle = isGear ? '#ffe66d' : (ITEM_COLORS[item.kind] ?? '#ffffff');
    ctx.font = `bold ${isGear || item.kind === 'relic' || item.kind === 'curse' ? 19 : 16}px ${MONO}`;
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = isGear ? 10 : 5;
    ctx.fillText(item.glyph, cx, cy);
    ctx.shadowBlur = 0;
  }

  // Enemies with intent marks and health ticks.
  for (const enemy of reg.enemies) {
    if (enemy.hp <= 0 || !state.visible.has(`${enemy.x},${enemy.y}`)) continue;
    const cx = MAP.x + enemy.x * MAP.tileW + MAP.tileW / 2;
    const cy = MAP.y + enemy.y * MAP.tileH + MAP.tileH / 2;
    ctx.fillStyle = enemy.flash > 0 ? '#ffffff' : ENEMY_COLORS[enemy.kind];
    ctx.font = `bold ${enemy.kind === 'beast' ? 23 : 19}px ${MONO}`;
    ctx.shadowColor = ENEMY_COLORS[enemy.kind];
    ctx.shadowBlur = 7;
    ctx.fillText(enemy.glyph, cx, cy);
    ctx.shadowBlur = 0;
    if (enemy.intent && enemy.alert) {
      ctx.fillStyle = enemy.telegraph ? '#ff2e63' : '#ffd166';
      ctx.font = `bold 13px ${MONO}`;
      ctx.fillText(enemy.stunned > 0 ? '~' : '!', cx + 9, cy - 10);
    }
    ctx.fillStyle = '#232c52';
    ctx.fillRect(cx - 8, cy + 8, 16, 3);
    ctx.fillStyle = '#ff5964';
    ctx.fillRect(cx - 8, cy + 8, 16 * Math.max(0, enemy.hp / enemy.maxHp), 3);
  }

  // The adventurer.
  ctx.fillStyle = p.flash > 0 ? '#ffffff' : '#7df9ff';
  ctx.font = `bold 21px ${MONO}`;
  ctx.shadowColor = '#7df9ff';
  ctx.shadowBlur = 12;
  ctx.fillText('@', px, py);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(125,249,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px, py, 11 + Math.sin(now / 260) * 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textBaseline = 'alphabetic';

  if (state.banner) {
    ctx.font = `bold 17px ${MONO}`;
    const w = ctx.measureText(state.banner).width + 36;
    ctx.fillStyle = 'rgba(10,14,34,0.92)';
    ctx.strokeStyle = '#ffd166';
    ctx.beginPath();
    ctx.roundRect(450 - w / 2, 74, w, 34, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'center';
    ctx.fillText(state.banner, 450, 97);
  }
}

function drawSidebar(ctx, state) {
  const p = state.player;
  const regNum = state.regionIndex + 1;
  let y = SIDE.y;

  panel(ctx, SIDE.x, y, SIDE.w, 168, 'THE QUEST');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#eef2ff';
  ctx.font = `bold 15px ${MONO}`;
  ctx.fillText(`Seed ${state.seed}   Region ${regNum}/9`, SIDE.x + 12, y + 42);
  ctx.fillStyle = '#7df9ff';
  ctx.font = `bold 14px ${MONO}`;
  ctx.fillText(REGION_NAMES[state.regionIndex], SIDE.x + 12, y + 62);
  ctx.fillStyle = '#aebadd';
  ctx.font = `12px ${MONO}`;
  ctx.fillText(REGION_MOOD[state.regionIndex], SIDE.x + 12, y + 79);
  ctx.fillStyle = state.questDone ? '#2fd67c' : '#ffd166';
  ctx.font = `bold 14px ${MONO}`;
  wrap(ctx, `${state.questDone ? 'DONE: ' : ''}${state.run.quest.title} - then home to region 1`, SIDE.x + 12, y + 100, SIDE.w - 24, 16, 2);
  ctx.fillStyle = '#c9d4ff';
  ctx.font = `italic 12px ${MONO}`;
  wrap(ctx, state.run.clue, SIDE.x + 12, y + 132, SIDE.w - 24, 15, 3);
  y += 176;

  panel(ctx, SIDE.x, y, SIDE.w, 96, 'ADVENTURER @');
  bar(ctx, SIDE.x + 12, y + 30, 210, p.hp / p.maxHp, p.hp > 8 ? '#2fd67c' : '#ff5964', `HP ${p.hp}/${p.maxHp}`);
  bar(ctx, SIDE.x + 12, y + 50, 210, p.stamina / p.maxStamina, '#ffb454', `STAMINA ${p.stamina}/${p.maxStamina}`);
  ctx.fillStyle = '#eef2ff';
  ctx.font = `bold 14px ${MONO}`;
  ctx.fillText(`$ ${p.gold} gold`, SIDE.x + 236, y + 42);
  ctx.fillText(`! ${p.potions} draughts`, SIDE.x + 236, y + 62);
  ctx.fillStyle = '#aebadd';
  ctx.font = `12px ${MONO}`;
  ctx.fillText(`o ${p.stones} stones   turn ${state.turn}   kills ${state.kills}`, SIDE.x + 12, y + 84);
  y += 104;

  panel(ctx, SIDE.x, y, SIDE.w, 118, 'GEAR GATES THE DANGER');
  let gy = y + 40;
  for (const gear of GEAR) {
    const owned = hasGear(state, gear.id);
    ctx.fillStyle = owned ? '#2fd67c' : '#5b6fa6';
    ctx.font = `bold 13px ${MONO}`;
    ctx.fillText(`${owned ? '[x]' : '[ ]'} ${gear.glyph} ${gear.name}`, SIDE.x + 12, gy);
    ctx.fillStyle = owned ? '#aebadd' : '#7c8ab5';
    ctx.font = `11px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(owned ? gear.answers : `r${gear.region}: ${gear.answers}`, SIDE.x + SIDE.w - 12, gy);
    ctx.textAlign = 'left';
    gy += 20;
  }
  y += 126;

  const threat = nearestThreat(state);
  panel(ctx, SIDE.x, y, SIDE.w, 92, threat ? 'ENCOUNTER - YOUR CHOICE' : 'THE PASS');
  ctx.font = `13px ${MONO}`;
  if (threat) {
    ctx.fillStyle = ENEMY_COLORS[threat.kind];
    ctx.font = `bold 13px ${MONO}`;
    wrap(ctx, `${threat.glyph} ${threat.name} (${threat.hp} HP) ${threat.intent}`, SIDE.x + 12, y + 40, SIDE.w - 24, 16, 2);
    ctx.fillStyle = '#eef2ff';
    ctx.font = `12px ${MONO}`;
    const advice = threat.telegraph
      ? 'Sidestep, shove (F), flare (L) or strike first.'
      : 'Strike it, shove (F), stone (T) or back off.';
    wrap(ctx, advice, SIDE.x + 12, y + 74, SIDE.w - 24, 15, 1);
  } else {
    ctx.fillStyle = '#aebadd';
    wrap(ctx, state.phase === 'return'
      ? 'Storm-changed pass: rockfalls block old lines, hunters track you. Reach the < home gate in region 1.'
      : 'Climb > gate to gate toward region 9. Read enemy ! intents: every fight is a choice.',
    SIDE.x + 12, y + 42, SIDE.w - 24, 16, 3);
  }
}

function drawLog(ctx, state) {
  panel(ctx, 12, 620, 1256, 88, null);
  ctx.textAlign = 'left';
  const lines = state.log.slice(-3);
  lines.forEach((entry, i) => {
    ctx.fillStyle = entry.kind === 'bad' ? '#ff8fa3'
      : entry.kind === 'good' ? '#2fd67c'
      : entry.kind === 'warn' ? '#ffd166' : '#c9d4ff';
    ctx.font = `${i === lines.length - 1 ? 'bold ' : ''}14px ${MONO}`;
    const text = entry.text.length > 118 ? `${entry.text.slice(0, 117)}...` : entry.text;
    ctx.fillText(text, 26, 646 + i * 19);
  });
  ctx.fillStyle = '#7c8ab5';
  ctx.font = `12px ${MONO}`;
  ctx.fillText('Move WASD/arrows (bump = strike)  . wait  F shove  T stone  L lantern flare  H draught  ? help  R restart', 26, 700);
}

function drawHeader(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, VIEW.width, 0);
  grad.addColorStop(0, '#0b1026');
  grad.addColorStop(0.6, '#16204a');
  grad.addColorStop(1, state.phase === 'return' ? '#3a1430' : '#0e2a3a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 25px ${MONO}`;
  ctx.fillText('/\\  WHEN THE MOUNTAIN CALLS', 18, 38);
  ctx.fillStyle = '#aebadd';
  ctx.font = `13px ${MONO}`;
  ctx.fillText('an ASCII roguelike of nine regions', 470, 38);
  ctx.textAlign = 'right';
  ctx.fillStyle = state.phase === 'return' ? '#ff8fa3' : '#7df9ff';
  ctx.font = `bold 15px ${MONO}`;
  const phase = state.phase === 'return' ? 'RETURN: STORM-CHANGED PASS'
    : state.phase === 'won' ? 'QUEST COMPLETE'
    : state.phase === 'dead' ? 'THE RUN ENDS' : 'THE CLIMB';
  ctx.fillText(`${phase}   seed ${state.seed}`, 1264, 38);
}

const MOUNTAIN_ART = [
  '                    /\\',
  '                   /  \\        *',
  '              /\\  / /\\ \\',
  '             /  \\/ /  \\ \\   /\\',
  '        /\\  / /\\ /    \\ \\/  \\',
  '       /  \\/ /  V  @   \\    \\',
  '  ____/____\\/_/________\\____\\____',
  '   T   T    T    T  T    T   T',
];

export function drawTitle(ctx, state) {
  drawHeader(ctx, state);
  panel(ctx, 190, 70, 900, 580, null);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7df9ff';
  ctx.font = `bold 19px ${MONO}`;
  MOUNTAIN_ART.forEach((line, i) => ctx.fillText(line, 640, 128 + i * 24));
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 40px ${MONO}`;
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 640, 356);
  ctx.fillStyle = '#eef2ff';
  ctx.font = `16px ${MONO}`;
  ctx.fillText(`Seed ${state.seed}  -  ${state.run.quest.title}`, 640, 390);
  ctx.fillStyle = '#c9d4ff';
  ctx.font = `italic 14px ${MONO}`;
  ctx.textAlign = 'left';
  wrap(ctx, state.run.clue, 370, 416, 540, 18, 2);
  ctx.textAlign = 'center';
  ctx.font = `15px ${MONO}`;
  ctx.fillStyle = '#aebadd';
  const lines = [
    'Nine seeded regions up the pass, one quest at the shrine,',
    'then home through a storm-changed mountain. Death ends the run.',
    '',
    'WASD / arrows move and strike    F shove    T throw stone',
    'L lantern flare    H draught    . wait    ? help',
    '',
    'Gear gates the danger: lantern, crampons, cloak, silver blade.',
    'Enemy ! marks declare their next move. Answer them.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 452 + i * 22));
  ctx.fillStyle = '#2fd67c';
  ctx.font = `bold 20px ${MONO}`;
  ctx.fillText('PRESS ENTER TO CLIMB   (S: choose a seed)', 640, 632);
}

export function drawEnd(ctx, state) {
  drawGame(ctx, state, 0);
  ctx.fillStyle = 'rgba(6,8,22,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 240, 96, 800, 528, null);
  const won = state.phase === 'won';
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#2fd67c' : '#ff5964';
  ctx.font = `bold 38px ${MONO}`;
  ctx.fillText(won ? 'THE MOUNTAIN ANSWERED' : 'THE MOUNTAIN KEEPS YOU', 640, 164);
  ctx.fillStyle = '#eef2ff';
  ctx.font = `16px ${MONO}`;
  wrap(ctx, state.outcome, 340, 204, 600, 22, 3);
  const p = state.player;
  const gearNames = GEAR.filter((g) => hasGear(state, g.id)).map((g) => g.name).join(', ') || 'none';
  const rows = [
    `Outcome: ${won ? 'QUEST COMPLETE - home alive' : 'DIED - run over'}`,
    `Seed ${state.seed}   Quest: ${state.run.quest.title}`,
    `Regions reached: ${Math.max(...state.visited)}/9   Turns: ${state.turn}   Kills: ${state.kills}`,
    `Gold carried: ${p.gold}   HP left: ${Math.max(0, p.hp)}/${p.maxHp}`,
    `Gear carried: ${gearNames}`,
  ];
  ctx.font = `bold 17px ${MONO}`;
  rows.forEach((row, i) => {
    ctx.fillStyle = i === 0 ? '#ffd166' : '#c9d4ff';
    ctx.fillText(row, 640, 292 + i * 34);
  });
  ctx.fillStyle = '#7c8ab5';
  ctx.font = `13px ${MONO}`;
  ctx.fillText('Credits: original ASCII art and code, drawn in glyphs - no external assets.', 640, 500);
  ctx.fillText('Built for make.fun - When the Mountain Calls: The ASCII Roguelike.', 640, 524);
  ctx.fillStyle = '#2fd67c';
  ctx.font = `bold 19px ${MONO}`;
  ctx.fillText('PRESS R FOR A NEW SEED, ENTER TO RETRY THIS ONE', 640, 576);
}

export function drawHelp(ctx, state) {
  drawGame(ctx, state, 0);
  ctx.fillStyle = 'rgba(6,8,22,0.86)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 290, 80, 700, 560, null);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = `bold 26px ${MONO}`;
  ctx.fillText('HOW TO CLIMB', 340, 132);
  ctx.fillStyle = '#eef2ff';
  ctx.font = `15px ${MONO}`;
  const lines = [
    '@ you    > gate up    < gate down / home    T pine cover',
    '# rock   ~ ice (crampons)   ^ storm scree (cloak)',
    '$ gold   ! draught   o stones   ( lantern  ] crampons',
    ') storm cloak   / silver blade   * relic   O curse stone',
    'w wolf lunges   g goat charges   c cultist aims arrows',
    's spider webs   W wraith drifts through rock   B beast',
    '',
    'Enemy ! = declared intent. Sidestep lunges, break arrow',
    'lines with pines, shove (F) to ruin a plan, flare (L) to',
    'blind, throw stones (T) at range - noise alerts the pack.',
    '',
    'Finish the quest in region 9, then return: the storm',
    'changes every region on the way home. Reach < in region 1.',
    '',
    'Credits: original ASCII art and code; no external assets.',
    'Press ? or Esc to return.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 340, 176 + i * 27));
}

export function drawGame(ctx, state, now) {
  drawHeader(ctx, state);
  drawMap(ctx, state, now);
  drawSidebar(ctx, state);
  drawLog(ctx, state);
}
