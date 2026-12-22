import { words } from "../shared/words.ts";
import { MEMORY_ATTEMPTS } from "../shared/memory.ts";
import { fresh, play } from "../shared/game.ts";
// Capture checkpoints by replaying real game commands, including scoring.
export function scenes(dad = 0, mom = 1) {
  const list: any[] = [];
  const s: any = fresh();
  for (let i = 0; i < 20; i++)
    s.photos[i < 12 ? "q" + i : "m" + (i - 12)] = {
      id: String(i),
      answer: "산타 " + (i + 1),
    };
  const act = (action, payload = null, actor: any = "mc") =>
    play(s, actor, action, payload, 0, (n) => n - 1);
  const next = () => act("next");
  const skip = () => play(s, "clock", "tick", null, s.deadline);
  const mark = (name) =>
    list.push({ stage: s.stage, name, state: structuredClone(s) });
  act("lock", Array.from("ABABABA"));
  mark("타이틀");
  act("start");
  mark("입장");
  for (const i of [0, 1]) act("ready", null, i);
  next();
  mark("아빠 차례");
  act("assign", dad, 0);
  mark("엄마 차례");
  act("assign", mom, 1);
  mark("선택 완료");
  next();
  mark("연습");
  for (const i of [0, 1]) act("buzz", null, i);
  next();
  mark("선공");
  act("draw", 0);
  for (const i of [0, 4, 7, 2, 8, 3]) {
    act("box", i, s.turn);
    if (i === 4) mark("선택 중");
  }
  mark("전체 공개");
  next();
  for (let i = 0; i < 10; i++) {
    if (!i) mark("준비");
    act("show");
    act("shown", null, "tv");
    if (!i) mark("버저");
    act("buzz", null, i % 2);
    if (!i) mark("판정");
    act("judge", "정답");
    if (!i) mark("정답");
    next();
  }
  for (let i = 0; i < words.length; i++) {
    mark(i + 1 + "번 문제");
    for (let j = 0; j < 6; j++) {
      act("clue", j, s.turn);
      if (!i && j === 1) mark("단서 선택");
    }
    if (!i) mark("6칸 공개");
    act("buzz", null, i % 2);
    if (!i) {
      mark("판정");
      act("judge", "오답");
      mark("엄마 우선권");
      act("buzz", null, 1);
    }
    act("judge", "정답");
    if (!i) mark("정답 공개");
    next();
  }
  mark("휴식");
  next();
  mark("준비");
  next();
  mark("전체 보기");
  skip();
  for (let i = 0; i < MEMORY_ATTEMPTS; i++) {
    act("flip", Math.min(i, 5), s.turn);
    act("flip", i < 5 ? i + 8 : 6, s.turn);
    if (i === 1) mark("카드 선택");
    if (s.phase === "MISS") {
      if (i === 5) mark("불일치");
      skip();
    }
  }
  mark("전체 공개");
  next();
  const fork = (fn) => {
    const saved = structuredClone(s);
    fn(false);
    for (const k in s) delete s[k];
    Object.assign(s, saved);
    fn(true);
  };
  mark("준비");
  fork((win) => {
    for (let i = 0; i < 5; i++) {
      act("switch");
      if (win && !i) mark("숨기기");
      act("hide", 0);
      if (win && !i) mark("질문");
      skip();
      if (win && !i) mark("선택");
      act("two", win ? [0, 1] : [1, 2], s.turn);
      if (i < 4) next();
    }
    mark(win ? "승리" : "실패");
  });
  next();
  mark("선공");
  fork((win) => {
    act("draw", 0);
    for (let i = 0; i < 12; i++) {
      if (win && i === 4) mark("투구 중");
      act("record", s.team === Number(!win) ? 2 : 1);
      if (win && i === 4) mark("점수 확인");
      act("review", "yes");
    }
    mark(win ? "승리" : "실패");
  });
  next();
  mark("상의");
  fork((win) => {
    for (let i = 0; i < 7; i++) {
      act(
        "predict",
        win ? s.answers[i] : "A" === s.answers[i] ? "B" : "A",
        s.turn,
      );
      if (win && !i) mark("정답 공개");
      if (i < 6) next();
    }
    mark(win ? "승리" : "실패");
  });
  next();
  mark("최종 상금");
  act("finish");
  mark("종료");
  return list;
}
