// Lantern Labyrinth — maze generation and solving.
// A seeded generator so every level is reproducible, plus a breadth-first
// solver used for shard placement, the hint thread and click-to-walk.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, wall: 3, opposite: 1 },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

// Recursive-backtracker maze, then a few walls are knocked down ("braiding")
// so the labyrinth has loops: a wrong turn can be recovered, but the shortest
// route is no longer the only route.
export function generateMaze(cols, rows, seed, braidChance = 0.09) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  const maze = { cols, rows, seed, cells };
  const stack = [cells[0]];
  cells[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (inBounds(maze, nx, ny) && !cells[cellIndex(maze, nx, ny)].visited) {
        options.push({ dir, next: cells[cellIndex(maze, nx, ny)] });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, next } = options[Math.floor(rng() * options.length)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  for (const cell of cells) {
    cell.visited = false;
    if (rng() < braidChance) {
      const closed = DIRS.filter((dir) => cell.walls[dir.wall]
        && inBounds(maze, cell.x + dir.dx, cell.y + dir.dy));
      if (closed.length > 0) {
        const dir = closed[Math.floor(rng() * closed.length)];
        const next = cells[cellIndex(maze, cell.x + dir.dx, cell.y + dir.dy)];
        cell.walls[dir.wall] = false;
        next.walls[dir.opposite] = false;
      }
    }
  }
  return maze;
}

export function openNeighbours(maze, x, y) {
  const cell = maze.cells[cellIndex(maze, x, y)];
  const out = [];
  for (const dir of DIRS) {
    if (!cell.walls[dir.wall]) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (inBounds(maze, nx, ny)) out.push({ x: nx, y: ny, dir });
    }
  }
  return out;
}

export function canMove(maze, x, y, dirName) {
  const dir = DIRS.find((d) => d.name === dirName);
  if (!dir) return false;
  const cell = maze.cells[cellIndex(maze, x, y)];
  return !cell.walls[dir.wall] && inBounds(maze, x + dir.dx, y + dir.dy);
}

// Breadth-first distances from one cell to every reachable cell.
export function distancesFrom(maze, start) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[cellIndex(maze, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const d = dist[cellIndex(maze, current.x, current.y)];
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (dist[i] === -1) {
        dist[i] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest path (list of cells, start first) or null when unreachable.
export function solveMaze(maze, start, goal) {
  const prev = new Map();
  const seen = new Set([cellIndex(maze, start.x, start.y)]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current.x === goal.x && current.y === goal.y) {
      const path = [current];
      let key = cellIndex(maze, current.x, current.y);
      while (prev.has(key)) {
        const p = prev.get(key);
        path.push(p);
        key = cellIndex(maze, p.x, p.y);
      }
      return path.reverse();
    }
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (!seen.has(i)) {
        seen.add(i);
        prev.set(i, current);
        queue.push(next);
      }
    }
  }
  return null;
}

export function deadEnds(maze) {
  return maze.cells.filter(
    (cell) => cell.walls.filter((w) => !w).length === 1,
  );
}

// The exit is the cell farthest (by walking distance) from the start, so a
// level always asks for a real journey across the labyrinth.
export function farthestCell(maze, start) {
  const dist = distancesFrom(maze, start);
  let best = start;
  let bestDist = 0;
  for (const cell of maze.cells) {
    const d = dist[cellIndex(maze, cell.x, cell.y)];
    if (d > bestDist) {
      bestDist = d;
      best = cell;
    }
  }
  return { cell: { x: best.x, y: best.y }, distance: bestDist };
}

// Moon shards hide in dead ends far from the start and far from each other,
// so collecting them means deliberately exploring wrong turns.
export function placeShards(maze, start, exit, count, seed) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const dist = distancesFrom(maze, start);
  const candidates = deadEnds(maze)
    .filter((c) => !(c.x === start.x && c.y === start.y))
    .filter((c) => !(c.x === exit.x && c.y === exit.y))
    .map((c) => ({ x: c.x, y: c.y, d: dist[cellIndex(maze, c.x, c.y)], jitter: rng() }))
    .sort((a, b) => (b.d + b.jitter * 6) - (a.d + a.jitter * 6));
  const shards = [];
  for (const candidate of candidates) {
    if (shards.length >= count) break;
    const tooClose = shards.some(
      (s) => Math.abs(s.x - candidate.x) + Math.abs(s.y - candidate.y) < 5,
    );
    if (!tooClose) shards.push({ x: candidate.x, y: candidate.y, taken: false });
  }
  // Small mazes may not have enough spread-out dead ends; top up anywhere far.
  if (shards.length < count) {
    const far = maze.cells
      .map((c) => ({ x: c.x, y: c.y, d: dist[cellIndex(maze, c.x, c.y)] }))
      .sort((a, b) => b.d - a.d);
    for (const candidate of far) {
      if (shards.length >= count) break;
      const clash = shards.some((s) => s.x === candidate.x && s.y === candidate.y)
        || (candidate.x === exit.x && candidate.y === exit.y)
        || (candidate.x === start.x && candidate.y === start.y);
      if (!clash) shards.push({ x: candidate.x, y: candidate.y, taken: false });
    }
  }
  return shards;
}
