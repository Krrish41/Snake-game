// The programs for the graphics card. Positions are in cells, from the upper left corner of the board.

const HEAD = `#version 300 es
precision highp float;
`;
const COLORS = `
const vec3 YOUNG = vec3(0.86, 1.0, 0.16);
const vec3 OLD = vec3(0.02, 0.62, 0.36);
const vec3 FRUIT = vec3(1.0, 0.2, 0.07);
vec3 skin(float share) { return mix(YOUNG, OLD, smoothstep(0.0, 1.0, share)); }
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
uniform float uFlat, uDark, uLight;
${COLORS}
void main() {
  float along = vBody.x;
  float lit = smoothstep(uDark - 0.6, uDark + 0.6, along) * uLight;
  vec3 base = mix(skin(vBody.y), FRUIT, vBody.z * 0.85);
  if (uFlat > 0.5) {
    color = vec4(base * lit * (2.3 - 0.9 * vBody.y + vBody.z * 1.6), 1.0);
    return;
  }
  float inside = smoothstep(0.0, fwidth(vAcross) * 1.6, 1.0 - abs(vAcross));
  float high = sqrt(max(0.0, 1.0 - vAcross * vAcross));

  // Scales: rows of diamonds that lie around the tube.
  float around = asin(clamp(vAcross, -1.0, 1.0)) * 1.9;
  vec2 grid = vec2(along * 2.6 + around, along * 2.6 - around);
  vec2 cell = abs(fract(grid) - 0.5);
  float line = smoothstep(0.36, 0.49, max(cell.x, cell.y));
  float centre = 1.0 - smoothstep(0.0, 0.42, length(cell));

  vec3 c = base * (0.24 + 1.25 * pow(high, 1.4));
  c *= 1.0 - 0.5 * line * high;
  c += base * centre * 0.35 * high;
  c += vec3(1.0, 1.0, 0.85) * smoothstep(0.26, 0.0, abs(vAcross + 0.34)) * 0.28 * (1.0 - line);
  c = mix(vec3(0.05, 0.075, 0.07) * (0.3 + high) * (1.0 - 0.5 * line), c, lit);
  color = vec4(c, 1.0) * inside;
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
uniform float uFlat, uDark, uLight, uOpen, uTongue, uBlink, uPixel;
${COLORS}
float fill(float d) { return smoothstep(uPixel, -uPixel, d); }
void main() {
  vec2 p = vAt;
  float side = abs(p.y);
  float lit = (uDark > 0.0 ? 0.0 : 1.0) * uLight;
  float skull = length(vec2(p.x - 0.03, p.y) / vec2(0.5, 0.42 - 0.08 * smoothstep(0.0, 0.5, p.x))) - 1.0;
  skull *= 0.42;
  if (uFlat > 0.5) {
    color = vec4(YOUNG * 3.2 * lit * step(length(p), 0.5), 1.0) * step(length(p), 0.5);
    return;
  }
  float mouth = (p.x - 0.12) * uOpen * 0.95 - side;
  float shape = fill(max(skull, mouth));

  // The tongue comes out now and then and has two tips.
  float reach = 0.48 + 0.42 * uTongue;
  float fork = max(0.0, p.x - reach + 0.16) * 0.8;
  float tongue = fill(max(abs(side - fork) - 0.028, max(p.x - reach, 0.3 - p.x))) * step(0.02, uTongue);

  float high = sqrt(max(0.0, 1.0 - pow(length(p) / 0.52, 2.0)));
  vec3 c = YOUNG * (0.45 + 0.85 * high);
  c += vec3(1.0, 1.0, 0.85) * smoothstep(0.2, 0.0, length(p - vec2(-0.04, -0.15))) * 0.3;
  c *= 1.0 - 0.45 * smoothstep(0.1, 0.0, abs(skull + 0.02)) * step(0.0, uOpen);
  float eye = length((vec2(p.x, side) - vec2(0.12, 0.21)) * vec2(1.0, 1.0 + uBlink * 7.0));
  c = mix(c, vec3(0.99, 0.98, 0.9), fill(eye - 0.115));
  c = mix(c, vec3(0.015, 0.03, 0.03), fill(length((vec2(p.x, side) - vec2(0.15, 0.2)) * vec2(1.0, 1.0 + uBlink * 7.0)) - 0.07));
  c = mix(vec3(0.05, 0.075, 0.07) * (0.4 + high), c, lit);
  vec3 red = mix(vec3(0.1, 0.03, 0.02), FRUIT, lit);
  color = vec4(mix(red, c, shape), 1.0) * max(shape, tongue);
}`;

export const FRUIT = `${HEAD}
in vec2 vAt;
out vec4 color;
uniform float uFlat, uGrow, uPixel, uTime;
${COLORS}
void main() {
  if (uFlat > 0.5) {
    float r = length(vAt);
    color = vec4(FRUIT * (3.6 + 0.6 * sin(uTime * 4.0)) * uGrow * step(r, 0.46), 1.0) * step(r, 0.46);
    return;
  }
  vec2 p = vAt / max(uGrow, 0.01);
  float edge = uPixel / max(uGrow, 0.01);
  // Two lobes like a cherry tomato, a dent above, a stalk and a leaf.
  float r = length(p * vec2(0.97, 1.04) + vec2(0.0, -0.03)) + 0.045 * smoothstep(0.16, 0.0, abs(p.x)) * smoothstep(0.0, -0.3, p.y);
  float shape = smoothstep(edge, -edge, r - 0.36);
  float high = sqrt(max(0.0, 1.0 - pow(r / 0.36, 2.0)));
  vec3 c = mix(vec3(0.75, 0.02, 0.02), vec3(1.0, 0.36, 0.1), high);
  c += vec3(1.0, 0.62, 0.3) * 0.5 * smoothstep(0.3, 0.0, length(p - vec2(0.02, 0.05)));
  c += vec3(1.0, 0.95, 0.9) * smoothstep(0.1, 0.04, length((p - vec2(-0.13, -0.13)) * vec2(1.0, 1.3))) * 0.8;
  float stalk = smoothstep(edge, -edge, max(abs(p.x - 0.02 - (p.y + 0.3) * -0.35) - 0.022, max(-0.5 - p.y, p.y + 0.27)));
  vec2 l = mat2(0.86, -0.5, 0.5, 0.86) * (p - vec2(0.15, -0.42));
  float leaf = smoothstep(edge, -edge, (length(l / vec2(0.15, 0.062)) - 1.0) * 0.062);
  c = mix(c, vec3(0.55, 0.85, 0.2), max(leaf, stalk) * (1.0 - shape * 0.4));
  color = vec4(c, 1.0) * max(shape, max(leaf, stalk));
}`;

// The light that the tiles themselves give off, into the map of the light.
export const TILE_LIGHT = `${HEAD}
in vec2 uv;
out vec4 color;
uniform sampler2D uTiles;
uniform vec2 uBoard;
uniform float uMargin;
${COLORS}
void main() {
  vec2 q = uv * (uBoard + 2.0 * uMargin) - uMargin;
  if (q.x < 0.0 || q.y < 0.0 || q.x >= uBoard.x || q.y >= uBoard.y) { color = vec4(0.0); return; }
  vec4 tile = texelFetch(uTiles, ivec2(q), 0);
  color = vec4(OLD * pow(tile.z, 2.0) * 0.22 + FRUIT * tile.w * 0.5 + vec3(1.0, 0.9, 0.72) * tile.y * 0.035, 1.0);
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
uniform float uMargin, uFar, uWall;
${COLORS}
const float TOP = 1.3;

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
vec3 lightAt(sampler2D map, vec2 q) { return texture(map, (q + uMargin) / (uBoard + 2.0 * uMargin)).rgb; }

void main() {
  vec2 p = (vec2(gl_FragCoord.x, uBox.w - gl_FragCoord.y) - uBox.xy) / uBox.z;

  // The look goes down from TOP, from tile to tile, until it meets the top or the side of one.
  vec2 way = (uEye - p) / uFar;
  vec2 dir = -way;
  dir = mix(dir, vec2(1e-5), lessThan(abs(dir), vec2(1e-5)));
  vec2 q = p + way * TOP;
  vec2 id = floor(q);
  vec2 turn = sign(dir);
  vec2 stride = 1.0 / abs(dir);
  vec2 next = (mix(q - id, id + 1.0 - q, greaterThan(dir, vec2(0.0)))) * stride;
  vec2 side = vec2(0.0);
  vec4 tile = tileAt(id);
  float gone = 0.0;
  bool onSide = false;
  for (int i = 0; i < 9; i++) {
    if (i > 0 && tile.x > TOP - gone) { onSide = true; break; }
    float leave = min(next.x, next.y);
    if (tile.x >= TOP - leave) { gone = TOP - tile.x; break; }
    gone = leave;
    if (next.x < next.y) { id.x += turn.x; next.x += stride.x; side = vec2(-turn.x, 0.0); }
    else { id.y += turn.y; next.y += stride.y; side = vec2(0.0, -turn.y); }
    tile = tileAt(id);
  }
  float height = TOP - gone;
  q = p + way * height;
  bool wall = isOutside(id);

  float own = hash(id + 3.7);
  vec3 glaze = mix(vec3(0.035, 0.15, 0.155), vec3(0.075, 0.27, 0.235), own * own);
  vec3 stone = mix(glaze, vec3(0.96, 0.9, 0.78) * (0.9 + 0.1 * own), tile.y);
  if (wall) stone = vec3(0.045, 0.085, 0.088);

  vec2 lamp = uLamp.xy - q;
  float lampLight = uLamp.z * exp(-dot(lamp, lamp) / 7.0);
  vec3 c;
  if (onSide) {
    float foot = isOutside(id + side) ? uWall : tileAt(id + side).x;
    float up = clamp((height - foot) / max(tile.x - foot, 0.05), 0.0, 1.0);
    vec3 light = lightAt(uWide, q + side * 0.55) * 1.7 + lightAt(uNear, q + side * 0.35) * 1.1;
    c = stone * (light * (0.55 + 0.45 * up) + vec3(0.05, 0.07, 0.075) * (0.6 - 0.5 * dot(side, vec2(0.55, 0.8))));
    c += stone * lampLight * max(0.0, dot(side, normalize(lamp + 1e-4)));
    c += stone * vec3(0.9, 1.0, 0.9) * 0.05 * smoothstep(0.85, 1.0, up);
  } else if (wall) {
    vec2 rough = vec2(noise(q * 9.0), noise(q * 9.0 + 40.0)) - 0.5;
    c = stone * (lightAt(uWide, q + rough * 0.3) * 0.8 + vec3(0.12, 0.17, 0.175) + lampLight * 0.8);
    // The upper edge of the wall catches the light.
    vec2 out2 = max(max(-q, q - uBoard), 0.0);
    float rim = smoothstep(0.1, 0.0, length(out2));
    c += (lightAt(uWide, q) * 0.8 + vec3(0.05, 0.085, 0.08)) * rim;
  } else {
    vec2 f = fract(q) - 0.5;
    vec2 over = sign(f) * max(abs(f) - 0.345, 0.0);
    float edge = length(over) - 0.12;
    vec2 bevel = over / 0.12;
    vec2 wavy = vec2(noise(q * 3.1 + id * 7.0), noise(q * 3.1 + id * 7.0 + 30.0)) - 0.5;
    vec2 tilt = (vec2(own, hash(id + 9.1)) - 0.5) * 0.34 + wavy * 0.3;
    vec2 n = bevel * 0.85 + tilt * (1.0 - length(bevel) * 0.6);
    float gap = smoothstep(0.012, 0.035, edge);

    vec3 wide = lightAt(uWide, q + n * 0.9);
    vec3 near = lightAt(uNear, q + n * 1.15);
    c = stone * (wide * 2.3 + vec3(0.3, 0.42, 0.44) * (0.75 + 1.1 * dot(n, vec2(-0.55, -0.8))) * mix(1.0, 0.6, tile.y));
    c += vec3(0.03, 0.05, 0.05) * max(0.0, dot(bevel, vec2(-0.55, -0.8)));
    c += (near * 0.16 + wide * 0.1) * (0.45 + 1.1 * length(bevel)) * mix(1.0, 0.55, tile.y);
    c += stone * vec3(1.0, 0.97, 0.88) * lampLight * (0.9 + dot(n, normalize(lamp + 1e-4)) * 1.2);
    c += vec3(1.0, 0.97, 0.88) * lampLight * 0.1 * pow(max(0.0, 1.0 - length(n * 1.4 - lamp * 0.35)), 3.0);

    // Where the snake was, the glaze still glows, in the middle for longer.
    float after = tile.z * tile.z;
    c += mix(OLD, YOUNG, after * 0.6) * after * 0.42 * smoothstep(0.75, 0.0, length(f) - after * 0.3);
    c += FRUIT * tile.w * (0.2 + 0.5 * length(bevel));
    c *= 1.0 - gap * 0.88;
  }

  c += lightAt(uWide, p) * 0.05; // a little haze around the light
  c = 1.0 - exp(-c * 1.35);
  c += (hash(gl_FragCoord.xy) - 0.5) / 200.0;
  color = vec4(c, 1.0);
}`;
