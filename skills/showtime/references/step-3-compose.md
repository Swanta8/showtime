# Step 3: Build the film

The film is made with Cine, Showtime's own engine, and rendered by HyperFrames. Read [engine.md](engine.md) first.

Use [classic.md](classic.md) instead only when the user passes `--classic`, or when the machine has no WebGL2 (the snapshot turns red with that message). Say so to the user.

## Start

```bash
mkdir -p <output-dir>
cp -R <skill-dir>/template <output-dir>/composition
mkdir -p <output-dir>/composition/assets/fonts
cp <skill-dir>/engine/cine.js <output-dir>/composition/assets/cine.js
```

`composition/` then has `index.html`, `film.js`, `cues.js`, `assets/`. Copy the product's own fonts to `assets/fonts/`, add an `@font-face` for each in `index.html`, and list them in `cine.ready([...])`. Copy screenshots and logos to `assets/`. Everything is local: no CDN, no remote images.

Length and size live in a few places that must agree: `data-duration` on the root and on the audio, `length` in `cues.js`, `data-width`/`data-height` and the canvas size.

## 1. Sound first

```bash
uv run <skill-dir>/scripts/score.py list --mood cinematic
uv run <skill-dir>/scripts/score.py fit trailer --length 25 --drop 14.4
```

Put the returned `parts`, `bpm` and beat in `cues.js`. In the film, `beats(CUES.bpm, CUES.beat0)` then gives every beat. Setting `beat0` to the drop makes `b(0)` the drop, which reads well in the code. See [audio.md](audio.md).

## 2. Block it out

Write all shots with the right times, cameras and plain textures. Look at one still per shot before adding detail:

```bash
cd <output-dir>/composition
npx hyperframes snapshot --at 0.3,1.2,2.4,...
```

Read the contact sheet. Fix story, framing and order now. This is the cheapest moment.

## 3. Finish it

Real interface textures, light, depth of field, the swarm, type, kicks on the hits. Then effects in `cues.js`, on the same times as the picture:

```bash
uv run <skill-dir>/scripts/score.py mix cues.js assets/score.wav
```

Run `mix` again after every change in `cues.js`. `index.html` plays `assets/score.wav` as the only audio track. With both `--no-music` and `--no-sfx`, remove the `<audio>` element.

## 4. Look hard at the difficult moments

Stills at rest always look fine. Take them 0.05, 0.15 and 0.3 s after every cut, hit and transition, and in the middle of every transformation. Check:

- [ ] Nothing white is burnt out; text on panels is still there during a kick.
- [ ] What should be in front is in front (list order, `sort`).
- [ ] No headline is covered or lies over busy, bright material.
- [ ] Counters end on the exact number shown elsewhere.
- [ ] The object of the film can be followed through every cut.
- [ ] Panels do not leave the frame by accident.

## Voice

Only with `--voice`. Write the lines in the plan, generate them, and let their length set the shots:

```bash
npx hyperframes tts "<text>" --voice af_heart --output assets/voice.wav
```

Add to `cues.js`: `{ "at": 1.2, "file": "assets/voice.wav", "land": "start", "db": -4, "duck": 9, "hold": true }`. `hold` keeps the music down for the whole line.

**Gate:** `npx hyperframes check` passes, `mix` reports about -14 LUFS, and you have looked at stills of every cut, hit and transformation.
