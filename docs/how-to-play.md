# Neon Snake — How to Play

Neon Snake is a small, zero-dependency browser game. Open
[`../game/index.html`](../game/index.html) in any modern browser to play — no
build step or server is required.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | Arrow keys or `WASD` | Swipe |
| Pause / resume | `Space` or `P` | — |
| Restart | `R` or the overlay button | Overlay button |

## Rules

- Guide the snake around the 24×24 grid and eat the pink orbs.
- Each orb is worth **10 points** and makes the snake grow by one segment.
- The snake speeds up slightly with every orb you eat.
- Hitting a wall or your own body ends the run.
- Fill the whole board to win. Your best score is saved in the browser.

## The board

```text
+------------------------+
|                        |
|    @@@@                |
|              o         |
|                        |
|                        |
+------------------------+
  @ snake   o orb   (the border is the wall)
```

## Files and owners

See [`../game/README.md`](../game/README.md) for the file map and owners, and
[`../AGENTS.md`](../AGENTS.md) for the shared module contracts.
