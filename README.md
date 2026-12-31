# Snake

The classic Snake in soft colors, for the keyboard and for the phone. Built with React, drawn on a canvas.

Play it: https://krrish41.github.io/Snake-game/

![The board with the snake, the score and the controls](.github/screenshot.png)

## How to play

Eat the fruit. Each one gives a point and makes the snake one cell longer. The game ends when the snake hits a wall or itself, or when it fills the whole board of 16 x 16 cells.

| | Keyboard | Phone |
|---|---|---|
| Steer | Arrow keys or W A S D | Swipe on the board, or the four buttons |
| Start | Any direction, or the space bar | Any direction, or Start |
| Pause | Space bar | Pause |

- Two quick turns are kept and done one after the other, so a fast U-turn works. The snake can't turn straight back.
- The best score is saved in your browser.
- The game pauses when you switch to another tab.

## Run it

You need Node.js 24.

```bash
git clone https://github.com/Krrish41/Snake-game.git
cd Snake-game
npm install
npm run dev
```

Then open http://localhost:5173/.

`npm test` runs the tests for the rules, which are in `src/lib/snakeGame.js`. `npm run build` writes the page to `docs/`, and GitHub Pages serves that folder. Commit it together with the change, GitHub Actions checks that it is up to date.

## Limits

The speed is always the same, and there is no sound.

## License

[MIT](LICENSE)
