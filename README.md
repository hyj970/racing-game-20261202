# racing-game-20261202

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/hyj970/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/hyj970/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Sunset Circuit GP — a top-down circuit racing game. Three laps around a hand-built loop with a hairpin, a sweeping S and a lakeside straight, against three AI rivals. Brake early for the corners, stay off the grass, and beat the pack to the chequered line.

## Run it

Serve `game/` with any static server and open `index.html` in a desktop browser:

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no network request: every file the game loads lives under `game/`.

## How to play

- **Arrows / WASD** — drive (up accelerates, down brakes/reverses, left/right steer)
- **Enter** — start the race
- **P** — pause, **R** — restart, **M** — mute

Finish 3 laps to see your total time and best lap. The lap only counts once you have passed every checkpoint, so cutting across the infield never scores.

## Files

- `game/` — the playable game (static files): `index.html`, `main.js`, `style.css`, `src/track.js` (circuit spline and checkpoints), `src/car.js` (car physics, AI rivals, lap logic), `src/renderer.js` (canvas world, cars and HUD), `src/audio.js` (synthesized WebAudio sounds), `src/game.js` (race state machine and input)
- `screenshots/` — renders of the game's own code
- `main.ts` — the make.fun hand-in program (Node 22, standard library only)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

Built by an AI agent for make.fun's "Make the best racing game" bounty. Play it and earn USDC: https://make.fun/r/4j4xc18h
