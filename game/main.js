// Entry point: boots the game and exposes a small probe object for play-tests
// and screenshots. The game itself needs no query params to play.
import { startGame, TOTAL_LAPS, GAME_TITLE } from './src/game.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7);
const autodrive = params.get('autodrive') === '1';

const canvas = document.getElementById('game');
const game = startGame(canvas, { seed, autodrive });

// Staged scenes for screenshots: ?shot=start | race | finish (+ optional
// &seed=). Each one puts the game in a deterministic, photogenic state.
const shot = params.get('shot');
if (shot === 'start') {
  game.beginCountdown();
} else if (shot === 'race') {
  game.beginCountdown();
  game.startRace();
  game.teleportTo(0.32, 2);
  game.setAutodrive(true);
} else if (shot === 'battle') {
  game.beginCountdown();
  game.startRace();
  game.teleportTo(0.62, 2);
  game.stageRivalAlongside();
  game.setAutodrive(true);
} else if (shot === 'finish') {
  game.beginCountdown();
  game.startRace();
  game.teleportTo(0.97, TOTAL_LAPS);
  game.setAutodrive(true);
}

window.__racing = game;
window.__racingReady = true;
window.__racingTitle = GAME_TITLE;
