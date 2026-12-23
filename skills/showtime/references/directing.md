# Directing: how a film gets good

Read this before writing the plan. The engine can do almost anything, so the film is decided here.

## 1. One idea, one object, all the way through

Pick one physical thing from the product and never let go of it: the invoice, the message, the pin, the file. Every shot is a new state of that same thing. Write it as one sentence before anything else:

> 347 papers in a storm become one table.

- **Good:** paper storm, papers snap into a wall, papers stream into the app, one paper is read, that paper breaks into pieces, the pieces become the table, the table becomes a dot, the dot is the full stop in the logo.
- **Bad:** headline, floating screenshot, three feature cards, logo.

If two neighbouring shots do not share the object, a shape, a position or a direction of travel, one of them does not belong. Test the sentence on another product: if it still fits, it is too generic.

## 2. Choose the music first

The film is cut to a track, not the other way round. `score.py list --mood cinematic`, pick by the shape of the story, then `score.py fit` gives the time of the drop and the final hit. Those two times are fixed points: the biggest change of state lands on the drop, the logo lands on the final hit. A track without an ending is faded, a track with one is spliced to its own ending. Never fade out a good ending.

| The film is | Start with |
|---|---|
| a trailer, hits with air between them | `trailer`, `hiding-your-reality`, `gothamlicious` |
| data, scale, machines | `industrial-cinematic`, `voltaic`, `big-drumming` |
| speed, a clear before and after around a drop | `ascend`, `flying-temple`, `coming-home`, `neon-laser-horizon` |
| warm, light, funny | `make-funk`, `happy-beats-1` to `-12` |

## 3. The energy curve

A film that is loud all the time is flat. Draw the curve in the plan:

1. **0 to 1 s: inside the action.** No logo, no fade from black, no title card. Extreme close shots of the real thing, cut on the first hits.
2. **Scale.** Pull out and show how much of it there is. The hook line lands here.
3. **Order.** Chaos falls into line on the beat, or the first real action in the app.
4. **Close and calm.** One item, one readable sentence. The contrast is what makes the drop big.
5. **The breath.** 0.3 to 0.8 s before the drop: everything shrinks, darkens or stops. `dips` and `muffle` do the same to the music.
6. **The drop.** The largest change of state in the film, on the exact frame.
7. **Proof.** The result, large and readable, with small movements on the beat.
8. **Ending.** The object becomes the logo. Hold still at least one second.

## 4. Camera

- Every shot has a move with a reason: push in to read, pull out to show scale, orbit to show that something has depth.
- Enter fast and settle: `keys(t, [[0, -54], [1.4, 11, "outExpo"]])` for yaw together with zoom. Then keep a slow drift. A completely still camera looks like a slide.
- Cut on movement. The next shot continues the direction of the last one.
- `shake` only on hits, never as decoration.
- Depth of field is for close shots (`aperture` 14 to 34). At `aperture` 5 to 10 a table stays readable. Focus the thing that must be read.

## 5. Real interface, large

- Rebuild the actual screens: real labels, real colours, real fonts, invented but believable data. Never show customer data, keys or internal addresses. Show a small "Sample data" label when figures could be taken for real ones.
- A whole window at 60% is unreadable on a phone. Crop to the part that matters and make it big. Smallest readable text: 28 px at 1920 wide, 40 px for what the viewer must read.
- Numbers must be right at rest. A counter that ends on 1,207 while the label says 1,208 is a bug.

## 6. Words

- At most five headlines, at most five words each. They say what the picture cannot.
- Settled time: 0.8 s for one to three words, 0.3 s per word above that, at least 1.2 s.
- Put them in `hud` so they keep still while the camera moves. Keep them over a calm or dark area; dim what is behind them.
- No generic lines ("streamline your workflow"). No em dashes in on-screen text.

## 7. Effects are verbs

Use an effect because the story does that thing at that moment.

| The story does this | Use |
|---|---|
| breaks open, is analysed, is counted | `tiles` + `swarm` |
| is built, stacked, or compared by height | `blocks`: a city, containers, bars you can walk past |
| many become one | `swarm` to a small `sphere`, or a flock of nodes with one target |
| becomes something else | the same swarm, `pos` of the next thing; or a match cut with `locate` |
| falls into place | `spring` per item, staggered over the beat |
| is read | a scan line and rows that lift off the page |
| is chosen | the row or card comes forward in z with a shadow, the rest dims |
| time or place changes | one transition: `zoom`, `iris` from the clicked button, `leak`, `wipe`, `whip` |
| there are very many of them | `reel` on a swarm wall or on a ring around the words |
| it goes somewhere, or is everywhere | `globe` with an `arc` that stays in the film |
| something bursts out | `ink`, on the drop, once |
| is asked | `typed`, then the send button is the cut |
| is switched on | the light of the switch is the light of the next shot |

Hard cuts are the default. Two or three designed transitions per film are enough. `glitch` and `flash` once at most.

Glass, silk, fire and worlds are easy to add and mean nothing by themselves. Use one only if the product has a reason for it. A film about the engine itself is the exception.

## 8. Things that make a film look cheap

- White areas blown out by `exposure`, `bloom` and `emit` together. White panels need `emit` 0.6 to 1 and gentle kicks (`exposure` 1 + 0.4). Lights and particles may go above 1.
- `aberration` above 1 for longer than a few frames; rainbow edges on text.
- Everything arriving at the same time, with the same ease.
- Glows, particles and gradients with no link to the product.
- A new style in every shot. Fix two or three colours, one lamp setup, one grade for the whole film.
- Screens with visible content in a wall or ring that nobody checked. Every clip in a `reel` is published: look at each one for names, prices and addresses.
- Three or more full-screen flashes in one second. That is unsafe for photosensitive viewers; `review.py` counts them.

## Tone

| Tone | Cuts | Camera | Effects |
|---|---|---|---|
| `cinematic` (default) | fast opening, long middle, drop | large moves, depth of field | full range, one big transformation |
| `polished` | 4 to 6 shots | slow orbits, long settles | light, shadow, one transformation |
| `default` | 6 to 8 shots | lively, springy | staggered objects, light swarm |
| `app-store` | one shot per feature | frontal, slight tilt | rows and cards that come forward |
| `chaotic` | cut on every beat | whip moves, shake | glitch, zoom, speed changes |
| `deadpan` | 3 or 4 shots, hard cuts | locked, slow push | almost none; the pause is the joke |
| `yc-parody` | hard cuts | slow, self-important push-ins | trailer scale for something tiny |

`tones.md` holds the writing voice for each tone.
