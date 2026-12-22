import { words } from "./words.ts";
import { MEMORY_ATTEMPTS } from "./memory.ts";
import { randomInt, randomUUID } from "node:crypto";
export const stages =
  "SETUP PAIR AVATAR PRACTICE BOX QUIZ WORD BREAK MEMORY MIND SHOT PREDICT RESULT CLOSED".split(
    " ",
  );
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export function check(value: any, code = "INVALID") {
  if (!value) throw Error(code);
}
export function fresh() {
  return {
    id: randomUUID(),
    revision: 0,
    stage: "SETUP",
    phase: "WAIT",
    turn: null,
    seats: [null, null],
    ready: [false, false],
    practice: [false, false],
    awards: [],
    wins: [],
    scores: [0, 0],
    photos: {},
    answers: [],
    mode: "host",
    paused: false,
    deadline: null,
    windowId: null,
    roundId: randomUUID(),
    n: 0,
  };
}
export function wallet(s: any) {
  const [a, b, sharedWon] = [0, 1, 2].map((i) =>
    sum(s.awards.filter((x) => x.owner === i).map((x) => x.won)),
  );
  return {
    individualWon: [a, b],
    sharedWon,
    payoutBySeat: [a + sharedWon / 2, b + sharedWon / 2],
  };
}
export function play(
  s: any,
  actor: any,
  action: string,
  x: any,
  now = Date.now(),
  rand = randomInt,
) {
  const { stage: g, phase: p, n, turn: t } = s,
    host = actor === "mc",
    player = [0, 1].includes(actor),
    mine = player && actor === t;
  const at = (stage, phase?) => g === stage && (!phase || p === phase);
  const valid = (i, k) => Number.isInteger(i) && i >= 0 && i < k;
  const award = (owner, won, unit = n) => {
    check(
      !s.awards.some(
        (a) => a.stage === g && a.unit === unit && a.owner === owner,
      ),
      "LOCKED",
    );
    s.awards.push({ stage: g, owner, won, unit });
  };
  const phase = (name, seconds = 0) => {
    s.phase = name;
    s.deadline = seconds ? now + seconds * 1000 : null;
    s.windowId = randomUUID();
  };
  const shuffle = (a) => {
    for (let i = a.length - 1; i; i--) {
      let j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const enter = (stage, name = "WAIT") => {
    Object.assign(s, {
      stage,
      n: 0,
      turn: null,
      roundId: randomUUID(),
      result: "",
      mode: "host",
    });
    phase(name);
  };
  const finish = (win) => {
    s.wins.push(win);
    award(2, win ? 60000 : 20000);
    phase("DONE");
  };
  const reopen = () => {
    s.turn = null;
    s.retry = false;
    phase("OPEN");
  };
  const quizEnd = () => {
    award(t, 10000);
    s.scores[t]++;
    s.result =
      s.photos["q" + s.photo].answer + " · " + ["아빠", "엄마"][t] + " +1점";
    phase("RESULT");
  };
  const compare = () => {
    s.open = [];
    s.turn = s.n % 2;
    if (s.n >= MEMORY_ATTEMPTS || s.found.length === 16) phase("DONE");
    else phase("FLIP");
  };
  const reopenWord = () => {
    s.speaker = null;
    s.wordPriority = null;
    phase("CLUE");
  };
  const wordRound = (index) => {
    enter("WORD", "CLUE");
    s.n = index;
    s.turn = index % 2;
    s.revealed = [];
    s.speaker = null;
    s.wordPriority = null;
    s.clueCounts = [0, 0];
  };
  const shoot = () => {
    s.turn = Math.floor(s.n / 2) % 2;
    s.team = (s.first + s.n) % 2;
    phase("RECORD");
  };
  if (action === "pause") {
    check(
      host &&
        !s.paused &&
        stages.indexOf(g) >= 3 &&
        !["RESULT", "CLOSED"].includes(g),
    );
    s.left = s.deadline === null ? null : Math.max(0, s.deadline - now);
    s.deadline = null;
    s.paused = true;
    return;
  }
  if (action === "resume") {
    check(host && s.paused);
    s.paused = false;
    s.deadline = s.left === null ? null : now + s.left;
    s.windowId = randomUUID();
    return;
  }
  if (action === "ready") {
    check(
      player && !s.ready[actor] && (["PAIR", "AVATAR"].includes(g) || s.paused),
    );
    s.ready[actor] = true;
    return;
  }
  if (action === "reviseAnswers") {
    check(host, "FORBIDDEN");
    check(
      s.answers.length === 7 &&
        !["RESULT", "CLOSED"].includes(g) &&
        !at("PREDICT", "DONE"),
      "LOCKED",
    );
    check(
      Array.isArray(x?.answers) &&
        x.answers.length === 7 &&
        Array.from(x.answers).every((a) => a === "A" || a === "B"),
    );
    check(x.previous === s.answers.join(""), "STALE");
    const revealed = g === "PREDICT" ? n + Number(p === "RESULT") : 0;
    check(
      s.answers.slice(0, revealed).every((a, i) => x.answers[i] === a),
      "LOCKED",
    );
    s.answers = [...x.answers];
    return;
  }
  check(!s.paused, "PAUSED");
  if (action === "tick") {
    check(actor === "clock" && s.deadline !== null && now >= s.deadline);
    if (at("WORD", "RETRY")) reopenWord();
    else if (["OPEN", "RETRY"].includes(p)) reopen();
    else if (p === "SPEAK") phase("JUDGE");
    else if (p === "MISS") compare();
    else if (["PREVIEW", "HINT"].includes(p)) phase("FLIP");
    else if (p === "ASK") phase("PICK");
    else if (p === "DISCUSS") phase("OVERTIME");
    else check(false);
    return;
  }
  check(!s.deadline || now < s.deadline, "TIMEOUT");
  if (action === "buzz") {
    check(player, "FORBIDDEN");
    if (at("PRACTICE")) {
      check(!s.practice[actor]);
      s.practice[actor] = true;
      return;
    }
    if (
      at("WORD", "CLUE") ||
      (at("WORD", "RETRY") && actor === s.wordPriority)
    ) {
      s.speaker = actor;
      phase("SPEAK", 5);
      return;
    }
    check(at("QUIZ") && (p === "OPEN" || (p === "RETRY" && mine)), "LOCKED");
    s.turn = actor;
    phase("SPEAK", 5);
    return;
  }
  if (action === "shown") {
    check(actor === "tv" && at("QUIZ", "LOADING"), "FORBIDDEN");
    phase("OPEN", 12);
    return;
  }
  if (action === "assign") {
    check(
      player &&
        at("AVATAR") &&
        s.ready[actor] &&
        actor === s.seats.indexOf(null) &&
        valid(x, 4) &&
        !s.seats.includes(x),
    );
    s.seats[actor] = x;
    return;
  }
  if (action === "clue") {
    check(
      mine &&
        at("WORD", "CLUE") &&
        s.clueCounts[actor] < 3 &&
        valid(x, words[n].clues.length) &&
        !s.revealed.includes(x),
    );
    s.revealed.push(x);
    s.clueCounts[actor]++;
    s.turn = s.revealed.length === 6 ? null : 1 - actor;
    phase("CLUE");
    return;
  }
  if (player) {
    check(mine, "FORBIDDEN");
    if (action === "box" && at("BOX", "PICK")) {
      check(valid(x, s.boxes.length) && s.boxes[x] === null);
      s.lastBox = x;
      s.owners ??= Array(s.boxes.length).fill(null);
      s.owners[x] = t;
      s.boxes[x] = s.prizes[x];
      award(t, s.boxes[x]);
      s.n++;
      s.turn = 1 - t;
      if (s.n === 6) phase("DONE");
    } else if (action === "flip" && at("MEMORY", "FLIP")) {
      check(valid(x, 16) && !s.open.includes(x) && !s.found.includes(x));
      s.open.push(x);
      if (s.open.length === 1) s.turn = 1 - t;
      else {
        s.n++;
        if (s.deck[x] === s.deck[s.open[0]]) {
          s.found.push(...s.open);
          award(2, 10000);
          compare();
        } else phase("MISS", 3);
      }
    } else if (action === "two" && at("MIND", "PICK")) {
      check(
        Array.isArray(x) &&
          x.length === 2 &&
          x[0] !== x[1] &&
          x.every((i) => valid(i, 4)),
      );
      let ok = x.includes(s.hidden);
      s.hits += Number(ok);
      s.result =
        "보물 " +
        (s.hidden + 1) +
        "번 · 선택 " +
        x.map((i) => i + 1).join(", ") +
        " · " +
        (ok ? "성공" : "실패");
      if (n === 4) finish(s.hits >= 3);
      else phase("RESULT");
    } else if (
      action === "predict" &&
      at("PREDICT") &&
      ["DISCUSS", "OVERTIME"].includes(p)
    ) {
      check(["A", "B"].includes(x));
      let ok = x === s.answers[n];
      s.hits += Number(ok);
      s.result =
        "딸 " +
        s.answers[n] +
        " · 부모님 " +
        x +
        " · " +
        (ok ? "일치" : "불일치");
      if (n === 6) finish(s.hits >= 4);
      else phase("RESULT");
    } else check(false, "LOCKED");
    return;
  }
  check(host, "FORBIDDEN");
  switch (action) {
    case "lock":
      check(
        at("SETUP") &&
          !s.answers.length &&
          Array.isArray(x) &&
          x.length === 7 &&
          x.every((a) => ["A", "B"].includes(a)),
      );
      s.answers = x;
      break;
    case "reset":
      check(at("AVATAR"));
      s.seats = [null, null];
      enter("AVATAR");
      break;
    case "draw":
      check((g === "BOX" || g === "SHOT") && p === "WAIT");
      check(valid(x, 2));
      s.first = x;
      if (g === "BOX") {
        s.turn = s.first;
        phase("PICK");
      } else shoot();
      break;
    case "switch":
      check(at("MIND", "WAIT"));
      s.mode = s.mode === "host" ? "daughter" : "host";
      break;
    case "show":
    case "replace":
      check(g === "QUIZ");
      if (action === "show") {
        check(p === "WAIT");
        s.photo = n;
      } else {
        check(!["WAIT", "RESULT"].includes(p) && s.reserve < 12);
        s.photo = s.reserve++;
      }
      s.turn = null;
      s.retry = false;
      s.roundId = randomUUID();
      phase("LOADING");
      break;
    case "judge":
      if (g === "WORD") {
        check(
          ["SPEAK", "JUDGE"].includes(p) &&
            ["정답", "오답", "무응답"].includes(x),
        );
        if (x === "정답") {
          award(s.speaker, 10000);
          s.wordScores[s.speaker]++;
          s.result =
            words[n].answer + " · " + ["아빠", "엄마"][s.speaker] + " +1점";
          s.wordPriority = null;
          phase("RESULT");
        } else if (s.wordPriority != null) {
          reopenWord();
        } else {
          s.wordPriority = 1 - s.speaker;
          s.speaker = null;
          phase("RETRY", 5);
        }
        break;
      }
      check(
        g === "QUIZ" &&
          ["SPEAK", "JUDGE"].includes(p) &&
          ["정답", "오답", "무응답"].includes(x),
      );
      if (x === "정답") quizEnd();
      else if (s.retry) reopen();
      else {
        s.retry = true;
        s.turn = 1 - t;
        phase("RETRY", 5);
      }
      break;
    case "record":
      check(at("SHOT", "RECORD") && valid(x, 3));
      s.pending = x;
      phase("REVIEW");
      break;
    case "review":
      check(
        g === "SHOT" &&
          ["REVIEW", "REQUEST"].includes(p) &&
          valid(s.pending, 3),
      );
      check(["yes", "retry"].includes(x));
      if (x === "retry") {
        delete s.pending;
        phase("RECORD");
        break;
      }
      s.throws[s.team].push(s.pending);
      delete s.pending;
      s.n++;
      if (s.n >= 12 && s.n % 2 === 0 && sum(s.throws[0]) !== sum(s.throws[1]))
        finish(sum(s.throws[0]) > sum(s.throws[1]));
      else shoot();
      break;
    case "shuffleCards": {
      check(
        g === "MEMORY" && ["WAIT", "PREVIEW", "FLIP", "HINT"].includes(p),
        "LOCKED",
      );
      const slots = s.deck
        .map((_, i) => i)
        .filter((i) => !s.found.includes(i) && !s.open.includes(i));
      const original = slots.map((i) => s.deck[i]);
      check(new Set(original).size > 1, "LOCKED");
      // Try to move every image. With three cards, two are identical.
      const target = slots.length === 3 ? 2 : slots.length;
      let best = original,
        moved = 0;
      for (let attempt = 0; attempt < 16 && moved < target; attempt++) {
        const candidate = shuffle([...original]);
        const changes = candidate.filter((v, i) => v !== original[i]).length;
        if (changes > moved) {
          best = candidate;
          moved = changes;
        }
      }
      if (moved < target) {
        // Group pairs, then shift by one pair so duplicates cannot stay put.
        slots.sort((a, b) => s.deck[a] - s.deck[b]);
        best = slots.map((_, i) => s.deck[slots[(i + 2) % slots.length]]);
      }
      slots.forEach((slot, i) => {
        s.deck[slot] = best[i];
      });
      s.shuffles = (s.shuffles ?? 0) + 1;
      break;
    }
    case "hint":
      check(at("MEMORY", "FLIP") && !s.hintUsed, "LOCKED");
      s.hintUsed = true;
      phase("HINT", 3);
      break;
    case "hide":
      check(at("MIND", "WAIT") && s.mode === "daughter" && valid(x, 4));
      s.hidden = x;
      s.mode = "host";
      phase("ASK", 20);
      break;
    case "start":
      check(
        g === "SETUP" &&
          s.answers.length === 7 &&
          Object.keys(s.photos).length === 20,
      );
      enter("PAIR");
      break;
    case "giveup":
      if (g === "WORD") {
        check(["CLUE", "SPEAK", "JUDGE"].includes(p));
        s.result = words[n].answer + " · 두 분 포기";
        phase("RESULT");
        break;
      }
      check(g === "QUIZ" && ["OPEN", "RETRY", "SPEAK", "JUDGE"].includes(p));
    // MC confirms both players have withdrawn. Advance without awarding points.
    // fall through
    case "next":
      if (g === "PAIR") {
        check(s.ready.every(Boolean));
        enter("AVATAR");
      } else if (g === "AVATAR") {
        check(s.ready.every(Boolean) && !s.seats.includes(null));
        enter("PRACTICE");
      } else if (g === "PRACTICE") {
        check(s.practice.every(Boolean));
        enter("BOX");
        s.prizes = shuffle(
          [0, 0, 5, 5, 10, 10, 15, 15, 30].map((i) => i * 1000),
        );
        s.boxes = Array(s.prizes.length).fill(null);
        s.owners = Array(s.prizes.length).fill(null);
      } else if (at("BOX", "DONE")) {
        enter("QUIZ");
        s.reserve = 10;
      } else if (at("QUIZ", "RESULT") || action === "giveup") {
        if (n === 9) {
          s.wordScores = [0, 0];
          wordRound(0);
        } else {
          s.n++;
          s.result = "";
          s.turn = null;
          phase("WAIT");
        }
      } else if (at("WORD", "RESULT")) {
        if (n + 1 === words.length) enter("BREAK");
        else wordRound(n + 1);
      } else if (g === "BREAK") {
        enter("MEMORY");
        s.deck = shuffle(Array.from({ length: 16 }, (_, i) => i % 8));
        s.open = [];
        s.found = [];
        s.hintUsed = false;
        s.shuffles = 0;
        s.turn = 0;
      } else if (at("MEMORY", "WAIT")) phase("PREVIEW", 10);
      else if (at("MEMORY", "DONE")) {
        enter("MIND");
        s.turn = 0;
        s.hits = 0;
      } else if (at("MIND", "DONE")) {
        enter("SHOT");
        s.throws = [[], []];
      } else if (at("SHOT", "DONE")) {
        enter("PREDICT");
        s.turn = 0;
        s.hits = 0;
        phase("DISCUSS", 30);
      } else if (at("PREDICT", "DONE")) enter("RESULT");
      else if (["MIND", "PREDICT"].includes(g) && p === "RESULT") {
        s.n++;
        s.turn = 1 - t;
        s.result = "";
        if (g === "MIND") phase("WAIT");
        else phase("DISCUSS", 30);
      } else check(false, "LOCKED");
      break;
    case "finish":
      check(g === "RESULT");
      s.photos = {};
      s.answers = [];
      delete s.hidden;
      enter("CLOSED");
      break;
    default:
      check(false);
  }
}
