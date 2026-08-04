# Snake

Created by Krrish on 28th March.

**Play it live:** [https://krrish41.github.io/Snake-game/](https://krrish41.github.io/Snake-game/)

## Run

1. Install dependencies with `npm install` if needed.
2. Start the dev server with `npm run dev`.
3. Open the Vite URL. The game loads at the root page.

## GitHub Pages

Set GitHub Pages to:

- Branch: `main`
- Folder: `/docs`

Then the site will load from the built Vite output instead of the raw source files.

## Manual Verification

- Start with `Start`, arrow keys, or `WASD`.
- Confirm the snake moves one cell per tick on the grid.
- Confirm food increases score and snake length.
- Confirm direct reversal is blocked.
- Confirm wall and self collisions end the game.
- Confirm `Pause` and `Resume` preserve state.
- Confirm `Restart` resets score, snake, food, and status text.
