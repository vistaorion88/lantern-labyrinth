// Lantern Labyrinth — browser entry point: canvas, keyboard, mouse, touch.
// Keyboard moves step by step; clicking a corridor walks the shortest route
// there; buttons and level choices are clicked. Everything runs offline.

import {
  createRun, startRun, movePlayer, queueWalkTo, nextQueuedStep, useHint, tick, LEVELS,
} from './state.js';
import { drawGame, layout, cellAtPoint, menuLevelButtons, winNextButton } from './render.js';
import { ensureAudio, playEvent } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

let state = createRun(0);
let lastTime = performance.now();
let stepCooldown = 0;
let seedSalt = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function announce() {
  status.textContent = state.message || '';
}

function beginLevel(levelIndex, freshMaze = false) {
  if (freshMaze) seedSalt += 1;
  const best = state.best;
  const soundOn = state.soundOn;
  state = createRun(levelIndex, seedSalt);
  state.best = best;
  state.soundOn = soundOn;
  startRun(state);
  announce();
}

function handleEvent(event) {
  if (event && event !== 'idle') {
    playEvent(event, state.soundOn);
    announce();
  }
}

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

window.addEventListener('keydown', (event) => {
  ensureAudio();
  const dir = KEY_DIRS[event.code];
  if (dir) {
    event.preventDefault();
    state.queue = [];
    handleEvent(movePlayer(state, dir));
    return;
  }
  if (event.code === 'KeyH') {
    if (useHint(state)) playEvent('hint', state.soundOn);
    announce();
  } else if (event.code === 'KeyR' && state.screen !== 'menu') {
    beginLevel(state.levelIndex, true);
  } else if (event.code === 'KeyP') {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
  } else if (event.code === 'KeyM') {
    state.soundOn = !state.soundOn;
  } else if (event.code === 'Enter' || event.code === 'Space') {
    event.preventDefault();
    if (state.screen === 'menu') beginLevel(state.levelIndex);
    else if (state.screen === 'won') {
      beginLevel(state.levelIndex >= LEVELS.length - 1 ? 0 : state.levelIndex + 1);
    }
  } else if (state.screen === 'menu' && /^Digit[1-5]$/.test(event.code)) {
    beginLevel(Number(event.code.slice(5)) - 1);
  } else if (event.code === 'Escape') {
    state.screen = 'menu';
  }
});

function pointIn(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

function onTap(px, py) {
  ensureAudio();
  const lay = layout(window.innerWidth, window.innerHeight, state.maze);
  if (state.screen === 'menu') {
    for (const button of menuLevelButtons(lay)) {
      if (pointIn(px, py, button)) {
        beginLevel(button.levelIndex);
        return;
      }
    }
    return;
  }
  if (state.screen === 'won' && pointIn(px, py, winNextButton(lay))) {
    beginLevel(state.levelIndex >= LEVELS.length - 1 ? 0 : state.levelIndex + 1);
    return;
  }
  if (pointIn(px, py, lay.buttons.hint)) {
    if (useHint(state)) playEvent('hint', state.soundOn);
    announce();
    return;
  }
  if (pointIn(px, py, lay.buttons.restart)) { beginLevel(state.levelIndex, true); return; }
  if (pointIn(px, py, lay.buttons.menu)) { state.screen = 'menu'; return; }
  if (pointIn(px, py, lay.buttons.sound)) { state.soundOn = !state.soundOn; return; }
  if (state.screen === 'paused') { state.screen = 'playing'; return; }
  const cell = cellAtPoint(lay, state.maze, px, py);
  if (cell) queueWalkTo(state, cell);
}

canvas.addEventListener('pointerdown', (event) => onTap(event.clientX, event.clientY));

// Touch swipe: a flick in a direction takes one step that way.
let touchStart = null;
canvas.addEventListener('touchstart', (event) => {
  const t = event.changedTouches[0];
  touchStart = { x: t.clientX, y: t.clientY };
}, { passive: true });
canvas.addEventListener('touchend', (event) => {
  if (!touchStart) return;
  const t = event.changedTouches[0];
  const dx = t.clientX - touchStart.x;
  const dy = t.clientY - touchStart.y;
  touchStart = null;
  if (Math.hypot(dx, dy) < 28) return; // a tap: pointerdown already handled it
  const dir = Math.abs(dx) > Math.abs(dy)
    ? (dx > 0 ? 'east' : 'west')
    : (dy > 0 ? 'south' : 'north');
  state.queue = [];
  handleEvent(movePlayer(state, dir));
}, { passive: true });

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  tick(state, dt);
  // Click-to-walk advances at a readable pace, each cell a counted step.
  stepCooldown -= dt;
  if (state.queue.length > 0 && stepCooldown <= 0) {
    handleEvent(nextQueuedStep(state));
    stepCooldown = 0.13;
  }
  drawGame(ctx, state, window.innerWidth, window.innerHeight);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
