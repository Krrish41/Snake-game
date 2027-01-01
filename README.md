# Snake

The classic Snake on a dark tiled floor, where the snake is the only lamp. Its light runs over the tiles, and the tiles rise and write your score.

Play it: https://krrish41.github.io/Snake-game/

![The glowing snake lights up the tiles of the floor, light tiles show the score](.github/screenshot.png)

## How to play

Eat the fruit. Each one gives a point and makes the snake one cell longer. The game ends when the snake hits a wall or itself, or when it fills the whole board.

| | Keyboard | Phone |
|---|---|---|
| Steer | Arrow keys or W A S D | Swipe on the board, or the four buttons |
| Start | Any direction, or the space bar | Any direction, or Play |
| Pause and go on | Space bar or Esc | Pause |

- Two quick turns are kept and done one after the other, so a fast U-turn works. The snake can't turn straight back.
- With a mouse you can drag on the board to steer.
- The board fills the window: 15 cells on the shorter side of the board, up to 30 on the longer one. A round keeps its board when the window changes.
- The best score is saved in your browser.
- The game pauses when you switch to another tab.

If your system asks for less motion, the floor stays calm and only the snake moves. Without a graphics card the game draws a simpler, flat floor.

## Run it

You need Node.js 24.

```bash
git clone https://github.com/Krrish41/Snake-game.git
cd Snake-game
npm install
npm run dev
```

Then open http://localhost:5173/.

`npm test` runs the tests. `npm run build` writes the page to `docs/`, and GitHub Pages serves that folder. Commit it together with the change, GitHub Actions checks that it is up to date.

## How the code is organised

- `src/lib/snakeGame.js` has the rules. They move the snake one whole cell every 140 ms and know nothing about the picture.
- `src/lib/snakePath.js` turns the cells into a smooth line for the time between two ticks.
- `src/scene/floor.js` draws with WebGL, without a library. Snake and fruit are drawn into a small map of light first. That map is blurred, and every tile reads from it how bright it is and from which side.
- `src/scene/flatFloor.js` draws the same game on a normal canvas.
- React shows the texts and buttons.

## Limits

The speed is always the same, and there is no sound. A larger window has a larger board, so best scores of two devices can't be compared.

## License

My code is under the [MIT License](LICENSE). The font Jersey 20 has its own license in `src/fonts/`.
