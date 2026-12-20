// Original Christmas waltz and game cues. Render at build time, never during a turn.
import { writeFileSync } from "node:fs";
const rate = 24000,
  tau = Math.PI * 2,
  sin = Math.sin,
  exp = Math.exp;
let seed = 20261225;
const rand = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const stereo = (n) => [
  new Float32Array(Math.round(rate * n)),
  new Float32Array(Math.round(rate * n)),
];
function mix(buf, start, len, pan, sample, wrap = false) {
  const offset = Math.round(start * rate),
    l = Math.sqrt((1 - pan) / 2),
    r = Math.sqrt((1 + pan) / 2);
  for (let i = 0; i < len * rate; i++) {
    const j = wrap ? (i + offset) % buf[0].length : i + offset;
    if (j >= buf[0].length) break;
    let v = sample(i / rate);
    buf[0][j] += l * v;
    buf[1][j] += r * v;
  }
}
function wav(name, b) {
  const frames = b[0].length,
    data = Buffer.alloc(44 + frames * 4);
  data.write("RIFF");
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  [16, 65536 * 2 + 1, rate, rate * 4, 16 * 65536 + 4].forEach((v, i) =>
    data.writeUInt32LE(v, 16 + 4 * i),
  );
  data.write("data", 36);
  data.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++)
    for (let ch = 0; ch < 2; ch++)
      data.writeInt16LE(
        Math.round(31000 * Math.tanh(b[ch][i])),
        44 + i * 4 + ch * 2,
      );
  writeFileSync(
    (process.argv.includes("--preview") ? "preview/dist/" : "client/dist/") +
      name +
      ".wav",
    data,
  );
}
function note(buf, start, n, amp, len, pan = 0, kind = "bell", wrap = false) {
  const w = tau * hz(n);
  mix(
    buf,
    start,
    len,
    pan,
    (t) => {
      const a = w * t,
        x = t / len;
      const fade = Math.min(1, (len - t) * 60);
      if (kind === "horn")
        return (
          amp *
          fade *
          Math.min(1, t * 48) *
          Math.min(1, (len - t) * 8) *
          (sin(a) + 0.46 * sin(2 * a) + 0.23 * sin(3 * a) + 0.12 * sin(4 * a))
        );
      if (kind === "bass")
        return (
          amp *
          fade *
          (1 - exp(-90 * t)) *
          exp(-3 * x) *
          (sin(a) + 0.32 * sin(a * 2) + 0.14 * sin(a * 3))
        );
      const tone =
        sin(a) +
        0.31 * sin(a * 2.003) +
        exp(-5 * x) *
          (0.3 * sin(a * 3.01) + 0.22 * sin(a * 4.17) + 0.12 * sin(a * 5.42));
      return amp * fade * (1 - exp(-650 * t)) * exp(-4.6 * x) * tone;
    },
    wrap,
  );
}
function sleigh(buf, start, amp, pan, wrap = false) {
  for (let i = 0; i < 5; i++) {
    const w = tau * (3300 + rand() * 3900);
    mix(
      buf,
      start + rand() * 0.045,
      0.21,
      pan,
      (t) => amp * exp(-28 * t) * sin(w * t + sin(435 * t) * 1.8),
      wrap,
    );
  }
}
const beat = 0.56;
const chords = {
  C: [48, 64, 67, 72],
  G: [43, 62, 67, 71],
  A: [45, 60, 64, 69],
  F: [41, 60, 65, 69],
  D: [50, 62, 65, 69],
  E: [40, 59, 64, 67],
  B: [47, 62, 65, 67],
};
// Each bar has six eighth-note positions. Rests let the chimes ring.
const score = [
  ["C", 76, 0, 79, 0, 84, 83],
  ["G", 81, 79, 74],
  ["A", 72, 76, 81, 0, 79, 76],
  ["F", 77, 0, 72],
  ["D", 74, 77, 81, 0, 84],
  ["C", 79, 0, 76, 0, 72],
  ["G", 74, 76, 77, 79, 81, 83],
  ["G", 79],
  ["C", 76, 0, 79, 0, 84, 83],
  ["G", 86, 0, 83, 0, 79],
  ["A", 81, 84, 88, 0, 86, 84],
  ["E", 83, 0, 79],
  ["F", 81, 0, 77, 79, 81, 84],
  ["C", 79, 0, 76, 0, 72],
  ["B", 74, 0, 83, 0, 86],
  ["C", 84],
  ["A", 81, 0, 76, 0, 72, 76],
  ["E", 79, 0, 71, 0, 76],
  ["F", 77, 0, 81, 0, 84],
  ["C", 88, 86, 84],
  ["D", 86, 0, 81, 0, 77],
  ["A", 84, 0, 81, 0, 76],
  ["D", 77, 81, 84, 0, 81],
  ["G", 83, 0, 79, 0, 74],
  ["C", 76, 0, 79, 0, 84, 83],
  ["G", 81, 79, 74, 0, 71],
  ["A", 72, 76, 81, 0, 79, 76],
  ["F", 77, 0, 81],
  ["D", 86, 0, 84, 81, 77],
  ["G", 79, 0, 83, 0, 86],
  ["C", 84, 0, 79, 0, 76],
  ["C", 72, 0, 0, 0, 0, 74],
];
const music = stereo(score.length * 3 * beat);
score.forEach(([key, ...melody], i) => {
  const t = i * beat * 3,
    [bass, ...triad] = chords[key];
  note(music, t, bass, 0.24, 1.35, -0.1, "bass", true);
  for (let k of [1, 2])
    triad.forEach((n, j) =>
      note(
        music,
        t + k * beat + 0.017 * j,
        n,
        0.066,
        0.58,
        (j - 1) * 0.46,
        "bass",
        true,
      ),
    );
  melody.forEach((n, j) => {
    if (!n) return;
    const time = t + (j * beat) / 2;
    note(music, time, n, j === 0 ? 0.22 : 0.164, 1.55, 0.18, "bell", true);
    note(music, time + 0.22, n, 0.035, 1.2, -0.6, "bell", true);
    if (i >= 16 && j === 0)
      note(music, time, n - 12, 0.085, 1.28, -0.32, "bass", true);
  });
  if (i % 8 < 6) sleigh(music, t + beat * 2, 0.014, i % 2 ? 0.48 : -0.48, true);
  if (i % 4 === 0) sleigh(music, t, 0.019, 0, true);
});
wav("winter", music);
const cues = {},
  clips = [];
function clip(name, duration, render) {
  const b = stereo(duration);
  render(b);
  clips.push([name, b]);
}
function chime(name, notes, step = 0.093, tail = 0.68, amp = 0.34) {
  clip(name, tail + notes.length * step, (b) => {
    notes.forEach((n, i) =>
      note(b, i * step, n, amp, tail, ((i % 3) - 1) * 0.16),
    );
  });
}
chime("tap", [88], 0.02, 0.14, 0.14);
chime("cancel", [72, 67], 0.06, 0.22, 0.21);
chime("ready", [76, 83]);
chime("lock", [72, 79, 84], 0.07, 0.38);
// Two bright notes with a quick upward scoop on the second syllable.
clip("intro", 1.08, (b) => {
  note(b, 0, 83, 0.36, 0.24, -0.18);
  mix(
    b,
    0.115,
    0.87,
    0.12,
    (t) =>
      0.32 *
      (1 - exp(-260 * t)) *
      exp(-6 * t) *
      sin(tau * (1318.51 * t - 4.8 * (1 - exp(-58 * t)))),
  );
  note(b, 0.158, 88, 0.19, 0.86, 0.16);
  note(b, 0.22, 95, 0.09, 0.65, 0.35);
});
chime("start", [67, 72, 76, 79, 84], 0.093, 1.1);
chime("draw", [76, 79, 76, 79, 84], 0.065, 0.3);
// A falling "아아…" from three slightly staggered voices, fading to breath.
clip("empty", 1.55, (b) => {
  for (const [pitch, pan, delay] of [
    [242, -0.38, 0.03],
    [194, 0.42, 0.1],
    [305, 0.05, 0.15],
  ]) {
    let angle = 0;
    mix(b, delay, 1.32, pan, (t) => {
      const f =
        pitch *
        (1 +
          0.11 * sin(Math.min(1, t * 4) * Math.PI) -
          0.45 * (1 - exp(-2 * t)) +
          0.012 * sin(32 * t));
      angle += (tau * f) / rate;
      let voice = 0;
      for (let k = 1; k < 23; k++) {
        const peak = (center, width) =>
          1 / (1 + ((k * f - center) / width) ** 2);
        voice +=
          sin(k * angle) *
          (0.45 / k +
            0.42 * peak(815 - 240 * t, 104) +
            0.34 * peak(1250 - 210 * t, 135) +
            0.09 * peak(2600, 200));
      }
      return (
        0.21 *
        (voice + 0.054 * (rand() - 0.5)) *
        Math.min(1, t * 16) *
        Math.max(0, 1 - t / 1.32) ** 1.25
      );
    });
  }
  note(b, 0.72, 55, 0.14, 0.76, 0, "bass");
});
chime("gift", [72, 76, 79, 84], 0.069, 0.84);
chime("jackpot", [72, 76, 79, 84, 88, 91, 96], 0.08, 1.1);
chime("open", [79, 84], 0.075, 0.35);
chime("buzz", [81, 88], 0.055, 0.25, 0.45);
chime("retry", [76, 72, 79], 0.087, 0.41);
chime("wrong", [70, 65], 0.135, 0.46);
chime("right", [76, 79, 84, 88], 0.098, 0.94);
chime("time", [84, 84, 79], 0.16, 0.55);
chime("pause", [79, 72], 0.14, 0.52);
chime("resume", [72, 79], 0.14, 0.52);
chime("hint", [84, 88, 86, 91], 0.135, 0.76);
chime("match", [79, 83, 86, 91], 0.081, 0.89);
chime("review", [69, 76], 0.13, 0.31);
chime("turn", [79], 0.04, 0.43, 0.25);
chime("win", [72, 76, 79, 84, 79, 84, 88], 0.096, 1.2);
chime("finish", [84, 79, 76, 72], 0.16, 1.45);
clip("flip", 0.28, (b) => {
  let low = 0;
  mix(b, 0, 0.19, 0, (t) => {
    low += 0.36 * (rand() - 0.5 - low);
    return low * sin((Math.PI * t) / 0.19) * 0.69;
  });
  note(b, 0.075, 83, 0.18, 0.18);
});
for (let i = 0; i <= 3; i++)
  clip("points" + i, 1, (b) => {
    for (let k = 0; k < 2; k++)
      mix(
        b,
        k * 0.115,
        0.106,
        0.15,
        (t) => 0.43 * exp(-42 * t) * sin(tau * (420 + 130 * k) * t),
      );
    for (let k = 0; k < Math.max(1, i); k++)
      note(b, 0.19 + k * 0.094, i ? [76, 79, 84][k] : 55, 0.32, 0.48);
  });
// A crowd of rising voices. Move from rounded "woo" into an open "ah"
// by sweeping the vocal resonances while each voice glides independently.
function cheer(b) {
  for (let i = 0; i < 36; i++) {
    const start = 0.61 + 0.62 * rand(),
      dur = 1.15 + rand() * 1.85,
      pitch = 175 + rand() * 258;
    const pan = rand() * 1.8 - 0.9,
      flutter = 27 + rand() * 17,
      scale = 0.87 + rand() * 0.28;
    let angle = rand() * tau;
    mix(b, start, dur, pan, (t) => {
      const x = t / dur,
        u = Math.min(1, t / 0.24);
      const f =
        pitch *
        (0.68 +
          0.65 * u -
          0.37 * x +
          0.029 * sin(t * flutter) +
          0.006 * (rand() - 0.5));
      angle += (tau * f) / rate;
      let v = 0;
      for (let h = 1; h <= 10; h++) {
        const q = (f * h) / scale;
        const resonance = (center, width) =>
          1 / (1 + ((q - center) / width) ** 2);
        v +=
          sin(h * angle) *
          (0.13 / h +
            0.53 * resonance(340 + 475 * u, 125) +
            0.32 * resonance(820 + 460 * u, 145) +
            0.16 * resonance(2780, 240));
      }
      return v * 0.068 * Math.min(1, t * 9) * Math.min(1, (1 - x) * 2.4);
    });
  }
  for (let i = 0; i < 23; i++) {
    let at = 0.86 + rand() * 0.74,
      interval = 0.21 + rand() * 0.22,
      pan = rand() * 1.9 - 0.95;
    while (at < 4.5) {
      const vol = (0.32 + rand() * 0.42) * Math.min(1, (4.5 - at) / 1.45);
      const coeff = 0.22 + rand() * 0.57;
      for (let k = 0; k < 3; k++) {
        let smooth = 0,
          body = 0;
        mix(b, at + k * (0.003 + rand() * 0.003), 0.105, pan, (t) => {
          smooth += coeff * (rand() * 2 - 1 - smooth);
          body += 0.16 * (smooth - body);
          return (smooth - body) * exp(-t * (k === 2 ? 52 : 155)) * vol;
        });
      }
      at += interval * (0.88 + rand() * 0.24);
    }
  }
}
clip("finale", 4.7, (b) => {
  cheer(b);
  for (const [time, n, d] of [
    [0, 67, 0.14],
    [0.15, 67, 0.14],
    [0.3, 67, 0.14],
    [0.46, 72, 0.38],
    [0.87, 76, 0.26],
    [1.15, 79, 1.14],
  ]) {
    note(b, time, n, 0.24, d, 0.1, "horn");
    note(b, time, n - 12, 0.15, d, -0.25, "horn");
    note(b, time, n + 12, 0.23, d + 0.5, 0.28);
  }
  for (let i = 0; i < 8; i++)
    note(
      b,
      1.3 + i * 0.09,
      [72, 76, 79, 84, 88, 91, 96, 100][i],
      0.14,
      1.25,
      (i - 4) * 0.16,
    );
  sleigh(b, 1.15, 0.09, 0.28);
});
let size = 0;
for (const [name, b] of clips) {
  cues[name] = [size / rate, b[0].length / rate];
  size += b[0].length + 2400;
}
const fx = stereo(size / rate);
for (const [name, b] of clips)
  for (let c = 0; c < 2; c++) fx[c].set(b[c], Math.round(cues[name][0] * rate));
wav("bells", fx);
writeFileSync(
  process.argv.includes("--preview")
    ? "preview/dist/cues.json"
    : "client/dist/cues.json",
  JSON.stringify(cues),
);
