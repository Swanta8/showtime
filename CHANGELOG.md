# Changelog

All notable changes to Showtime by jimme.xyz are listed here. Versions follow [semver](https://semver.org/).

## 2.3.0 — 2026-12-23

- **Blocks:** `cine.blocks` draws thousands of solid boxes that change place, size, and colour. A city, a stack of containers, a skyline of bars, or something that breaks into cubes, with lit windows, edges, and fog.

## 2.2.0 — 2026-12-23

- **True 4K:** render with `--resolution landscape-4k` (or `portrait-4k`, `square-4k`) and every shot is drawn at twice the size, with the same framing, glow, and blur. Films need no changes. Before, the picture was only enlarged.
- How to deliver a sharp film on the web: a 1440p HEVC file with a 1080p H.264 fallback.

## 2.1.0 — 2026-12-22

More to look at, and more ways to get from one picture to the next.

- **Solid shapes:** curved screens, rings, spheres, and tori, in matte, glass, soap film, satin, and sun. One shape can turn into another, wave, ripple, or burn away.
- **Moving pictures:** `reel.py` packs clips into one sheet, so a wall or ring of hundreds of screens can all play.
- **The globe:** dotted continents, places, and routes that pass behind the earth. The land mask comes from Natural Earth (public domain).
- **Paint and light:** ink splashes and coronas.
- **Type:** text on a curve, and typing with a caret.
- **Seven new transitions:** pixel, seam, bands, ink, cells, whip, and ripple.
- HTML panels are parsed in an inert document, and scripts and frames in them are removed.
- A node with width or height 0 is skipped instead of stopping the film.

## 2.0.0 — 2026-12-22

Showtime is now a cinematic film builder for agents.

- **Cine**, its own film engine (WebGL2, no dependencies): 3D camera, real motion blur and depth of field, swarms that turn one thing into another, 3D type, eight transitions, light, bloom, and grading.
- **Music:** 11 new tracks next to the five existing ones, each with its tempo, drops, ending, licence, and credit line in `library.json`.
- **`score.py`** cuts a track so the drop and the real ending land where the film needs them, adds recorded and synthesised effects, and masters the mix to -14 LUFS.
- **`review.py`** measures a render and makes a contact sheet and phone-size frames.
- New references for directing and for the engine, a working template, and a complete example film.
- New options `--track` and `--classic`. `--classic` keeps the HTML workflow of version 1.
- Films are rendered at 60 frames per second.
- The Happy Beats tracks are now documented as CC BY 4.0 and get a credit line in the share copy.

## 1.1.0 — 2026-09-23

Showtime now makes demo videos from more than the current project.

- `/showtime <url>` captures a live website or a local dev server (`http://localhost:3000`) with Hyperframes and builds the video from its screenshots, colors, fonts, and text.
- `/showtime <github-url>` reads a repo from a read-only shallow clone, and can also capture the demo site it links.
- `/showtime --idea "..."` turns an idea with no code yet into a concept video with designed UI mockups.
- `/showtime <image paths>` uses your screenshots or mockups as the real UI.
- `--duration` now allows longer demos, up to 60 seconds; 15–25 seconds stays the default.
- README explains every source with examples.

## 1.0.0 — 2026-09-23

First release of Showtime by jimme.xyz.

- `/showtime` reads the current project and turns it into a short launch video with music, motion, and share copy, rendered with Hyperframes.
- Seven tone presets plus freeform direction, landscape, vertical, and square formats, and bundled music with beat cues.
- Launch site in `docs/` with the Showtime spotlight logo, neon magenta theme, and a gallery of apps by jimme.xyz: Bookmark Importer, Factuur Analyzer, and Perceel LeadGen.
- Installable as a Claude Code plugin via `/plugin marketplace add Swanta8/showtime`.
