// Draws the game with WebGL: a dark tiled floor, and the snake is the lamp.
// First the light goes into a small map and gets blurred, then the floor reads it, then snake and fruit are drawn on top.

import { BODY, BODY_SHAPE, FLOOR, FOOD, LARGER, SMALLER, SNAKE_HEAD, SPOT_SHAPE, TILE_LIGHT, WHOLE } from "./shaders.js";

const MARGIN = 4; // cells around the board that belong to the map of the light
const LIGHT_PIXELS = 12; // for each cell
const LEVELS = 5;
const EYE_DISTANCE = 17;
const WALL_HEIGHT = 0.42;
const BODY_FIELDS = 8;
const MOST_POINTS = 8200;
export const HALF_WIDTH = 0.37;

// Some browsers draw WebGL on the processor if there is no graphics card. The game would stutter.
function drawsOnProcessor(gl) {
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  const name = gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);
}

export async function createFloor(canvas, firstView) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl || drawsOnProcessor(gl)) {
    throw new Error("no WebGL with a graphics card");
  }

  const exact = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  const programs = await createPrograms(gl, {
    floor: [WHOLE, FLOOR],
    body: [BODY_SHAPE, BODY, { aPlace: 0, aBody: 1 }],
    head: [SPOT_SHAPE, SNAKE_HEAD],
    food: [SPOT_SHAPE, FOOD],
    tileLight: [WHOLE, TILE_LIGHT],
    smaller: [WHOLE, SMALLER],
    larger: [WHOLE, LARGER],
  });
  const tiles = createTexture(gl, gl.NEAREST);
  const empty = gl.createVertexArray();
  const bodyData = new Float32Array(MOST_POINTS * 2 * BODY_FIELDS);
  const bodyBuffer = gl.createBuffer();
  const body = gl.createVertexArray();
  gl.bindVertexArray(body);
  gl.bindBuffer(gl.ARRAY_BUFFER, bodyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, bodyData.byteLength, gl.DYNAMIC_DRAW);
  for (const [at, offset] of [[0, 0], [1, 16]]) {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 4, gl.FLOAT, false, BODY_FIELDS * 4, offset);
  }
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let down = [];
  let up = [];
  let mapFor = "";

  function fitLightMap({ columns, rows }) {
    if (mapFor === `${columns} ${rows}`) {
      return;
    }
    mapFor = `${columns} ${rows}`;
    for (const picture of [...down, ...up]) {
      picture?.remove();
    }
    const width = (columns + 2 * MARGIN) * LIGHT_PIXELS;
    const height = (rows + 2 * MARGIN) * LIGHT_PIXELS;
    const sizes = Array.from({ length: LEVELS }, (_, i) => [Math.ceil(width / 2 ** i), Math.ceil(height / 2 ** i)]);
    down = sizes.map(([w, h]) => createPicture(gl, w, h, exact));
    up = sizes.map(([w, h], i) => (i > 0 && i < LEVELS - 1 ? createPicture(gl, w, h, exact) : null));
  }

  function draw(view) {
    const { stage, box, eye, points, forward, lamp, foods, look, charge, lost } = view;
    const { columns, rows } = stage;
    const { width, height } = canvas;
    fitLightMap(stage);

    gl.bindTexture(gl.TEXTURE_2D, tiles);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, columns, rows, 0, gl.RGBA, gl.FLOAT, stage.tiles);
    const vertices = writeBody(bodyData, 0, points, points.at(-1).along, stage);
    const lostVertices = lost ? writeBody(bodyData, vertices, lost.points, lost.length, stage) : 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, bodyBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, bodyData, 0, (vertices + lostVertices) * BODY_FIELDS);

    const across = columns + 2 * MARGIN;
    const along = rows + 2 * MARGIN;
    const lightMap = [(2 * MARGIN) / across - 1, (2 * MARGIN) / along - 1, 2 / across, 2 / along];
    const screenMap = [(2 * box.left) / width - 1, 1 - (2 * box.top) / height, (2 * box.cell) / width, (-2 * box.cell) / height];
    const pixel = 0.75 / box.cell;

    // The light
    gl.disable(gl.BLEND);
    drawWhole(programs.tileLight, down[0], { uTiles: tiles, uBoard: [columns, rows], uMargin: MARGIN, uSkin: stage.skin });
    gl.enable(gl.BLEND);
    drawThings(down[0], lightMap, 1);
    gl.disable(gl.BLEND);
    for (let i = 1; i < LEVELS; i += 1) {
      drawWhole(programs.smaller, down[i], { uFrom: down[i - 1].texture, uStep: [0.5 / down[i].width, 0.5 / down[i].height] });
    }
    for (let i = LEVELS - 2; i > 0; i -= 1) {
      const from = i === LEVELS - 2 ? down[i + 1] : up[i + 1];
      drawWhole(programs.larger, up[i], {
        uFrom: from.texture, uKeep: down[i].texture, uStep: [0.5 / from.width, 0.5 / from.height], uPart: 0.85,
      });
    }

    // The picture
    drawWhole(programs.floor, null, {
      uTiles: tiles, uNear: down[2].texture, uWide: up[1].texture, uBoard: [columns, rows], uMargin: MARGIN, uEye: eye, uFar: EYE_DISTANCE,
      uWall: WALL_HEIGHT, uBox: [box.left, box.top, box.cell, height], uLamp: lamp,
      uTime: stage.time, uSkin: stage.skin, uGround: stage.ground.kinds, uOrigin: stage.ground.origin,
    });
    gl.enable(gl.BLEND);
    drawThings(null, screenMap, 0);

    function drawThings(target, map, flat) {
      const place = { uMap: map, uEye: eye, uFar: EYE_DISTANCE, uFlat: flat };
      const lights = { uDark: stage.dark, uLight: stage.light, uTime: stage.time, uSkin: stage.skin, uCharge: charge.color, uGhost: charge.ghost };
      gl.bindVertexArray(empty);
      for (const food of foods) {
        programs.food.use(target, {
          ...place, uSpot: [food.x + 0.5, food.y + 0.5, stage.heightAt(food.x, food.y) + 0.35 + look.bob], uForward: [1, 0], uSize: 0.62 * food.size,
          uGrow: food.grow, uPixel: pixel, uTime: stage.time, uKind: food.kind, uColor: food.color, uGlow: food.glow, uFaint: food.faint,
        });
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.bindVertexArray(body);
      if (lostVertices) {
        programs.body.use(target, { ...place, ...lights, uGhost: 0, uRings: [0, 1], uBroken: lost.broken });
        gl.drawArrays(gl.TRIANGLE_STRIP, vertices, lostVertices);
      }
      programs.body.use(target, { ...place, ...lights, uRings: [charge.rings, charge.gap], uBroken: 0 });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, vertices);
      gl.bindVertexArray(empty);
      const head = points[0];
      programs.head.use(target, {
        ...place, ...lights, uSpot: [head.x + 0.5, head.y + 0.5, stage.heightAt(head.x, head.y) + 0.3], uForward: forward, uSize: 1,
        uOpen: look.open, uTongue: look.tongue, uBlink: look.blink, uPixel: pixel,
      });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  function drawWhole(program, target, values) {
    gl.bindVertexArray(empty);
    program.use(target, values);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function resize(width, height) {
    canvas.width = width;
    canvas.height = height;
  }

  // Draws without waiting for the screen, because a covered window gets only one frame each second.
  // Reading a pixel waits until the picture is finished. The first one still prepares something.
  function isTooSlow() {
    const pixel = new Uint8Array(4);
    const times = [0, 1, 2, 3].map(() => {
      const start = performance.now();
      draw(firstView);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return performance.now() - start;
    });
    return Math.min(...times.slice(1)) >= 80;
  }

  if (isTooSlow()) {
    throw new Error("this computer draws it too slowly");
  }
  return { draw, resize };
}

// A band along the line, with two points for each point of the line. It begins at the tail,
// so that the front part lies on top where the snake goes through itself.
function writeBody(data, start, points, length, stage) {
  const count = Math.min(points.length, MOST_POINTS - start / 2);
  const heights = soften(points.map((point) => stage.heightAt(point.x, point.y)));
  for (let i = 0; i < count; i += 1) {
    const point = points[i];
    const before = points[Math.max(0, i - 1)];
    const after = points[Math.min(count - 1, i + 1)];
    const size = Math.hypot(after.x - before.x, after.y - before.y) || 1;
    const side = [-(after.y - before.y) / size, (after.x - before.x) / size];
    const meal = stage.bulgeAt(point.along);
    const half = widthAt(point.along, length) + meal * 0.13;
    const height = heights[i] + 0.22;
    for (const across of [-1, 1]) {
      const at = (start + (count - 1 - i) * 2 + (across > 0 ? 1 : 0)) * BODY_FIELDS;
      data[at] = point.x + 0.5 + side[0] * half * across;
      data[at + 1] = point.y + 0.5 + side[1] * half * across;
      data[at + 2] = height;
      data[at + 3] = across;
      data[at + 4] = point.along;
      data[at + 5] = length ? point.along / length : 0;
      data[at + 6] = meal;
      data[at + 7] = half;
    }
  }
  return count * 2;
}

// A snake is too stiff to follow every edge of the letters.
function soften(heights) {
  const reach = 6;
  const sums = [0];
  heights.forEach((height, i) => sums.push(sums[i] + height));
  return heights.map((_, i) => {
    const from = Math.max(0, i - reach);
    const to = Math.min(heights.length, i + reach + 1);
    return (sums[to] - sums[from]) / (to - from);
  });
}

// Thin behind the head, full in the middle, pointed at the tail.
export function widthAt(along, length) {
  const neck = 0.3 + (HALF_WIDTH - 0.3) * Math.min(1, along / 1.4);
  const tail = Math.min(1, (length - along) / Math.min(2.4, length * 0.6 + 0.01) + 0.1);
  return neck * Math.sin((tail * Math.PI) / 2);
}

// The graphics card prepares all programs at once. Asking for one before it is ready would hold the whole page.
async function createPrograms(gl, sources) {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const programs = Object.entries(sources).map(([name, source]) => [name, startProgram(gl, ...source)]);
  const isReady = ([, program]) => !parallel || gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
  while (!programs.every(isReady)) {
    await new Promise((done) => {
      setTimeout(done, 10);
    });
  }
  return Object.fromEntries(programs.map(([name, program]) => [name, readProgram(gl, program)]));
}

function startProgram(gl, vertex, fragment, places = {}) {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  for (const [name, at] of Object.entries(places)) {
    gl.bindAttribLocation(program, at, name);
  }
  gl.linkProgram(program);
  return program;
}

function readProgram(gl, program) {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader));
    throw new Error([gl.getProgramInfoLog(program), ...logs].join(" "));
  }
  const uniforms = new Map();
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i += 1) {
    const { name, type } = gl.getActiveUniform(program, i);
    uniforms.set(name, { at: gl.getUniformLocation(program, name), type });
  }

  // Draws into a picture, or on the screen if there is none.
  function use(target, values) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null);
    gl.viewport(0, 0, target?.width ?? gl.drawingBufferWidth, target?.height ?? gl.drawingBufferHeight);
    gl.useProgram(program);
    let unit = 0;
    for (const [name, value] of Object.entries(values)) {
      const uniform = uniforms.get(name);
      if (!uniform) {
        continue;
      }
      if (uniform.type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.uniform1i(uniform.at, unit);
        unit += 1;
      } else if (typeof value === "number") {
        gl.uniform1f(uniform.at, value);
      } else {
        gl[`uniform${value.length}fv`](uniform.at, value);
      }
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  return { use };
}

function createTexture(gl, filter) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  return texture;
}

function createPicture(gl, width, height, exact) {
  const texture = createTexture(gl, gl.LINEAR);
  if (exact) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return {
    texture,
    frame,
    width,
    height,
    remove() {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(frame);
    },
  };
}
