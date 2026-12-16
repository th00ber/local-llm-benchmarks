import { Game } from './game';

const game = new Game();
game.init();

window.addEventListener('resize', () => game.onResize());
