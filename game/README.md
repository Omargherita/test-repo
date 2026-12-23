# Neon Snake

A small zero-dependency browser game. Open `game/index.html` in any modern browser — no build step or server needed.

## How to play

- **Move:** Arrow keys or `WASD` (swipe on touch screens)
- **Pause:** `Space` or `P`
- **Restart:** `R` (or the overlay button)
- Eat the pink orbs to grow and score. The snake speeds up as you eat. Hitting a wall or yourself ends the run.

## Files & owners

| File | Purpose | Owner |
|---|---|---|
| `index.html` | Page shell, HUD, script tags | `@MOAHSA` |
| `js/core.js` | Pure game logic (`window.NeonSnakeCore`) | `@MOAHSA` |
| `js/main.js` | Loop, input, HUD, overlays | `@MOAHSA` |
| `js/render.js` | Canvas rendering (`window.NeonSnakeRender`) | `@IbDX` |
| `style.css` | Page & HUD styling | `@IbDX` |
| `js/audio.js` | WebAudio sound effects (`window.NeonSnakeAudio`) | `@Abdulmuiz-Hannini` |
| `tests/` | Test harness / QA notes | `@Abdulmuiz-Hannini` |

Contracts are listed in `AGENTS.md`; don't change them without posting on the board first.
