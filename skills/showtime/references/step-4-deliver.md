# Step 4: Validate, render, and deliver

## Check and render

```bash
cd <output-dir>/composition
npx hyperframes check
npx hyperframes render --quality looks --output ../showtime.mp4
```

Fix every error `check` reports. The film is drawn on a canvas, so `check` cannot judge contrast or layout inside it: that is your job in the next step. A 25 second film renders in about a minute.

**Sharp on a retina screen or a TV:** the final render can be true 4K. Add `--resolution landscape-4k` (`portrait-4k`, `square-4k`); every shot is drawn at twice the size, and the film needs no changes. It takes about four times as long, so work in 1080p and do this once, at the end. For a website, scale the 4K file down to two versions: 2560 wide in HEVC (`-c:v libx265 -crf 26 -tag:v hvc1`) for modern browsers, and 1920 wide in H.264 (`-crf 24`) as the fallback. The HEVC file is sharper and usually smaller.

With `--classic`, offer `npx hyperframes preview` first and fix the contrast findings too.

## Review

```bash
uv run <skill-dir>/scripts/review.py ../showtime.mp4 --cues cues.js --out ../review
```

It measures pace, still stretches, flashes, black frames, loudness and peaks, and writes:

- `review/sheet.png`: two frames per second. **Read it.** Can you follow the object from start to end? Do two neighbouring moments look the same?
- `review/phone.png`: the moments in `reads`, at 390 px wide. **Read it.** Every line that matters must be readable here.
- `review/report.json`: the numbers, with `look_at` for what stands out.

The numbers point at places to look; they do not prove the film is good. You cannot hear the mix: say so, and give the measured loudness.

Then be the hardest critic in the room. Name the three weakest moments and fix them. Take stills just after each change, render again, review again. Stop when a round finds nothing worth changing.

## Pick the poster frame

The poster is the still shown before the video plays — the first thing anyone sees when it's idle or unplayed. Don't leave it to the raw first frame or an arbitrary timestamp; those land on fades, mid-transitions, blank intro backgrounds, or half-rendered text.

You built this composition, so you already know its strongest moment and exactly when it lands — the hook line, the hero reveal, or the final logo. Pick that beat at a **settled** point: text fully animated in, before it exits (the storyboard timings tell you the safe window). Then extract that one frame full-res with ffmpeg. From `<output-dir>/composition`:

```bash
# use the timestamp of your strongest settled beat, e.g. 3.2s
ffmpeg -ss 3.2 -i ../showtime.mp4 -frames:v 1 -q:v 2 ../showtime.jpg
```

Aim for a frame that's postable on its own (the "show the thing" law — any frozen frame should be shareable). If the pulled frame lands on a transition or mid-animation, nudge the timestamp a few tenths of a second and re-extract.

### Bake the poster as frame 0

A bare `.mp4` has no `poster` attribute — every player and platform picks its own idle thumbnail, and almost all of them grab **frame 0**. Slack, Twitter/X, and Discord regenerate thumbnails server-side and ignore embedded cover-art metadata, so the *only* reliable way to control the idle image everywhere is to make frame 0 *be* the poster.

Replace **only** the first frame's pixels with `showtime.jpg`, leaving every other frame and all timing untouched — same duration, same frame count, audio copied through. At 30fps the poster shows for 1/30s before the intro rolls, so it's imperceptible on playback but it's what every thumbnail grabber sees. From `<output-dir>`:

```bash
ffmpeg -y -i showtime.mp4 -i showtime.jpg \
  -filter_complex "[0:v][1:v]overlay=0:0:enable='eq(n,0)'[v]" \
  -map "[v]" -map 0:a? -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p \
  -c:a copy -movflags +faststart showtime.poster.mp4 \
  && mv showtime.poster.mp4 showtime.mp4
```

The poster (`showtime.jpg`) matches the video's dimensions because it was pulled from the same render, so the overlay lines up exactly. Keep `showtime.jpg` alongside — it's the custom-thumbnail asset for platforms that accept an upload (Instagram, TikTok, YouTube, Facebook, and the LinkedIn post editor) and the `poster="showtime.jpg"` image for any `<video>` that embeds the showtime (a gallery card, the user's site).

## Smaller file

The render is large (about 2 MB per second). Keep it as the master. For a website, make a second one:

```bash
ffmpeg -y -i showtime.mp4 -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart showtime.web.mp4
```

## Write share copy

Write `<output-dir>/share-copy.txt`.

The share copy should be:
- One to three sentences max
- Postable as-is to Twitter/X, LinkedIn, or Discord
- Specific to the product — no generic "excited to share" language
- For an **idea** source, honest that it is a concept or coming soon, never a claim that it already ships
- Tone-matched to the showtime video

`share-copy.txt` is the canonical single caption. When the track has a `credit` in `library.json`, put that line at the end, word for word: the licence asks for it wherever the film is published. CC0 tracks need none. Do not put multi-platform variants, long launch notes, or Product Hunt copy in this file.

If variants are useful, write them to a separate optional file:

```text
<output-dir>/share-copy-variants.md
```

### Share copy by tone

**`default`:**
```
Made [App Name]. It's [what it does, in the project's own absurd terms].
[The best line from the product.]
```

**`polished`:**
```
Introducing [App Name]: [clean one-liner from the site].
Built with [stack if notable].
```

**`yc-parody`:**
```
We built [App Name] to solve [problem stated completely seriously].
[Deadpan feature or stat.]
```

**`chaotic`:**
```
[ALL CAPS CLAIM].
[App Name] is [wildly overstated description].
Link below.
```

**`deadpan`:**
```
I made [App Name].
It [what it does].
```

**`cinematic`:**
```
[App Name].
[Tagline from the site, verbatim or lightly adapted.]
```

**`app-store`:**
```
[App Name] is now live.
[Feature 1], [Feature 2], and [Feature 3] — all in one place.
```

### Example: Taxi for Taxis

```
Every day, taxis carry us. But who carries the taxis?
Taxi for Taxis: the ride-hailing app for ride-hailing assets.
Available in 12 metros.
```

## Final output structure

After this step, `<output-dir>/` should contain:

```
<output-dir>/
  showtime.mp4                — the rendered video
  showtime.jpg                — the poster (best frame, for <video poster>)
  showtime-plan.md            — the plan and storyboard
  review/                 — report, contact sheet, phone-size frames
  composition-brief.md    — only with --classic
  share-copy.txt          — the share caption
  composition/            — the film: index.html, film.js, cues.js, assets/
  capture/                — website source only: the Hyperframes capture
  source/                 — repo source only: the shallow clone
```

## Telling the user

After everything is done, tell the user:
- Where the video is (`<output-dir>/showtime.mp4`)
- Where the share copy is
- The idea of the film in one sentence
- What you could not check (for example that you cannot hear the sound)
- The music credit, if the track needs one
- Optionally: offer to re-roll a scene, change tone, or try a different angle
