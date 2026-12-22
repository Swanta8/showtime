/* A working film to replace. One object goes all the way through: a card, its pieces, the word they spell.
 * Full reference: references/engine.md. */
async function buildFilm(cine) {
  const { seg, keys, spring, shake, noise, beats, arrange, draw, ease } = Cine;
  const b = beats(CUES.bpm, CUES.beat0), HIT = b(0), END = b(8), F = "sans-serif";
  await cine.ready([`700 90px ${F}`]);

  // Textures. Draw the real UI with the app's own colours, copy and fonts.
  const card = cine.layer(720, 440, x => {
    draw.box(x, 0, 0, 720, 440, 24, "#fff");
    draw.text(x, "Replace me", 48, 96, { font: F, size: 44, weight: 700, color: "#14161c" });
    for (let i = 0; i < 4; i++) draw.box(x, 48, 150 + i * 62, 620 - i * 90, 30, 8, i ? "#e8ebf1" : "#2f6bff");
  });
  const cut = cine.tiles(card, 60, 36), word = arrange.shape(cut.count, 1500, 420, (x, w, h) => { x.font = `700 330px ${F}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("Showtime", w / 2, h / 2); });
  const bits = cine.swarm({ count: cut.count, tex: card, uv: cut.uv, stages: [{ pos: cut.pos, size: cut.size, tex: true }, { pos: word, size: 15, color: i => i % 5 ? "#ffffff" : "#5b8cff" }] });
  const head = cine.text("One card, *many* pieces.", { font: F, size: 92, weight: 700, color: "#f4f6ff", accent: "#7fa6ff" });

  const bg = t => ({ top: "#0a1124", bottom: "#04060c", lights: [{ x: -700 + 80 * noise(t * .3, 1), y: -380, r: 900, color: "#1d55d8", a: .5 }, { x: 760, y: 420, r: 800, color: "#6a2bd0", a: .35 }] });
  const grade = { vignette: .4, grain: .15, bloom: .5, streak: .2, aberration: .25 }, kick = (t, h, d = 9) => t < h ? 0 : Math.exp(-(t - h) * d);

  cine.shots([
    { at: 0, scene: t => ({ // open close and moving
      cam: { x: keys(t, [[0, -260], [1.2, 0, "outExpo"]]), yaw: keys(t, [[0, -52], [1.4, -14, "outExpo"], [HIT, 6]]), pitch: keys(t, [[0, 24], [1.4, 8, "outExpo"], [HIT, 0]]), zoom: keys(t, [[0, 2.6], [1.3, 1.1, "outExpo"], [HIT, 1.3, "in"]]), aperture: 14 },
      bg: bg(t), nodes: [{ tex: card, y: 60, radius: 24, thick: 16, edge: "#9db1d8", shadow: { blur: 110, opacity: .6 }, sheen: seg(t, .5, 1.6, "linear"), sheenAmount: .2 }],
      hud: [{ y: -400, kids: [cine.kinetic(head, t, { in: { at: .45, dur: .7, stagger: .02, ease: "outExpo", from: { y: 80, rx: -80, blur: 2 } }, out: { at: HIT - .5, dur: .3, stagger: .006, to: { y: -60 } }, emit: 1.2 })] }], post: grade }) },
    { at: HIT, scene: t => { const u = t - HIT; return { // the hit: the card breaks and becomes the word
      cam: { yaw: 18 * Math.exp(-u * 1.2), zoom: 1.35 - .35 * ease.outExpo(Math.min(1, u / 2)) + .02 * u, aperture: 8, shake: shake(t, [HIT, END], 26, 6) }, bg: bg(t),
      nodes: [{ swarm: bits, stage: 0, p: seg(t, HIT - .05, HIT + 1.7, "linear"), stagger: .5, power: 3, swirl: 240, spin: 1, arc: [0, -80, 500], emit: 1.15 }],
      post: { ...grade, bloom: .7, exposure: 1 + .5 * kick(t, HIT, 8), zoomBlur: .1 * kick(t, HIT), fade: seg(t, CUES.length - .4, CUES.length, "in") } }; } },
  ]);
  await cine.ready();
}
