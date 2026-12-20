import sharp from "sharp";
const W = 100,
  H = 94,
  D = "321927",
  F = "fff9ed",
  R = "e82233",
  G = "208657",
  B = "ffae37";
function draw(id, k) {
  const buf = Buffer.alloc(W * H * 4),
    rac = id === 4,
    cat = id === 2,
    peng = id === 3,
    rab = id === 1;
  const fur = ["ae5b35", "fffaf6", "ff993a", "393448", "a07b65"][id],
    shade = ["753321", "e4cbd6", "bf5126", "211e37", "624553"][id];
  const t = (k * Math.PI) / 8,
    s = Math.sin(t),
    a = Math.cos(2 * t),
    x = 50 + Math.round(4 * s),
    y = 49 + Math.round(3 * a),
    round = Math.round;
  function dot(i, j, c) {
    i = round(i);
    j = round(j);
    if (i >= 0 && j >= 0 && i < W && j < H)
      buf.writeUInt32BE(parseInt(c + "ff", 16), (j * W + i) * 4);
  }
  function rect(x, y, w, h, c) {
    for (let i = 0; i < w; i++)
      for (let j = 0; j < h; j++) dot(x + i, y + j, c);
  }
  function oval(x, y, w, h, c, d = 0) {
    for (let i = -w; i <= w; i++)
      for (let j = -h; j <= h; j++)
        if ((i / w) ** 2 + (j / h) ** 2 <= 1.035)
          dot(
            x + i,
            y + j,
            (i / (w - d)) ** 2 + (j / (h - d)) ** 2 > 1 ? D : c,
          );
  }
  function limb(x, y, X, Y, r, c) {
    for (let i = 0; i <= 24; i++)
      oval(x + ((X - x) * i) / 24, y + ((Y - y) * i) / 24, r, r, c);
  }
  function cash(X, Y, q) {
    for (const angle of [-0.38, 0.15]) {
      const b = angle + 0.3 * s;
      for (let i = -5; i <= 5; i += 0.5)
        for (let j = 0; j < 20; j += 0.5) {
          let c =
            Math.abs(i) >= 4 || j < 1.5 || j > 18
              ? "123f39"
              : Math.abs(i) >= 3 || j < 3 || j > 16
                ? "cef69a"
                : i * i + (j - 10) ** 2 < 10
                  ? "ffde67"
                  : "45bd7a";
          dot(
            X + q * (i * Math.cos(b) + j * Math.sin(b)),
            Y + i * Math.sin(b) - j * Math.cos(b),
            c,
          );
        }
    }
  }
  if (rac)
    for (let i = 0; i < 7; i++)
      oval(
        x + 11 + i * 3,
        y + 26 - i * 2 + round(s * i),
        7,
        7,
        i % 2 ? shade : fur,
        1,
      );
  for (let q of [-1, 1]) {
    const lift = Math.max(0, q * s),
      X = 50 + q * (8 + round(9 * lift)),
      Y = 87 - round(10 * lift);
    limb(x + 7 * q, y + 26, X, Y, 6, D);
    limb(x + 7 * q, y + 26, X, Y, 4, fur);
    oval(X, Y, 8, 6, rac ? shade : fur, 2);
    oval(X, Y + 1, 4, 2, rac ? D : "ffb391");
    const u = x + q * (26 + round(3 * a)),
      v = y + 12 + round(10 * s * q);
    limb(x + 10 * q, y + 20, u, v, 7, D);
    limb(x + 10 * q, y + 20, u, v, 5, R);
    if (!rac) cash(u, v, q);
    oval(u, v, 6, 6, F, 2);
    oval(u - q * 3, v - 2, 3, 3, F);
  }
  oval(x, y + 20, 16, 15, R, 2);
  rect(x - 13, y + 25, 27, 4, D);
  rect(x - 3, y + 24, 7, 6, B);
  rect(x - 1, y + 26, 3, 2, D);
  oval(x, y + 17, 14, 5, G, 1);
  oval(x + 6, y + 18, 4, 4, "58ba5c", 1);
  const X = x + round(2 * s),
    Y = y - 3;
  for (let q of [-1, 1]) {
    if (!peng && !rab) {
      if (cat || rac) {
        for (let i = 0; i < 17; i++) {
          rect(X + q * 19 - i / 2, Y - 26 + i, i + 2, 1, D);
          if (i > 3)
            rect(X + q * 19 - i / 2 + 2, Y - 26 + i, i - 2, 1, "ff9a8b");
        }
      } else {
        oval(X + q * 17, Y - 12, 9, 9, fur, 2);
        oval(X + q * 17, Y - 12, 5, 5, "f79f76");
      }
    }
  }
  oval(X, Y, 24, 19, shade, 2);
  oval(X, Y - 1, 22, 16, fur);
  if (!rab)
    oval(X, Y + 8, cat || peng || rac ? 20 : 12, 9, id === 0 ? "ffce99" : F);
  for (let q of [-1, 1]) {
    if (peng) oval(X + q * 9, Y + 3, 10, 12, F);
    if (rac) oval(X + q * 11, Y + 1, 10, 7, "483240");
    if (cat)
      for (let j = 0; j < 2; j++) rect(X + q * 20 - 2, Y + 3 + j * 4, 7, 2, D);
    const e = X + 10 * q;
    oval(e + q * 5, Y + 6, 4, 2, "ff9095");
    for (let i = -4; i <= 4; i++)
      rect(e + i - 1, Y - 3 + Math.abs(i), 3, 3, rac ? F : D);
    if (rac) {
      rect(e - 2, Y + 3, 5, 8, "47aafd");
      rect(e - 1, Y + 3, 2, 6, "c8ffff");
      oval(e + q, Y + 10 + (k % 4), 2, 3, "5acfff");
    }
  }
  oval(X, Y + 8, 6, 5, D);
  rect(X - 6, Y + 5, 13, 3, D);
  oval(X, Y + 10, 4, 2, "ff6a75");
  oval(X, Y + 3, peng ? 5 : 3, 2, peng ? B : D);
  if (cat) for (let q of [-1, 0, 1]) rect(X + q * 5 - 1, Y - 12, 3, 6, shade);
  const h = Y - 15;
  for (let j = 0; j <= 20; j++) {
    let w = 19 - round(j * 0.73),
      l = X + round(j * 0.4 + s * j * 0.3);
    rect(l - w, h - j, w * 2 + 1, 2, D);
    if (j < 19) {
      rect(l - w + 2, h - j, w * 2 - 3, 2, "a80d2c");
      rect(l - w + 2, h - j, w * 2 - 7, 2, R);
    }
  }
  oval(X + round(9 + s * 6), h - 18, 6, 6, F, 2);
  if (rab)
    for (let q of [-1, 1]) {
      oval(X + q * 15, h - 10, 7, 15, F, 2);
      oval(X + q * 15, h - 10, 3, 11, "ff9db2");
    }
  oval(X, h, 19, 6, F, 2);
  for (let q of [-1, 1]) {
    const u = 50 + q * 39,
      v = 26 + round(q * s * 7),
      r = 3 + round(q * a * 2);
    rect(u - 1, v - r, 3, 2 * r + 1, B);
    rect(u - r, v - 1, 2 * r + 1, 3, B);
    dot(u, v, F);
  }
  return sharp(buf, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toBuffer();
}
// Only regenerate the raccoon. The four parent GIFs use separate illustrated cels.
for (let i = 4; i < 5; i++) {
  const frames = await Promise.all(
    Array.from({ length: 16 }, (_, k) => draw(i, k)),
  );
  await sharp(frames, { join: { animated: true } })
    .gif({
      loop: 0,
      delay: Array(16).fill(80),
      dither: 0,
      keepDuplicateFrames: true,
    })
    .toFile("client/public/finale/" + i + ".gif");
}
