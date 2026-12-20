import sharp from "sharp";
const ink = "#371623",
  gold = "#ffb526",
  sun = "#fff59c",
  red = "#c51331";
function render(n) {
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="104" shape-rendering="crispEdges">';
  const group = (t) => (svg += '<g transform="' + t + '">');
  const end = () => (svg += "</g>");
  function shape(tag, attrs, c, b = 0) {
    svg +=
      "<" +
      tag +
      " " +
      attrs +
      ' fill="' +
      c +
      '" stroke="' +
      (b ? ink : "none") +
      '" stroke-width="' +
      b +
      '"/>';
  }
  const rect = (x, y, w, h, c, b = 0, r = 0) =>
    shape(
      "rect",
      `x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"`,
      c,
      b,
    );
  const circ = (x, y, r, c, b = 0) =>
    shape("circle", `cx="${x}" cy="${y}" r="${r}"`, c, b);
  function bolt(x, y) {
    circ(x, y, 2, "#b56118");
    circ(x, y - 1, 1, sun);
  }
  function bill(x, y, angle, scale, stack = false) {
    group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`);
    if (stack) {
      rect(-10, -1, 20, 10, "#297348", 1);
      rect(-9, 4, 18, 1, "#a4df78");
      rect(-9, 6, 18, 1, "#a4df78");
    }
    rect(-10, -5, 20, 11, "#c2f589", 1.5);
    rect(-8, -3, 16, 7, "#26804c");
    rect(-6, -2, 12, 5, "#98df76");
    circ(0, 0, 3, "#125533");
    rect(-1, -1, 2, 2, "#e4ff9e");
    if (stack) {
      rect(-2, -5, 4, 14, gold);
      rect(-2, -5, 4, 10, sun);
    }
    end();
  }
  const t = Math.max(0, Math.min(1, (n - 5) / 9, (63 - n) / 7));
  const angle = (1 - Math.cos(Math.PI * t)) * 1.02;
  const sparkle = (x, y, r) => {
    rect(x - r, y - 1, 2 * r + 1, 3, gold);
    rect(x - 1, y - r, 3, 2 * r + 1, gold);
    rect(x - 1, y - 1, 3, 3, sun);
  };
  for (const x of [48, 99]) rect(x, 71, 13, 10, gold, 2, 3);
  rect(40, 1, 76, 76, "#841126", 2, 12);
  rect(42, 2, 71, 68, "#fb3a38", 0, 11);
  rect(51, 3, 51, 2, "#ff9480");
  rect(47, 6, 72, 71, gold, 2, 9);
  rect(49, 8, 68, 65, sun, 0, 7);
  rect(49, 11, 68, 63, "#dc7815", 0, 6);
  rect(51, 11, 64, 60, red, 2, 5);
  rect(55, 15, 56, 52, "#501327", 2, 3);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) bill(65 + j * 18, 24 + i * 11, 0, 0.84, true);
  for (const x of [52, 114]) for (const y of [11, 71]) bolt(x, y);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  group(`translate(114 41) matrix(${c} 0 0 ${1 + 0.14 * s} 0 0)`);
  rect(-62, -29, 62, 58, gold, 2, 5);
  rect(-59, -26, 56, 52, c > 0 ? red : "#8d0b26", 2, 4);
  rect(-55, -24, 47, 2, "#ff6654");
  for (const x of [-55, -7]) for (const y of [-21, 21]) bolt(x, y);
  group(`translate(-31 0) rotate(${Math.min(120, n * 20)})`);
  circ(0, 0, 17, "#a54213", 2);
  circ(0, 0, 15, gold, 2);
  for (let i = 0; i < 6; i++) {
    group("rotate(" + i * 60 + ")");
    rect(-3, -22, 6, 14, gold, 2, 1);
    rect(-2, -21, 4, 2, sun);
    end();
  }
  circ(0, 0, 12, "#e8860f", 2);
  circ(0, -1, 9, gold, 1);
  rect(-5, -6, 6, 3, sun);
  rect(-6, -3, 3, 3, sun);
  end();
  end();
  if (s > 0.1)
    rect(114 - 62 * c - 3 * s, 12 - 4 * s, 6 * s, 58 + 8 * s, gold, 1, 1);
  for (const y of [20, 51]) {
    rect(110, y, 10, 11, gold, 2, 2);
    rect(112, y + 1, 3, 8, sun);
  }
  if (n >= 13 && n < 59) {
    for (let i = 0; i < 42; i++) {
      const p = (n - 13 - Math.floor(i * 0.72)) / 10;
      if (p < 0 || n > 58 - (i % 4)) continue;
      const u = Math.min(1, p),
        x = 81 + (((i * 37) % 99) - 50) * u,
        y = 45 + u * (48 - (i % 5) * 4);
      bill(x, y, ((i * 31) % 43) - 21, 0.86, i % 2 === 0);
    }
    for (let i = 0; i < 56; i++) {
      const p = (n - 12 - i * 0.61) / 11;
      if (p <= 0 || p >= 1) continue;
      const x = 80 + (i % 2 ? 1 : -1) * (9 + ((i * 23) % 58)) * p;
      const y = 44 - (54 + (i % 6) * 8) * p + (104 + (i % 6) * 8) * p * p;
      bill(
        x,
        y,
        (i % 2 ? 1 : -1) * (((i * 31) % 60) + 170 * p),
        0.64 + 0.33 * Math.sin(Math.PI * p),
      );
    }
    for (const [i, x, y] of [
      [0, 27, 33],
      [1, 131, 15],
      [2, 61, 50],
      [3, 16, 69],
      [4, 138, 70],
      [5, 99, 30],
    ]) {
      const r = Math.round(5 * Math.sin(n * 0.55 + i * 2));
      if (r > 1) sparkle(x, y, r);
    }
  }
  return sharp(Buffer.from(svg + "</svg>"))
    .png()
    .toBuffer();
}
export async function vaultFrames() {
  const frames = [];
  for (let i = 0; i < 64; i++) frames.push(await render(i));
  return frames;
}
