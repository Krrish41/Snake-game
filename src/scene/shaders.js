// The programs for the graphics card. Positions are in cells, from the upper left corner of the board.

import { FIELDS, SNAKES } from "../lib/wardrobe.js";

const vec3 = (color) => `vec3(${color.map((part) => part.toFixed(3)).join(", ")})`;
const list = (name, colors) => `const vec3 ${name}[${colors.length}] = vec3[${colors.length}](${colors.map(vec3).join(", ")});`;

const HEAD = `#version 300 es
precision highp float;
`;
const COLORS = `
${list("HEADS", SNAKES.map(({ head }) => head))}
${list("TAILS", SNAKES.map(({ tail }) => tail))}
${list("TRAILS", SNAKES.map(({ trail, tail }) => trail ?? tail))}
const vec3 FRUIT = vec3(1.0, 0.2, 0.07);
const vec3 CREAM = vec3(1.0, 0.9, 0.62);
float hash1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
`;

export const WHOLE = `${HEAD}
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

// Moves a place on the board to the screen, or into the map of the light if uFlat is 1.
const PLACE = `
uniform vec4 uMap; // offset and scale
uniform vec2 uEye;
uniform float uFar, uFlat;
vec4 place(vec2 at, float height) {
  vec2 seen = uEye + (at - uEye) * mix(uFar / (uFar - height), 1.0, uFlat);
  return vec4(seen * uMap.zw + uMap.xy, 0.0, 1.0);
}`;

export const BODY_SHAPE = `${HEAD}
in vec4 aPlace; // x, y, height, across
in vec4 aBody;  // distance from the head, share of the length, meal, half width
out float vAcross;
out vec4 vBody;
${PLACE}
void main() {
  gl_Position = place(aPlace.xy, aPlace.z);
  vAcross = aPlace.w;
  vBody = aBody;
}`;

export const BODY = `${HEAD}
in float vAcross;
in vec4 vBody;
out vec4 color;
uniform float uFlat, uDark, uLight, uTime;
uniform vec3 uSkin;    // the old skin, the new one, and where the border between them is
uniform vec3 uCharge;  // colour of the special food that works
uniform vec2 uRings;   // how many rings are alight, and how far they are apart
uniform float uGhost;  // 1 if one can look through the snake
uniform float uBroken; // from 0 to 1 while a part that was cut off falls to pieces
${COLORS}

// What a skin looks like at one place: its colour, how much light it gives, and where it has holes.
void wear(int skin, float along, float share, out vec3 base, out float glow, out float there) {
  base = mix(HEADS[skin], TAILS[skin], smoothstep(0.0, 1.0, share));
  glow = 1.0;
  there = 1.0;
  if (skin == 1) { // coral snake: cream, black, coral, black
    float at = fract(along / 2.8);
    float coral = smoothstep(0.38, 0.4, at) * smoothstep(0.98, 0.96, at);
    float black = max(smoothstep(0.05, 0.03, abs(at - 0.36)), smoothstep(0.05, 0.03, abs(at - 0.97)));
    base = mix(mix(HEADS[1], TAILS[1], coral), vec3(0.02, 0.02, 0.025), black);
    glow = 1.0 - black;
  } else if (skin == 2) { // electric eel: pulses run to the tail
    float pulse = pow(0.5 + 0.5 * sin(along * 1.5 - uTime * 9.0), 7.0);
    base = mix(base, vec3(0.75, 1.0, 1.0), pulse * 0.8);
    glow = 0.65 + 1.5 * pulse;
  } else if (skin == 3) { // gold: a glint runs over it
    float glint = smoothstep(0.35, 0.0, abs(fract(along * 0.11 - uTime * 0.32) - 0.5) * 9.0 - 0.1);
    base = mix(base, vec3(1.0, 0.95, 0.72), glint * 0.7);
  } else if (skin == 4) { // fireflies: points that go on and off
    float place = along / 0.5;
    float n = floor(place);
    vec2 d = vec2((fract(place) - 0.5) * 0.5, (vAcross - (hash1(n) - 0.5) * 1.1) * vBody.w);
    float on = pow(0.5 + 0.5 * sin(uTime * (1.3 + hash1(n + 7.0) * 1.6) + hash1(n + 3.0) * 6.28), 2.0);
    float point = smoothstep(0.13, 0.05, length(d)) * (0.15 + 0.85 * on);
    base = mix(vec3(0.075, 0.13, 0.085), HEADS[4] * 1.5, point);
    glow = point * 3.4 + 0.05;
  } else if (skin == 5) { // bones: a spine with ribs in a dark, glassy skin
    float spine = smoothstep(0.27, 0.2, abs(vAcross) + 0.06 * cos(along * 25.1));
    float rib = smoothstep(0.34, 0.24, abs(fract(along / 0.44 - abs(vAcross) * 0.55) - 0.5)) * smoothstep(0.86, 0.72, share) * smoothstep(1.0, 0.93, abs(vAcross));
    float bone = max(spine, rib);
    base = mix(vec3(0.012, 0.02, 0.03), base, bone);
    there = 0.72 + 0.28 * bone;
    glow = bone * 0.95;
  }
}

void main() {
  float along = vBody.x;
  float lit = smoothstep(uDark - 0.6, uDark + 0.6, along) * uLight;
  int skin = int(along < uSkin.z ? uSkin.y : uSkin.x);
  vec3 base;
  float glow, there;
  wear(skin, along, vBody.y, base, glow, there);
  base = mix(base, FRUIT, vBody.z * 0.85);

  // A new skin has a bright edge while it moves along.
  float edge = smoothstep(0.55, 0.0, abs(along - uSkin.z));
  base = mix(base, CREAM, edge);
  glow += edge * 2.0;

  // The rings go out from the tail to the head.
  float slot = (along - 0.62) / uRings.y;
  float ring = smoothstep(0.46, 0.3, abs(fract(slot) - 0.5)) * clamp(uRings.x - floor(slot), 0.0, 1.0) * step(0.0, slot);
  base = mix(base, uCharge, ring);
  glow = mix(glow, 1.9, ring);
  there = max(there, ring);

  float whole = 1.0 - smoothstep(0.5 - uBroken * 0.52, 0.54 - uBroken * 0.52, abs(fract(along) - 0.5));
  there *= mix(1.0, whole, step(0.001, uBroken));
  lit *= 1.0 - uBroken;

  if (uFlat > 0.5) {
    color = vec4(base * lit * glow * (2.3 - 0.9 * vBody.y + vBody.z * 1.6) * (1.0 - 0.45 * uGhost), 1.0);
    return;
  }
  float inside = smoothstep(0.0, fwidth(vAcross) * 1.6, 1.0 - abs(vAcross));
  float high = sqrt(max(0.0, 1.0 - vAcross * vAcross));

  // Scales: rows of diamonds that lie around the tube.
  float around = asin(clamp(vAcross, -1.0, 1.0)) * 1.9;
  vec2 grid = vec2(along * 2.6 + around, along * 2.6 - around);
  vec2 cell = abs(fract(grid) - 0.5);
  float line = smoothstep(0.36, 0.49, max(cell.x, cell.y)) * (skin == 5 ? 0.0 : 1.0);
  float centre = 1.0 - smoothstep(0.0, 0.42, length(cell));

  vec3 c = base * (0.24 + 1.25 * pow(high, 1.4));
  c *= 1.0 - 0.5 * line * high;
  c += base * centre * 0.35 * high;
  c += vec3(1.0, 1.0, 0.85) * smoothstep(0.26, 0.0, abs(vAcross + 0.34)) * (skin == 3 ? 0.6 : 0.28) * (1.0 - line);
  c += uCharge * ring * 0.55 * high;
  c = mix(vec3(0.05, 0.075, 0.07) * (0.3 + high) * (1.0 - 0.5 * line), c, lit);

  // A ghost is only an outline with a pale inside.
  float rim = pow(abs(vAcross), 3.0);
  float solid = mix(1.0, 0.2 + 0.65 * max(rim, ring * 0.8), uGhost);
  c = mix(c, c * 0.5 + uCharge * (0.25 + 0.6 * rim) * lit, uGhost);
  color = vec4(c, 1.0) * inside * there * solid;
}`;

// A square around one place, for the head and the fruit.
export const SPOT_SHAPE = `${HEAD}
out vec2 vAt;
uniform vec3 uSpot;
uniform vec2 uForward;
uniform float uSize;
${PLACE}
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vAt = corner * uSize;
  gl_Position = place(uSpot.xy + uForward * vAt.x + vec2(-uForward.y, uForward.x) * vAt.y, uSpot.z);
}`;

export const SNAKE_HEAD = `${HEAD}
in vec2 vAt;
out vec4 color;
uniform float uFlat, uDark, uLight, uOpen, uTongue, uBlink, uPixel, uGhost;
uniform vec3 uSkin, uCharge;
${COLORS}
float fill(float d) { return smoothstep(uPixel, -uPixel, d); }
void main() {
  int skin = int(uSkin.z > 0.0 ? uSkin.y : uSkin.x);
  vec3 bright = HEADS[skin];
  vec3 base = skin == 4 ? vec3(0.1, 0.17, 0.11) : bright;
  vec2 p = vAt;
  float side = abs(p.y);
  float lit = (uDark > 0.0 ? 0.0 : 1.0) * uLight;
  float skull = length(vec2(p.x - 0.03, p.y) / vec2(0.5, 0.42 - 0.08 * smoothstep(0.0, 0.5, p.x))) - 1.0;
  skull *= 0.42;
  if (uFlat > 0.5) {
    color = vec4(bright * (skin == 4 ? 1.6 : 3.2) * lit, 1.0) * step(length(p), 0.5);
    return;
  }
  float mouth = (p.x - 0.12) * uOpen * 0.95 - side;
  float shape = fill(max(skull, mouth));

  // The tongue comes out now and then and has two tips.
  float reach = 0.48 + 0.42 * uTongue;
  float fork = max(0.0, p.x - reach + 0.16) * 0.8;
  float tongue = fill(max(abs(side - fork) - 0.028, max(p.x - reach, 0.3 - p.x))) * step(0.02, uTongue);

  float high = sqrt(max(0.0, 1.0 - pow(length(p) / 0.52, 2.0)));
  vec3 c = base * (0.45 + 0.85 * high);
  c += vec3(1.0, 1.0, 0.85) * smoothstep(0.2, 0.0, length(p - vec2(-0.04, -0.15))) * 0.3;
  c *= 1.0 - 0.45 * smoothstep(0.1, 0.0, abs(skull + 0.02)) * step(0.0, uOpen);
  vec2 open = vec2(1.0, 1.0 + uBlink * 7.0);
  float eye = length((vec2(p.x, side) - vec2(0.12, 0.21)) * open);
  float pupil = length((vec2(p.x, side) - vec2(0.15, 0.2)) * open);
  if (skin == 5) { // a skull: dark holes, a spark in each, and the nose
    float hole = min(length((vec2(p.x, side) - vec2(0.08, 0.19)) * vec2(0.9, 1.1)) - 0.14, length(vec2(p.x - 0.36, side - 0.06)) - 0.035);
    c = mix(c, vec3(0.02, 0.025, 0.02), fill(hole));
    c = mix(c, vec3(1.0, 0.5, 0.15), fill(pupil - 0.035));
  } else {
    c = mix(c, skin == 4 ? vec3(1.0, 0.84, 0.34) : vec3(0.99, 0.98, 0.9), fill(eye - 0.115));
    c = mix(c, vec3(0.015, 0.03, 0.03), fill(pupil - 0.07));
  }
  c = mix(vec3(0.05, 0.075, 0.07) * (0.4 + high), c, lit);
  c = mix(c, mix(c, uCharge, 0.45), uGhost);
  vec3 red = mix(vec3(0.1, 0.03, 0.02), FRUIT, lit);
  color = vec4(mix(red, c, shape), 1.0) * max(shape, tongue) * (1.0 - 0.3 * uGhost);
}`;

export const FOOD = `${HEAD}
in vec2 vAt;
out vec4 color;
uniform float uFlat, uGrow, uPixel, uTime, uKind; // 0 fruit, 1 slow, 2 ghost, 3 magnet, 4 cut
uniform float uGlow, uFaint; // how much light it gives, and 1 if only its outline is there
uniform vec3 uColor;
${COLORS}
float edge;
float fill(float d) { return smoothstep(edge, -edge, d); }
float capsule(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
}
mat2 turned(float by) { return mat2(cos(by), sin(by), -sin(by), cos(by)); }

vec4 fruit(vec2 p) {
  // Two lobes like a cherry tomato, a dent above, a stalk and a leaf.
  float r = length(p * vec2(0.97, 1.04) + vec2(0.0, -0.03)) + 0.045 * smoothstep(0.16, 0.0, abs(p.x)) * smoothstep(0.0, -0.3, p.y);
  float shape = fill(r - 0.36);
  float high = sqrt(max(0.0, 1.0 - pow(r / 0.36, 2.0)));
  vec3 c = mix(vec3(0.75, 0.02, 0.02), vec3(1.0, 0.36, 0.1), high);
  c += vec3(1.0, 0.62, 0.3) * 0.5 * smoothstep(0.3, 0.0, length(p - vec2(0.02, 0.05)));
  c += vec3(1.0, 0.95, 0.9) * smoothstep(0.1, 0.04, length((p - vec2(-0.13, -0.13)) * vec2(1.0, 1.3))) * 0.8;
  float stalk = fill(max(abs(p.x - 0.02 - (p.y + 0.3) * -0.35) - 0.022, max(-0.5 - p.y, p.y + 0.27)));
  vec2 l = mat2(0.86, -0.5, 0.5, 0.86) * (p - vec2(0.15, -0.42));
  float leaf = fill((length(l / vec2(0.15, 0.062)) - 1.0) * 0.062);
  c = mix(c, vec3(0.55, 0.85, 0.2), max(leaf, stalk) * (1.0 - shape * 0.4));
  return vec4(c, max(shape, max(leaf, stalk)));
}

vec4 shell(vec2 p) {
  // The shell of a snail, its spiral turns slowly.
  float r = length(p);
  float high = sqrt(max(0.0, 1.0 - pow(r / 0.4, 2.0)));
  float winding = fract(r / 0.15 - atan(p.y, p.x) / 6.2832 - uTime * 0.25);
  float groove = smoothstep(0.16, 0.02, abs(winding - 0.5)) * smoothstep(0.02, 0.07, r);
  vec3 c = uColor * (0.35 + 0.95 * high);
  c = mix(c, vec3(0.9, 0.97, 1.0) * (0.55 + 0.5 * high), groove);
  c += vec3(1.0) * smoothstep(0.1, 0.03, length(p - vec2(-0.13, -0.16))) * 0.6;
  return vec4(c, fill(r - 0.4));
}

vec4 ghost(vec2 p) {
  p.x += sin(p.y * 9.0 + uTime * 4.0) * 0.018;
  float hem = 0.3 + 0.045 * cos(p.x * 33.0 + uTime * 5.0);
  float d = p.y < -0.06 ? length(p - vec2(0.0, -0.06)) - 0.31 : max(abs(p.x) - 0.31, p.y - hem);
  vec3 c = uColor * (0.72 + 0.4 * smoothstep(0.35, -0.3, p.y)) * (0.75 + 0.35 * smoothstep(0.34, 0.1, abs(p.x)));
  float eye = length((vec2(abs(p.x), p.y) - vec2(0.115, -0.07)) * vec2(1.0, 0.72)) - 0.062;
  c = mix(c, vec3(0.03, 0.06, 0.1), fill(eye));
  return vec4(c, fill(d) * 0.94);
}

vec4 magnet(vec2 p) {
  p = turned(0.5) * p;
  p.y -= 0.02;
  float arc = p.y < -0.05 ? abs(length(p - vec2(0.0, -0.05)) - 0.235) - 0.1 : max(abs(abs(p.x) - 0.235) - 0.1, p.y - 0.33);
  vec3 c = uColor * (1.1 - 1.9 * abs(abs(length(vec2(p.x, min(p.y + 0.05, 0.0))) - 0.235)) / 0.3);
  c = mix(c, vec3(0.95, 0.97, 1.0), smoothstep(-0.01, 0.01, p.y - 0.17));
  // Short lines at the tips, as if it pulled.
  float pull = fract(uTime * 1.4);
  float lines = fill(max(abs(abs(p.x) - 0.235) - 0.07, abs(p.y - 0.47 + pull * 0.1) - 0.014)) * (1.0 - pull);
  return vec4(mix(c, uColor, lines), max(fill(arc), lines));
}

vec4 scissors(vec2 p) {
  p *= 0.8;
  float open = 0.3 + 0.24 * abs(sin(uTime * 4.0));
  float blades = 1e3, rings = 1e3;
  for (float way = -1.0; way < 2.0; way += 2.0) {
    vec2 q = turned(open * way) * (p - vec2(0.0, 0.02));
    blades = min(blades, capsule(q, vec2(0.0, 0.06), vec2(0.0, -0.4)) - 0.055 * smoothstep(-0.46, -0.2, q.y));
    rings = min(rings, min(capsule(q, vec2(0.0, 0.05), vec2(0.0, 0.14)) - 0.04, abs(length(q - vec2(0.0, 0.25)) - 0.1) - 0.04));
  }
  vec3 c = mix(uColor * 1.05, vec3(0.97, 0.95, 1.0), fill(blades) * (1.0 - fill(rings)));
  c *= 0.85 + 0.3 * smoothstep(0.3, -0.3, p.x + p.y);
  c = mix(c, vec3(0.2, 0.03, 0.1), fill(length(p - vec2(0.0, 0.02)) - 0.03));
  return vec4(c, fill(min(blades, rings)));
}

void main() {
  int kind = int(uKind + 0.5);
  if (uFlat > 0.5) {
    float r = length(vAt);
    color = vec4((kind == 0 ? FRUIT * 3.6 : uColor * 2.9) * (1.0 + 0.17 * sin(uTime * 4.0)) * min(uGrow, 1.2) * uGlow, 1.0) * step(r, 0.46 * max(uGrow, 1.0));
    return;
  }
  vec2 p = vAt / max(uGrow, 0.01);
  edge = max(uPixel / max(uGrow, 0.01), 0.05 * uFaint);
  vec4 c = kind == 0 ? fruit(p) : kind == 1 ? shell(p) : kind == 2 ? ghost(p) : kind == 3 ? magnet(p) : scissors(p);
  if (uFaint > 0.5) { // the soft edge of the shape, without its inside
    color = vec4(mix(uColor, vec3(1.0), 0.25), 1.0) * 4.0 * c.a * (1.0 - c.a) * (0.35 + 0.5 * uGlow);
    return;
  }
  color = vec4(c.rgb, 1.0) * c.a;
}`;

// The light that the tiles themselves give off, into the map of the light.
export const TILE_LIGHT = `${HEAD}
in vec2 uv;
out vec4 color;
uniform sampler2D uTiles;
uniform vec2 uBoard;
uniform float uMargin;
uniform vec3 uSkin;
${COLORS}
void main() {
  vec2 q = uv * (uBoard + 2.0 * uMargin) - uMargin;
  if (q.x < 0.0 || q.y < 0.0 || q.x >= uBoard.x || q.y >= uBoard.y) { color = vec4(0.0); return; }
  vec4 tile = texelFetch(uTiles, ivec2(q), 0);
  color = vec4(TRAILS[int(uSkin.y)] * pow(tile.z, 2.0) * 0.22 + FRUIT * max(tile.w, 0.0) * 0.5 + CREAM * max(-tile.w, 0.0) * 0.9 + vec3(1.0, 0.9, 0.72) * tile.y * 0.035, 1.0);
}`;

export const SMALLER = `${HEAD}
in vec2 uv;
out vec4 color;
uniform sampler2D uFrom;
uniform vec2 uStep;
void main() {
  color = texture(uFrom, uv) * 4.0;
  for (int i = 0; i < 4; i++) color += texture(uFrom, uv + uStep * vec2((i & 1) * 2 - 1, (i & 2) - 1));
  color /= 8.0;
}`;

export const LARGER = `${HEAD}
in vec2 uv;
out vec4 color;
uniform sampler2D uFrom, uKeep;
uniform vec2 uStep;
uniform float uPart;
void main() {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 way = vec2((i & 1) * 2 - 1, (i & 2) - 1);
    sum += texture(uFrom, uv + uStep * way) * 2.0;
    sum += texture(uFrom, uv + uStep * 2.0 * (i < 2 ? vec2(way.x, 0.0) : vec2(0.0, way.x)));
  }
  color = texture(uKeep, uv) + sum / 12.0 * uPart;
}`;

export const FLOOR = `${HEAD}
out vec4 color;
uniform sampler2D uTiles, uNear, uWide;
uniform vec2 uBoard, uEye;
uniform vec4 uBox;     // left, top and size of a cell in pixels, height of the picture
uniform vec3 uLamp;    // the pointer, and how bright it is
uniform float uMargin, uFar, uWall, uTime;
uniform vec3 uSkin;    // see the body
uniform vec3 uGround;  // the old field, the new one, and how far it has spread
uniform vec2 uOrigin;  // from here
${COLORS}
${list("GLAZE_DARK", FIELDS.map(({ dark }) => dark))}
${list("GLAZE_BRIGHT", FIELDS.map(({ bright }) => bright))}
${list("LETTERS", FIELDS.map(({ letter }) => letter))}
${list("WALLS", FIELDS.map(({ wall }) => wall))}
const float TOP = 1.5, GROUND = -1.0;         // the look goes down from here to there
const float HALF = 0.485, CORNER = 0.12;      // half the width of a tile, and the radius of its corners
const float INNER = HALF - CORNER;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
bool isOutside(vec2 id) { return id.x < 0.0 || id.y < 0.0 || id.x >= uBoard.x || id.y >= uBoard.y; }
vec4 tileAt(vec2 id) { return isOutside(id) ? vec4(uWall, 0.0, 0.0, 0.0) : texelFetch(uTiles, ivec2(id), 0); }
int fieldAt(vec2 id) { return int(distance(id, uOrigin) < uGround.z ? uGround.y : uGround.x); }

// The glaze of one tile. Copper has green patina, ice has cracks.
vec3 glazeAt(int field, vec2 q, float own) {
  vec3 c = mix(GLAZE_DARK[field], GLAZE_BRIGHT[field], own * own);
  if (field == 2) {
    c = mix(c, vec3(0.07, 0.34, 0.27), smoothstep(0.52, 0.76, noise(q * 1.6) * 0.6 + noise(q * 5.5) * 0.4) * 0.8);
  } else if (field == 3) {
    float crack = smoothstep(0.035, 0.0, abs(noise(q * 1.3 + 3.0) - 0.5)) + 0.5 * smoothstep(0.03, 0.0, abs(noise(q * 2.9 + 11.0) - 0.5));
    c += vec3(0.16, 0.2, 0.21) * crack;
  }
  return c;
}
vec3 lightAt(sampler2D map, vec2 q) { return texture(map, (q + uMargin) / (uBoard + 2.0 * uMargin)).rgb; }

// How far a place is outside of a tile around 0 0, below zero inside.
float edgeAt(vec2 f) { return length(max(abs(f) - INNER, 0.0)) - CORNER; }

// When a line meets the side of a tile around 0 0. It starts outside.
float meet(vec2 from, vec2 dir) {
  vec2 middle = -from / dir, reach = HALF / abs(dir);
  float at = max(middle.x - reach.x, middle.y - reach.y);
  if (at > min(middle.x + reach.x, middle.y + reach.y)) return 1e6;
  vec2 f = from + dir * at;
  if (min(abs(f.x), abs(f.y)) <= INNER) return at;
  f -= sign(f) * INNER;
  float a = dot(dir, dir), b = dot(f, dir), inside = b * b - a * (dot(f, f) - CORNER * CORNER);
  return inside < 0.0 ? 1e6 : at - (b + sqrt(inside)) / a;
}

// How open the side of a tile is at this height: 1 above its neighbour, 0 down in the gap between the two.
float openAt(vec2 id, vec2 n, float height) {
  vec2 beside = vec2(tileAt(id + vec2(sign(n.x), 0.0)).x, tileAt(id + vec2(0.0, sign(n.y))).x);
  return dot(1.0 - smoothstep(0.0, 0.04, beside - height), n * n);
}

void main() {
  vec2 p = (vec2(gl_FragCoord.x, uBox.w - gl_FragCoord.y) - uBox.xy) / uBox.z;

  // Every tile is a block with round corners. The look goes down from TOP, from cell to cell, until it meets
  // the top or the side of one, or the ground in the gap between them. The wall around the board has no gaps.
  vec2 way = (uEye - p) / uFar;
  vec2 dir = -way;
  dir = mix(dir, vec2(1e-5), lessThan(abs(dir), vec2(1e-5)));
  vec2 start = p + way * TOP;
  vec2 id = floor(start);
  vec2 turn = sign(dir);
  vec2 stride = 1.0 / abs(dir);
  vec2 next = (mix(start - id, id + 1.0 - start, greaterThan(dir, vec2(0.0)))) * stride;
  vec2 side = vec2(0.0);
  vec4 tile = tileAt(id);
  float gone = 0.0;
  bool onTop = false, onSide = false;
  for (int i = 0; i < 9; i++) {
    float leave = min(min(next.x, next.y), TOP - GROUND);
    float under = max(TOP - tile.x, 0.0); // from here on the look is lower than the top
    if (under < leave) {
      bool isWall = isOutside(id);
      vec2 from = start - id - 0.5;
      if (under >= gone && (isWall || edgeAt(from + dir * under) < 0.0)) { onTop = true; gone = under; break; }
      float at = isWall ? gone : meet(from, dir);
      if (at >= max(under, gone) && at < leave) { onSide = true; gone = at; break; }
    }
    gone = leave;
    if (gone >= TOP - GROUND) break;
    if (next.x < next.y) { id.x += turn.x; next.x += stride.x; side = vec2(-turn.x, 0.0); }
    else { id.y += turn.y; next.y += stride.y; side = vec2(0.0, -turn.y); }
    tile = tileAt(id);
  }
  float height = TOP - gone;
  vec2 q = p + way * height;
  bool wall = isOutside(id);
  vec2 f = q - id - 0.5;
  vec2 over = sign(f) * max(abs(f) - INNER, 0.0);

  float own = hash(id + 3.7);
  int field = fieldAt(clamp(id, vec2(0.0), uBoard - 1.0));
  vec3 stone = mix(glazeAt(field, q, own), LETTERS[field] * (0.9 + 0.1 * own), tile.y);
  if (wall) stone = WALLS[field];

  vec2 lamp = uLamp.xy - q;
  float lampLight = uLamp.z * exp(-dot(lamp, lamp) / 7.0);
  vec3 c;
  if (onSide) {
    float open = 1.0;
    if (!wall) {
      side = normalize(over);
      open = openAt(id, side, height);
    }
    float foot = tileAt(id + (abs(side.x) > abs(side.y) ? vec2(sign(side.x), 0.0) : vec2(0.0, sign(side.y)))).x;
    float up = clamp((height - foot) / max(tile.x - foot, 0.05), 0.0, 1.0);
    vec3 light = lightAt(uWide, q + side * 0.55) * 1.7 + lightAt(uNear, q + side * 0.35) * 1.1;
    c = stone * (light * (0.55 + 0.45 * up) + vec3(0.05, 0.07, 0.075) * (0.6 - 0.5 * dot(side, vec2(0.55, 0.8))));
    c += stone * lampLight * max(0.0, dot(side, normalize(lamp + 1e-4)));
    c += stone * vec3(0.9, 1.0, 0.9) * 0.05 * smoothstep(0.85, 1.0, up);
    // A round corner gets dark where it turns away, so that its outline is soft.
    if (!wall) open *= mix(1.0, smoothstep(0.0, 0.5, dot(side, normalize(way))), smoothstep(0.0, 0.3, min(abs(side.x), abs(side.y))));
    c *= mix(0.12, 1.0, open);
  } else if (!onTop) {
    c = stone * (lightAt(uWide, q) + 0.1) * 0.12;
  } else if (wall) {
    vec2 rough = vec2(noise(q * 9.0), noise(q * 9.0 + 40.0)) - 0.5;
    c = stone * (lightAt(uWide, q + rough * 0.3) * 0.8 + vec3(0.12, 0.17, 0.175) + lampLight * 0.8);
    // The upper edge of the wall catches the light.
    vec2 out2 = max(max(-q, q - uBoard), 0.0);
    float rim = smoothstep(0.1, 0.0, length(out2));
    c += (lightAt(uWide, q) * 0.8 + vec3(0.05, 0.085, 0.08)) * rim;
  } else {
    vec2 bevel = over / CORNER;
    vec2 wavy = vec2(noise(q * 3.1 + id * 7.0), noise(q * 3.1 + id * 7.0 + 30.0)) - 0.5;
    vec2 tilt = (vec2(own, hash(id + 9.1)) - 0.5) * 0.34 + wavy * 0.3;
    float web = 0.0;
    if (field == 1) { // water: the surface never stands still
      vec2 flow = vec2(noise(q * 1.9 + uTime * 0.55), noise(q * 1.9 - uTime * 0.5 + 20.0)) - 0.5;
      tilt = flow * 1.15;
      web = pow(1.0 - abs(noise(q * 2.3 + flow * 1.6 + uTime * 0.25) - 0.5) * 2.0, 9.0) * (1.0 - tile.y);
    }
    vec2 n = bevel * 0.85 + tilt * (1.0 - length(bevel) * 0.6);

    vec3 wide = lightAt(uWide, q + n * 0.9);
    vec3 near = lightAt(uNear, q + n * 1.15);
    c = stone * (wide * 2.3 + vec3(0.3, 0.42, 0.44) * (0.75 + 1.1 * dot(n, vec2(-0.55, -0.8))) * mix(1.0, 0.6, tile.y));
    c += vec3(0.03, 0.05, 0.05) * max(0.0, dot(bevel, vec2(-0.55, -0.8)));
    c += web * (wide * 0.5 + vec3(0.012, 0.05, 0.07));
    if (field == 2) c += near * 0.2 * (1.0 - tile.y);
    if (field == 3) c += wide * vec3(0.16, 0.2, 0.22) * (1.0 - tile.y);
    c += (near * 0.16 + wide * 0.1) * (0.45 + 1.1 * length(bevel)) * mix(1.0, 0.55, tile.y);
    c += stone * vec3(1.0, 0.97, 0.88) * lampLight * (0.9 + dot(n, normalize(lamp + 1e-4)) * 1.2);
    c += vec3(1.0, 0.97, 0.88) * lampLight * 0.1 * pow(max(0.0, 1.0 - length(n * 1.4 - lamp * 0.35)), 3.0);

    // Where the snake was, the glaze still glows, in the middle for longer.
    float after = tile.z * tile.z;
    c += mix(TRAILS[int(uSkin.y)], HEADS[int(uSkin.y)], after * 0.6) * after * 0.42 * smoothstep(0.75, 0.0, length(f) - after * 0.3);
    c += (FRUIT * max(tile.w, 0.0) + CREAM * max(-tile.w, 0.0) * 1.5) * (0.2 + 0.5 * length(bevel));

    // The edge is soft, except where the side of the same tile goes on below it.
    float edge = smoothstep(-1.5 / uBox.z, 0.0, edgeAt(f));
    if (edge > 0.0) {
      vec2 outward = normalize(over);
      c *= 1.0 - 0.88 * edge * (1.0 - openAt(id, outward, height - 0.05) * step(0.0, dot(outward, way)));
    }
  }

  c += lightAt(uWide, p) * 0.05; // a little haze around the light
  c = 1.0 - exp(-c * 1.35);
  c += (hash(gl_FragCoord.xy) - 0.5) / 200.0;
  color = vec4(c, 1.0);
}`;
