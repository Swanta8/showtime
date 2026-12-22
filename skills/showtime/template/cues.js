/* One place for time. film.js reads it for the picture, score.py mix reads it for the sound.
 * Keep it plain JSON: score.py parses it. "beat" counts from beat0, "at" is seconds.
 * music.parts comes from: score.py fit <track> --length 8 --drop 3 */
window.CUES = {
 "length": 8,
 "bpm": 135, "beat0": 3.0,
 "music": { "track": "trailer", "db": 0, "parts": [ { "at": 0, "from": 28.83 } ], "fadeIn": 0.01, "fadeOut": 1.2 },
 "reads": [ 1.4, 4.6, 7.0 ],
 "sfx": [
  { "at": 0.05, "synth": "whoosh", "dur": 0.9, "db": -15 },
  { "beat": 0, "synth": "riser", "dur": 1.6, "db": -14 },
  { "beat": 0, "synth": "impact", "db": -4, "duck": 3 },
  { "beat": 8, "synth": "impact", "db": -9 }
 ]
};
