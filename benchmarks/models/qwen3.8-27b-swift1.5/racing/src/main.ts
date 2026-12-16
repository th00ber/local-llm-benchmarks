import './style.css';
import { Game } from './Game';

const container = document.getElementById('game');
if (!container) throw new Error('#game container missing');

let game: Game | undefined;
try {
  game = new Game(container);
  (window as unknown as { __game: Game }).__game = game; // test/debug hook
} catch (err) {
  console.error(err);
  const msg = document.createElement('div');
  msg.style.cssText =
    'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#ff9ad5;font-family:monospace;padding:24px;text-align:center';
  msg.textContent = `Failed to start the game:\n${err instanceof Error ? err.message : String(err)}`;
  container.appendChild(msg);
}
