# TIDEBRIDGE VALE — every bridge you raise drowns another road

[![make.fun](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/skykc/best-open-world-game-20261224-0000-r2/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/skykc/best-open-world-game-20261224-0000-r2/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An open-world courier game in the browser: **8 districts** ring a drowned
lake, holding **32 named landmarks**, **64 delivery contracts**,
**16 named keepers** and **6 gate bridges** — crossed on foot or by
**6 vehicles** (tide skiff, pony cart, vale tram, bell barge, gull glider,
amber balloon). The arithmetic closes and the game proves it on load:
8 × 4 = 32 landmarks, 32 × 2 = 64 deliveries, 8 × 2 = 16 keepers.

The one mechanic: at a gate bridge, **raise the deck +240 cm** and the low
causeway beside it drowns forever — the caravan reroutes to the high road,
the keeper abandons her gate for the dock, and delivery prices in the
cut-off district double because of the water you chose. Or **open the
sluice −180 cm** and buy the vale back down while prices fall. Keepers
count down; an expired clock lets the sea push in +60 cm. Deliver 16
contracts before the tide reaches +720 cm and drowns the vale.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

- **W A S D / arrow keys** — move · **drag mouse** — look around
- **E** — ride / leave a vehicle
- **1** — raise the gate bridge you stand at (+240 cm)
- **2** — open its sluice (−180 cm)
- **R** — play again after the vale holds or drowns

Screenshot presets (four angles, flood rising frame to frame):
`/?shot=1`, `/?shot=2`, `/?shot=3`, `/?shot=4`.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library. The game itself is static files with no
network request and no library: a hand-rolled perspective renderer
(`game/src/render3d.js`), the vale as data with a scale verifier
(`game/src/world-data.js`), the loop and chain consequences
(`game/src/game.js`), and a HUD of few huge things (`game/src/hud.js`).

## License

MIT — see `LICENSE`.

Entered on [make.fun](https://make.fun/bounty/best-open-world-game-20261224-0000?ref=6en97dxm).
