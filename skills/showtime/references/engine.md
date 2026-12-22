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
- **via** `fade | wipe | iris | dissolve | zoom | leak | glitch | flash` with `dur, angle, x, y, soft, edge, color, ease`. Without `via` it is a hard cut. The transition runs from `at` to `at + dur`; the old shot keeps moving.
- **post** `{ bloom, threshold: 1, streak, aberration, vignette, grain: .25, exposure: 1, contrast: 1, saturation: 1, zoomBlur, zoomAt: [x,y], bars, distort, tint, fade, fadeColor }`. A good base: `{ vignette: .42, grain: .16, bloom: .55, streak: .22, aberration: .3 }`. Grain costs file size.

## Nodes

Drawn in list order: later is on top. There is no depth buffer. `sort: true` on a group sorts its children by distance. Something that passes both behind and in front of a panel needs two groups, one on each side of it.

| Field | Meaning |
|---|---|
| `tex`, `fill`, `line`, `swarm`, `kids` | what it is: texture, colour, line, swarm, or a group |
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

`null` nodes are skipped, so `cond ? {...} : null` is fine.

A line: `{ line: [[x,y,z], ...], width, color, from: 0, to: 1, taper, emit }`. Animate `to` to draw it.

## Textures

- `cine.layer(w, h, draw, { res: 2, live, key })`: canvas drawing in CSS px. Set `res` to at least the largest zoom at which it is read. `live: true` redraws; `key: t => ...` limits that to changes. **The key must change whenever the picture changes.**
- `cine.image(url)`: screenshot or photo. Size known after `cine.ready()`.
- `cine.html(markup, w, h, { css, fonts: [{ family, url, weight }], res })`: real HTML and CSS as a panel. Images inside must be `data:` URLs.
- `Cine.draw`: `box(x, left, top, w, h, r, fill, line, lw)`, `text(x, s, left, baseline, { font, size, weight, color, align, track })`, `cursor(x)`.

## Type

```js
const head = cine.text("Every *line* read.", { font: "Sora", size: 118, weight: 700, color: "#fff", accent: ["#8ff3ff", "#3f8cff"], track: -.03, align: "center", by: "letter" });
cine.kinetic(head, t, { in: { at, dur: .75, stagger: .022, ease: "outExpo", from: { y: 90, z: -160, rx: -80, blur: 2 }, order: "centre" }, out: { at, dur: .3, stagger: .008, to: { y: -70 } }, emit: 1.25 })
```

`by`: letter, word, line, block. `order`: end, centre, random. `\n` breaks a line. To place it, wrap it: `{ y: -430, kids: [cine.kinetic(...)] }`.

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

## Time

`seg(t, a, b, ease)` 0 to 1 · `window(t, a, b, c, d)` in and out · `keys(t, [[time, value, ease], ...])` · `spring(t - start, hz, damping)` · `shake(t, hits, px, decay)` · `noise(t, seed)` drift · `path(points, p)` · `beats(bpm, beat0)`: `b(8)` is the time of beat 8 · `ramp` speed ramps · `hash(i, seed)`.

Eases: linear, in, out, inOut, inExpo, outExpo, inOutExpo, inOutQuint, smooth, back.

A kick on a hit: `const kick = (t, hits, d = 9) => hits.reduce((s, h) => s + (t >= h ? Math.exp(-(t - h) * d) : 0), 0);`

A match cut: `cine.locate(cam, [x, y, z])` returns where a point is on screen, so the next shot can start there.

## Speed

A 25 s film at 1080p60 renders in about 40 s on a laptop GPU. For a quick look open `index.html?samples=4`, or set `window.CINE_SAMPLES = 4` before the film loads. Hundreds of nodes and ten thousand pieces are fine. Thousands of nodes are not: use a swarm.
