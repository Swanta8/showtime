/* Factuur Analyzer: 347 papers in a storm become one table.
 * One rule: the same papers all the way. Storm, wall, stream, one page, pieces, table, dot. */
async function buildFilm(cine) {
  const { seg, keys, spring, hash, noise, shake, beats, mix, clamp, arrange, draw, ease } = Cine;
  const b = beats(CUES.bpm, CUES.beat0), END = CUES.length;
  const A = [.20, .43, .66, .88], B = [3.76, 3.99, 4.21, 4.43], C = [7.32, 7.54, 7.77, 7.99], D = [10.87, 11.10, 11.32, 11.54], DROP = b(0), DUM = b(18.5);
  const S = "Sora", I = "Inter", CY = "#00e5ff", BL = "#2a7bff", VI = "#8a5cff", APP = "#0066cc", INK = "#262730";
  await cine.ready(["700 90px Sora", "600 20px Inter"]);

  /* ---- the papers */
  const SUP = [["Kantoorhuis Noord", "#1f6feb"], ["Vers & Co", "#1a9c6b"], ["De Groot Techniek", "#d9480f"], ["Papierhandel Zuid", "#6f42c1"], ["Lichtpunt", "#b8860b"]];
  const ITEMS = [["A4 printpapier 80g", 12, "69,60"], ["Koffiebonen 1kg", 6, "109,20"], ["Nitril handschoenen M", 4, "48,00"], ["Schoonmaakdoekjes", 10, "34,95"], ["Tape 50mm transparant", 8, "13,60"], ["Balpen blauw 50 st.", 2, "17,90"], ["Vuilniszakken 60L", 5, "22,25"], ["Batterijen AA 24 st.", 3, "35,85"]];
  const PW = 620, PH = 877, RY = 318, RH = 50, NR = 7;
  const pages = SUP.map(([naam, kl], v) => cine.layer(PW, PH, x => {
    draw.box(x, 0, 0, PW, PH, 0, "#fcfcfa"); draw.box(x, 44, 46, 50, 50, 11, kl); draw.text(x, naam[0], 69, 82, { font: S, size: 30, weight: 700, color: "#fff", align: "center" });
    draw.text(x, naam, 108, 80, { font: S, size: 25, weight: 700, color: "#15171c" }); draw.text(x, "FACTUUR", 576, 82, { font: S, size: 27, weight: 700, color: "#15171c", align: "right", track: 1 });
    [["Factuurnummer", `F2026-0${142 + v * 37}`], ["Factuurdatum", `${7 + v * 4}-11-2026`], ["Klant", "Voorbeeld BV"]].forEach(([k, w], i) => { draw.text(x, k, 44 + i * 190, 158, { font: I, size: 14, color: "#7d8492" }); draw.text(x, w, 44 + i * 190, 182, { font: I, size: 18, weight: 600, color: "#20242c" }); });
    draw.box(x, 44, 236, 532, 44, 7, "#eef1f6"); [["Omschrijving", 60, "left"], ["Aantal", 424, "right"], ["Prijs", 560, "right"]].forEach(([s, a, al]) => draw.text(x, s, a, 264, { font: I, size: 15, weight: 600, color: "#5b6270", align: al }));
    for (let i = 0; i < NR; i++) { const r = ITEMS[(i + v * 3) % ITEMS.length], y = RY + i * RH; draw.text(x, r[0], 60, y, { font: I, size: 19, weight: 500, color: "#20242c" }); draw.text(x, r[1], 424, y, { font: I, size: 19, weight: 500, color: "#20242c", align: "right" }); draw.text(x, "€ " + r[2], 560, y, { font: I, size: 19, weight: 600, color: "#20242c", align: "right" }); draw.box(x, 44, y + 17, 532, 1, 0, "#e4e7ec"); }
    draw.text(x, "Btw 21%", 424, 716, { font: I, size: 17, color: "#7d8492", align: "right" }); draw.text(x, "€ 66,43", 560, 716, { font: I, size: 17, color: "#20242c", align: "right" });
    draw.text(x, "Te betalen", 400, 770, { font: S, size: 23, weight: 700, color: "#15171c", align: "right" }); draw.text(x, "€ 382,75", 560, 770, { font: S, size: 25, weight: 700, color: kl, align: "right" }); draw.text(x, "Betaling binnen 30 dagen", 44, 832, { font: I, size: 14, color: "#9aa1ad" });
  }, { res: v ? 1 : 2.6 }));

  /* ---- 347 of them, each with a place in the storm and a place in the wall */
  const N = 347, COL = 29, storm = [], wall = [];
  for (let i = 0; i < N; i++) {
    const a = hash(i, 1) * 6.2832, r = 1050 + hash(i, 2) ** 1.3 * 2700, z = 1300 - i / N * 9800;
    storm.push({ a, r, z, rx: hash(i, 3) * 150 - 75, ry: hash(i, 4) * 150 - 75, rz: hash(i, 5) * 360, s: .85 + hash(i, 6) * .5, w: 22 + hash(i, 7) * 40 });
    const c = i % COL - (COL - 1) / 2, q = Math.floor(i / COL) - 5.5, th = c * .042; wall.push({ x: Math.sin(th) * 5200, y: q * 292, z: (1 - Math.cos(th)) * 4200 - 900, ry: -th * 57.3 * .8, s: .31, k: Math.min(3, Math.floor((i % COL) / COL * 4)) });
  }
  const BG = "#050a18";
  const night = (t, k = 1) => ({ top: "#081026", bottom: "#03050b", angle: 20, lights: [{ x: -760 + 90 * noise(t * .3, 1), y: -420, r: 900, color: "#1450c8", a: .5 * k }, { x: 820, y: 460 + 80 * noise(t * .3, 2), r: 820, color: "#5a24c4", a: .42 * k }, { x: 60, y: 640, r: 700, color: "#007f9c", a: .2 * k }] });
  const inStorm = (i, t) => { const p = storm[i], a = p.a + t * .13; return { x: Math.cos(a) * p.r, y: Math.sin(a) * p.r * .62, z: p.z, rx: p.rx + t * p.w, ry: p.ry + t * p.w * .7, rz: p.rz + t * 14, s: p.s }; };
  const SLOT = [0, -70, 150], leave = i => 5.12 + ((i % COL) / COL * .5 + hash(i, 8) * .5) * 1.45;
  function flock(t, camZ, fogFar, part) { // part: "rest" hangs behind the app, "fly" passes in front of it
    const kids = [];
    for (let i = 0; i < N; i++) {
      const st = inStorm(i, Math.min(t, 3.76 + (t - 3.76) * .15)), w = wall[i], e = spring(t - B[w.k] - hash(i, 11) * .05, 2.6, .72); let n = st, op = 1;
      if (e) n = { x: mix(st.x, w.x, e), y: mix(st.y, w.y, e), z: mix(st.z, w.z, e), rx: mix(st.rx % 360, 0, e), ry: mix(st.ry % 360, w.ry, e), rz: mix(st.rz > 180 ? st.rz - 360 : st.rz, 0, e), s: mix(st.s, w.s, e) };
      const q = seg(t, leave(i), leave(i) + .62, "in"); if (q >= 1 || (part === "rest" && q > 0) || (part === "fly" && q <= 0)) continue;
      if (q > 0) { const u = Math.sin(q * Math.PI), tw = hash(i, 9) - .5; n = { x: mix(n.x, SLOT[0], q) + u * tw * 500, y: mix(n.y, SLOT[1], q) - u * 260, z: mix(n.z, SLOT[2], q) + u * 420, rx: q * 70, ry: n.ry * (1 - q), rz: u * tw * 160, s: mix(n.s, .1, q) }; op = 1 - seg(q, .9, 1, "linear"); }
      const far = clamp((camZ + 500 - n.z) / fogFar);
      kids.push({ tex: pages[i % 5], x: n.x, y: n.y, z: n.z, rx: n.rx, ry: n.ry, rz: n.rz, scale: n.s, shade: .75, opacity: op, tint: BG, tintAmount: far ** .7 * .93, emit: (1 - .15 * far) * keys(t, [[A[3], .5], [B[0], .58], [4.6, .62], [5.2, .5], [6.3, .95]]) });
    }
    return { sort: true, kids };
  }

  /* ---- the app panel with the real texts */
  const UW = 940, UH = 560, geteld = t => { let n = 0; for (let i = 0; i < N; i++) if (t > leave(i) + .6) n++; return n; };
  const app = cine.layer(UW, UH, (x, t) => {
    const n = geteld(t), down = t > 7.27 && t < 7.4; draw.box(x, 0, 0, UW, UH, 20, "#ffffff"); draw.text(x, "Factuur Item Analyzer", 48, 76, { font: S, size: 34, weight: 700, color: INK });
    draw.box(x, 48, 116, UW - 96, 216, 14, "#f0f2f6"); x.setLineDash([9, 8]); draw.box(x, 48, 116, UW - 96, 216, 14, null, "#9db7d6", 2.5); x.setLineDash([]);
    draw.text(x, "Sleep PDF-facturen of foto's", UW / 2, 216, { font: S, size: 28, weight: 600, color: INK, align: "center" }); draw.text(x, "van bonnetjes hierheen", UW / 2, 254, { font: S, size: 28, weight: 600, color: INK, align: "center" });
    if (n) { draw.box(x, 48, 356, UW - 96, 62, 10, "#e3effc"); draw.text(x, `${Math.round(n * 298 / 347)} PDFs + ${n - Math.round(n * 298 / 347)} afbeeldingen geselecteerd`, 72, 395, { font: I, size: 23, weight: 600, color: "#0b4a8f" }); }
    draw.box(x, 48, 448, 318, 70, 12, n === N ? (down ? "#004a99" : APP) : "#b9cbe0"); draw.text(x, "Analyseer facturen", 207, 491, { font: S, size: 25, weight: 600, color: "#fff", align: "center" });
  }, { live: true, res: 2, key: t => geteld(t) + (t > 7.27 && t < 7.4 ? "d" : "") });
  const hand = cine.layer(26, 30, x => draw.cursor(x), { res: 5 });

  /* ---- results */
  const TW = 1180, TH = 690, TOP = [["1", "a4 printpapier 80g", 64, 412, "2.389,60"], ["2", "koffiebonen 1kg", 51, 188, "3.421,60"], ["3", "nitril handschoenen m", 38, 96, "1.152,00"], ["4", "schoonmaakdoekjes", 33, 140, "489,30"], ["5", "tape 50mm transparant", 29, 214, "363,80"]], TY = 356, TR = 62;
  const cols = [[44, "left"], [104, "left"], [676, "right"], [866, "right"], [1136, "right"]], nl = n => String(n).replace(/\B(?=(\d{3})+$)/g, ".");
  const paintTable = (x, p) => {
    draw.box(x, 0, 0, TW, TH, 20, "#ffffff");
    [["Facturen verwerkt", nl(Math.round(347 * p))], ["Unieke producten", nl(Math.round(1208 * p))], ["Meest gekocht", "a4 printpapier 80g"]].forEach(([k, v], i) => { const a = [44, 384, 724][i]; draw.text(x, k, a, 62, { font: I, size: 20, weight: 500, color: "#6b7280" }); draw.text(x, v, a, 116, { font: S, size: i < 2 ? 50 : 34, weight: 700, color: INK }); });
    draw.box(x, 44, 156, TW - 88, 2, 0, "#e6e9ef"); draw.text(x, "Top producten", 44, 216, { font: S, size: 31, weight: 700, color: INK }); draw.text(x, "1.208 unieke producten gevonden over 347 facturen", 44, 250, { font: I, size: 19, color: "#6b7280" });
    draw.box(x, 28, 276, TW - 56, 50, 9, "#f0f2f6"); ["Rang", "Productnaam", "Aantal facturen", "Totaal aantal", "Totaal incl. BTW"].forEach((s, i) => draw.text(x, s, cols[i][0], 308, { font: I, size: 17, weight: 600, color: "#5b6270", align: cols[i][1] }));
    TOP.forEach((r, i) => { const y = TY + i * TR; r.forEach((v, k) => draw.text(x, k === 4 ? "€ " + v : v, cols[k][0] + (k ? 0 : 6), y + 12, { font: I, size: 24, weight: k === 1 || k === 4 ? 600 : 500, color: k === 0 ? APP : INK, align: cols[k][1] })); if (i < 4) draw.box(x, 28, y + 36, TW - 56, 1, 0, "#e9ecf1"); });
  };
  const table = cine.layer(TW, TH, (x, t) => paintTable(x, seg(t, DROP + .1, DROP + 1.3, "out")), { live: true, res: 2, key: t => { const p = seg(t, DROP + .1, DROP + 1.3, "out"); return Math.round(347 * p) + "/" + Math.round(1208 * p); } });
  const small = cine.layer(TW, TH, x => paintTable(x, 1), { res: 1 });

  /* ---- one page falls apart and lands as the table */
  const tl = cine.tiles(pages[0], 64, 88), M = tl.count, gx = 88, gy = 64, px = small.canvas.getContext("2d").getImageData(0, 0, TW, TH).data;
  const order = Array.from({ length: M }, (_, i) => i).sort((p, q) => hash(p, 21) - hash(q, 21));
  const cell = i => { const k = order[i]; return [k % gx, Math.floor(k / gx)]; }, land = new Float32Array(M * 3);
  for (let i = 0; i < M; i++) { const [c, r] = cell(i); land.set([(c + .5) / gx * TW - TW / 2, (r + .5) / gy * TH - TH / 2, 0], i * 3); }
  const ring = new Float32Array(M * 3); for (let i = 0; i < M; i++) { const a = hash(i, 31) * 6.2832, r = 430 + hash(i, 32) ** 2 * 620, arm = Math.sin(a * 2 + r * .012); ring.set([Math.cos(a) * r, Math.sin(a) * r, (hash(i, 33) - .5) * 130 + arm * 36], i * 3); }
  const glow = i => [CY, BL, BL, VI, "#bfe9ff"][Math.floor(hash(i, 34) * 5)];
  const pieces = cine.swarm({ count: M, tex: pages[0], uv: tl.uv, delay: i => clamp(Math.hypot((i % 64) / 63 - .5, Math.floor(i / 64) / 87 - .5) * 1.1 + hash(i, 35) * .25), stages: [
    { pos: tl.pos, size: tl.size, tex: true }, { pos: ring, size: i => 4 + hash(i, 36) * 7, color: glow }, { pos: arrange.sphere(M, 20), size: 5, color: glow },
    { pos: land, size: [TW / gx + .6, TH / gy + .6], round: 0, color: i => { const [c, r] = cell(i), o = (Math.floor((r + .5) / gy * TH) * TW + Math.floor((c + .5) / gx * TW)) * 4; return `rgb(${px[o]},${px[o + 1]},${px[o + 2]})`; } } ] });

  /* ---- the workbook */
  const SW = 1040, SH = 600, sheets = [["Alle regels", "#1d6f42"], ["Top producten", "#1d6f42"], ["Creditnota's", "#1d6f42"], ["Foutlog", "#1d6f42"]].map((_, k) => cine.layer(SW, SH, x => {
    draw.box(x, 0, 0, SW, SH, 16, "#ffffff"); x.save(); x.beginPath(); x.roundRect(0, 0, SW, SH, 16); x.clip(); draw.box(x, 0, 0, SW, 56, 0, "#1d6f42"); draw.text(x, "factuur_overzicht.xlsx", 26, 36, { font: I, size: 20, weight: 600, color: "#fff" });
    const H = [["Leverancier", "Product", "Aantal", "Prijs incl. BTW"], ["Rang", "Productnaam", "Totaal aantal", "Totaal incl. BTW"], ["Leverancier", "Product", "Aantal", "Prijs incl. BTW"], ["Bestandsnaam", "Fouttype", "", "Foutmelding"]][k], X = [26, 300, 700, 1012], al = ["left", "left", "right", "right"];
    draw.box(x, 0, 56, SW, 48, 0, "#e7f2eb"); H.forEach((h, i) => draw.text(x, h, X[i], 87, { font: I, size: 18, weight: 600, color: "#1d4d33", align: al[i] }));
    for (let r = 0; r < 8; r++) { const it = ITEMS[(r * 3 + k) % 8], y = 104 + r * 54, cel = k === 1 ? (TOP[r] ? [TOP[r][0], TOP[r][1], TOP[r][3], "€ " + TOP[r][4]] : [r + 1, it[0].toLowerCase(), 28 - r, "€ " + it[2]]) : k === 2 ? (r < 4 ? [SUP[r][0], it[0], -(r + 1), "€ -" + it[2]] : null) : k === 3 ? (r < 2 ? [["bon_0311.jpg", "Onleesbaar", "", "Beeld te donker"], ["factuur_0207.pdf", "Geen regels", "", "Lege pagina"]][r] : null) : [SUP[r % 5][0], it[0], it[1], "€ " + it[2]]; if (cel) cel.forEach((v, i) => draw.text(x, v, X[i], y + 35, { font: I, size: 20, weight: 500, color: INK, align: al[i] })); draw.box(x, 0, y + 54, SW, 1, 0, "#e3e6ea"); }
    [0, 286, 580, 850].forEach(a => a && draw.box(x, a, 56, 1, 490, 0, "#e3e6ea")); draw.box(x, 0, SH - 52, SW, 52, 0, "#f3f5f7"); let a = 20; ["Alle regels", "Top producten", "Creditnota's", "Foutlog"].forEach((s, i) => { x.font = `600 18px ${I}`; const w = x.measureText(s).width + 36; if (i === k) { draw.box(x, a, SH - 52, w, 52, 0, "#fff"); draw.box(x, a, SH - 5, w, 5, 0, "#1d6f42"); } draw.text(x, s, a + 18, SH - 20, { font: I, size: 18, weight: 600, color: i === k ? "#1d6f42" : "#7a828e" }); a += w; }); x.restore();
  }, { res: 1.7 })); const stack = [3, 2, 0, 1].map(k => sheets[k]); // the sheet that matters ends in front
  const logo = cine.layer(320, 320, x => { x.scale(10, 10); draw.box(x, 0, 0, 32, 32, 7, "#05060a", "#2b3350", .25); x.fillStyle = "#f5f6fa"; x.beginPath(); x.arc(13.6, 8.2, 2.2, 0, 7); x.fill(); x.lineWidth = 3.6; x.strokeStyle = "#f5f6fa"; x.beginPath(); x.moveTo(13.6, 12.3); x.lineTo(13.6, 22.4); x.bezierCurveTo(13.6, 25.5, 12, 27, 9.1, 27); x.lineTo(7.9, 27); x.stroke(); }, { res: 3 });

  /* ---- type */
  const kop = (s, size = 118, o = {}) => cine.text(s, { font: S, size, weight: 700, track: -.03, color: "#f4f7ff", accent: ["#8ff3ff", "#3f8cff"], ...o });
  const K1 = kop("*347* facturen.", 210), K2 = kop("Sleep ze erin."), K3 = kop("Claude leest\n*elke regel.*", 122, { align: "left" }), K4 = kop("Eén *overzicht.*"), K5 = kop("Klaar als *Excel.*"), K6 = kop("Factuur Analyzer", 128), K7 = kop("jimme.xyz", 46, { weight: 600, color: "#a9b6d6" });
  const lab = cine.text("Voorbeelddata", { font: I, size: 22, weight: 500, color: "#9fb0d2", by: "block" });
  const rise = (at, o = {}) => ({ at, dur: .75, stagger: .022, ease: "outExpo", from: { y: 90, z: -160, rx: -80, blur: 2 }, ...o }), gone = at => ({ at, dur: .32, stagger: .008, ease: "in", to: { y: -70, z: 120, blur: 3 } });
  const teller = cine.layer(900, 300, (x, t) => { const n = clamp(Math.ceil(347 * seg(t, 11.7, 13.95, "inOut")), 1, 347); draw.text(x, n, 450, 190, { font: S, size: 200, weight: 700, color: "#ffffff", align: "center", track: -6 }); draw.text(x, `Verwerken: factuur_${String(n).padStart(4, "0")}.pdf (${n}/347)`, 450, 262, { font: I, size: 28, weight: 500, color: "#b9c8ea", align: "center" }); }, { live: true, res: 2, key: t => t > 11 && t < 14.5 ? Math.ceil(347 * seg(t, 11.7, 13.95, "inOut")) : -1 });
  const grade = { vignette: .42, grain: .16, bloom: .55, streak: .22, aberration: .3 }, kick = (t, hits, d = 9) => hits.reduce((s, h) => s + (t >= h ? Math.exp(-(t - h) * d) : 0), 0);
  const circle = Array.from({ length: 97 }, (_, i) => [Math.cos(i / 96 * 6.28319), Math.sin(i / 96 * 6.28319), 0]);
  const pulse = (t, at, x, y, r, col) => t > at && t < at + .9 ? { line: circle.map(p => [p[0] * 100, p[1] * 100, 0]), x, y, scale: .2 + ease.outExpo((t - at) / .9) * r / 100, width: 3.2, color: col, emit: 3.5, opacity: (1 - (t - at) / .9) ** 1.6 } : null;

  /* ---- shots */
  const macro = (at, x, y, yaw, pitch, zoom, dir, page = 0) => ({ at, scene: t => { const u = t - at; return { cam: { x: x + u * dir * 260, y, yaw: yaw + u * dir * 24, pitch, roll: -yaw * .22, zoom: zoom * (1 + u * .35), aperture: 34, focus: 0, shake: shake(t, [...A, ...C], 9, 12) }, bg: night(t), nodes: [{ tex: pages[page], shade: .35, x: 0, y: 0 }], post: { ...grade, exposure: 1 + .5 * kick(t, [at], 16) } }; } });
  const page = (t, o = {}) => ({ tex: pages[0], ...o });
  const LOGO = [0, -150], DOT = [LOGO[0] + (20.8 - 16) * 8.4, LOGO[1] + (24.6 - 16) * 8.4];

  cine.shots([
    macro(0, 190, -350, 38, 24, 2.5, 1),
    macro(A[1], 215, -40, -44, 14, 2.9, -1),
    macro(A[2], 200, 325, 30, -26, 3.1, 1),
    { at: A[3], scene: t => { const u = t - A[3], z = 500 - u * 620; return { // the storm
      cam: { z, zoom: 1 + .25 * Math.exp(-u * 4), yaw: 5 * noise(t * .5, 4), pitch: 4 * noise(t * .5, 5), roll: -9 + u * 5, aperture: 24, focus: -900, shake: shake(t, [A[3]], 26, 5) }, bg: night(t, 1.1), nodes: [flock(t, z, 7600)],
      hud: [cine.kinetic(K1, t, { in: rise(A[3], { dur: .55, stagger: .016, from: { z: 900, scale: 1.6, blur: 4, opacity: 0 } }), out: gone(3.42), emit: 1.35 })], post: { ...grade, exposure: 1 + 1.1 * kick(t, [A[3]], 9), zoomBlur: .16 * kick(t, [A[3]], 7) } }; } },
    { at: B[0], scene: t => { // falls into line on the hits, then streams into the app
      const u = t - B[0], z = mix(500 - 2.88 * 620, 0, seg(t, B[0], 4.75)), zoom = keys(t, [[B[0], 1], [4.75, .3, "inOut"], [5.2, .32], [6.25, 1.04, "inOutQuint"], [7.15, 1.12], [7.36, 1.9, "in"]]), up = spring(t - 4.95, 1.7, .72);
      const cx = keys(t, [[6.7, 0], [7.36, -220, "in"]]), cy = keys(t, [[4.4, -40], [6.2, -30], [6.7, -30], [7.36, 160, "in"]]), h = seg(t, 6.35, 7.2, "inOut"), cl = t > 7.3 && t < 7.42 ? .86 : 1;
      return { cam: { x: cx, y: cy, z, zoom, yaw: keys(t, [[B[0], 0], [4.6, -20, "out"], [6.3, 9], [7.3, 2]]), pitch: keys(t, [[B[0], 0], [4.8, 8], [6.3, 2]]), roll: -9 + 14.4 + mix(0, -5.4, seg(t, B[0], 4.6)), aperture: keys(t, [[4.4, 24], [5.2, 6]]), focus: keys(t, [[B[0], -900], [4.6, 0]]), shake: shake(t, B, 16, 9) }, bg: night(t), nodes: [
        flock(t, z + 900, mix(7600, 9000, seg(t, B[0], 4.6)), "rest"), up > .01 ? { tex: app, y: 40 + (1 - up) * 1500, z: 0, rx: (1 - up) * -50, radius: 20, thick: 16, edge: "#9fb4d4", shadow: { blur: 110, opacity: .6 }, sheen: seg(t, 5.3, 6.2, "linear"), sheenAmount: .16 } : null, flock(t, z + 900, mix(7600, 9000, seg(t, B[0], 4.6)), "fly"),
        h > 0 ? { tex: hand, w: 40, x: mix(560, -205, h) + Math.sin(h * 3.14) * 60, y: mix(420, 260, h), z: 60, scale: cl, shadow: { blur: 14, opacity: .35, y: 8 } } : null, pulse(t, 7.32, -222, 243, 300, CY) ],
        hud: [{ y: -432, kids: [cine.kinetic(K2, t, { in: rise(4.55), out: gone(6.95), emit: 1.25 })] }], post: { ...grade, exposure: 1 + .35 * kick(t, B, 10) + .5 * kick(t, [7.32], 12) } }; } },
    macro(C[1], -160, -370, -36, 20, 3, -1, 0),
    macro(C[2], 60, -120, 40, 16, 2.7, 1, 0),
    { at: C[3], scene: t => { // read line by line, then hit until it breaks
      const beam = keys(t, [[8.25, -430], [10.3, 400, "linear"]]), on = seg(t, 8.15, 8.3) * (1 - seg(t, 10.2, 10.5)), hit = kick(t, D, 10), z2 = seg(t, D[0], D[3], "linear");
      const parts = [[44, 40, 340, 62, 0], [44, 140, 166, 52, 1], [234, 140, 150, 52, 2], ...Array.from({ length: NR }, (_, i) => [36, RY - 32 + i * RH, 548, RH - 2, 3])], names = ["Leverancier", "Factuurnummer", "Datum"];
      const lifted = parts.map(([x, y, w, h, k], i) => { const yy = y + h / 2 - PH / 2, tt = 8.25 + (yy + 430) / 830 * 2.05, e = spring(t - tt, 2.1, .5), back = 1 - seg(t, D[0] - .25, D[0], "in"); if (e <= .001) return null; const zz = e * (k < 3 ? 120 : 84 + (i % 2) * 34) * back; return { x: x + w / 2 - PW / 2, y: yy, z: zz, kids: [{ fill: CY, w: w + 10, h: h + 8, radius: 9, emit: 2.6, opacity: .85 * e * back, z: -1, shadow: { blur: 40, opacity: .5 * back, z: zz * .8 } }, { tex: pages[0], uv: [x / PW, y / PH, w / PW, h / PH], w, h, radius: 6 }] }; }).filter(Boolean);
      return { cam: { x: keys(t, [[C[3], -190], [10.4, -270, "linear"], [D[0], 0, "inOut"]]), y: keys(t, [[C[3], -70], [10.4, 30, "linear"], [D[0], 0]]), yaw: keys(t, [[C[3], -40], [8.7, -31, "out"], [10.4, -20, "linear"], [D[0], 0, "inOut"]]), pitch: keys(t, [[C[3], 20], [10.4, 9, "linear"], [D[0], 0]]), roll: keys(t, [[C[3], -7], [10.4, -2, "linear"], [D[0], 0]]), zoom: keys(t, [[C[3], 1.75], [8.6, 1.12, "outExpo"], [10.4, 1.2, "linear"], [D[0], 1, "inOut"]]) * (1 + z2 * .5), aperture: 9, focus: 40, shake: shake(t, [C[3], ...D], 24, 8) }, bg: night(t), nodes: [
        { ...page(t), x: 0, shade: .3, thick: 5, edge: "#c9cdd6", shadow: { blur: 120, opacity: .65 }, tint: BG, tintAmount: .5 * seg(t, 8.4, 10) * (1 - seg(t, D[0] - .2, D[0])), emit: 1 }, ...lifted,
        on > 0 ? { y: beam, z: 60, kids: [{ fill: CY, w: 740, h: 5, radius: 3, emit: 7, opacity: on }, { fill: CY, w: 740, h: 150, y: -76, opacity: .1 * on, emit: 2, wipe: { p: .5, angle: -90, soft: 1 } }] } : null ],
        hud: [{ x: -520, y: -20, kids: [cine.kinetic(K3, t, { in: rise(8.05, { stagger: .02 }), out: gone(10.15), emit: 1.25 })] }], post: { ...grade, exposure: 1 + .12 * hit + .5 * kick(t, [C[3]], 9), aberration: .3 + 1.6 * hit * (t >= D[0] ? 1 : 0), zoomBlur: .045 * hit * (t >= D[0] ? 1 : 0) } }; } },
    { at: D[3], scene: t => { // apart, into orbit, down to one point
      const s = t < 13.25 ? 0 : 1, p = s ? seg(t, 13.25, 14.36, "linear") : seg(t, D[3], 12.75, "linear"), orbit = { rx: 66, ry: 8, rz: (t - D[3]) * 95 + 40 * seg(t, 13.2, 14.4, "in") * 5 }, tot = seg(t, 13.3, 14.36, "in"), dark = seg(t, 13.9, 14.4, "in");
      return { cam: { zoom: 1.5 - .62 * ease.outExpo(clamp((t - D[3]) / 1.4)) + .5 * tot, yaw: (t - D[3]) * 9, pitch: -6 + (t - D[3]) * 4, roll: 7 * noise(t * .4, 8) * (1 - tot), aperture: 16 * (1 - tot), shake: shake(t, [D[3]], 34, 5) }, bg: night(t, 1 - .85 * dark), nodes: [{ swarm: pieces, stage: s, p, stagger: s ? .5 : .55, power: s ? 3.4 : 2.6, swirl: s ? 120 : 340, spin: s ? 0 : 1.1, arc: s ? [0, 0, 0] : [0, -120, 420], emit: mix(.62, 1.15, seg(t, D[3] + .1, D[3] + .6)) + 1.4 * tot, ...(s ? { fromM: orbit } : { toM: orbit }) }, pulse(t, D[3], 0, 0, 1400, "#bfe9ff")],
        hud: [{ tex: teller, y: 10, opacity: seg(t, 11.95, 12.3) * (1 - seg(t, 13.95, 14.2)), scale: 1 + .5 * tot, emit: 1.3 }], post: { ...grade, bloom: mix(.25, .8, seg(t, D[3] + .15, D[3] + .6)), threshold: .85, exposure: (1 + .35 * kick(t, [D[3]], 8)) * (1 - .55 * dark), zoomBlur: .1 * kick(t, [D[3]], 8) } }; } },
    { at: DROP, scene: t => { // the drop: one table
      const u = t - DROP, p = seg(t, DROP - .2, DROP + .64, "linear"), solid = seg(t, DROP + .5, DROP + .78), e = ease.outExpo(clamp(u / 2.2));
      const rows = TOP.map((_, i) => { const h = b(2 + i), q = t < h ? 0 : spring(t - h, 2.4, .42) * (1 - seg(t, h + .55, h + 1.1)); const y = TY + i * TR - 28, hh = TR - 4; return q > .004 ? { x: 0, y: y + hh / 2 - TH / 2 + 2, z: 46 * q, scale: 1 + .02 * q, kids: [{ fill: "#fff", w: TW - 30, h: hh, radius: 10, shadow: { blur: 34, opacity: .4 * q, color: "#06224d", y: 14 } }, { fill: APP, x: -(TW - 30) / 2 + 4, w: 8, h: hh - 12, radius: 4, emit: 1.6, opacity: clamp(q) }, { tex: table, uv: [15 / TW, y / TH, (TW - 30) / TW, hh / TH], w: TW - 30, h: hh, radius: 10 }] } : null; });
      return { cam: { x: 0, y: -52, zoom: mix(1.9, 1.13, e) + u * .015, yaw: mix(-54, 11, e) - u * 4.5, pitch: mix(36, 7, e), roll: mix(-16, 0, e), aperture: mix(18, 5, e), shake: shake(t, [DROP], 40, 5) }, bg: night(t, 1.15), nodes: [{ y: 44, kids: [solid > 0 ? { tex: table, radius: 20, thick: 20, edge: "#8fa6cc", opacity: solid, shadow: { blur: 160, opacity: .7, color: "#000814" }, sheen: seg(t, DROP + .7, DROP + 1.7, "linear"), sheenAmount: .2 } : null, solid < 1 ? { swarm: pieces, stage: 2, p, stagger: .42, power: 3.2, swirl: 420, arc: [0, -80, 700], emit: mix(1.25, 1, seg(p, .5, 1)), opacity: 1 - seg(solid, .5, 1) } : null, ...(solid === 1 ? rows : [])] }, pulse(t, DROP, 0, 40, 1900, "#bfe9ff"), pulse(t, DROP + .1, 0, 40, 1500, CY)],
        hud: [{ y: -438, kids: [cine.kinetic(K4, t, { in: rise(DROP + .45), out: gone(b(8) - .38), emit: 1.25 })] }], post: { ...grade, bloom: .5, exposure: 1 + .4 * kick(t, [DROP], 8), zoomBlur: .2 * kick(t, [DROP], 7), aberration: .3 + 3 * kick(t, [DROP], 7) } }; } },
    { at: b(8) - .12, via: { type: "zoom", dur: .3 }, scene: t => { // the workbook, a sheet per beat, then all of it into one dot
      const u = t - b(8), far = seg(t, b(13), b(16.7), "in"), e = ease.outExpo(clamp((u + .12) / 1.1));
      const kids = stack.map((s, i) => { const q = i ? spring(t - b(8 + i) + .06, 2.5, .68) : 1; if (q <= 0) return null; const k = 1.5 - i; return { tex: s, x: (210 * (i - 1.5) + (1 - q) * 1500) * (1 - far), y: (46 * (i - 1.5) + (1 - q) * 160) * (1 - far), z: ((i - 1.5) * 230 + (1 - q) * 120) * (1 - far), ry: -48 * (1 - q) + far * (160 + i * 60), rx: (1 - q) * 10 + far * 120, rz: far * k * 80, scale: Math.max(.006, 1 - far) * .9, radius: 16, thick: 10, edge: "#8fb9a0", shadow: { blur: 100, opacity: .5 * (1 - far), color: "#000814" }, sheen: seg(t, b(8 + i), b(10 + i), "linear"), sheenAmount: .16, tint: CY, tintAmount: seg(far, .55, .95), emit: 1 + 5 * seg(far, .6, 1) }; });
      return { cam: { x: mix(keys(t, [[b(8), -270], [b(11.6), 30, "inOut"]]), 0, far), y: mix(keys(t, [[b(8), -205], [b(11.6), -34, "inOut"]]), 0, far), yaw: mix(mix(50, 27, e) - u * 4, 0, far), pitch: mix(12, 0, far), roll: mix(4, 0, far), zoom: keys(t, [[b(8) - .12, 1.75], [b(9), 1.3, "out"], [b(11.8), 1, "inOut"]]) + .1 * far, aperture: 10 * (1 - far), focus: 120, shake: shake(t, [b(8), b(9), b(10), b(11)], 11, 9) }, bg: night(t, 1 - .5 * far), nodes: [...kids],
        hud: [{ y: -438, kids: [cine.kinetic(K5, t, { in: rise(b(8) + .15), out: gone(b(13)), emit: 1.25 })] }], post: { ...grade, exposure: 1 + .25 * kick(t, [b(9), b(10), b(11)], 11) } }; } },
    { at: b(16.7), scene: t => { // three taps, and the dot turns out to belong to the logo
      const h = [b(17), b(17.5), b(18)], q = t < DUM ? 0 : spring(t - DUM, 1.9, .62), mv = seg(t, b(18), DUM, "inOut"), r = 26 * (1 + .9 * kick(t, h, 9)) * mix(1, 1.6 * 8.4 * 2.45 * 2 / 52 / 1.6, seg(t, DUM - .1, DUM + .15)), x = mix(0, DOT[0], mv), y = mix(0, DOT[1], mv), fin = seg(t, END - .45, END, "in");
      return { cam: { zoom: 1 + .035 * Math.max(0, t - DUM) + .3 * Math.exp(-Math.max(0, t - DUM) * 5) * (t >= DUM ? 1 : 0), shake: shake(t, [DUM], 26, 6) }, bg: night(t, .5 + .8 * seg(t, DUM, DUM + .3)), nodes: [
        q > 0 ? { fill: "#3f6bff", x: LOGO[0], y: LOGO[1], w: 268, h: 268, radius: 59, opacity: 0.001 } : null, q > 0 ? { tex: logo, x: LOGO[0], y: LOGO[1], w: 268.8, h: 268.8, scale: .6 + .4 * q, rx: (1 - q) * 60, radius: 58, thick: 14, edge: "#1a2140", shadow: { blur: 120, opacity: .6 }, sheen: seg(t, DUM + .5, DUM + 1.4, "linear"), sheenAmount: .35 } : null,
        { fill: CY, x, y, z: 2, w: r * 2 * .5, h: r * 2 * .5, radius: 99, emit: 2.2 + 5 * kick(t, [...h, DUM], 8) }, ...h.map(a => pulse(t, a, 0, 0, 420, CY)), pulse(t, DUM, DOT[0], DOT[1], 1800, "#bfe9ff")],
        hud: [{ y: 108, kids: [cine.kinetic(K6, t, { in: rise(DUM + .12, { stagger: .02, order: "centre" }), emit: 1.2 })] }, { y: 222, kids: [cine.kinetic(K7, t, { in: rise(DUM + .6, { stagger: .02, from: { y: 26, blur: 2 } }) })] }], post: { ...grade, exposure: 1 + 1.7 * kick(t, [DUM], 7) + .25 * kick(t, h, 12), aberration: .3 + 3 * kick(t, [DUM], 7), fade: fin } }; } },
  ]);
  cine.over(t => [{ ...cine.kinetic(lab, t, { in: { at: 1, dur: .5, stagger: 0, from: { y: 0, opacity: 0 } }, out: { at: b(16), dur: .4, stagger: 0, to: { y: 0, opacity: 0 } } }), x: -858 + lab.w / 2, y: 492, opacity: .85 * (1 - clamp(kick(t, [...D, DROP], 5) * 1.5)) }]);
  await cine.ready();
}
