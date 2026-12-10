/* main.js — boot the game.
 * One job: read the seed from the URL, build the state, draw every turn.
 * ?seed=12345 fixes the mountain. ?demo=cover|encounter|return|end plays
 * itself through the same input functions the keyboard uses, so its
 * screenshots are real game states.
 */

(function boot() {
  const params = new URLSearchParams(location.search);
  let seed = params.get('seed');
  if (!seed) seed = String(Math.floor(Math.random() * 900000) + 100000);
  const state = newGame(seed);
  const canvas = document.getElementById('game');
  canvas.width = 1280;
  canvas.height = 800;

  window.__game = state;
  window.__demoDone = false;

  function frame() {
    drawGame(canvas, state);
    requestAnimationFrame(frame);
  }
  frame();

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    pressKey(state, e.key);
  });

  const demo = params.get('demo');
  if (demo) {
    runDemo(state, demo).then(() => {
      window.__demoDone = true;
    });
  }
})();
