/* Neon Snake — core game state and rules (pure logic, no DOM). */
(function (global) {
  'use strict';

  var CONFIG = {
    cols: 24,
    rows: 24,
    startLength: 3,
    baseStepMs: 140,
    minStepMs: 70,
    speedUpPerFood: 4,
    pointsPerFood: 10
  };

  function sameCell(a, b) {
    return a.x === b.x && a.y === b.y;
  }

  function cloneDir(d) {
    return { x: d.x, y: d.y };
  }

  function spawnFood(state, rng) {
    var occupied = Object.create(null);
    for (var i = 0; i < state.snake.length; i++) {
      occupied[state.snake[i].x + ',' + state.snake[i].y] = true;
    }
    var free = [];
    for (var y = 0; y < state.rows; y++) {
      for (var x = 0; x < state.cols; x++) {
        if (!occupied[x + ',' + y]) free.push({ x: x, y: y });
      }
    }
    if (free.length === 0) {
      state.food = null;
      return false;
    }
    var rand = typeof rng === 'function' ? rng() : Math.random();
    var index = Math.min(free.length - 1, Math.floor(rand * free.length));
    state.food = free[index];
    return true;
  }

  function resetGame(state, rng) {
    if (typeof rng === 'function') {
      state.rng = rng;
    } else if (typeof state.rng !== 'function') {
      state.rng = null;
    }
    var cx = Math.floor(state.cols / 2);
    var cy = Math.floor(state.rows / 2);
    var snake = [];
    for (var i = 0; i < CONFIG.startLength; i++) {
      snake.push({ x: cx - i, y: cy });
    }
    state.snake = snake;
    state.dir = { x: 1, y: 0 };
    state.nextDir = { x: 1, y: 0 };
    state.score = 0;
    state.foodsEaten = 0;
    state.stepMs = CONFIG.baseStepMs;
    state.alive = true;
    state.won = false;
    state.paused = false;
    state.started = false;
    spawnFood(state, rng);
    return state;
  }

  function createGame(options) {
    options = options || {};
    var state = {
      cols: options.cols || CONFIG.cols,
      rows: options.rows || CONFIG.rows,
      snake: [],
      dir: { x: 1, y: 0 },
      nextDir: { x: 1, y: 0 },
      food: null,
      score: 0,
      foodsEaten: 0,
      stepMs: CONFIG.baseStepMs,
      alive: true,
      won: false,
      paused: false,
      started: false,
      rng: null
    };
    resetGame(state, options.rng);
    return state;
  }

  /* Queue a direction change; rejects 180-degree reversals. */
  function queueDirection(state, dx, dy) {
    if (!state || !state.alive || state.won) return false;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return false;
    if (dx === -state.dir.x && dy === -state.dir.y) return false;
    if (dx === state.dir.x && dy === state.dir.y) return false;
    state.nextDir = { x: dx, y: dy };
    return true;
  }

  /*
   * Advance the game by one tick.
   * Returns { ate: boolean, dead: boolean, won: boolean, food: {x,y}|null }
   * where `food` is the position that was just eaten (if any).
   */
  function step(state) {
    if (!state || !state.started || state.paused || !state.alive || state.won) {
      return { ate: false, dead: false, won: false, food: null };
    }

    state.dir = cloneDir(state.nextDir);
    var head = {
      x: state.snake[0].x + state.dir.x,
      y: state.snake[0].y + state.dir.y
    };

    /* Wall collision. */
    if (head.x < 0 || head.y < 0 || head.x >= state.cols || head.y >= state.rows) {
      state.alive = false;
      return { ate: false, dead: true, won: false, food: null };
    }

    var eating = state.food !== null && sameCell(head, state.food);
    var ateAt = eating ? { x: state.food.x, y: state.food.y } : null;

    /* Self collision: the tail moves away unless the snake is growing. */
    var checkLength = eating ? state.snake.length : state.snake.length - 1;
    for (var i = 0; i < checkLength; i++) {
      if (sameCell(head, state.snake[i])) {
        state.alive = false;
        return { ate: false, dead: true, won: false, food: null };
      }
    }

    state.snake.unshift(head);
    if (!eating) {
      state.snake.pop();
    } else {
      state.score += CONFIG.pointsPerFood;
      state.foodsEaten += 1;
      state.stepMs = Math.max(
        CONFIG.minStepMs,
        CONFIG.baseStepMs - state.foodsEaten * CONFIG.speedUpPerFood
      );
      if (!spawnFood(state, state.rng)) {
        state.won = true;
        state.food = null;
      }
    }

    return { ate: eating, dead: false, won: state.won, food: ateAt };
  }

  var api = {
    CONFIG: CONFIG,
    createGame: createGame,
    resetGame: resetGame,
    queueDirection: queueDirection,
    step: step,
    spawnFood: spawnFood,
    sameCell: sameCell
  };

  global.NeonSnakeCore = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
