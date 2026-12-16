import './style.css';
import { Game } from './game/game';

const container = document.querySelector<HTMLDivElement>('#app');
if (!container) {
  throw new Error('Missing #app container');
}

const game = new Game(container);
game.start();

// Clean up on HMR / unmount
if (import.meta.hot) {
  import.meta.hot.dispose(() => game.dispose());
}
