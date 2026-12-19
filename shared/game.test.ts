import { test, expect } from "vitest";
import { play, fresh, wallet } from "./game.ts";
test("정산", () => {
  expect(
    wallet({
      awards: [100000, 90000, 180000].map((won, owner) => ({ won, owner })),
    }).payoutBySeat,
  ).toEqual([190000, 180000]);
});
test("버저 경계", () => {
  let s = {
    ...fresh(),
    stage: "QUIZ",
    phase: "LOADING",
    photos: { q0: { answer: "비밀" } },
    photo: 0,
  };
  const act = (a, b, x = null, time = 1) => play(s, a, b, x, time);
  expect(() => act(0, "buzz")).toThrow();
  act("tv", "shown");
  expect(() => act(1, "buzz", null, 12001)).toThrow("TIMEOUT");
  act(0, "buzz");
  for (let i = 0; i < 20; i++) expect(() => act(i % 2, "buzz")).toThrow();
  act("mc", "judge", "오답");
  expect(() => act(0, "buzz")).toThrow();
  act(1, "buzz");
  act("mc", "pause");
  act("mc", "resume");
  act("mc", "judge", "정답");
  expect(() => act("mc", "judge", "정답")).toThrow();
  expect(wallet(s).payoutBySeat).toEqual([0, 10000]);
});
test("아이디 중복과 순서 제한", () => {
  let s = { ...fresh(), stage: "AVATAR" };
  play(s, "mc", "assign", 0);
  expect(() => play(s, "mc", "assign", 0)).toThrow();
  expect(() => play(s, "mc", "next", null)).toThrow();
  expect(() => play(s, 0, "assign", 1)).toThrow();
});
test.each([false, true])("최저 완주와 마지막 시도 정답 %s", (last) => {
  let s: any = {
    ...fresh(),
    stage: "PRACTICE",
    practice: [true, true],
    photos: Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => ["q" + i, { answer: "답" }]),
    ),
    answers: Array(7).fill("A"),
  };
  let now = 0,
    hints = 0;
  const act = (a, x = null, who = "mc") =>
    play(s, who, a, x, now, (k) => k - 1);
  const expire = () => {
    now = s.deadline;
    act("tick", null, "clock");
  };
  act("next");
  act("draw");
  for (let i = 0; i < 6; i++) act("box", i, s.turn);
  act("next");
  for (let i = 0; i < 10; i++) {
    act("show");
    act("shown", null, "tv");
    expire();
    act("next");
  }
  act("next");
  for (let i = 0; i < 10; i++) act("record", 0);
  act("next");
  act("next");
  act("next");
  expire();
  for (let i = 0; i < 16; i++) {
    act("flip", 0, s.turn);
    expect(() => act("flip", 0, s.turn)).toThrow();
    act("flip", last && i === 15 ? 8 : 1, s.turn);
    if (s.phase === "MISS") expire();
    if (s.phase === "HINT") {
      hints++;
      expire();
    }
  }
  expect(hints).toBe(1);
  act("next");
  for (let i = 0; i < 5; i++) {
    act("switch");
    act("hide", 3);
    expire();
    act("two", [0, 1], s.turn);
    act("next");
  }
  act("draw");
  for (let i = 0; i < 12; i++) {
    act("record", s.team);
    act("review", "yes", s.turn);
  }
  act("next");
  for (let i = 0; i < 7; i++) {
    expire();
    act("predict", "B", s.turn);
    act("next");
  }
  expect(s.stage).toBe("RESULT");
  expect(wallet(s).payoutBySeat.reduce((a, b) => a + b)).toBe(
    last ? 150000 : 140000,
  );
});
