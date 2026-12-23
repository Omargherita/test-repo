/* Neon Snake — bootstrap, input, HUD, and game loop. */
(function (global) {
  'use strict';

  var Core = global.NeonSnakeCore;
  var Render = global.NeonSnakeRender;
  var Audio = global.NeonSnakeAudio;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('score');
  var highEl = document.getElementById('high-score');
  var overlay = document.getElementById('overlay');
  var overlayTitle = document.getElementById('overlay-title');
  var overlayText = document.getElementById('overlay-text');
  var overlayButton = document.getElementById('overlay-button');
  var soundButton = document.getElementById('sound-toggle');

  var HIGH_KEY = 'neon-snake-high-score';
  var LOGICAL_SIZE = 600;

  var state = Core.createGame();
  var running = false;
  var accumulator = 0;
  var lastFrame = 0;
  var elapsed = 0;
  var highScore = readHighScore();

  function readHighScore() {
    try {
      var raw = global.localStorage.getItem(HIGH_KEY);
      var value = parseInt(raw, 10);
      return isNaN(value) || value < 0 ? 0 : value;
    } catch (err) {
      return 0;
    }
  }

  function writeHighScore(value) {
    try {
      global.localStorage.setItem(HIGH_KEY, String(value));
    } catch (err) {
      /* Storage can be blocked; keep going. */
    }
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    highEl.textContent = String(highScore);
    var high = Math.max(highScore, state.score);
    highEl.textContent = String(high);
  }

  function showOverlay(title, text, buttonLabel) {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    overlayButton.textContent = buttonLabel;
    overlay.classList.remove('hidden');
  }

  function hideOverlay() {
    overlay.classList.add('hidden');
  }

  function startGame() {
    state = Core.createGame();
    running = true;
    accumulator = 0;
    lastFrame = 0;
    state.started = true;
    Render.resetParticles();
    hideOverlay();
    updateHud();
    Audio.play('start');
  }

  function togglePause() {
    if (!running || !state.alive || state.won || !state.started) return;
    state.paused = !state.paused;
    if (state.paused) {
      showOverlay('Paused', 'Press Space or P to resume', 'Resume');
    } else {
      hideOverlay();
      lastFrame = 0;
    }
  }

  function endGame(won) {
    running = false;
    if (state.score > highScore) {
      highScore = state.score;
      writeHighScore(highScore);
    }
    updateHud();
    if (won) {
      showOverlay('You Win!', 'Perfect board! Final score: ' + state.score, 'Play Again');
      Audio.play('win');
    } else {
      showOverlay('Game Over', 'Score: ' + state.score + '  •  Best: ' + highScore, 'Play Again');
      Audio.play('crash');
    }
  }

  function setDirection(dx, dy) {
    if (!running || !state.alive || state.won || state.paused) return;
    Core.queueDirection(state, dx, dy);
  }

  function handleKey(event) {
    var key = event.key;
    var lower = key.toLowerCase();

    if (key === 'ArrowUp' || lower === 'w') {
      event.preventDefault();
      setDirection(0, -1);
    } else if (key === 'ArrowDown' || lower === 's') {
      event.preventDefault();
      setDirection(0, 1);
    } else if (key === 'ArrowLeft' || lower === 'a') {
      event.preventDefault();
      setDirection(-1, 0);
    } else if (key === 'ArrowRight' || lower === 'd') {
      event.preventDefault();
      setDirection(1, 0);
    } else if (key === ' ' || key === 'Enter') {
      event.preventDefault();
      if (!running || !state.alive || state.won) {
        startGame();
      } else {
        togglePause();
      }
    } else if (lower === 'p') {
      togglePause();
    } else if (lower === 'r') {
      startGame();
    }
  }

  function setupTouch() {
    var startX = 0;
    var startY = 0;
    var tracking = false;

    canvas.addEventListener('touchstart', function (event) {
      if (event.touches.length !== 1) return;
      tracking = true;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    }, { passive: true });

    canvas.addEventListener('touchend', function (event) {
      if (!tracking) return;
      tracking = false;
      var touch = event.changedTouches[0];
      var dx = touch.clientX - startX;
      var dy = touch.clientY - startY;
      var absX = Math.abs(dx);
      var absY = Math.abs(dy);
      if (Math.max(absX, absY) < 24) return;
      if (absX > absY) {
        setDirection(dx > 0 ? 1 : -1, 0);
      } else {
        setDirection(0, dy > 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  function resizeCanvas() {
    var dpr = global.devicePixelRatio || 1;
    canvas.width = Math.round(LOGICAL_SIZE * dpr);
    canvas.height = Math.round(LOGICAL_SIZE * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function frame(timestamp) {
    global.requestAnimationFrame(frame);
    if (!lastFrame) lastFrame = timestamp;
    var dt = timestamp - lastFrame;
    lastFrame = timestamp;
    if (dt < 0 || dt > 250) dt = 16;
    elapsed += dt;

    if (running && state.started && state.alive && !state.paused && !state.won) {
      accumulator += dt;
      while (accumulator >= state.stepMs && state.alive && !state.won) {
        accumulator -= state.stepMs;
        var result = Core.step(state);
        if (result.ate && result.food) {
          Render.spawnBurst(result.food.x, result.food.y, '#ff5c9e');
          Audio.play('eat');
          updateHud();
        }
        if (result.dead) {
          endGame(false);
        } else if (result.won) {
          endGame(true);
        }
      }
    }

    Render.draw(ctx, state, elapsed);
  }

  function updateSoundButton() {
    soundButton.textContent = Audio.isEnabled() ? 'Sound: On' : 'Sound: Off';
    soundButton.setAttribute('aria-pressed', String(Audio.isEnabled()));
  }

  overlayButton.addEventListener('click', function () {
    if (state.started && state.alive && !state.won && state.paused) {
      togglePause();
    } else {
      startGame();
    }
  });

  soundButton.addEventListener('click', function () {
    Audio.setEnabled(!Audio.isEnabled());
    updateSoundButton();
    if (Audio.isEnabled()) Audio.play('eat');
  });

  global.addEventListener('keydown', handleKey);
  global.addEventListener('resize', resizeCanvas);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && running && state.alive && !state.paused && !state.won) {
      togglePause();
    }
  });

  setupTouch();
  resizeCanvas();
  updateSoundButton();
  updateHud();
  showOverlay('Neon Snake', 'Arrow keys or WASD to move • Space to pause', 'Start Game');
  global.requestAnimationFrame(frame);
})(window);
