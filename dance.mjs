import sharp from "sharp";
import { join } from "node:path";

// Each cell is a hand-off between poses in the same 1.28 s loop as the parents.
const sheet = "art/raccoon-poses.png";
const { width, height } = await sharp(sheet).metadata();
const poses = [];
for (let i = 0; i < 4; i++) {
  const cell = await sharp(sheet)
    .extract({
      left: Math.floor(width / 2) * (i % 2),
      top: i < 2 ? 0 : Math.floor(height / 2),
      width: Math.floor(width / 2),
      height: Math.floor(height / 2),
    })
    .png()
    .toBuffer();
  poses.push(
    await sharp(cell)
      .trim({ threshold: 32 })
      .resize({ height: [335, 350, 304, 350][i] })
      .png()
      .toBuffer({ resolveWithObject: true }),
  );
}
import { vaultFrames } from "./vault.mjs";
const frames = [];
for (let n = 0; n < 16; n++) {
  const t = n % 8;
  const i = t === 0 ? 2 : t === 1 || t === 7 ? 0 : n < 8 ? 1 : 3;
  const { data, info } = poses[i];
  const left = Math.round((384 - info.width) / 2) + [-23, -16, -21, 0][i];
  const top = 375 - info.height - [0, 0, 0, 7, 10, 7, 0, 0][t];
  const dancer = { input: data, left, top };
  frames.push(
    await sharp({
      create: { width: 384, height: 384, channels: 4, background: "#00000000" },
    })
      .composite([dancer])
      .png()
      .toBuffer(),
  );
}
const save = (images, path) =>
  sharp(images, { join: { animated: true } })
    .gif({
      loop: 0,
      delay: Array(images.length).fill(80),
      keepDuplicateFrames: true,
      dither: 0,
    })
    .toFile(path);
await save(frames, "client/public/finale/4.gif");
const cash = await vaultFrames();
await save(cash, "client/public/finale/cash.gif");
if (process.argv[2]) {
  const combined = [];
  for (const [i, b] of cash.entries()) {
    const input = await sharp(b)
      .resize(480, null, { kernel: "nearest" })
      .png()
      .toBuffer();
    combined.push(
      await sharp({
        create: {
          width: 480,
          height: 676,
          channels: 4,
          background: "#00000000",
        },
      })
        .composite([
          { input, left: 0, top: 364 },
          { input: frames[i % 16], left: 48, top: 0 },
        ])
        .png()
        .toBuffer(),
    );
  }
  await save(combined, join(process.argv[2], "Santa-Cash.gif"));
}
