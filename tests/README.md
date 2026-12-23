# Neon Snake Tests & QA

Zero-dependency Node.js tests for `game/js/core.js` and `game/js/audio.js`, plus a short manual QA checklist.

## Running the tests

From the repository root (requires Node.js):

```bash
node tests/core.test.js
node tests/audio.test.js
```

What is covered:
- `tests/core.test.js`: initial state, idle/paused/dead/won no-ops, 4-direction movement, eating/growth/score/speedup, `minStepMs` clamp, 180-degree reversal and invalid vector rejection, wall collisions on all 4 edges, self collision, tail-chasing allowed vs. eating-into-tail collision, full-board win condition, `spawnFood` full-board handling, and `resetGame`.
- `tests/audio.test.js`: public API contract (`play`, `setEnabled`, `isEnabled`), `start`/`eat`/`crash`/`win` oscillator scheduling and cleanup, unknown sound names, missing/throwing `AudioContext`, `localStorage` mute persistence, blocked `localStorage`, and suspended `AudioContext.resume()` rejection handling.

## Manual QA checklist

Open `game/index.html` in a browser (or the deployed GitHub Pages build) and verify:

- [ ] **Keyboard controls:** Arrow keys and `WASD` steer up, down, left, right without scrolling the page. Immediate 180-degree reversal is ignored.
- [ ] **Touch controls:** Swiping in all 4 directions on a touch device (or mobile DevTools emulation) turns the snake. Short taps (< 24px) are ignored.
- [ ] **Pause & resume:** `Space`, `Enter`, or `P` pauses during active play and shows the Pause overlay; pressing again (or clicking `Resume`) resumes without a giant jump in snake position. Switching browser tabs auto-pauses.
- [ ] **Restart:** Pressing `R` during gameplay, or clicking `Play Again` / pressing `Space` / `Enter` on Game Over or Win, resets score, snake length, speed, and particles cleanly.
- [ ] **High score:** Eating food updates the HUD score and live Best value. After Game Over, reloading the page preserves the Best score from `localStorage`.
- [ ] **Audio & mute:** `Start`, `eat`, `crash`, and `win` sounds play cleanly with no console errors. Toggling `Sound: On` / `Sound: Off` persists across page reloads.
- [ ] **Win & Game Over states:** Wall collision and self collision end the run and trigger the crash sound + overlay. No console errors when `AudioContext` or `localStorage` is unavailable/blocked.
