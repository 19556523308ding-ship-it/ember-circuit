# EMBER CIRCUIT

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/19556523308ding-ship-it/ember-circuit/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/19556523308ding-ship-it/ember-circuit/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down racing game that plays offline in a desktop browser from its own files. You are EMBER, last on the grid: chase down three rivals over three laps of a circuit with a long straight, a fast sweeper, an S-curve and a hairpin that punishes late braking. Brake early, drift the S-curves, and take the chequered flag first.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network, no assets — the game is plain HTML, CSS and canvas JavaScript under `game/`, and its sounds are synthesized with WebAudio.

## How to race

| | |
| --- | --- |
| Accelerate | W / ↑ |
| Brake & reverse | S / ↓ |
| Steer | A D / ← → |
| Handbrake drift | Space |
| Restart | R (instant, from anywhere) |
| Pause / mute | P / M |

## The circuit

| Corner | What it rewards |
| --- | --- |
| Turn 1, fast right-hander | Holding speed through the sweeper |
| Top sweeper | A clean line, flat out |
| S-curves | A late drift, linking both bends |
| Hairpin | Braking early — arrive slow, leave fast |

## The field

| Driver | Car | Character |
| --- | --- | --- |
| EMBER (you) | Wedge, orange | Balanced — the all-rounder |
| KESTREL | Open-wheeler, teal | Fastest top speed, slow to launch |
| NOVA | GT, violet | Grips hardest, lowest top speed |
| PIXL | Boxy, lime | Quickest off the line, slides widest |

Three laps, four drivers, live positions, lap and best-lap times, a minimap of the whole circuit, and a results table at the flag. Skid marks, tyre smoke and wall sparks stay on the road where you left them.
