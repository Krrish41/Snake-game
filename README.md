# Snake

Snake on a dark tiled floor, where the snake is the only lamp. Play the classic game, or work through 24 missions that open new snakes and new floors.

Play it: https://krrish41.github.io/Snake-game/

![The glowing snake on the tiled floor, light tiles show the score, and three missions stand below](.github/screenshot.png)

## How to play

Eat the fruit. Each one gives a point and makes the snake one cell longer. The round ends when the snake hits a wall or itself, or when it fills the whole board.

| | Keyboard | Phone |
|---|---|---|
| Steer | Arrow keys or W A S D | Swipe on the board, or the four buttons |
| Start | Any direction, the space bar or Enter | A swipe, or Play |
| Pause and go on | Space bar or Esc | Pause |

- Two quick turns are kept and done one after the other, so a fast U-turn works. The snake can't turn straight back.
- With a mouse you can drag on the board to steer.
- The board fills the window: 15 cells on the shorter side of the board, up to 30 on the longer one. A round keeps its board when the window changes.
- The game pauses when you switch to another tab.

### Classic

Only the fruit, the walls and you. The best score is saved in your browser.

### Missions

Three missions are open at a time, such as "Eat 5 in 20 seconds" or "Light up half of the floor". When all three are done, the snake gets a new skin or the floor changes, and the next three come. You choose among the opened looks at the top of the start screen, also for the classic game. A click on the number of missions shows all 24 and what they open.

After the second fruit, and then after about every fourth one, special food appears for up to ten seconds. Click on one of the four on the start screen: a card says what it does, and the snake comes and shows it.

| Food | What it does |
|---|---|
| Blue shell | Time runs slower for 8 seconds |
| Ghost | The snake can go through itself once |
| Magnet | The fruit rolls towards the snake for 9 seconds |
| Scissors | The last third of the snake falls off |

Glowing rings on the snake show how long the food still works. They go out one after the other. The ghost keeps its rings until you use it.

Finished missions and the chosen look stay in your browser. There is no account.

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
- `src/lib/abilities.js` adds the special food, and `src/lib/missions.js` the 24 missions. Each mission is a counter that looks at every step of a round. Both are plain functions, too.
- `src/lib/demo.js` plays the snake on the start screen, and it knows which food somebody clicked on.
- `src/lib/wardrobe.js` has the colours of all snakes and floors, and what each set of missions opens.
- `src/lib/snakePath.js` turns the cells into a smooth line for the time between two steps.
- `src/scene/play.js` counts the time and connects rules and picture. The speed of the snake doesn't depend on the frame rate.
- `src/scene/floor.js` draws with WebGL, without a library. Snake and food are drawn into a small map of light first. That map is blurred, and every tile reads from it how bright it is and from which side.
- `src/scene/flatFloor.js` draws the same game on a normal canvas.
- React shows the texts and buttons.

## Limits

There is no sound. A larger window has a larger board, so best scores of two devices can't be compared, and missions like "Light up every tile" take longer there.

## License

My code is under the [MIT License](LICENSE). The font is Jersey 20 with a redrawn y and has its own license in `src/fonts/`.
