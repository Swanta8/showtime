#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=1.26", "pillow>=10"]
# ///
"""Showtime review: measure a rendered film and lay out what to look at.

  review.py <film.mp4> [--out dir] [--cues cues.js] [--compare other.mp4]

Writes report.json, sheet.png (one frame per half second) and phone.png (390 px wide, true size).
Numbers point at places to look. They never prove that a film is good.
"""
from __future__ import annotations
import argparse, json, re, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

W, H = 160, 90


def die(m): sys.exit(f"review: {m}")


def probe(p: Path) -> dict:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(p)], capture_output=True)
    if r.returncode: die(f"cannot read {p}: {r.stderr.decode().strip()}")
    j = json.loads(r.stdout); v = next((s for s in j["streams"] if s["codec_type"] == "video"), None) or die("no video stream")
    a, b = v["r_frame_rate"].split("/")
    return {"width": v["width"], "height": v["height"], "fps": round(int(a) / int(b), 3), "seconds": round(float(j["format"]["duration"]), 3), "mb": round(int(j["format"]["size"]) / 1e6, 2), "audio": any(s["codec_type"] == "audio" for s in j["streams"]), "pix_fmt": v["pix_fmt"]}


def frames(p: Path, fps: int, w: int, h: int, rgb=False) -> np.ndarray:
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-vf", f"fps={fps},scale={w}:{h}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24" if rgb else "gray", "-"], capture_output=True)
    return np.frombuffer(r.stdout, np.uint8).reshape((-1, h, w, 3) if rgb else (-1, h, w))


def pace(p: Path) -> tuple[dict, np.ndarray]:
    f = frames(p, 30, W, H).astype(np.int16)
    d = (np.abs(f[5:] - f[:-5]) > 6).mean((1, 2))  # share of the picture that changes within a sixth of a second
    still = d < .01; runs, s = [], None
    for i, v in enumerate([*still, False]):
        if v and s is None: s = i
        if not v and s is not None:
            if i - s >= 21: runs.append([round(s / 30, 2), round((i + 5) / 30, 2)])
            s = None
    lum = (f / 255.) ** 2.2; big = np.diff(lum[::2], axis=0); up, dn = (big > .1).mean((1, 2)) > .25, (big < -.1).mean((1, 2)) > .25
    sign = [(i / 15, 1 if up[i] else -1) for i in np.flatnonzero(up | dn)]  # a flash is a swing up and back: count changes of direction
    ev = np.array([t for k, (t, g) in enumerate(sign) if k == 0 or g != sign[k - 1][1]]); worst = max((int(((ev >= t) & (ev < t + 1)).sum()) for t in ev), default=0)
    return {"moving_median_pct": round(float(np.median(d)) * 100, 1), "nearly_still_pct": round(float(still.mean()) * 100, 1), "still_runs": runs, "first_second_pct": round(float(d[:30].mean()) * 100, 1), "max_flash_swings_per_second": worst, "black_frames": int((f.max((1, 2)) < 12).sum())}, d


def sound(p: Path) -> dict:
    s = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(p), "-af", "ebur128=peak=true,silencedetect=n=-50dB:d=0.7", "-f", "null", "-"], capture_output=True).stderr.decode()
    g = lambda r: (re.findall(r, s) or [None])[-1]
    return {"lufs": g(r"I:\s+(-?[\d.]+) LUFS"), "peak_db": g(r"Peak:\s+(-?[\d.]+) dBFS"), "silences_from": [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", s)]}


def sheet(p: Path, info: dict, out: Path, marks: list[float]) -> None:
    r = info["width"] / info["height"]; w = 384 if r > 1 else 240; h = round(w / r); n = min(80, int(info["seconds"] * 2)); f = frames(p, 2, w, h, True)[:n]; cols = 5 if r > 1 else 8; rows = -(-len(f) // cols)
    im = Image.new("RGB", (cols * w, rows * (h + 18)), (20, 20, 22)); d = ImageDraw.Draw(im)
    for i, a in enumerate(f):
        x, y = i % cols * w, i // cols * (h + 18); im.paste(Image.fromarray(a), (x, y + 18)); d.text((x + 4, y + 3), f"{i / 2:.1f}s", fill=(230, 230, 230))
    im.save(out / "sheet.png")
    pick = (marks or [info["seconds"] * k for k in (.08, .22, .36, .5, .64, .78, .92)])[:8]; pw = 390; ph = round(pw / r); im = Image.new("RGB", (pw * 4 + 30, (ph + 10) * (-(-len(pick) // 4))), (20, 20, 22))
    for i, t in enumerate(pick):
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", str(p), "-frames:v", "1", "-vf", f"scale={pw}:{ph}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
        if raw: im.paste(Image.frombytes("RGB", (pw, ph), raw), (i % 4 * (pw + 10), i // 4 * (ph + 10)))
    im.save(out / "phone.png")


def advice(v: dict, p: dict, s: dict | None) -> list[str]:
    o = []
    if v["fps"] < 50: o.append(f"{v['fps']} fps; fast motion reads better at 60")
    if p["first_second_pct"] < 3: o.append("almost nothing moves in the first second; open inside the action")
    if p["nearly_still_pct"] > 40: o.append(f"nearly still for {p['nearly_still_pct']}% of the film; look at still_runs")
    if p["max_flash_swings_per_second"] > 6: o.append("more than three full flashes in one second: unsafe for photosensitive viewers, soften or slow them")
    if p["black_frames"]: o.append(f"{p['black_frames']} black frames; make sure they are intended")
    if s and s["lufs"] and not -17 < float(s["lufs"]) < -12: o.append(f"loudness {s['lufs']} LUFS; aim for about -14")
    if s and s["peak_db"] and float(s["peak_db"]) > -.8: o.append("peaks above -0.8 dBFS can distort after upload")
    return o


def main() -> None:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("film", type=Path); a.add_argument("--out", type=Path); a.add_argument("--cues", type=Path); a.add_argument("--compare", type=Path); o = a.parse_args()
    if not o.film.is_file(): die(f"{o.film} does not exist")
    out = o.out or o.film.parent / "review"; out.mkdir(parents=True, exist_ok=True)
    v = probe(o.film); p, _ = pace(o.film); s = sound(o.film) if v["audio"] else None; marks = []
    if o.cues:
        m = re.search(r"\{.*\}", o.cues.read_text(), re.S); c = json.loads(m.group(0)) if m else {}; marks = c.get("reads", [])
        if c.get("length") and abs(c["length"] - v["seconds"]) > .1: die(f"the film is {v['seconds']}s but the cues say {c['length']}s")
    sheet(o.film, v, out, marks); rep = {"file": o.film.name, "video": v, "pace": p, "sound": s, "look_at": advice(v, p, s)}
    if o.compare: rep["compare"] = {"file": o.compare.name, "pace": pace(o.compare)[0]}
    (out / "report.json").write_text(json.dumps(rep, indent=1) + "\n"); print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
