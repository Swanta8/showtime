#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=1.26", "scipy>=1.11"]
# ///
"""Showtime score: read a track, fit it to a film, and mix the soundtrack.

  score.py list                              the bundled library
  score.py map  <file> [--bpm 128]           tempo, downbeat, drops, breaks and ending
  score.py fit  <track> --length 20 [--drop 6]   where to start and cut so the drop and the ending land
  score.py mix  <cues.js|cues.json> <out.wav>    music + effects, mastered to -14 LUFS

`mix` reads the same cue file as the film, so picture and sound cannot drift apart.
"""
from __future__ import annotations
import argparse, json, math, re, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48000
ASSETS = Path(__file__).resolve().parent.parent / "assets"
LIB = ASSETS / "music" / "library.json"


def die(msg: str):
    sys.exit(f"score: {msg}")


def read(path: Path, rate=SR, ch=2) -> np.ndarray:
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", str(ch), "-ar", str(rate), "-f", "f32le", "-"], capture_output=True)
    if r.returncode or not r.stdout:
        die(f"cannot read {path}: {r.stderr.decode()[:200].strip() or 'empty'}")
    return np.frombuffer(r.stdout, np.float32).reshape(-1, ch).astype(np.float64)


# ------------------------------------------------------------------ reading music
def onsets(x: np.ndarray, sr: int, hop: int, lo: float, hi: float) -> np.ndarray:
    n = 1024
    f = np.fft.rfftfreq(n, 1 / sr)
    m = (f >= lo) & (f <= hi)
    pad = np.concatenate([np.zeros(n // 2), x, np.zeros(n)])
    fr = np.lib.stride_tricks.sliding_window_view(pad, n)[::hop]
    w = np.hanning(n)
    s = np.concatenate([np.log1p(200 * np.abs(np.fft.rfft(fr[i:i + 4000] * w))[:, m]) for i in range(0, len(fr), 4000)])
    d = np.maximum(np.diff(s, axis=0, prepend=s[:1]), 0).mean(1)
    k = int(.4 * sr / hop)
    return np.maximum(d - np.convolve(d, np.ones(k) / k, "same"), 0)


def comb(env: np.ndarray, rate: float, bpm: float) -> tuple[float, float]:
    p = 60 / bpm * rate
    g = np.arange(int(len(env) / p) - 1) * p
    ph = np.arange(0, p, 1.0)
    i = np.minimum((g[None] + ph[:, None]).round().astype(int), len(env) - 1)
    s = env[i].mean(1)
    b = int(s.argmax())
    return float(s[b]), float(ph[b] / rate)


def analyse(path: Path, hint: float | None = None) -> dict:
    sr, hop = 22050, 128
    x = read(path, sr, 1)[:, 0]
    T, rate = len(x) / sr, sr / hop
    full, low = onsets(x, sr, hop, 60, 9000), onsets(x, sr, hop, 35, 170)
    env = full / (full.max() + 1e-9) + low / (low.max() + 1e-9)
    if hint:
        rough = [hint]
    else:
        a = env - env.mean()
        ac = np.fft.irfft(np.abs(np.fft.rfft(a, 2 * len(a))) ** 2)[: int(rate * 1.2)]
        cand = np.arange(75, 180, .5)
        sc = [sum(ac[min(len(ac) - 1, int(round(60 / b * rate * k)))] for k in (1, 2) if 60 / b * k < 1.19) / (2 if 60 / b * 2 < 1.19 else 1) * math.exp(-.5 * (math.log2(b / 122) / .7) ** 2) for b in cand]
        rough = [float(cand[int(np.argmax(sc))])]
    r0 = rough[0]
    grid = np.arange(r0 * .985, r0 * 1.015, .02)
    best = max(grid, key=lambda b: comb(env, rate, b)[0])
    best = max(np.arange(best - .03, best + .03, .002), key=lambda b: comb(env, rate, b)[0])
    if abs(best - round(best)) < .06:
        best = float(round(best))
    _, zero = comb(env, rate, best)
    beat = 60 / best
    # energy per beat, whole band and bass
    bass = sosfilt(butter(4, [35, 150], "band", fs=sr, output="sos"), x)
    nb = int((T - zero) / beat)
    cut = [(int((zero + i * beat) * sr), int((zero + (i + 1) * beat) * sr)) for i in range(nb)]
    e = np.array([np.sqrt(np.mean(x[a:b] ** 2)) + 1e-6 for a, b in cut])
    lo = np.array([np.sqrt(np.mean(bass[a:b] ** 2)) + 1e-6 for a, b in cut])
    e, lo = 20 * np.log10(e / np.percentile(e, 95)), 20 * np.log10(lo / np.percentile(lo, 95))
    # downbeat: the phase of four where the level changes most
    j = np.abs(np.diff(lo, prepend=lo[:1])) + np.abs(np.diff(e, prepend=e[:1]))
    ph = int(np.argmax([np.sort(j[k::4])[-8:].sum() + low[np.minimum(((zero + np.arange(k, nb, 4) * beat) * rate).astype(int), len(low) - 1)].mean() for k in range(4)]))
    zero += ph * beat
    e, lo = e[ph:], lo[ph:]
    drops, breaks = [], []
    for i in range(4, len(e) - 4):
        if i % 4:
            continue
        a, b = lo[i - 4:i].mean(), lo[i:i + 4].mean()
        ga, gb = e[max(0, i - 4):i].mean(), e[i:i + 4].mean()
        t = round(zero + i * beat, 3)
        if max(b - a, gb - ga) > 5 and lo[i:i + 8].mean() > -14:
            drops.append({"t": t, "beat": i, "rise_db": round(float(max(b - a, gb - ga)), 1)})
        elif min(b - a, gb - ga) < -6 and i < len(e) - 12:
            breaks.append({"t": t, "beat": i})
    # the ending: last strong onset that is followed by decay
    pk = np.flatnonzero((full[1:-1] > full[:-2]) & (full[1:-1] >= full[2:]) & (full[1:-1] > .35 * np.percentile(full, 99.5))) + 1
    lev = lambda i: 20 * math.log10(np.sqrt(np.mean(x[int(i / rate * sr):int((i / rate + .12) * sr)] ** 2)) + 1e-6)
    body = np.percentile([lev(i) for i in pk], 75) if len(pk) else 0
    loud = [i for i in pk if lev(i) > body - 6]  # a quiet echo after the last hit is not the ending
    end = float(loud[-1] / rate) if loud else T
    bars = [int(np.clip(round((e[i:i + 4].mean() + 30) / 3.4), 0, 9)) for i in range(0, len(e) - 3, 4)]
    return {"duration": round(T, 2), "bpm": round(best, 3), "zero": round(zero, 3), "drops": drops[:12], "breaks": breaks[:12], "ending": round(end, 3), "bars": "".join(map(str, bars))}


def library() -> dict:
    return json.loads(LIB.read_text()) if LIB.exists() else {}


def track(name: str, base: Path | None = None) -> tuple[Path, dict | None]:
    lib = library()
    if name in lib:
        return LIB.parent / lib[name]["file"], lib[name]
    for p in ([base / name] if base else []) + [Path(name)]:
        if p.is_file():
            return p, None
    die(f'track "{name}" is not in the library and not a file. Known: {", ".join(lib)}')


def fit(m: dict, length: float, drop: float | None, which: int = 0) -> dict:
    """Start so that a drop lands on `drop`, then cut on a bar to the track's own ending."""
    beat = 60 / m["bpm"]
    snap = lambda t: m["zero"] + round((t - m["zero"]) / beat) * beat
    if drop is not None and m["drops"]:
        c = [d["t"] for d in m["drops"] if d["t"] >= drop] or [m["drops"][-1]["t"]]
        dt = c[min(which, len(c) - 1)]
        start = dt - drop
    else:
        dt, start, drop = None, m["zero"], None
    if start < 0:
        die(f"the drop at {dt}s comes too early to land at {drop}s; pick a later drop with --which or an earlier --drop")
    # final hit about 2.2 s before the end, on the beat grid of the first part
    z = (m["zero"] - start) % beat
    hit = z + math.floor((length - 2.2 - z) / beat) * beat
    end = m["ending"]
    back = 8 if hit > 12 * beat else 4
    cut = hit - back * beat
    return {"bpm": m["bpm"], "beat0": round(z, 4), "drop": drop, "hit": round(hit, 3), "parts": [{"at": 0, "from": round(start, 3)}, {"at": round(cut, 3), "from": round(end - (hit - cut), 3)}],
            "note": f"part 2 is spliced in {back} beats before the final hit; check that it continues the groove, or move the cut by whole bars"}


# ------------------------------------------------------------------ making sounds
rng = np.random.default_rng(20)
curve = lambda n, a: np.exp(-np.arange(n) / SR / a)


def noise(n):
    return rng.standard_normal((n, 2))


def sweep(x, f0, f1, q=.7, shape=lambda u: u):
    """Band-pass noise whose centre glides from f0 to f1, by overlapping blocks."""
    n, B = len(x), 2048
    y, w = np.zeros((n + 2 * B, 2)), np.hanning(2 * B)[:, None]
    x = np.concatenate([np.zeros((B, 2)), x, np.zeros((2 * B, 2))])
    for s in range(0, n + B, B):
        f = f0 * (f1 / f0) ** float(np.clip(shape(min(1, s / n)), 0, 1))
        sos = butter(2, [max(20, f * (1 - q / 2)), min(21000, f * (1 + q))], "band", fs=SR, output="sos")
        y[s:s + 2 * B] += (sosfilt(sos, x[s:s + 2 * B], axis=0) * w)[: len(y) - s]
    return y[B // 2: B // 2 + n]


def room(x, sec=1.6, wet=.35, dark=5000):
    n = int(sec * SR)
    ir = sosfilt(butter(1, dark, "low", fs=SR, output="sos"), noise(n) * curve(n, sec / 5)[:, None], axis=0)
    ir /= np.sqrt((ir ** 2).sum(0))
    y = np.concatenate([x, np.zeros((n, 2))])
    return y + wet * np.stack([fftconvolve(x[:, c], ir[:, c])[: len(y)] if len(x) + n - 1 >= len(y) else np.pad(fftconvolve(x[:, c], ir[:, c]), (0, 1)) for c in (0, 1)], 1)


def tone(f, n):
    return np.sin(2 * np.pi * np.cumsum(np.broadcast_to(f, n)) / SR)


def synth(kind: str, dur: float | None) -> tuple[np.ndarray, float]:
    """Returns the sound and the second inside it that must land on the cue."""
    st = lambda m: np.stack([m, m], 1)
    if kind == "whoosh":  # lands at its loudest moment
        d = dur or .9; n = int(d * SR); u = np.linspace(0, 1, n); pk = .62
        env = np.where(u < pk, (u / pk) ** 2.4, ((1 - u) / (1 - pk)) ** 1.8)
        x = sweep(noise(n), 260, 3400, .8, lambda v: math.sin(math.pi * min(1, v / pk / 2 if v < pk else .5 + (v - pk) / (1 - pk) / 2)))
        return room(x / np.abs(x).max() * env[:, None], .7, .2), pk * d
    if kind == "riser":  # ends on the cue
        d = dur or 2.2; n = int(d * SR); u = np.linspace(0, 1, n)
        x = sweep(noise(n), 300, 7500, .5); x /= np.abs(x).max()
        t = tone(110 * 2 ** (u * 2), n) * .3 + tone(110.8 * 2 ** (u * 2), n) * .3
        return (x * .7 + st(t)) * (u ** 2.6)[:, None], d
    if kind == "reverse":
        x, _ = synth("impact", 1.2); x = x[: int((dur or 1.1) * SR)][::-1]
        return x * np.linspace(0, 1, len(x))[:, None] ** 1.5, len(x) / SR
    if kind == "impact":  # low body, crack and tail
        n = int((dur or 1.8) * SR); t = np.arange(n) / SR
        body = tone(42 + 75 * np.exp(-t * 16), n) * curve(n, .33)
        k = sosfilt(butter(2, [900, 6000], "band", fs=SR, output="sos"), noise(n), axis=0) * curve(n, .018)[:, None]
        return room(np.tanh(1.7 * (st(body) + .55 * k)), 2.0, .28, 2600), 0
    if kind == "sub":
        n = int((dur or 1.4) * SR); t = np.arange(n) / SR
        return st(tone(68 * np.exp(-t * .9) + 26, n) * curve(n, .5) * np.minimum(1, t / .008)), 0
    if kind == "braam":  # trailer brass: detuned saws through a closing filter
        d = dur or 2.2; n = int(d * SR); t = np.arange(n) / SR; y = np.zeros((n, 2))
        for f in (55, 82.4, 110):
            for c, dt in enumerate((-.006, .006, -.011, .011)):
                y[:, c % 2] += ((t * f * (1 + dt) + c * .23) % 1 * 2 - 1) * (55 / f) ** .5
        lo, hi = (sosfilt(butter(2, h, "low", fs=SR, output="sos"), y, axis=0) for h in (260, 1500))
        o = np.exp(-((t - .12) / .4) ** 2)[:, None]
        return room(np.tanh((lo + o * hi) * .5) * (np.minimum(1, t / .05) * np.exp(-t / (d * .42)))[:, None], 2.4, .4, 2200), .04
    if kind == "shimmer":
        n = int((dur or 1.6) * SR); y = np.zeros((n, 2))
        for i in range(26):
            a = int(rng.random() ** 1.5 * n * .6); m = min(n - a, int(.4 * SR)); f = 1760 * 2 ** (rng.choice([0, 4, 7, 11, 12, 16, 19]) / 12); p = rng.random()
            y[a:a + m] += (tone(f, m) * curve(m, .09))[:, None] * np.array([p, 1 - p])
        return room(y * .25, 2.0, .5, 9000), 0
    if kind == "tick":
        n = int(.05 * SR)
        return sosfilt(butter(2, [1800, 7000], "band", fs=SR, output="sos"), noise(n), axis=0) * curve(n, .005)[:, None], 0
    if kind == "glitch":
        n = int((dur or .3) * SR); y = np.zeros((n, 2)); i = 0
        while i < n:
            m = min(n - i, int(rng.integers(300, 1900))); f = rng.choice([90, 240, 900, 2600, 5200]); g = np.sign(tone(f, m)) * .5 if rng.random() < .55 else noise(m)[:, 0] * .5
            y[i:i + m] = (g * (rng.random() < .72))[:, None] * (.4 + .6 * rng.random(2)); i += m
        return y, 0
    if kind == "pulse":  # heartbeat
        n = int(.5 * SR); y = np.zeros(n)
        for a, g in ((0, 1), (int(.19 * SR), .7)):
            m = n - a; t = np.arange(m) / SR; y[a:] += g * tone(38 + 40 * np.exp(-t * 30), m) * curve(m, .07)
        return st(y), 0
    die(f'unknown synth "{kind}"; use whoosh, riser, reverse, impact, sub, braam, shimmer, tick, glitch or pulse')


def load_cues(path: Path) -> dict:
    s = path.read_text()
    if path.suffix == ".js":
        m = re.search(r"window\.CUES\s*=\s*(\{.*\})\s*;?\s*$", s, re.S)
        if not m:
            die(f"{path.name} must contain `window.CUES = {{...}}` with plain JSON")
        s = m.group(1)
    try:
        return json.loads(s)
    except json.JSONDecodeError as e:
        die(f"{path.name} is not valid JSON at line {e.lineno}: {e.msg}")


def mix(cue_path: Path, out: Path) -> None:
    c = load_cues(cue_path)
    L = float(c.get("length") or die("cues need a length in seconds"))
    N = int(L * SR)
    mus = c.get("music") or {}
    bpm, b0 = mus.get("bpm") or c.get("bpm"), mus.get("beat0", c.get("beat0", 0))
    when = lambda q: float(q["at"]) if "at" in q else b0 + float(q["beat"]) * 60 / bpm if bpm and "beat" in q else die(f"cue without `at` or `beat`: {q}")
    music, fx, low = np.zeros((N, 2)), np.zeros((N, 2)), np.zeros(N)
    if mus.get("track"):
        p, _ = track(mus["track"], cue_path.parent)
        src = read(p)
        parts = sorted(mus.get("parts") or [{"at": 0, "from": 0}], key=lambda q: q["at"])
        X = int(mus.get("cross", .03) * SR)
        for i, q in enumerate(parts):
            a, b = int(q["at"] * SR), int(parts[i + 1]["at"] * SR) + X if i + 1 < len(parts) else N
            s0 = int(q["from"] * SR); a2 = max(0, a - (X if i else 0)); s0 -= a - a2
            if s0 < 0 or s0 >= len(src):
                die(f"music part {i} starts at {q['from']}s, outside the track ({len(src) / SR:.1f}s)")
            y = src[s0:s0 + min(b, N) - a2].copy()
            if i: y[:X] *= np.sin(np.linspace(0, np.pi / 2, X))[:, None]
            if i + 1 < len(parts) and len(y) >= X: y[-X:] *= np.cos(np.linspace(0, np.pi / 2, X))[:, None]
            music[a2:a2 + len(y)] += y
        rms = np.sqrt(np.mean(music[np.abs(music).max(1) > .001] ** 2) + 1e-12); music *= 10 ** (-18 / 20) / rms * 10 ** (mus.get("db", 0) / 20)
        g = np.ones(N); t = np.arange(N) / SR
        for d in mus.get("dips", []):  # pull the music away, for a breath before a hit
            a, dur = when(d), d.get("dur", .4); k = np.clip(np.minimum((t - a) / .03, (a + dur - t) / .012), 0, 1); g *= 1 + (10 ** (d.get("db", -40) / 20) - 1) * k
        for f in mus.get("muffle", []):  # under water until the hit
            a, b = int(when(f) * SR), int((when(f) + f.get("dur", 1)) * SR); seg = music[a:b]
            if len(seg):
                wet = sosfilt(butter(2, f.get("hz", 420), "low", fs=SR, output="sos"), seg, axis=0); k = np.minimum(1, np.minimum(np.arange(len(seg)) / (.06 * SR), (len(seg) - np.arange(len(seg))) / (.01 * SR)))[:, None]; music[a:b] = seg * (1 - k) + wet * k * 1.25
        fi, fo = mus.get("fadeIn", .02), mus.get("fadeOut", .5)
        g *= np.clip(t / max(fi, 1e-3), 0, 1) * np.clip((L - t) / max(fo, 1e-3), 0, 1); music *= g[:, None]
    n = 0
    for q in c.get("sfx", []):
        if "synth" in q:
            y, land = synth(q["synth"], q.get("dur")); y = y / (np.abs(y).max() + 1e-9)
        elif "file" in q:
            p = next((p for p in (ASSETS / "sfx" / q["file"], cue_path.parent / q["file"]) if p.is_file()), None) or die(f"effect {q['file']} not found in assets/sfx or next to the cue file")
            y = read(p); y = y / (np.abs(y).max() + 1e-9); a = np.abs(y).max(1); land = 0 if q.get("land") == "start" else float(np.argmax(a > .5)) / SR
        else:
            die(f"effect needs `file` or `synth`: {q}")
        r = q.get("rate", 1)
        if r != 1:
            k = np.arange(0, len(y) - 1, r); y = np.stack([np.interp(k, np.arange(len(y)), y[:, i]) for i in (0, 1)], 1); land /= r
        for j in range(int(q.get("repeat", 1))):
            a = int((when(q) + j * q.get("every", .1) - land) * SR); z = y[-a:] if a < 0 else y; a = max(0, a); m = min(len(z), N - a)
            if m <= 0: continue
            pan = float(np.clip(q.get("pan", 0), -1, 1)); lr = np.array([math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)]) * 1.414
            v = z[:m] * lr * 10 ** ((q.get("db", -10) + j * q.get("slope", 0)) / 20); fx[a:a + m] += v; n += 1
            if q.get("duck"):  # hold: keep the music down for the whole sound, for a voice
                k = np.clip(np.minimum(np.arange(m), np.arange(m)[::-1]) / (.25 * SR), 0, 1) if q.get("hold") else curve(m, .22)
                low[a:a + m] = np.maximum(low[a:a + m], k * q["duck"])
    music *= 10 ** (-low / 20)[:, None]
    y = music + fx
    fo = int(.05 * SR); y[-fo:] *= np.linspace(1, 0, fo)[:, None]
    # master: loudness by measurement, then a true-peak-safe limiter
    want, raw = c.get("loudness", -14), y.astype(np.float32).tobytes()
    ff = lambda flt, o: subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-af", flt, *o], input=raw, capture_output=True)
    lufs = lambda s: float(re.findall(r"I:\s+(-?[\d.]+|-inf) LUFS", s)[-1])
    gain, chain = 0.0, ""
    for _ in range(4):
        chain = f"volume={gain:.2f}dB,aresample=192000,alimiter=limit=0.84:level=false:attack=3:release=60,aresample={SR}"
        i = lufs(ff(chain + ",ebur128", ["-f", "null", "-"]).stderr.decode())
        if not math.isfinite(i): die("the mix is silent")
        if abs(want - i) < .3: break
        gain += want - i
    out.parent.mkdir(parents=True, exist_ok=True)
    r = ff(chain, ["-c:a", "pcm_s16le", str(out)])
    if r.returncode: die(r.stderr.decode()[-300:])
    s = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(out), "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True).stderr.decode()
    pk = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", s)
    edb = lambda v: 20 * math.log10(np.sqrt(np.mean(v ** 2)) + 1e-9)
    print(json.dumps({"out": str(out), "seconds": L, "lufs": lufs(s), "peak_db": float(pk[-1]) if pk else None, "effects": n, "music_vs_effects_db": round(edb(music) - edb(fx), 1)}))


def main() -> None:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = a.add_subparsers(dest="cmd", required=True)
    l = s.add_parser("list"); l.add_argument("--mood", help="filter on a word in the mood")
    m = s.add_parser("map"); m.add_argument("file", type=Path); m.add_argument("--bpm", type=float)
    f = s.add_parser("fit"); f.add_argument("track"); f.add_argument("--length", type=float, required=True); f.add_argument("--drop", type=float); f.add_argument("--which", type=int, default=0)
    x = s.add_parser("mix"); x.add_argument("cues", type=Path); x.add_argument("out", type=Path)
    o = a.parse_args()
    if o.cmd == "list":
        for k, v in library().items():
            if not o.mood or o.mood.lower() in v["mood"].lower():
                print(f'{k:22s} {v["bpm"]:7.2f} bpm {v["duration"]:6.1f}s  drops {", ".join(str(round(d["t"], 1)) for d in v["drops"][:4]) or "-":24s} {v["mood"]}')
    elif o.cmd == "map":
        if not o.file.is_file(): die(f"{o.file} does not exist")
        print(json.dumps(analyse(o.file, o.bpm), indent=1))
    elif o.cmd == "fit":
        p, v = track(o.track); print(json.dumps(fit(v or analyse(p), o.length, o.drop, o.which), indent=1))
    else:
        if not o.cues.is_file(): die(f"{o.cues} does not exist")
        mix(o.cues, o.out)


if __name__ == "__main__":
    main()
