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
  act("draw", 1);
  for (let i = 0; i < 6; i++) act("box", i, s.turn);
  act("next");
  for (let i = 0; i < 10; i++) {
    act("show");
    act("shown", null, "tv");
    expire();
    expect(s.phase).toBe("OPEN");
    act("giveup");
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
    if (i === 5) {
      expect(s.phase).toBe("FLIP");
      act("hint");
    }
    if (s.phase === "HINT") {
      hints++;
      expire();
    }
  }
  expect(s.n).toBe(16);
  expect(s.phase).toBe("DONE");
  expect(hints).toBe(1);
  act("next");
  for (let i = 0; i < 5; i++) {
    act("switch");
    act("hide", 3);
    expire();
    act("two", [0, 1], s.turn);
    act("next");
  }
  act("draw", 1);
  for (let i = 0; i < 12; i++) {
    act("record", s.team);
    act("review", "yes");
  }
  act("next");
  for (let i = 0; i < 7; i++) {
    expire();
    act("predict", "B", s.turn);
    act("next");
  }
  expect(s.stage).toBe("RESULT");
  expect(wallet(s).payoutBySeat.reduce((a, b) => a + b)).toBe(
    last ? 120000 : 110000,
  );
});

test("랜덤박스 9칸, 꽝 재선택 금지, 각자 3회", () => {
  const s: any = { ...fresh(), stage: "PRACTICE", practice: [true, true] };
  const act = (action, x = null, a = "mc") =>
    play(s, a, action, x, 0, (k) => k - 1);
  act("next");
  act("draw", 1);
  expect(s.prizes).toEqual([
    0, 0, 5000, 5000, 10000, 10000, 15000, 15000, 30000,
  ]);
  act("box", 0, s.turn);
  expect(() => act("box", 0, s.turn)).toThrow();
  for (const i of [8, 7, 6, 5, 4]) act("box", i, s.turn);
  expect(s.phase).toBe("DONE");
  expect(s.owners).toEqual([1, null, null, null, 0, 1, 0, 1, 0]);
  expect(() => act("box", 1, s.turn)).toThrow();
  for (const owner of [0, 1])
    expect(s.awards.filter((a) => a.owner === owner)).toHaveLength(3);
});
test("양쪽 반복 오답과 시간 만료 뒤에도 정답 유지, MC만 포기 처리", () => {
  const s: any = {
    ...fresh(),
    stage: "QUIZ",
    phase: "OPEN",
    photos: { q0: { answer: "답" } },
    photo: 0,
  };
  const act = (a, b, x = null, time = 0) => play(s, a, b, x, time);
  for (let i = 0; i < 4; i++) {
    act(0, "buzz");
    act("mc", "judge", "오답");
    expect(() => act(0, "buzz")).toThrow();
    act(1, "buzz");
    act("mc", "judge", "무응답");
    expect(s.phase).toBe("OPEN");
    expect(s.n).toBe(0);
    expect(s.result).toBeFalsy();
  }
  act(0, "buzz");
  act("mc", "judge", "오답");
  act("clock", "tick", null, 5000);
  expect(s.turn).toBeNull();
  expect(() => act(0, "giveup")).toThrow();
  expect(() => act("mc", "next")).toThrow();
  act("mc", "giveup");
  expect(s.n).toBe(1);
  expect(s.phase).toBe("WAIT");
  expect(s.awards).toHaveLength(0);
});

test("준비 단계는 명시적인 MC 시작 명령만 허용", () => {
  const room = {
    ...fresh(),
    answers: Array(7).fill("A"),
    photos: Array(20).fill({}),
  };
  expect(() => play(room, "mc", "next", null)).toThrow();
  expect(() => play(room, "tv", "start", null)).toThrow();
  expect(() => play(room, 1, "start", null)).toThrow();
  expect(room.stage).toBe("SETUP");
  play(room, "mc", "start", null);
  expect(room.stage).toBe("AVATAR");
  expect(() => play(room, "mc", "start", null)).toThrow();
});

test("MC만 미공개 정답을 수정하며 이미 공개된 결과와 점수는 보존", () => {
  const s = {
    ...fresh(),
    stage: "PREDICT",
    phase: "DISCUSS",
    answers: Array(7).fill("A"),
    hits: 0,
    turn: 0,
  };
  const change = (actor, choices, previous = "AAAAAAA") =>
    play(s, actor, "reviseAnswers", { answers: choices.split(""), previous });
  for (const a of ["tv", 0, 1])
    expect(() => change(a, "BBBBBBB")).toThrow("FORBIDDEN");
  expect(() => change("mc", "XAAAAAA")).toThrow();
  play(s, 0, "predict", "A");
  expect(() => change("mc", "BAAAAAA")).toThrow("LOCKED");
  const result = s.result;
  change("mc", "ABAAAAA");
  expect(s.hits).toBe(1);
  expect(s.result).toBe(result);
  expect(() => change("mc", "AAAAAAA")).toThrow("STALE");
  play(s, "mc", "next", null);
  play(s, 1, "predict", "B");
  expect(s.hits).toBe(2);
  expect(() => change("mc", "AAAAAAA", "ABAAAAA")).toThrow("LOCKED");
});

test("MC 힌트는 한 번만, 첫 카드와 차례 유지", () => {
  const s: any = {
    ...fresh(),
    stage: "MEMORY",
    phase: "FLIP",
    turn: 1,
    open: [2],
    found: [],
    n: 3,
  };
  expect(() => play(s, 1, "hint", null, 1)).toThrow();
  play(s, "mc", "hint", null, 1);
  expect(() => play(s, 1, "flip", 3, 4)).toThrow();
  play(s, "clock", "tick", null, 3001);
  expect([s.phase, s.n, s.turn, s.open]).toEqual(["FLIP", 3, 1, [2]]);
  expect(() => play(s, "mc", "hint", null, 3002)).toThrow();
});
test.each([0, 1])("MC가 선공과 재투구를 결정 %i", (first) => {
  const s: any = { ...fresh(), stage: "BOUNCE", throws: [[], []] };
  const act = (a, x, who = "mc") => play(s, who, a, x);
  expect(() => act("draw", first, 0)).toThrow();
  expect(() => act("draw", 2)).toThrow();
  act("draw", first);
  act("record", 3);
  expect(() => act("review", "yes", 0)).toThrow();
  expect(() => act("review", "retry", 0)).toThrow();
  act("review", "retry");
  expect([s.team, s.n, s.throws]).toEqual([first, 0, [[], []]]);
  act("record", 2);
  act("review", "yes");
  expect(s.throws[first]).toEqual([2]);
  expect(s.team).toBe(1 - first);
});

test("MC 카드 섞기: 정답과 첫 선택 고정, 남은 기회와 차례 유지", () => {
  const s: any = {
    ...fresh(),
    stage: "MEMORY",
    phase: "FLIP",
    deck: Array.from({ length: 16 }, (_, i) => i % 8),
    found: [0, 8],
    open: [3],
    turn: 1,
    n: 4,
    hintUsed: true,
  };
  const original = [...s.deck];
  for (const who of [0, 1, "tv"])
    expect(() => play(s, who, "shuffleCards", null)).toThrow();
  play(s, "mc", "shuffleCards", null, 1, (n) => n - 1);
  expect([...s.deck].sort()).toEqual([...original].sort());
  for (let i = 0; i < 16; i++)
    expect(s.deck[i] === original[i]).toBe([0, 8, 3].includes(i));
  expect(s).toMatchObject({
    phase: "FLIP",
    turn: 1,
    open: [3],
    n: 4,
    hintUsed: true,
    shuffles: 1,
  });
  s.phase = "HINT";
  s.deadline = 3000;
  play(s, "mc", "shuffleCards", null, 2);
  expect(s.deadline).toBe(3000);
  s.phase = "MISS";
  expect(() => play(s, "mc", "shuffleCards", null, 3)).toThrow();
  s.phase = "FLIP";
  s.deck = original;
  s.open = [];
  s.found = original.map((_, i) => i).filter((i) => i % 8 !== 7);
  expect(() => play(s, "mc", "shuffleCards", null, 4)).toThrow();
});
