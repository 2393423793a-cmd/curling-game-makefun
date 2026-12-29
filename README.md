# curling-game-makefun

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/2393423793a-cmd/curling-game-makefun/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/2393423793a-cmd/curling-game-makefun/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Granite & Glide** — an original curling game for the desktop browser. Throw Amber against the Azure skip over 4, 6 or 8 ends: mouse aim with a live curl preview, hold-to-charge weight, in-turn/out-turn spin, sweeping that carries the draw and straightens its line, elastic take-outs, free-guard and hog-line rules, hammer strategy, and a CPU skip that simulates every candidate shot through the real physics before it throws. Synthesised rink sound, no assets, no network requests.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` through any static file server. To hand the entry in:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

- Mouse: aim line · Arrow keys: fine aim
- Hold SPACE / mouse: charge weight, release to deliver
- A / D: in-turn / out-turn curl · W / S: nudge weight
- While your stone slides, hold mouse or SPACE to sweep
- M: mute · R: restart after the match

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
