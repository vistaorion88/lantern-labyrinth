// Lantern Labyrinth — run state: levels, movement, shards, hints, scoring.
// Pure logic with no DOM, so the same code drives the browser game, the
// screenshot renderer and the Node verification in main.ts.

import {
  generateMaze, solveMaze, farthestCell, placeShards, canMove, DIRS, cellIndex,
} from './maze.js';

export const LEVELS = [
  { name: 'First Lantern', cols: 15, rows: 11, shards: 2, hints: 3, braid: 0.10 },
  { name: 'Hedge Rows', cols: 19, rows: 13, shards: 3, hints: 3, braid: 0.09 },
  { name: 'Moon Garden', cols: 23, rows: 15, shards: 3, hints: 2, braid: 0.08 },
  { name: 'Deep Thicket', cols: 27, rows: 17, shards: 4, hints: 2, braid: 0.07 },
  { name: 'The Long Night', cols: 31, rows: 19, shards: 4, hints: 1, braid: 0.06 },
];

export const HINT_TIME_COST = 5; // seconds added to the clock per hint

export function createRun(levelIndex = 0, seedSalt = 0) {
  const level = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, levelIndex))];
  const seed = 20261212 + levelIndex * 7919 + seedSalt * 104729;
  const maze = generateMaze(level.cols, level.rows, seed, level.braid);
  const start = { x: 0, y: level.rows - 1 };
  const { cell: exit, distance: exitDistance } = farthestCell(maze, start);
  const shards = placeShards(maze, start, exit, level.shards, seed);
  const state = {
    screen: 'menu', // menu | playing | paused | won
    levelIndex,
    level,
    seed,
    maze,
    start,
    exit,
    exitDistance,
    shards,
    player: { x: start.x, y: start.y },
    drawPlayer: { x: start.x, y: start.y }, // smoothed position for rendering
    facing: 'east',
    steps: 0,
    bumps: 0,
    elapsed: 0, // seconds, includes hint penalties
    hintPenalty: 0,
    hintsLeft: level.hints,
    hintPath: [],
    hintUntil: 0,
    explored: new Set(),
    trail: [{ x: start.x, y: start.y }],
    queue: [], // click-to-walk path still to walk
    message: '',
    messageUntil: 0,
    bumpShake: 0,
    wonAt: null,
    score: 0,
    stars: 0,
    soundOn: true,
    best: {}, // levelIndex -> {time, steps}
  };
  markExplored(state, start.x, start.y);
  return state;
}

export function startRun(state) {
  state.screen = 'playing';
  state.message = 'Find the moon shards, then reach the golden gate.';
  return state;
}

export function shardsTaken(state) {
  return state.shards.filter((s) => s.taken).length;
}

export function exitOpen(state) {
  return shardsTaken(state) >= state.shards.length;
}

// The map fills in as you walk: the cell you stand in and the corridors you
// can see from it are drawn on the minimap from then on.
export function markExplored(state, x, y) {
  const { maze } = state;
  state.explored.add(cellIndex(maze, x, y));
  for (const dir of DIRS) {
    if (canMove(maze, x, y, dir.name)) {
      state.explored.add(cellIndex(maze, x + dir.dx, y + dir.dy));
    }
  }
}

export function exploredShare(state) {
  return state.explored.size / (state.maze.cols * state.maze.rows);
}

// One step. Returns an event word the caller turns into sound and feedback:
// 'step' | 'bump' | 'shard' | 'locked' | 'won' | 'idle'.
export function movePlayer(state, dirName) {
  if (state.screen !== 'playing') return 'idle';
  const dir = DIRS.find((d) => d.name === dirName);
  if (!dir) return 'idle';
  state.facing = dirName;
  const { x, y } = state.player;
  if (!canMove(state.maze, x, y, dirName)) {
    state.bumps += 1;
    state.bumpShake = 1;
    state.queue = [];
    return 'bump';
  }
  state.player = { x: x + dir.dx, y: y + dir.dy };
  state.steps += 1;
  state.trail.push({ x: state.player.x, y: state.player.y });
  if (state.trail.length > 400) state.trail.shift();
  markExplored(state, state.player.x, state.player.y);
  state.hintPath = state.hintPath.filter(
    (c) => !(c.x === state.player.x && c.y === state.player.y),
  );

  const shard = state.shards.find(
    (s) => !s.taken && s.x === state.player.x && s.y === state.player.y,
  );
  if (shard) {
    shard.taken = true;
    state.message = exitOpen(state)
      ? 'All shards found — the golden gate is open!'
      : `Moon shard ${shardsTaken(state)}/${state.shards.length}. The gate still sleeps.`;
    return 'shard';
  }
  if (state.player.x === state.exit.x && state.player.y === state.exit.y) {
    if (!exitOpen(state)) {
      state.message = `The gate is sealed. ${state.shards.length - shardsTaken(state)} shard(s) still hidden.`;
      return 'locked';
    }
    finishRun(state);
    return 'won';
  }
  return 'step';
}

// Mouse play: click any corridor cell and the lantern walks the shortest
// route there, one counted step at a time. Clicking again re-routes.
export function queueWalkTo(state, target) {
  if (state.screen !== 'playing') return false;
  const path = solveMaze(state.maze, state.player, target);
  if (!path || path.length < 2) return false;
  state.queue = path.slice(1);
  return true;
}

export function nextQueuedStep(state) {
  if (state.queue.length === 0) return 'idle';
  const next = state.queue[0];
  const dx = next.x - state.player.x;
  const dy = next.y - state.player.y;
  const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
  if (!dir) {
    state.queue = [];
    return 'idle';
  }
  state.queue.shift();
  const event = movePlayer(state, dir.name);
  if (event === 'bump') state.queue = [];
  return event;
}

// A hint lays a golden thread along the true route — to the nearest shard
// first, then to the gate — but it costs clock time, so it is a real trade.
export function useHint(state) {
  if (state.screen !== 'playing' || state.hintsLeft <= 0) return false;
  const targets = exitOpen(state)
    ? [state.exit]
    : state.shards.filter((s) => !s.taken);
  let best = null;
  for (const target of targets) {
    const path = solveMaze(state.maze, state.player, target);
    if (path && (!best || path.length < best.length)) best = path;
  }
  if (!best) return false;
  state.hintsLeft -= 1;
  state.elapsed += HINT_TIME_COST;
  state.hintPenalty += HINT_TIME_COST;
  state.hintPath = best.slice(1, 16);
  state.hintUntil = state.elapsed + 6;
  state.message = `Golden thread shown (+${HINT_TIME_COST}s). ${state.hintsLeft} hint(s) left.`;
  return true;
}

export function tick(state, dtSeconds) {
  if (state.screen === 'playing') state.elapsed += dtSeconds;
  if (state.bumpShake > 0) state.bumpShake = Math.max(0, state.bumpShake - dtSeconds * 5);
  // Smooth the lantern toward its cell so movement glides instead of jumping.
  const speed = 9 * dtSeconds;
  const dx = state.player.x - state.drawPlayer.x;
  const dy = state.player.y - state.drawPlayer.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= speed || dist === 0) {
    state.drawPlayer = { x: state.player.x, y: state.player.y };
  } else {
    state.drawPlayer = {
      x: state.drawPlayer.x + (dx / dist) * speed,
      y: state.drawPlayer.y + (dy / dist) * speed,
    };
  }
}

export function parSteps(state) {
  // Par: the direct route to the gate plus a fair allowance for shard detours.
  return Math.round(state.exitDistance * 1.35) + state.shards.length * 14;
}

export function finishRun(state) {
  state.screen = 'won';
  state.wonAt = state.elapsed;
  const par = parSteps(state);
  const stepBonus = Math.max(0, par - state.steps) * 8;
  const timeBonus = Math.max(0, 900 - Math.floor(state.elapsed) * 2);
  state.score = 500 + stepBonus + timeBonus + state.hintsLeft * 60;
  state.stars = state.steps <= par ? 3 : state.steps <= par * 1.5 ? 2 : 1;
  const prev = state.best[state.levelIndex];
  if (!prev || state.elapsed < prev.time) {
    state.best[state.levelIndex] = { time: state.elapsed, steps: state.steps };
  }
  state.message = 'You reached the golden gate.';
  return state;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
