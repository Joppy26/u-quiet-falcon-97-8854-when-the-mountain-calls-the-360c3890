// Entry point: wires keyboard turns to the rules and paints the ASCII pass.
// Screens: title -> play (nine regions up, storm-changed return) -> outcome.

import { act, newGame } from './rules.js';
import { VIEW, drawEnd, drawGame, drawHelp, drawTitle } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
let seed = Number.isFinite(seedParam) ? seedParam : Math.floor(Math.random() * 900000) + 1000;
let state = newGame(seed);
let screen = 'title';

const shot = params.get('shot');
if (shot) screen = stageShot(shot, state);

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
};

function restart(newSeed) {
  seed = newSeed;
  state = newGame(seed);
  screen = 'play';
}

function announce() {
  const last = state.log[state.log.length - 1];
  status.textContent = last ? last.text : '';
}

document.addEventListener('keydown', (event) => {
  const code = event.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();

  if (screen === 'title') {
    if (code === 'Enter' || code === 'Space') screen = 'play';
    else if (code === 'KeyS') {
      const answer = window.prompt('Seed for the pass (any whole number):', String(seed));
      const parsed = Number.parseInt(answer ?? '', 10);
      if (Number.isFinite(parsed)) {
        seed = parsed;
        state = newGame(seed);
      }
    }
    return;
  }

  if (screen === 'help') {
    if (code === 'Slash' || code === 'Escape' || code === 'Enter') screen = 'play';
    return;
  }

  if (screen === 'end' || state.phase === 'won' || state.phase === 'dead') {
    if (code === 'KeyR') restart(Math.floor(Math.random() * 900000) + 1000);
    else if (code === 'Enter') restart(seed);
    return;
  }

  if (code === 'Slash' && event.shiftKey) { screen = 'help'; return; }
  if (code === 'KeyR') { restart(seed); return; }

  // H drinks a draught and L flares the lantern, so those two letters are not
  // movement keys here; arrows and WASD cover the four directions.
  let acted = false;
  if (code === 'Period' || code === 'Space') acted = act(state, { type: 'wait' });
  else if (code === 'KeyF') acted = act(state, { type: 'shove' });
  else if (code === 'KeyT') acted = act(state, { type: 'throw' });
  else if (code === 'KeyL') acted = act(state, { type: 'flare' });
  else if (code === 'KeyH') acted = act(state, { type: 'potion' });
  else if (MOVES[code] && code !== 'KeyH' && code !== 'KeyL') {
    const [dx, dy] = MOVES[code];
    acted = act(state, { type: 'move', dx, dy });
  }
  if (acted) announce();
  if (state.phase === 'won' || state.phase === 'dead') screen = 'end';
});

// The mountain only moves when you do: turns drive the rules, frames just paint.
function frame(now) {
  if (screen === 'title') drawTitle(ctx, state);
  else if (screen === 'help') drawHelp(ctx, state);
  else if (screen === 'end') drawEnd(ctx, state);
  else drawGame(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce();
