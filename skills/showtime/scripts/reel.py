#!/usr/bin/env python3
"""Moving pictures for the film engine: turns clips and stills into one sheet, a row per clip and a column per frame.

  python3 reel.py out.jpg clip.mp4@3.5 other.mp4@8 still.png ... [--frames 16] [--fps 12] [--size 480x270]

@seconds is where a clip starts. Prints the options for cine.reel(url, {...}). Needs ffmpeg.
"""
import argparse, json, pathlib, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

LIMIT = 8192  # largest texture most GPUs accept

def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("out"); a.add_argument("clips", nargs="+"); a.add_argument("--frames", type=int, default=16)
    a.add_argument("--fps", type=float, default=12); a.add_argument("--size", default="480x270"); o = a.parse_args()
    w, h = map(int, o.size.split("x")); n = len(o.clips)
    if w * o.frames > LIMIT or h * n > LIMIT:
        sys.exit(f"The sheet would be {w * o.frames}x{h * n}; the limit is {LIMIT}. Use fewer frames or clips, or a smaller --size.")
    fill = f"scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h},setsar=1"
    with tempfile.TemporaryDirectory() as d:
        def row(k):
            name, _, at = o.clips[k].rpartition("@")
            if not name: name, at = o.clips[k], "0"
            if not pathlib.Path(name).is_file(): return f"{name} does not exist"
            still = pathlib.Path(name).suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
            src = ["-loop", "1", "-i", name] if still else ["-ss", at, "-i", name]
            r = subprocess.run(["ffmpeg", "-v", "error", "-y", *src, "-vf", f"fps={o.fps},{fill},tile={o.frames}x1", "-frames:v", "1", f"{d}/{k:03d}.png"], capture_output=True, text=True)
            if r.returncode or not pathlib.Path(f"{d}/{k:03d}.png").exists(): return f"{name} at {at}s: {r.stderr.strip() or 'too short for this many frames'}"
        with ThreadPoolExecutor(4) as pool:
            wrong = [m for m in pool.map(row, range(n)) if m]
        if wrong: sys.exit("\n".join(wrong))
        stack = [] if n == 1 else ["-filter_complex", f"vstack=inputs={n}"]
        r = subprocess.run(["ffmpeg", "-v", "error", "-y", *[x for k in range(n) for x in ("-i", f"{d}/{k:03d}.png")], *stack, "-q:v", "3", "-frames:v", "1", o.out], capture_output=True, text=True)
        if r.returncode: sys.exit(r.stderr)
    print(json.dumps({"clips": n, "frames": o.frames, "fps": o.fps}), f"{pathlib.Path(o.out).stat().st_size / 1e6:.1f} MB")

if __name__ == "__main__":
    main()
