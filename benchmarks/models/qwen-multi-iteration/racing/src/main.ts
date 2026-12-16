import './style.css';
import { Game } from './game/game';
import { Hud } from './game/hud';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud');

if (!canvas || !hudRoot) {
  document.body.innerHTML = '<p style="color:#fff;padding:2rem">Missing #game-canvas or #hud in index.html</p>';
  throw new Error('Game DOM elements not found');
}

const hud = new Hud(hudRoot);
const game = new Game(canvas, hud);

// Debug / automation hook (harmless in production).
const w = window as unknown as {
  __game: Game;
  __steerHint: () => number;
  __speedHint: () => number;
};
w.__game = game;
w.__steerHint = () => game.steerHint();
w.__speedHint = () => game.speedHint();

const onResize = () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  game.resize(w, h);
};
window.addEventListener('resize', onResize);

game.start();

window.addEventListener('beforeunload', () => {
  window.removeEventListener('resize', onResize);
  game.dispose();
});
