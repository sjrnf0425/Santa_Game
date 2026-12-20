import { test, expect } from "vitest";
import { cue } from "./sound.ts";
const base = {
  id: "family",
  revision: 1,
  ready: [true, true],
  n: 0,
  stage: "BOX",
  phase: "PICK",
};
const after = { ...base, revision: 2 };
test("같은 화면 재전송과 정산 후 종료에는 다시 울리지 않음", () => {
  expect(cue(base, base)).toBeUndefined();
  expect(
    cue({ ...base, stage: "PREDICT" }, { ...after, stage: "RESULT" }),
  ).toBe("finale");
  expect(
    cue({ ...base, stage: "RESULT" }, { ...after, stage: "CLOSED" }),
  ).toBeUndefined();
  expect(cue(base, { ...after, paused: true })).toBe("pause");
});
test("금액 공개 시에만 선물 효과음", () => {
  expect(cue(base, { ...after, prizes: [30000] })).toBeUndefined();
  for (const [won, key] of [
    [0, "empty"],
    [5000, "gift"],
    [30000, "jackpot"],
  ]) {
    expect(cue(base, { ...after, n: 1, lastBox: 0, boxes: [won] })).toBe(key);
  }
});
test("투구 점수와 결승 판정별 종소리", () => {
  expect(
    cue(
      { ...base, stage: "SHOT", turn: 0 },
      { ...after, stage: "SHOT", n: 1, shots: [[2], []] },
    ),
  ).toBe("points2");
  for (const stage of ["MIND", "PREDICT"]) {
    for (const hits of [1, 2])
      expect(
        cue(
          { ...base, stage, hits: 1 },
          { ...after, stage, hits, phase: "RESULT" },
        ),
      ).toBe(hits === 2 ? "right" : "wrong");
  }
  expect(
    cue(
      { ...base, stage: "BOUNCE", phase: "REVIEW", team: 1 },
      { ...after, stage: "BOUNCE", phase: "RECORD", throws: [[], [3]], n: 1 },
    ),
  ).toBe("points3");
});
