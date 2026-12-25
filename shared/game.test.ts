import { words, wordView } from "./words.ts";
import { test, expect } from "vitest";
import { play, fresh, wallet } from "./game.ts";
test("정산", () => {
  expect(
    wallet({
      awards: [100000, 90000, 180000].map((won, owner) => ({ won, owner })),
    }).payoutBySeat,
  ).toEqual([190000, 180000]);
});
test("MC 지목 시간과 오답 우선권", () => {
  let s = {
    ...fresh(),
    stage: "QUIZ",
    phase: "LOADING",
    photos: { q0: { answer: "비밀" } },
    photo: 0,
  };
  const act = (a, b, x = null, time = 1) => play(s, a, b, x, time);
  expect(() => act("mc", "call", 0)).toThrow();
  act("tv", "shown");
  for (const role of ["tv", 0, 1])
    expect(() => act(role, "call", 0)).toThrow("FORBIDDEN");
  expect(() => act("mc", "call", 2)).toThrow();
  expect(() => act("mc", "call", 1, 12001)).toThrow("TIMEOUT");
  act("mc", "call", 0);
  for (let i = 0; i < 20; i++) expect(() => act("mc", "call", i % 2)).toThrow();
  act("mc", "judge", "오답");
  expect(() => act("mc", "call", 0)).toThrow();
  act("mc", "call", 1);
  act("mc", "pause");
  act("mc", "resume");
  act("mc", "judge", "정답");
  expect(() => act("mc", "judge", "정답")).toThrow();
  expect(wallet(s).payoutBySeat).toEqual([0, 10000]);
});
test("MC가 아빠와 엄마 순으로 서로 다른 동물을 지정한다", () => {
  let s = { ...fresh(), stage: "AVATAR" };
  expect(() => play(s, "tv", "assign", 0)).toThrow("FORBIDDEN");
  expect(() => play(s, 1, "assign", 1)).toThrow();
  play(s, "mc", "assign", 0);
  expect(() => play(s, "mc", "assign", 0)).toThrow();
  expect(() => play(s, "mc", "next", null)).toThrow();
  expect(() => play(s, 0, "assign", 1)).toThrow();
  play(s, "mc", "assign", 2);
  expect(() => play(s, "mc", "assign", 1)).toThrow();
  expect(s.seats).toEqual([0, 2]);
});
test.each([false, true])("최저 완주와 마지막 시도 정답 %s", (last) => {
  let s: any = {
    ...fresh(),
    stage: "AVATAR",
    seats: [0, 1],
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
  for (let i = 0; i < 6; i++) act("box", i);
  act("next");
  for (let i = 0; i < 10; i++) {
    act("show");
    act("shown", null, "tv");
    expire();
    expect(s.phase).toBe("OPEN");
    act("giveup");
  }
  for (let i = 0; i < words.length; i++) {
    act("giveup");
    act("next");
  }
  act("next");
  act("next");
  expire();
  for (let i = 0; i < 16; i++) {
    act("flip", 0);
    expect(() => act("flip", 0)).toThrow();
    act("flip", last && i === 15 ? 8 : 1);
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
    act("two", [0, 1]);
    act("next");
  }
  expect(s.stage).toBe("PREDICT");
  for (let i = 0; i < 7; i++) {
    expire();
    act("predict", "B");
    act("next");
  }
  expect(s.stage).toBe("RESULT");
  expect(wallet(s).payoutBySeat.reduce((a, b) => a + b)).toBe(
    last ? 100000 : 90000,
  );
});

test("랜덤박스 9칸, 꽝 재선택 금지, 각자 3회", () => {
  const s: any = { ...fresh(), stage: "AVATAR", seats: [0, 1] };
  const act = (action, x = null, a = "mc") =>
    play(s, a, action, x, 0, (k) => k - 1);
  act("next");
  act("draw", 1);
  expect(s.prizes).toEqual([
    0, 0, 5000, 5000, 10000, 10000, 15000, 15000, 30000,
  ]);
  act("box", 0);
  expect(() => act("box", 0)).toThrow();
  for (const i of [8, 7, 6, 5, 4]) act("box", i);
  expect(s.phase).toBe("DONE");
  expect(s.owners).toEqual([1, null, null, null, 0, 1, 0, 1, 0]);
  expect(() => act("box", 1)).toThrow();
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
    act("mc", "call", 0);
    act("mc", "judge", "오답");
    expect(() => act("mc", "call", 0)).toThrow();
    act("mc", "call", 1);
    act("mc", "judge", "무응답");
    expect(s.phase).toBe("OPEN");
    expect(s.n).toBe(0);
    expect(s.result).toBeFalsy();
  }
  act("mc", "call", 0);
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
  play(s, "mc", "predict", "A");
  expect(() => change("mc", "BAAAAAA")).toThrow("LOCKED");
  const result = s.result;
  change("mc", "ABAAAAA");
  expect(s.hits).toBe(1);
  expect(s.result).toBe(result);
  expect(() => change("mc", "AAAAAAA")).toThrow("STALE");
  play(s, "mc", "next", null);
  play(s, "mc", "predict", "B");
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
test.each([
  [true, true, 180000],
  [true, false, 120000],
  [false, true, 120000],
  [false, false, 60000],
] as const)(
  "결승 두 종목의 공동 상금과 개인별 정산 %s %s",
  (mind, predict, shared) => {
    const s: any = {
      ...fresh(),
      stage: "MIND",
      phase: "PICK",
      turn: 0,
      n: 4,
      hidden: 0,
      hits: mind ? 2 : 0,
      answers: Array(7).fill("A"),
    };
    play(s, "mc", "two", [0, 1]);
    expect(s.phase).toBe("DONE");
    play(s, "mc", "next", null);
    expect(s.stage).toBe("PREDICT");
    for (let i = 0; i < 7; i++) {
      play(s, "mc", "predict", predict ? "A" : "B");
      play(s, "mc", "next", null);
    }
    expect(s.stage).toBe("RESULT");
    expect(s.wins).toEqual([mind, predict]);
    expect(s.awards.map((a) => a.stage)).toEqual(["MIND", "PREDICT"]);
    expect(wallet(s).sharedWon).toBe(shared);
    expect(wallet(s).payoutBySeat).toEqual([shared / 2, shared / 2]);
  },
);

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

test("단서 3번씩, 자유 답변, 오답 후 차례 유지, 정답 공개와 중복 방지", () => {
  const s: any = { ...fresh(), stage: "QUIZ", phase: "RESULT", n: 9 };
  const act = (who, cmd, x = null) => play(s, who, cmd, x, 0);
  act("mc", "next");
  for (let n = 0; n < words.length; n++) {
    expect(s.turn).toBe(n % 2);
    expect(wordView(s, "tv").clues.every((v) => v === null)).toBe(true);
    expect(wordView(s, "tv").answer).toBeUndefined();
    expect(wordView(s, "mc").answer).toBe(words[n].answer);
    expect(() => act(1 - s.turn, "clue", 0)).toThrow();
    act("mc", "clue", 4);
    expect(() => act("mc", "clue", 4)).toThrow();
    expect(wordView(s, "tv").clues.filter(Boolean)).toEqual([
      words[n].clues[4],
    ]);
    const player = s.turn;
    act("mc", "call", 1 - player);
    expect(() => act("mc", "call", player)).toThrow();
    expect(() => act("mc", "clue", 1)).toThrow();
    act("mc", "judge", "오답");
    expect(s).toMatchObject({
      phase: "RETRY",
      wordPriority: player,
      turn: player,
      deadline: 5000,
    });
    expect(() => act("mc", "call", 1 - player)).toThrow();
    expect(() => act("mc", "clue", 1)).toThrow();
    act("mc", "call", player);
    act("mc", "judge", "오답");
    expect(s).toMatchObject({
      phase: "CLUE",
      turn: player,
      wordPriority: null,
      revealed: [4],
    });
    for (const j of [0, 2, 5, 6, 9]) act("mc", "clue", j);
    expect(s.clueCounts).toEqual([3, 3]);
    expect(() => act("mc", "clue", 7)).toThrow();
    act("mc", "call", 1);
    act("mc", "judge", "정답");
    expect(() => act("mc", "judge", "정답")).toThrow();
    expect(wordView(s, "tv").answer).toBe(words[n].answer);
    act("mc", "next");
  }
  expect(s.stage).toBe("BREAK");
  expect(s.wordScores).toEqual([0, 5]);
  expect(wallet(s).individualWon).toEqual([0, 50000]);
});

test("단어 다섯 문제는 각 10개의 단서를 제공한다", () => {
  expect(words.map((w) => w.answer)).toEqual([
    "크리스마스 트리",
    "눈사람",
    "루돌프",
    "케이크",
    "캐롤",
  ]);
  for (const w of words) expect(w.clues).toHaveLength(10);
});
test.each([0, 1])(
  "단어 우선권은 단서 차례와 무관하며 만료 또는 정답 시 해제된다 %i",
  (first) => {
    const s: any = { ...fresh(), stage: "QUIZ", phase: "RESULT", n: 9 };
    play(s, "mc", "next", null, 0);
    play(s, "mc", "call", first, 0);
    play(s, "mc", "judge", "무응답", 100);
    expect(s.wordPriority).toBe(1 - first);
    play(s, "clock", "tick", null, 5100);
    expect(s).toMatchObject({
      phase: "CLUE",
      turn: 0,
      clueCounts: [0, 0],
      wordPriority: null,
    });
    play(s, "mc", "call", first, 5200);
    play(s, "mc", "judge", "오답", 5300);
    play(s, "mc", "call", 1 - first, 10200);
    expect(s.deadline).toBe(15200);
    play(s, "clock", "tick", null, 15200);
    play(s, "mc", "judge", "정답", 16000);
    expect(wallet(s).individualWon[1 - first]).toBe(10000);
    expect(s.wordPriority).toBeNull();
  },
);
