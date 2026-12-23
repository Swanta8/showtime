# Cine: the film engine

`engine/cine.js` draws a film on one WebGL2 canvas. No dependencies. Each frame is a pure function of time, evaluated 16 to 96 times per frame across the shutter and the lens, so motion blur and depth of field are real and every render is the same.

Start from `template/`. `examples/factuur-analyzer/film.js` is a complete 25 second film to learn from (its picture and story belong to that app: copy techniques, not the film).

## Space

Pixels. Origin in the centre of the frame, x right, **y down**, z towards the viewer. Rotations in degrees. At `zoom: 1`, z = 0 is drawn at its own size.

## Setup

```js
const cine = Cine.create(canvas, { fps: 60, samples: 16, maxSamples: 96, shutter: .5 });
await cine.ready(["700 90px Sora"]);      // fonts first: text drawn before a font loads is wrong for good
// textures, swarms, cine.shots([...])
await cine.ready();                        // images and html panels
window.__timelines["main"] = cine.timeline(CUES.length);   // HyperFrames seeks this
```

Any error turns the canvas red with the message on it. A film with a mistake cannot render quietly.

## Shots

```js
cine.shots([
  { at: 0, scene: t => ({ cam, bg, nodes, hud, post }) },
  { at: 4.2, via: { type: "iris", dur: .5, x: 200, y: 90 }, scene: t => ... },
], t => ({ /* post for the whole film */ }));
cine.over(t => [nodes]);                   // on top of every shot, through transitions
```

`t` is always film time in seconds. `scene` must depend on `t` only: no counters, no `Math.random` (use `hash(i, seed)`), no clock.

- **cam** `{ x, y, z, zoom, yaw, pitch, roll, fov: 32, aperture, focus, focusAt: [x,y,z], shake }`. `aperture` is blur in px at twice the focus distance.
- **bg** `{ top, bottom, angle, lights: [{ x, y, r, color, a }] }`, up to six lights.
- **nodes** live in the world. **hud** nodes ignore the camera.
- **via** `fade | wipe | iris | dissolve | zoom | leak | glitch | flash | pixel | seam | bands | ink | cells | whip | ripple` with `dur, angle, x, y, soft, edge, color, ease, seed, count`. Without `via` it is a hard cut. The transition runs from `at` to `at + dur`; the old shot keeps moving.

| Transition | Looks like |
|---|---|
| `pixel` | the picture falls into blocks and comes back as the next one (`count` blocks across) |
| `seam` | the frame tears open along a line; `angle` sets the direction, `color` and `edge` light the tear |
| `bands` | strips slide past each other (`count` strips, `angle` 0 or 90) |
| `ink` | a splash of paint in `color` covers the frame and the next shot is behind it (`seed` changes the splash) |
| `cells` | tiles fill in along `angle` (`count` tiles across) |
| `whip` | a fast camera swing along `angle` |
| `ripple` | a ring of water runs out from `x, y` |

- **post** `{ bloom, threshold: 1, streak, aberration, vignette, grain: .25, exposure: 1, contrast: 1, saturation: 1, zoomBlur, zoomAt: [x,y], bars, distort, tint, fade, fadeColor }`. A good base: `{ vignette: .42, grain: .16, bloom: .55, streak: .22, aberration: .3 }`. Grain costs file size.

## Nodes

Drawn in list order: later is on top. Only solid shapes have a depth buffer, see below. `sort: true` on a group sorts its children by distance. Something that passes both behind and in front of a panel needs two groups, one on each side of it.

| Field | Meaning |
|---|---|
| `tex`, `fill`, `line`, `swarm`, `blocks`, `mesh`, `ink`, `glow`, `kids` | what it is: texture, colour, line, swarm, boxes, solid shape, paint, light, or a group |
| `x y z rx ry rz scale sx sy` | placement; groups pass it on |
| `w h radius uv: [x, y, w, h]` | size, rounded corners, crop in 0..1 |
| `opacity emit` | `emit` above 1 glows with bloom |
| `shadow: { blur, opacity, x, y, z, color }` or `true` | soft shadow |
| `thick edge` | gives a panel depth |
| `shade` | darkens as it turns away from the camera |
| `sheen sheenAmount` | light passing over it, 0 to 1. Amount .15 to .3 on white panels |
| `tint tintAmount` | mix towards a colour: distance fog, highlighting |
| `blur`, `blend: "add"` | extra blur; additive light |
| `wipe: { p, angle, soft }` | reveal |

`null` nodes and nodes with `w: 0` or `h: 0` are skipped, so `cond ? {...} : null` and a bar that grows from nothing are fine.

A line: `{ line: [[x,y,z], ...], width, color, from: 0, to: 1, taper, emit }`. Animate `to` to draw it.

## Solid shapes

```js
{ mesh: { sphere: 300 }, matter: "glass" }
{ mesh: { w: 1300, h: 730, curl: -34 }, tex: screenshot, lit: 0 }          // a curved screen
{ mesh: { ring: 1500, h: 330 }, tex, repeat: [16, 1] }                     // a band around the camera
{ mesh: { w: 900, h: 900 }, to: { sphere: 300 }, morph: p, tex }           // a sheet that closes into a ball
```

- **mesh** `{ w, h, curl }` (curl in degrees, negative bends towards the viewer), `{ ring, h, arc, inside }`, `{ sphere, span }`, `{ torus, tube }`. `to` and `morph` 0 to 1 turn one shape into another.
- **matter** `matte` (default), `glass` (bends what was drawn before it, `refract`), `soap` (thin film colours), `satin` (cloth), `sun` (boiling surface, `hot` is the second colour). `soap` and `sun` move with `time: t`.
- **light** `fill, gloss, ambient, light: [x, y, z], rim, rimAmount`. `lit: 0` shows a texture as it is: use that for screens that must be read.
- **wave** `{ type: "noise" | "ripple" | "folds", amp, size, phase }` moves the surface. Folds on a satin sheet make silk, ripple on a flat sheet makes water.
- **cut** `{ p, size, seed, glow }` burns the shape away with a glowing edge in `hot`.
- **uv, repeat** crop and repeat the texture.
- Every mesh starts with a clean depth buffer, so later is on top, as with panels. `join: true` lets it cut through the mesh before it. `behind: true` on lines, swarms and panels hides the parts that pass behind the last mesh: that is how a route runs around a globe.
- Glass needs something behind it to bend. On an empty background it is invisible.

## Paint and light

- `{ ink: { p, seed, relief, colors: [four colours] }, w, h }`: a splash that grows with `p`. Put large type over it on a dark background; white type on white paper disappears.
- `{ glow: { r, color, rays, falloff, time }, w }`: a corona around a disc with radius `r`. With `r: 0, rays: 0` it is a soft light behind something. A black sphere over it is an eclipse.

## The globe

`assets/world/land.png` is a land mask (copy it into the film). `Cine.globe` matches the sphere mesh: longitude 0 faces the viewer.

```js
const land = cine.image("assets/land.png"); await cine.ready();
const map = Cine.globe.dots(land, 110000, 421);             // even dots on land: { count, pos } for a swarm
const route = Cine.globe.arc([52.31, 4.76], [38.77, -9.13], 420, .1);
{ rx: -lat, kids: [{ ry: -lon, kids: [                       // turns lat, lon to the middle
  { mesh: { sphere: 420 }, fill: "#0a1430", rim: "#2fb8ff" },
  { swarm: soil, behind: true },
  { line: route, width: 3, color: "#00e5ff", to: p, behind: true } ] }] }
```

To zoom in on a place, put the camera at the surface: `cam.z` equal to the radius. A zoom from z = 0 magnifies the offset as well, and the place leaves the frame.

## Textures

- `cine.layer(w, h, draw, { res: 2, live, key })`: canvas drawing in CSS px. Set `res` to at least the largest zoom at which it is read. `live: true` redraws; `key: t => ...` limits that to changes. **The key must change whenever the picture changes.**
- `cine.image(url)`: screenshot or photo. Size known after `cine.ready()`.
- `cine.reel(url, { clips, frames, fps })`: moving pictures. `python3 scripts/reel.py wall.jpg a.mp4@3.5 b.mp4@8 c.png --frames 16 --fps 12` makes the sheet and prints the options. `reel.clip(i, t)` is the `uv` for one panel or mesh; for a wall, give the swarm `uv: i => reel.tile(i)` and the node `shift: reel.shift(t)`. One sheet of 16 clips fills a wall of hundreds of playing screens.
- `cine.html(markup, w, h, { css, fonts: [{ family, url, weight }], res })`: real HTML and CSS as a panel. Images inside must be `data:` URLs.
- `Cine.draw`: `box(x, left, top, w, h, r, fill, line, lw)`, `text(x, s, left, baseline, { font, size, weight, color, align, track })`, `cursor(x)`.

## Type

```js
const head = cine.text("Every *line* read.", { font: "Sora", size: 118, weight: 700, color: "#fff", accent: ["#8ff3ff", "#3f8cff"], track: -.03, align: "center", by: "letter" });
cine.kinetic(head, t, { in: { at, dur: .75, stagger: .022, ease: "outExpo", from: { y: 90, z: -160, rx: -80, blur: 2 }, order: "centre" }, out: { at, dur: .3, stagger: .008, to: { y: -70 } }, emit: 1.25 })
```

`by`: letter, word, line, block. `order`: end, centre, random. `\n` breaks a line. To place it, wrap it: `{ y: -430, kids: [cine.kinetic(...)] }`.

On a curve: `const f = Cine.curve([[x, y], ...])`, then `along: x => f(x + f.len / 2)` in `kinetic`.

Typing: `cine.typed(T, t, { at, cps: 25, caret: "#00e5ff", until })`. The text must be set by letter.

## Swarms: thousands of pieces that change into something else

```js
const cut = cine.tiles(page, 64, 88);                       // count, pos, uv, size: exactly the panel
const bits = cine.swarm({ count: cut.count, tex: page, uv: cut.uv, delay: i => 0..1, stages: [
  { pos: cut.pos, size: cut.size, tex: true },              // the panel itself
  { pos: Cine.arrange.sphere(cut.count, 300), size: 6, color: i => "#2a7bff" },
  { pos: target, size: [w, h], round: 0, color: i => pixelColour } ] });
{ swarm: bits, stage: 0, p, stagger: .55, power: 3, spin: 1, swirl: 340, arc: [0, -120, 420], emit, size, fromM: { rx, ry, rz }, toM: { ... } }
```

`stage` k moves from stage k to k + 1 while `p` goes 0 to 1. Give `p` with `seg(t, a, b, "linear")`: the easing is inside. Movement starts slowly, so begin 0.1 to 0.2 s before the beat to make the burst land on it. End on a real panel: colour each piece from the pixels of that panel (`layer.canvas.getContext("2d").getImageData`), then crossfade to the panel.

`Cine.arrange`: `grid(n, cols, dx, dy)`, `sphere(n, r)`, `cloud(n, w, h, d, seed)`, `ring(n, r)`, `spiral(n, r, turns, depth)`, `shape(n, w, h, draw(ctx, w, h))` for text and logos.

## Blocks: thousands of solid boxes

```js
const city = cine.blocks({ count: n, delay: i => 0..1, stages: [
  { pos: flat, size: i => [60, 4, 60], color: "#c9b8a8" },        // pos is the centre of each box, size is [w, h, d]
  { pos: tall, size: i => [60, h[i], 60], color: i => hit[i] ? "#ff7a45" : "#3a4256" } ] });
{ blocks: city, stage: 0, p, stagger: .6, power: 3, arc: [0, -200, 0], light: [-.55, -.8, .5], ambient: .25,
  edge: "#fff", edgeAmount: .3, edgeWidth: 1.5, panes: { w: 14, h: 18, share: .4, color: "#ffd9a0", amount }, fog: { color, near, far } }
```

`stage` and `p` work as in a swarm. A side of 0 hides a box. To let a box grow out of the ground, move its centre up by half its height: y points down, so `y = floor - h / 2`. `panes` lights a share of the windows on the sides, `foot` darkens the bottom, `top` colours the top face, and `fog` fades the far boxes into the background. `join: true` cuts through the solid shape before it. Look from above: `pitch` 15 to 35.

## Time

`seg(t, a, b, ease)` 0 to 1 · `window(t, a, b, c, d)` in and out · `keys(t, [[time, value, ease], ...])` · `spring(t - start, hz, damping)` · `shake(t, hits, px, decay)` · `noise(t, seed)` drift · `path(points, p)` · `beats(bpm, beat0)`: `b(8)` is the time of beat 8 · `ramp` speed ramps · `hash(i, seed)`.

Eases: linear, in, out, inOut, inExpo, outExpo, inOutExpo, inOutQuint, smooth, back.

A kick on a hit: `const kick = (t, hits, d = 9) => hits.reduce((s, h) => s + (t >= h ? Math.exp(-(t - h) * d) : 0), 0);`

A match cut: `cine.locate(cam, [x, y, z])` returns where a point is on screen, so the next shot can start there.

## Speed

A 25 s film at 1080p60 renders in about 40 s on a laptop GPU, and in 4K in about two minutes. Scenes are always written in the size of the canvas (1920x1080): a 4K render (`--resolution landscape-4k`) only draws more pixels. To force it elsewhere, pass `scale: 2`; `cine.scale` holds the value. For a quick look open `index.html?samples=4`, or set `window.CINE_SAMPLES = 4` before the film loads. Hundreds of nodes and ten thousand pieces are fine. Thousands of nodes are not: use a swarm.
