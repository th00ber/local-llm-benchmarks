import './style.css';
import { Game } from './game/game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const app = document.getElementById('app')!;

try {
  const game = new Game(canvas);
  game.start();
  (window as unknown as Record<string, unknown>).__game = game;
} catch (err) {
  // surface startup failures visibly instead of a black screen
  app.insertAdjacentHTML(
    'beforeend',
    `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#ffd98a;font-family:system-ui,sans-serif;background:#16102a;text-align:center;padding:2rem;">
      <div>
        <h1 style="letter-spacing:0.2em;">NEON CIRCUIT</h1>
        <p style="margin-top:1rem;">Unable to start the game:</p>
        <p style="margin-top:0.5rem;font-size:0.9rem;">${String(err)}</p>
        <p style="margin-top:0.5rem;font-size:0.8rem;opacity:0.7;">The game needs a WebGL-capable browser.</p>
      </div>
    </div>`,
  );
  console.error(err);
}
