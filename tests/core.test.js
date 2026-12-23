'use strict';

const assert = require('assert');
const Core = require('../game/js/core.js');

const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

function makeStartedGame(options) {
  const state = Core.createGame(options);
  state.started = true;
  return state;
}

test('createGame initializes valid default state', () => {
  const state = Core.createGame({ rng: () => 0 });
  assert.strictEqual(state.cols, Core.CONFIG.cols);
  assert.strictEqual(state.rows, Core.CONFIG.rows);
  assert.strictEqual(state.snake.length, Core.CONFIG.startLength);
  assert.deepStrictEqual(state.dir, { x: 1, y: 0 });
  assert.deepStrictEqual(state.nextDir, { x: 1, y: 0 });
  assert.strictEqual(state.score, 0);
  assert.strictEqual(state.foodsEaten, 0);
  assert.strictEqual(state.stepMs, Core.CONFIG.baseStepMs);
  assert.strictEqual(state.alive, true);
  assert.strictEqual(state.won, false);
  assert.strictEqual(state.paused, false);
  assert.strictEqual(state.started, false);
  assert.ok(state.food !== null);
  assert.ok(!state.snake.some((seg) => Core.sameCell(seg, state.food)));
});

test('step is a no-op before start, while paused, dead, or won', () => {
  const idle = Core.createGame();
  const initialHead = { ...idle.snake[0] };
  assert.deepStrictEqual(Core.step(idle), { ate: false, dead: false, won: false, food: null });
  assert.deepStrictEqual(idle.snake[0], initialHead);

  const paused = makeStartedGame();
  paused.paused = true;
  assert.deepStrictEqual(Core.step(paused), { ate: false, dead: false, won: false, food: null });
  assert.deepStrictEqual(paused.snake[0], initialHead);

  const dead = makeStartedGame();
  dead.alive = false;
  assert.deepStrictEqual(Core.step(dead), { ate: false, dead: false, won: false, food: null });

  const won = makeStartedGame();
  won.won = true;
  assert.deepStrictEqual(Core.step(won), { ate: false, dead: false, won: false, food: null });
});

test('movement advances head and shifts tail in all four directions', () => {
  const state = makeStartedGame();
  state.food = { x: 0, y: 0 };

  const start = { ...state.snake[0] };
  Core.step(state);
  assert.deepStrictEqual(state.snake[0], { x: start.x + 1, y: start.y });
  assert.strictEqual(state.snake.length, Core.CONFIG.startLength);

  assert.strictEqual(Core.queueDirection(state, 0, 1), true);
  Core.step(state);
  assert.deepStrictEqual(state.snake[0], { x: start.x + 1, y: start.y + 1 });

  assert.strictEqual(Core.queueDirection(state, -1, 0), true);
  Core.step(state);
  assert.deepStrictEqual(state.snake[0], { x: start.x, y: start.y + 1 });

  assert.strictEqual(Core.queueDirection(state, 0, -1), true);
  Core.step(state);
  assert.deepStrictEqual(state.snake[0], { x: start.x, y: start.y });
  assert.strictEqual(state.snake.length, Core.CONFIG.startLength);
});

test('eating grows snake, increments score, speeds up, and respawns food off snake', () => {
  const state = makeStartedGame();
  const foodPos = { x: state.snake[0].x + 1, y: state.snake[0].y };
  state.food = { ...foodPos };

  const res = Core.step(state);
  assert.deepStrictEqual(res, { ate: true, dead: false, won: false, food: foodPos });
  assert.strictEqual(state.snake.length, Core.CONFIG.startLength + 1);
  assert.deepStrictEqual(state.snake[0], foodPos);
  assert.strictEqual(state.score, Core.CONFIG.pointsPerFood);
  assert.strictEqual(state.foodsEaten, 1);
  assert.strictEqual(state.stepMs, Core.CONFIG.baseStepMs - Core.CONFIG.speedUpPerFood);
  assert.ok(state.food !== null);
  assert.ok(!state.snake.some((seg) => Core.sameCell(seg, state.food)));
});

test('speedup clamps at CONFIG.minStepMs', () => {
  const state = makeStartedGame();
  const needed = Math.ceil(
    (Core.CONFIG.baseStepMs - Core.CONFIG.minStepMs) / Core.CONFIG.speedUpPerFood
  ) + 3;

  for (let i = 0; i < needed; i++) {
    state.food = { x: state.snake[0].x + 1, y: state.snake[0].y };
    if (state.food.x >= state.cols) {
      state.snake = [
        { x: 2, y: 2 },
        { x: 1, y: 2 },
        { x: 0, y: 2 }
      ];
      state.dir = { x: 1, y: 0 };
      state.nextDir = { x: 1, y: 0 };
      state.food = { x: 3, y: 2 };
    }
    const res = Core.step(state);
    assert.strictEqual(res.ate, true);
    assert.strictEqual(res.dead, false);
  }

  assert.strictEqual(state.stepMs, Core.CONFIG.minStepMs);
});

test('queueDirection rejects 180-degree reversals, same direction, and invalid vectors', () => {
  const state = makeStartedGame();
  // Currently facing right (1, 0)
  assert.strictEqual(Core.queueDirection(state, -1, 0), false);
  assert.strictEqual(Core.queueDirection(state, 1, 0), false);
  assert.strictEqual(Core.queueDirection(state, 1, 1), false);
  assert.strictEqual(Core.queueDirection(state, 0, 0), false);
  assert.strictEqual(Core.queueDirection(state, 2, 0), false);
  assert.deepStrictEqual(state.nextDir, { x: 1, y: 0 });

  // Valid turn followed by attempted reversal against current dir stays rejected
  assert.strictEqual(Core.queueDirection(state, 0, -1), true);
  assert.deepStrictEqual(state.nextDir, { x: 0, y: -1 });
  assert.strictEqual(Core.queueDirection(state, -1, 0), false);
  assert.deepStrictEqual(state.nextDir, { x: 0, y: -1 });

  // Dead or won states reject direction changes
  state.alive = false;
  assert.strictEqual(Core.queueDirection(state, 0, 1), false);
  state.alive = true;
  state.won = true;
  assert.strictEqual(Core.queueDirection(state, 0, 1), false);
  assert.strictEqual(Core.queueDirection(null, 0, 1), false);
});

test('wall collisions end the game on all four edges', () => {
  const cases = [
    { head: { x: 0, y: 2 }, dir: { x: -1, y: 0 } },
    { head: { x: 5, y: 2 }, dir: { x: 1, y: 0 } },
    { head: { x: 2, y: 0 }, dir: { x: 0, y: -1 } },
    { head: { x: 2, y: 5 }, dir: { x: 0, y: 1 } }
  ];

  for (const c of cases) {
    const state = makeStartedGame({ cols: 6, rows: 6 });
    state.snake = [
      { ...c.head },
      { x: c.head.x - c.dir.x, y: c.head.y - c.dir.y }
    ];
    state.dir = { ...c.dir };
    state.nextDir = { ...c.dir };
    state.food = { x: 3, y: 3 };

    const res = Core.step(state);
    assert.deepStrictEqual(res, { ate: false, dead: true, won: false, food: null });
    assert.strictEqual(state.alive, false);
  }
});

test('self collision ends the game when head hits body', () => {
  const state = makeStartedGame({ cols: 8, rows: 8 });
  // Head at (2, 2) turning right into body segment at (3, 2).
  state.snake = [
    { x: 2, y: 2 },
    { x: 2, y: 3 },
    { x: 3, y: 3 },
    { x: 3, y: 2 },
    { x: 3, y: 1 }
  ];
  state.dir = { x: 0, y: -1 };
  state.nextDir = { x: 1, y: 0 };
  state.food = { x: 0, y: 0 };

  const res = Core.step(state);
  assert.deepStrictEqual(res, { ate: false, dead: true, won: false, food: null });
  assert.strictEqual(state.alive, false);
});

test('moving into the tail cell without eating is allowed', () => {
  const state = makeStartedGame({ cols: 6, rows: 6 });
  state.snake = [
    { x: 2, y: 2 },
    { x: 2, y: 3 },
    { x: 3, y: 3 },
    { x: 3, y: 2 }
  ];
  state.dir = { x: 0, y: -1 };
  state.nextDir = { x: 1, y: 0 };
  state.food = { x: 0, y: 0 };

  const res = Core.step(state);
  assert.deepStrictEqual(res, { ate: false, dead: false, won: false, food: null });
  assert.strictEqual(state.alive, true);
  assert.deepStrictEqual(state.snake[0], { x: 3, y: 2 });
});

test('moving into the tail cell while eating counts as self collision', () => {
  const state = makeStartedGame({ cols: 6, rows: 6 });
  state.snake = [
    { x: 2, y: 2 },
    { x: 2, y: 3 },
    { x: 3, y: 3 },
    { x: 3, y: 2 }
  ];
  state.dir = { x: 0, y: -1 };
  state.nextDir = { x: 1, y: 0 };
  state.food = { x: 3, y: 2 };

  const res = Core.step(state);
  assert.deepStrictEqual(res, { ate: false, dead: true, won: false, food: null });
  assert.strictEqual(state.alive, false);
});

test('filling the entire board wins the game', () => {
  const state = makeStartedGame({ cols: 2, rows: 2 });
  state.snake = [
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 }
  ];
  state.dir = { x: 0, y: -1 };
  state.nextDir = { x: 1, y: 0 };
  state.food = { x: 1, y: 0 };

  const res = Core.step(state);
  assert.deepStrictEqual(res, { ate: true, dead: false, won: true, food: { x: 1, y: 0 } });
  assert.strictEqual(state.won, true);
  assert.strictEqual(state.alive, true);
  assert.strictEqual(state.food, null);
  assert.strictEqual(state.snake.length, 4);
});

test('spawnFood returns false when board is completely occupied', () => {
  const state = makeStartedGame({ cols: 2, rows: 2 });
  state.snake = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 }
  ];
  assert.strictEqual(Core.spawnFood(state), false);
  assert.strictEqual(state.food, null);
});

test('resetGame restores initial state cleanly', () => {
  const state = makeStartedGame();
  state.score = 120;
  state.foodsEaten = 12;
  state.stepMs = 70;
  state.alive = false;
  state.won = true;
  state.paused = true;

  Core.resetGame(state, () => 0.5);
  assert.strictEqual(state.score, 0);
  assert.strictEqual(state.foodsEaten, 0);
  assert.strictEqual(state.stepMs, Core.CONFIG.baseStepMs);
  assert.strictEqual(state.alive, true);
  assert.strictEqual(state.won, false);
  assert.strictEqual(state.paused, false);
  assert.strictEqual(state.started, false);
  assert.strictEqual(state.snake.length, Core.CONFIG.startLength);
  assert.deepStrictEqual(state.dir, { x: 1, y: 0 });
  assert.ok(state.food !== null);
  assert.ok(!state.snake.some((seg) => Core.sameCell(seg, state.food)));
});

let passed = 0;
for (const t of tests) {
  try {
    t.fn();
    passed += 1;
    console.log('PASS:', t.name);
  } catch (err) {
    console.error('FAIL:', t.name);
    console.error(err && err.stack ? err.stack : err);
    process.exitCode = 1;
  }
}

console.log(`\n${passed}/${tests.length} core tests passed.`);
