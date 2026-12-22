---
name: showtime
description: Make a cinematic launch or demo video of a project, website, app, GitHub repo, idea, or screenshots: a directed film with camera moves, depth of field, motion blur, thousands of moving pieces and a soundtrack cut to the beat. Use when someone says "/showtime", "it's showtime", "make a launch video", "make a trailer for this app", "make a demo video of this site", "turn this URL into a video", "turn this idea into a video", or wants to show what they built. Works from the current project code by default; a URL, repo link, idea, or image paths in the invocation switch the source.
---

# /showtime

You built it. Now it is showtime.

## Invocation dispatch (must happen first)

Before inspecting the project, parse the complete `/showtime` invocation. If the
invocation contains `--voice`, set `voice.enabled = true`. Enable narration
only for that run. Do not enable narration automatically and do not fall back
to the normal no-voice workflow.

`/showtime` turns a project, website, app, idea, or set of screenshots into a short cinematic film of the real product. You are the director and the editor: one idea, one object that goes through the whole film, cut to music.

## What this skill does

1. Reads the source to understand the product: the current project code, a live website, a GitHub repo, an idea, or screenshots.
2. Finds the one idea of the film and writes a shot list on the beats of a chosen track.
3. Builds the film with Cine, the engine that ships with this skill (WebGL2: 3D camera, real motion blur and depth of field, swarms, type, transitions, colour).
4. Mixes the soundtrack from the same cue sheet as the picture.
5. Renders with HyperFrames, measures the result, looks at it critically, fixes it, and writes the share copy.

## Parsing the invocation

The user may invoke with natural language or flags:

```
/showtime
/showtime --tone chaotic
/showtime --tone polished --format vertical
/showtime --track ascend --duration 20
/showtime this. Make it feel like a ridiculous startup launch.
/showtime https://example.com
/showtime http://localhost:3000 --tone app-store
/showtime https://github.com/owner/repo
/showtime --idea "a budgeting app that roasts your spending"
/showtime ./screens/home.png ./screens/result.png
```

Parse these options:

| Option | Values | Default |
|---|---|---|
| `--tone` | preset or freeform description | inferred |
| `--format` | `landscape`, `vertical`, `square` | `landscape` |
| `--duration` | seconds, up to 60 | auto (15-25s) |
| `--track` | a name from `score.py list`, or a path to your own audio file | chosen to fit |
| `--classic` | flag: HTML scenes instead of the film engine | film engine |
| `--no-music` | flag | music on |
| `--no-sfx` | flag | sfx on |
| `--title` | string | inferred from project |
| `--voice` | flag | narration off |
| `--idea` | description of a product that does not exist yet | none |
| URL, repo link, or image paths | positional | current project |

## Choosing the source

Pick exactly one primary source from the invocation, in this order:

1. `--idea "<text>"`, or a request that describes a product with no code, URL, or images: **idea**.
2. A `https://github.com/<owner>/<repo>` (or other git host) link: **repo**.
3. Any other `http://` or `https://` URL, including `localhost`: **website**.
4. One or more image paths (`.png`, `.jpg`, `.webp`) or images pasted into the conversation: **images**.
5. Nothing of the above: **project**, the current working directory.

Images can also be added next to another source as extra UI material. Record the chosen source at the top of `showtime-plan.md`. Each source has its own inspection path in Step 1.

Voice is opt-in. If `--voice` is present, use Kokoro via HyperFrames and do
not add any provider-selection logic. The voice workflow is intentionally
single-provider.

Tone can be a preset (`default`, `polished`, `yc-parody`, `chaotic`, `deadpan`, `cinematic`, `app-store`) or a creative direction such as "fake Series A launch from 2016", "museum exhibit", or "overproduced mobile game ad".

When the user gives freeform tone direction, map it to the nearest preset for pacing and structure, but preserve the user's direction in the plan and composition brief.

## Narration guidance

When `--voice` is enabled, write narration that complements the visuals, does
not simply read visible text, matches scene pacing, sounds natural and
conversational, and moves smoothly between scenes. Keep the script concise and
specific to the product so the voice feels like part of the edit rather than a
separate narration track.

---

## Output directory

By default, output goes to `showtime-output/`. To avoid overwriting previous runs, use a timestamped directory:

```
showtime-output-2026-05-04-143022/
```

Use a timestamp when:
- The user explicitly asks for a new run without overriding previous results
- A `showtime-output/` directory already exists in the project

Generate the timestamp at the start of the run (`YYYY-MM-DD-HHmmss`) and use it consistently for all output paths in that run: plan, brief, composition, render, and share copy.

## Skill directory

`<skill-dir>` is the directory containing this `SKILL.md`. Claude Code prints it as "Base directory for this skill" when the skill loads; for other agents it's wherever the skill was installed. Bundled assets are under `<skill-dir>/assets/` and scripts under `<skill-dir>/scripts/`. Don't guess an install path: a plugin install, a `~/.claude/skills/` copy, and this repo all put it somewhere different.

---

## Step 1: Inspect the project

**Read:** [references/step-1-inspect.md](references/step-1-inspect.md)

Inspect the chosen source (project, website, repo, idea, or images) and extract the information needed to plan the showtime video.

**Gate:** You can answer all 9 questions in the showtime planning rubric.

---

## Step 2: Direct it on paper

**Read:** [references/directing.md](references/directing.md), then [references/step-2-plan.md](references/step-2-plan.md)

Write `<output-dir>/showtime-plan.md`: the one-sentence idea, the track with its drop and final hit, and the shot list.

**Gate:** The idea fits this product only. Every shot continues the object, a shape, a position or a direction from the shot before it. The biggest change of state is on the drop. Shot times add up to 15-25 seconds, or to the requested `--duration` (at most 60).

---

## Step 3: Build the film

**Read:** [references/engine.md](references/engine.md), [references/step-3-compose.md](references/step-3-compose.md), [references/audio.md](references/audio.md)

Copy `<skill-dir>/template/` to `<output-dir>/composition/`, add the engine, then build: sound, blocking, detail, effects. `examples/factuur-analyzer/` is a finished film to learn from.

With `--classic`, follow [references/classic.md](references/classic.md) instead.

**Gate:** `npx hyperframes check` passes, the mix measures about -14 LUFS, and you have looked at stills just after every cut, hit and transformation.

---

## Step 4: Render, review, deliver

**Read:** [references/step-4-deliver.md](references/step-4-deliver.md)

Render, run `review.py`, look at the contact sheet and the phone-size frames, and fix what is weak. The first render is never the film: plan at least one round of changes.

**Gate:** `<output-dir>/showtime.mp4` exists and `review.py` has no open remarks (or you can explain each one). Poster `<output-dir>/showtime.jpg` is baked in as frame 0. `<output-dir>/share-copy.txt` includes the music credit when the track needs one.

---

## Tone system

Seven tone presets ship with `/showtime`. Each changes scripting energy, pacing, typography personality, and transition style. Presets are defaults, not limits.

Full definitions: [references/tones.md](references/tones.md)

| Tone | Energy | One-liner |
|---|---|---|
| `default` | Playful, clean, postable | Good vibes, light touch |
| `polished` | Serious, elegant | For projects that are not jokes |
| `yc-parody` | Deadpan startup energy | Fake seriousness applied to absurd projects |
| `chaotic` | Fast, loud, aggressive | Over-the-top and unhinged |
| `deadpan` | Calm, dry, understated | The joke is that nothing is a joke |
| `cinematic` | Dramatic, trailer-scale | The default when nothing else is asked |
| `app-store` | Smooth, feature-card clean | Corporate but not boring |

Always allow a freeform creative direction to refine or override the preset.

---

## Creative laws

These apply to every showtime video regardless of tone.

**Short.** 15–25 seconds by default. A longer demo (up to 60 seconds) only when the user asks for it with `--duration`.

**Readable.** Keep the pace high through motion and cuts, never by flashing text. Every line a viewer must read holds long enough to read it (short label ~0.8s settled; a sentence ~0.3s per word). Fast-in, then hold — never fast-in, then gone.

**Specific.** The video must feel like it was made for this exact product, not any product.

**Show the thing.** At least one scene must display actual UI, copy, or a key visual from the product. For an idea, that is a designed mock of its UI, based on the idea itself. No abstract filler.

**No generic SaaS language.** "Streamline your workflow" is banned. Use the project's actual copy and claims.

**The hook is everything.** The first 2 seconds determine whether someone keeps watching. Plan the hook before anything else.

**One object.** Something from the product goes through the whole film and keeps changing. If a shot could be left out without anyone missing it, leave it out.

**Cut to the music.** The drop and the final hit of the track are fixed; the film is built around them.

**Funny earns its place.** Humor should come from the project's absurdity, not from trying to be funny.

**Pattern:**
```
Inside the action (1s) → Scale and hook line (3s) → Order (3s) → One item, close and calm (3s) → Breath → DROP: the big change (1s) → Proof (4s) → Object becomes logo (3s)
```

This is a starting shape, not a template. Find the order that fits the idea.
