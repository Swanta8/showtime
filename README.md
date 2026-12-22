<img src="docs/assets/logo.svg" alt="Showtime by jimme.xyz logo" width="72">

# Showtime by jimme.xyz

**You built it. Now it is showtime.**

![the /showtime launch site — you built it, now it is showtime](docs/assets/hero.png)

Showtime is a Claude Code skill, run with `/showtime`, that turns your website, app, project, or idea into a short cinematic film: camera moves, depth of field, thousands of moving pieces, and a soundtrack cut to the beat. One command. It has its own film engine and is rendered by [HyperFrames](https://hyperframes.heygen.com/).

Made by [jimme.xyz](https://jimme.xyz).

## Install

```bash
/plugin marketplace add Swanta8/showtime
/plugin install showtime@showtime
```

Then run `/showtime` inside any project, or give it a URL or an idea from anywhere.

**Any other agent** — one command via the [`skills`](https://github.com/vercel-labs/skills) CLI (Cursor, Codex, Copilot, Gemini CLI, opencode, and more):

```bash
npx skills add https://github.com/Swanta8/showtime --skill showtime
```

Add `-g` to install globally (available in every project); drop it to scope to the current one.

<details>
<summary>No installer? Copy the skill directly.</summary>

```bash
rsync -a --exclude '.DS_Store' skills/showtime/ ~/.claude/skills/showtime/
```

Restart Claude Code after copying.
</details>

### Also works with

This repo exposes the skill at every agent's standard discovery path via symlinks. No extra config needed.

| Agent | How it discovers |
|---|---|
| **Google Antigravity** | Auto-detects from `.agents/skills/showtime/` at project root or `~/.gemini/config/skills/showtime/` globally |
| **opencode** | Auto-detects from `.opencode/skills/showtime/` at project root |
| **Codex CLI** | Reads `.agents/skills/showtime/`, walking up to repo root |
| **Claude Code** | Also reads `.claude/skills/showtime/` (in addition to the `.claude-plugin/` marketplace install above) |
| **Other agents** | Point custom instructions at `skills/showtime/SKILL.md` — see [`docs/other-agents.md`](docs/other-agents.md) |

> **Windows users:** Git requires `git config core.symlinks true` (or `git clone -c core.symlinks=true`) and Windows Developer Mode or Administrator privileges to create symlinks. If symlinks don't work on your system, copy `skills/showtime/` to the agent's skill directory manually instead.

## Use it

Give `/showtime` whatever you have. It works out the source from what you type:

| You have | Type | What it uses |
|---|---|---|
| **A project on your machine** | `/showtime` (inside the project folder) | The code: pages, styles, components, README |
| **A live website** | `/showtime https://example.com` | Screenshots, colors, fonts, text, and images from the site |
| **An app running locally** | `/showtime http://localhost:3000` | The same as a website, straight from your dev server |
| **A GitHub repo** | `/showtime https://github.com/owner/repo` | A read-only copy of the code, plus the live demo if the README links one |
| **An idea, nothing built yet** | `/showtime --idea "a budgeting app that roasts your spending"` | Your description; it designs the UI mockups itself and presents the video as a concept |
| **Screenshots or mockups** | `/showtime ./screens/home.png ./screens/result.png` | Your images as the real UI, animated in order |

Screenshots can also be added next to any other source as extra material.

A few things to know:

- **Websites:** only public pages are captured. Showtime never logs in or fills in forms; for a page behind a login, use screenshots instead. Screenshots stay on your machine. Make a video of someone else's site only with their permission.
- **Repos:** the code is read, never installed or run.
- **Ideas:** the share copy says it is a concept or coming soon, never that it already ships.
- **Privacy:** secrets, API keys, and real customer data never end up in the video; real-looking stand-ins are used instead.

## Options

Add any of these after the source. They all combine.

| Option | What it does | Default |
|---|---|---|
| `--duration <seconds>` | Length of the video, up to 60 seconds | 15–25 seconds, picked to fit |
| `--format <shape>` | `landscape` (YouTube, websites), `vertical` (Reels, TikTok, Shorts), or `square` (LinkedIn, feeds) | `landscape` |
| `--tone <preset or description>` | The style: `default`, `polished`, `yc-parody`, `chaotic`, `deadpan`, `cinematic`, `app-store`, or your own words | Picked to fit the product |
| `--title "<name>"` | The product name shown in the video | Taken from the source |
| `--idea "<description>"` | Make a concept video of something that is not built yet | — |
| `--track <name or file>` | One of the 16 bundled tracks, or your own audio file | Picked to fit |
| `--voice` | Adds a voiceover (Kokoro, through HyperFrames) | Off |
| `--classic` | Simple HTML scenes instead of the film engine | Off |
| `--no-music` | Leaves out the music | Music on |
| `--no-sfx` | Leaves out the sound effects | Sound effects on |

Examples:

```text
/showtime --duration 45
/showtime --track ascend --tone polished
/showtime https://example.com --duration 30 --format vertical
/showtime --tone "fake Series A launch from 2016"
/showtime http://localhost:3000 --tone app-store --voice
/showtime --idea "a budgeting app that roasts your spending" --format square
```

## What you get

You get a `showtime-output/` folder with the plan, the film's source, a review (measurements, contact sheet, phone-size frames), share copy, a poster image, and the rendered `showtime.mp4` at 60 frames per second. For a website or repo, the captured pages or cloned code sit in the same folder.

## How it works

1. **Direct.** The agent reads the source and looks for one idea: one object from your product that goes through the whole film and keeps changing. It picks a track and puts the biggest change on the drop.
2. **Build.** The film is written for **Cine**, a small WebGL2 engine in this repo without dependencies. Every frame is computed 16 to 96 times across the shutter and the lens, so motion blur and depth of field are real. It draws curved screens, glass, silk, ink, a globe with routes, and walls of playing video, and has fifteen transitions.
3. **Score.** `score.py` cuts the track so its drop and its own ending land in the right place, adds effects from the same cue sheet as the picture, and masters it to -14 LUFS.
4. **Review.** `review.py` measures pace, still stretches, flashes, and loudness, and makes a contact sheet and phone-size frames. The agent looks, fixes, and renders again.

[HyperFrames](https://hyperframes.heygen.com/) turns the result into a video. A finished example is in [`skills/showtime/examples/factuur-analyzer/`](skills/showtime/examples/factuur-analyzer/).

## Requirements

- An agent that supports Agent Skills — Claude Code, opencode, Codex CLI, or any agent with custom instructions (see "Also works with" above)
- Node.js 22+
- FFmpeg on `PATH`
- HyperFrames CLI — `npx hyperframes` (check it with `npx hyperframes doctor`)
- [uv](https://docs.astral.sh/uv/) for the sound and review scripts; it fetches Python and the packages by itself
- A machine with WebGL2 (any recent laptop); without it, use `--classic`

## What's in this repo

- `skills/showtime/` — the skill: engine, template, example, scripts, references, music, and SFX
- `docs/` — the launch site (GitHub Pages)
- `.claude-plugin/` — plugin manifest + marketplace catalog
- `.claude/skills/showtime/` — symlink → `skills/showtime/` (Claude Code discovery)
- `.agents/skills/showtime/` — symlink → `skills/showtime/` (Codex CLI + opencode discovery)
- `.opencode/skills/showtime/` — symlink → `skills/showtime/` (opencode discovery)

## Credits

- Music — Alexander Nakarada, Kevin MacLeod, Nihilore, Sascha Ende, Tricks & Traps, and HoliznaCC0. Licences and credit lines: [`skills/showtime/assets/music/README.md`](skills/showtime/assets/music/README.md). Most tracks are CC BY 4.0: **publish the credit line with your film.** Showtime puts it in the share copy.
- Sound effects — [Kenney](https://kenney.nl/)
- Rendering — [HyperFrames](https://hyperframes.heygen.com/)

## Contributing

Contributions, ideas, and new demo showtimes are welcome — open an issue or a PR.
