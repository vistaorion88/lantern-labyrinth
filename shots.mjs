// Lantern Labyrinth — screenshot maker.
// Renders the game's own drawGame() on a Node canvas (@napi-rs/canvas, a
// dev-only tool that is not shipped in game/) with simulated mid-run states:
// the lantern actually walks the maze with movePlayer(), so the explored map,
// trail, timer and step count in each shot are the game's real state.
//
//   npm install @napi-rs/canvas   (once, outside game/)
//   node shots.mjs

import { writeFileSync, mkdirSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { solveMaze } from './game/src/maze.js';
import { createRun, startRun, movePlayer, useHint } from './game/src/state.js';
import { drawGame } from './game/src/render.js';

const W = 1280;
const H = 800;

function walkPath(state, target, maxSteps = Infinity) {
  const path = solveMaze(state.maze, state.player, target);
  if (!path) throw new Error('no path in screenshot simulation');
  let walked = 0;
  for (let i = 1; i < path.length && walked < maxSteps; i++) {
    const dx = path[i].x - state.player.x;
    const dy = path[i].y - state.player.y;
    const dir = dx === 1 ? 'east' : dx === -1 ? 'west' : dy === 1 ? 'south' : 'north';
    movePlayer(state, dir);
    walked += 1;
    if (state.screen === 'won') break;
  }
  return walked;
}

function settle(state, secondsPerStep = 1.6) {
  state.drawPlayer = { x: state.player.x, y: state.player.y };
  state.elapsed = Math.max(state.elapsed, state.steps * secondsPerStep);
}

function shoot(name, state) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  drawGame(ctx, state, W, H);
  const png = canvas.toBuffer('image/png');
  writeFileSync(new URL(`./screenshots/${name}`, import.meta.url), png);
  console.log(`${name}: ${png.length} bytes, steps=${state.steps}, `
    + `time=${state.elapsed.toFixed(0)}s, explored=${state.explored.size} cells`);
}

mkdirSync(new URL('./screenshots/', import.meta.url), { recursive: true });

// 1 (cover): level 2 mid-run — one shard collected, map half filled,
//    golden hint thread showing the way on.
{
  const state = createRun(1);
  startRun(state);
  walkPath(state, state.shards[0]);
  walkPath(state, state.shards[1], 14);
  settle(state);
  useHint(state);
  state.message = 'One shard found. Follow the golden thread — it cost +5s.';
  shoot('1-lantern-labyrinth-play.png', state);
}

// 2: the level menu over the first maze.
{
  const state = createRun(0);
  state.screen = 'menu';
  shoot('2-level-menu.png', state);
}

// 3: the largest maze, early in the run, most of the map still dark.
{
  const state = createRun(4);
  startRun(state);
  walkPath(state, state.shards[0], 26);
  settle(state, 1.9);
  state.message = 'The Long Night: 31x19, four shards, one hint.';
  shoot('3-the-long-night.png', state);
}

// 4: a finished run — every shard collected, gate reached, score shown.
{
  const state = createRun(2);
  startRun(state);
  for (const shard of [...state.shards]) walkPath(state, shard);
  walkPath(state, state.exit);
  settle(state, 1.45);
  // Recompute the finish with the simulated clock so the panel is honest.
  state.elapsed = state.steps * 1.45;
  const { finishRun } = await import('./game/src/state.js');
  finishRun(state);
  shoot('4-gate-opens.png', state);
}
