# lantern-labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/vistaorion88/lantern-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/vistaorion88/lantern-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern Labyrinth is a timed hedge-maze game: carry your lantern through five
night gardens, gather every moon shard to unseal the golden EXIT gate, and
escape while the clock and your step count climb. The minimap fills in as you
explore, a golden-thread hint shows the true route at a cost of +5 seconds,
and wrong turns are where the shards hide — so exploring costs time, and time
is score. Play with arrow keys / WASD, click any corridor to walk there, or
swipe on touch. The game is plain static files under `game/` and runs offline
in a desktop browser with no build step and no network request; all art is
drawn on canvas and all sound is generated with WebAudio.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand-in check (copies `game/` and `screenshots/` to `out/` and writes the
dossier the judge reads):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are rendered by the game's own drawing code with simulated runs:

```sh
npm install @napi-rs/canvas
node shots.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
