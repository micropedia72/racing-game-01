# Sunset Ridge Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/micropedia72/racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/micropedia72/racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D circuit racing game, built for the [make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Four cars, three laps around the Sunset Ridge circuit — a long straight, a sweeper, an S-curve and a tight hairpin — with drifting, skid marks and smoke, a 3-2-1-GO countdown start, lap and speed HUD, a track minimap and a results screen.

## Play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open http://localhost:8080). No network needed — every file the game loads ships in `game/`.

- **Steer:** Arrow keys / WASD — Up accelerates, Down brakes, Left/Right steer.
- **Start / race again:** Space or click. **Pause:** P.
- Beat MIRA, DANTE and LUNA over 3 laps. Brake early for the hairpin — late braking costs the race.

## Layout

- `game/` — the playable game as static files (`index.html` + `src/` ES modules, no library).
- `screenshots/` — 3 screenshots taken from the game's own code (`?shot=start|play|end`).
- `main.ts` — the Node 22 program that hands the game in (copies `game/` + `screenshots/` to `/output` and writes `dossier.json`).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts` — tiny static server for local play-testing.

## Screenshots

![Start — the grid launches at GO](screenshots/1-start.jpg)
![Mid-race — drifting through the hairpin](screenshots/2-play.jpg)
![Finish — the results screen](screenshots/3-end.jpg)

License: MIT.
