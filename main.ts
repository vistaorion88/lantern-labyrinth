// Lantern Labyrinth — hand-in program (Node 22, standard library only).
//
// It does two things, deterministically and in well under the time budget:
//   1. Verifies the game's own logic: for every level it generates the maze
//      from its fixed seed, proves the golden gate and every moon shard are
//      reachable, and prints the optimal route length. The same seeds always
//      print the same log.
//   2. Hands the game in: copies game/ and screenshots/ beside this file to
//      /output (MAKEFUN_OUTPUT_DIR outside the grader) and writes
//      /output/dossier.json with buildDossier from vendor/makefun-game.ts.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Check the hand-in with: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';
// @ts-ignore -- plain ES modules shared with the browser game
import { solveMaze } from './game/src/maze.js';
// @ts-ignore -- plain ES modules shared with the browser game
import { createRun, parSteps } from './game/src/state.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- 1. Deterministic verification of every level -------------------------
for (let levelIndex = 0; levelIndex < 5; levelIndex++) {
  const run = createRun(levelIndex, 0);
  const route = solveMaze(run.maze, run.start, run.exit);
  if (!route) throw new Error(`level ${levelIndex + 1}: exit unreachable`);
  const shardRoutes = run.shards.map((shard: { x: number; y: number }) => {
    const path = solveMaze(run.maze, run.start, shard);
    if (!path) throw new Error(`level ${levelIndex + 1}: shard unreachable`);
    return path.length - 1;
  });
  console.log(
    `level ${levelIndex + 1} ${run.level.name}: ${run.maze.cols}x${run.maze.rows}`
    + ` seed=${run.seed} exit_steps=${route.length - 1}`
    + ` shard_steps=${shardRoutes.join(',')} par=${parSteps(run)}`,
  );
}

// ---- 2. Copy the game and screenshots, then build the dossier -------------
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
