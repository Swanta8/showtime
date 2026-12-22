# Step 2: Write the plan

Write `<output-dir>/showtime-plan.md`, one page. Read [directing.md](directing.md) first: this page is where its rules are applied to this product. (With `--classic`, plan the same way but keep to scenes that HTML can show.)

## Order of work

1. Write the idea in one sentence: *[object] becomes [result]*. Write three different ones, pick the one that fits only this product.
2. Pick a track with `score.py list` and run `score.py fit` for the wanted length. Note the drop and the final hit.
3. Put the biggest change of state on the drop and the logo on the final hit.
4. Fill in the shots between those two points, on beats. Under every shot, write what it hands over to the next.

## Structure of showtime-plan.md

```markdown
# Showtime plan: [App name]

Source: [project / website / repo / idea / images], [path, URL or idea]
Format: [landscape 1920x1080 / vertical 1080x1920 / square 1080x1080], [seconds] s, 60 fps
Tone: [preset or the user's own words], meaning [one sentence on pace, camera and restraint]

## The idea
[One sentence: object becomes result.]
Why only this product: [one sentence]

## What must be true
- Product name, tagline and labels, word for word: [...]
- The flow to show: [entry, key action, result]
- Colours: [values from the source]. Fonts: [names and files]
- Data: invented; [names, numbers that must agree everywhere]

## Music
[track], [bpm], drop at [s], final hit at [s], parts: [from score.py fit]
Credit line needed: [yes, text / no]

## Shots
| # | Time | What we see | Camera | Words | Sound | Hands over to the next |
|---|---|---|---|---|---|---|
| 1 | 0.00-0.88 | Three extreme close-ups of one invoice, cut on the hits | whip past, f/1.4 | none | tick, tick, tick | the paper |
| 2 | 0.88-3.76 | 347 invoices in a storm | flies through | 347 invoices. | impact | direction of flight |
| ... | | | | | | |

## Checks
- Loudest and calmest second: [..] and [..]
- Readable moments (for `reads` in cues.js): [times]
- Left out on purpose: [...]
```

## Duration guidance

Scene durations must sum to 15-25 seconds. Count them. When the user asked for a longer demo with `--duration`, hit that target instead (at most 60 seconds) and add scenes of the user flow rather than stretching holds.

- Under 15 seconds: too thin, add a scene or lengthen holds.
- Over 25 seconds without a `--duration` request: cut a scene or tighten timing.
- 18-22 seconds is the sweet spot for most showtime videos.

## Reading time (keep the pace, not at text's expense)

High pace comes from fast motion, fast transitions, and tight cuts — NOT from pulling text off screen before it can be read. Every text element a viewer must read needs enough fully-visible, settled time (entered, not yet exiting) to actually read it:

- Short label or 1-3 word line: about 0.8s settled.
- Headline or full sentence: about 0.3s per word, minimum ~1.2s. The hook line gets the most.

Plan that floor, then keep everything else fast: entrances and transitions stay snappy (0.3-0.6s) and motion stays energetic. A line can SLAM in fast and then HOLD — fast-in plus an adequate hold reads as punchy AND legible.

Two failure modes to design out at the plan stage:

- **Too much text for the scene length.** A 4s scene lands maybe 2-3 short reads at the floor, not 6. If a scene carries more text than its duration allows, cut copy or split the scene — do not speed it up.
- **Sequential text snapped onto a fast beat.** Beat-grid reveals can land ~0.5s apart at 110+ BPM (this is what rushed the bicycles spec rows). That spacing is fine for accents (glows, dots, ticks) but too fast for readable lines. For sequential TEXT, hold each item to the floor: snap to every other beat, or reveal them quickly and hold the full set on screen afterward. Flag any sequential text reveal in the storyboard with its intended hold.

## Choosing what to show

Every showtime video must show something real from the product. Options, in preferred order:

1. **Rebuild a working-app moment** — the upload screen, the result view, the dashboard with real-looking content. Use real source from `app/`, `pages/`, or routed components — not just the landing page. This is the most compelling option whenever the product has a flow. The product *doing* its thing beats the product *describing* its thing.
2. **Rebuild one interface element** — a hero card, swipe UI, progress meter, stat block. Strong when there is no flow to show.
3. **Animate the core concept** — if the product is "taxis for taxis", animate two taxis where one is in the other. Pure graphic but grounded in the idea.
4. **Text-forward sequence** — if the product is copy-driven (Psychologists for Chatbots), let the copy be the visual. Giant display type, minimal chrome.

Never fill scenes with abstract patterns, color washes, or generic motion graphics that could belong to any video.

## Bias the storyboard toward the user flow

If Step 1 question 9 identified a real user flow, the **centerpiece scenes must show that flow** — not just landing-page recreations.

Good (working-app scenes):
- "Upload screen — cursor drops a video file. Filename appears. Progress bar fills 0→100% in 1.2s."
- "Three result thumbnails pop in: 0:15, 0:23, 0:31. Each shows a vertical clip frame with a real-looking caption."
- "Inbox row appears, gets a green 'resolved' badge, slides off the top of the list."

Avoid (marketing-only scenes when a flow exists):
- "16:9 → 9:16 transform diagram" — that's a *diagram of what the product does*, not the product doing it.
- "Three stat cards: 10x faster / 0 cuts / 3 clips" — that's the landing page's social-proof row, not the product.

Stat cards, headline blocks, and the landing-page hero still have a place — but at most one of them, used as a frame around the flow, not as a substitute. The centerpiece is the working app.

If the project has no app (landing-page-only static site), skip this section and recreate the landing-page strongest visual instead.

For a **website** source, the flow comes from the captured screenshots. For **images**, the images are the flow: animate them in order. For an **idea**, the flow is designed from the description and shown as mockups.
