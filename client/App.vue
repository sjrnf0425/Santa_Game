<script setup lang="ts">
import { MEMORY_ATTEMPTS } from "../shared/memory.ts";
import { useSound } from "./sound.ts";
import { ref, computed, nextTick } from "vue";
import { defineStore, storeToRefs } from "pinia";
import { io } from "socket.io-client";
const role = location.pathname.slice(1),
  mc = role === "mc",
  tv = role === "tv",
  phone = !mc && !tv;
const { s } = storeToRefs(
  defineStore("room", { state: () => ({ s: {} as any }) })(),
);
const g = computed(() => s.value.stage),
  p = computed(() => s.value.phase),
  me = computed(() => s.value.actor),
  mine = computed(() => phone && s.value.turn === me.value);
const confirm = window.confirm.bind(window);
const names = ["아빠", "엄마"],
  animals = ["곰", "토끼", "고양이", "펭귄"],
  money = (x) => x.toLocaleString("ko") + "원";
const teamResult = computed(
  () => ["MIND", "SHOT", "PREDICT"].includes(g.value) && p.value === "DONE",
);
const won = computed(() => s.value.wins?.at(-1));
const resultImage = (slot) =>
  "/results/" +
  (won.value ? "happy" : "sad") +
  "-" +
  s.value.seats[slot] +
  ".png";
const owner = (i) => s.value.owners?.[i];
const prize = (i) => s.value.boxes[i] ?? (mc ? s.value.prizes?.[i] : null);
const reward = computed(
  () =>
    s.value.awards.find((a) => a.stage === g.value && a.owner === 2)?.won ?? 0,
);
const finale = computed(() => ["RESULT", "CLOSED"].includes(g.value));
const rehearsal = import.meta.env.MODE === "rehearsal";
const sound = useSound(mc, rehearsal);
if (rehearsal && mc) window.addEventListener("preview-audio", sound.unlock);
const { bg, fx, muted, status } = sound;
function interact(event: Event) {
  if (!mc) return;
  sound.unlock();
  const button = (event.target as HTMLElement).closest("button");
  if (
    button &&
    !button.disabled &&
    !button.closest(".mixer, .launch, .animal-grid")
  )
    sound.play(button.textContent?.trim() === "취소" ? "cancel" : "tap");
}
async function audition() {
  await sound.unlock();
  if (!fx.value) fx.value = 67;
  muted.value = false;
  await nextTick();
  sound.play("gift");
}
const titleText = "서경산타의 금고를 열어라!";
const popping = ref<number[]>([]);
const titles = {
  SETUP: titleText,
  AVATAR: "오늘의 주인공은 누구인가요?",
  PAIR: "휴대폰으로 입장하세요",
  PRACTICE: "버저 연습",
  BOX: "랜덤박스",
  QUIZ: "인물 스피드전",
  WORD: "산타의 단어 맞추기",
  BREAK: "잠깐 쉬어 가요",
  MEMORY: "산타 기억력 테스트",
  MIND: "딸의 심리를 읽어라",
  SHOT: "산타의 사격장",
  PREDICT: "딸의 선택을 예측하라",
  RESULT: "금고가 열렸어요!",
  CLOSED: "메리 크리스마스!",
};
const rules = {
  SETUP: "TV 공개 화면 확인 · 이 문구만 보이면 준비 완료",
  AVATAR: "① 아빠 → ② 엄마 순서로 각자 휴대폰에서 선택하세요.",
  PAIR: "같은 Wi-Fi에서 내 이름 아래 QR을 스캔하세요.",
  PRACTICE: "각자 한 번씩 눌러 보세요. 서버에 먼저 도착한 순서로 결정돼요.",
  BOX: "아홉 상자 중 한 사람당 세 번씩! 3만 원은 단 한 칸에 있어요.",
  QUIZ: "5초 안에 이름을 말하세요. 둘 다 틀려도 정답이 나올 때까지 재도전!",
  WORD: "각자 3칸씩 번갈아 열고 먼저 버저를 누르세요. 오답 뒤엔 상대에게 5초 우선권!",
  BREAK: "5분 동안 식탁을 정리하고 물 한 잔 드세요.",
  MEMORY: `기회는 ${MEMORY_ATTEMPTS}번! 한 쌍을 찾을 때마다 공동 금고에 1만 원!`,
  MIND: "20초 동안 질문하고 두 상자를 고르세요. 5판 중 3번 찾으면 승리!",
  SHOT: "1.5m에서 양말 공을 던져요. 일반 컵 1점, 별 컵 2점! 팀당 6회, 동점이면 연장!",
  PREDICT: "30초간 상의하세요. 7개 중 4개를 맞히면 승리!",
  RESULT: "공동 금고는 두 분께 절반씩 지급됩니다.",
  CLOSED: "오늘의 상금을 확인하고 가족사진을 남겨요.",
};
const questions = [
  "평생 여행 무료|평생 외식 무료",
  "바다 앞 숙소|숲속 온천",
  "연봉 두 배|유급휴가 1년",
  "한 시간 늦게 출근|한 시간 일찍 퇴근",
  "가족과 제주 한 달|가족과 유럽 일주일",
  "사진 천 장|여행 영상 한 편",
  "내년 크리스마스 집에서 요리|호텔 식사",
].map((q) => q.split("|"));
const label = {
  CLUE: "단서 선택",
  LOADING: "TV 사진 준비 중",
  OPEN: "버저를 누르세요!",
  RETRY: "재도전",
  SPEAK: "말해 주세요!",
  JUDGE: "MC 판정 대기",
  PREVIEW: "사진 위치를 기억하세요",
  HINT: "전체 힌트",
  MISS: "아쉬워요!",
  ASK: "숨기기 완료 · 질문 시간",
  PICK: "선택하세요",
  REVIEW: "MC 점수 확인",
  REQUEST: "MC 점수 확인",
  DONE: "종목 종료",
  DISCUSS: "상의 시간",
  OVERTIME: "선택을 기다려요",
  FLIP: "카드를 고르세요",
  RECORD: "투구 기록",
  WAIT: "준비 중",
};
const grid = ref<HTMLElement | null>(null);
const gathering = ref<string[] | null>(null);
const shuffling = ref(false);
async function animateShuffle(state) {
  const board = grid.value;
  if (
    !board ||
    shuffling.value ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  gathering.value = s.value.cards;
  shuffling.value = true;
  const moving = [...board.querySelectorAll("button")].flatMap((el, i) => {
    if (state.found.includes(i) || state.open.includes(i)) return [];
    const x = (board.clientWidth - el.offsetWidth) / 2 - el.offsetLeft;
    const y = (board.clientHeight - el.offsetHeight) / 2 - el.offsetTop;
    return [{ el, center: "translate(" + x + "px," + y + "px)" }];
  });
  const stack = moving.map(({ el, center }) =>
    el.animate([{ transform: "none" }, { transform: center }], {
      duration: 390,
      easing: "ease-in-out",
      fill: "forwards",
    }),
  );
  try {
    await Promise.all(stack.map((a) => a.finished));
    gathering.value = null;
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 130));
    for (const a of stack) a.reverse();
    await Promise.all(stack.map((a) => a.finished));
  } finally {
    for (const a of stack) a.cancel();
    gathering.value = null;
    shuffling.value = false;
  }
}
const connected = ref(false),
  busy = ref(false),
  error = ref(""),
  ip = ref(""),
  now = ref(Date.now()),
  pick = ref([]),
  draft = ref(null),
  answers = ref([]),
  kind = ref("q"),
  crop = ref("centre"),
  uploading = ref(false),
  photoErrors = ref([]),
  booting = ref(false);
const editor = ref<HTMLDialogElement | null>(null);
const revised = ref<string[]>([]);
const previous = ref("");
const editError = ref("");
const canEdit = computed(
  () =>
    mc &&
    s.value.locked &&
    !["RESULT", "CLOSED"].includes(g.value) &&
    !(g.value === "PREDICT" && p.value === "DONE"),
);
const revealed = computed(() =>
  g.value === "PREDICT" ? s.value.n + Number(p.value === "RESULT") : 0,
);
function clearEditor() {
  revised.value = [];
  previous.value = "";
  editError.value = "";
}
async function editChoices() {
  const id = s.value.id;
  await run(async () => {
    const response = await fetch(path() + "/choices", { cache: "no-store" });
    if (!response.ok)
      throw Error("정답을 불러오지 못했습니다. 진행석 연결 상태를 확인하세요.");
    const data = await response.json();
    if (!connected.value || !canEdit.value || id !== s.value.id) return;
    revised.value = data.answers;
    previous.value = data.answers.join("");
    editError.value = "";
    editor.value?.showModal();
  });
}
async function saveChoices() {
  const saved = await cmd("reviseAnswers", {
    answers: revised.value,
    previous: previous.value,
  });
  if (saved) {
    editor.value?.close();
    sound.play("lock");
  } else {
    editError.value =
      "문항 진행 상태나 연결이 바뀌었습니다. 닫고 다시 열어 확인하세요.";
    error.value = "";
  }
}
const prepared = computed(
  () =>
    s.value.locked &&
    Object.keys(s.value.files || {}).length === 20 &&
    !uploading.value,
);
async function newRoom() {
  if (booting.value) return;
  booting.value = true;
  try {
    await run(() => api("/api/rooms"));
  } finally {
    booting.value = false;
  }
}
const titleBoard = ref<HTMLElement | null>(null);
let acknowledged = "";
async function showTitle(id: string) {
  await nextTick();
  const panel = titleBoard.value;
  if (!panel || acknowledged === id) return;
  try {
    await Promise.all(
      Array.from(panel.querySelectorAll("img"), (img) => img.decode()),
    );
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    if (
      panel === titleBoard.value &&
      connected.value &&
      g.value === "SETUP" &&
      id === s.value.id
    ) {
      acknowledged = id;
      socket.emit("title.shown", id);
    }
  } catch {
    if (panel === titleBoard.value)
      error.value = "타이틀을 불러오지 못했습니다. TV 창을 새로고침하세요.";
  }
}
let delta = 0,
  socket;
setInterval(() => (now.value = Date.now() + delta), 100);
const seconds = computed(() =>
  Math.max(
    0,
    Math.ceil(
      (s.value.paused ? s.value.left : s.value.deadline - now.value) / 1000,
    ),
  ),
);
const active = computed(
  () => !["SETUP", "AVATAR", "PAIR", "RESULT", "CLOSED"].includes(g.value),
);
const canBuzz = computed(() =>
  g.value === "PRACTICE"
    ? !s.value.practice[me.value]
    : p.value === "OPEN" || (p.value === "RETRY" && mine.value),
);
const nextLabel = computed(() => {
  if (p.value === "DONE" || p.value === "RESULT") return "다음으로";
  if (p.value !== "WAIT") return "";
  return {
    PAIR: "캐릭터 선택 시작",
    AVATAR: "연습 시작",
    PRACTICE: "본게임 시작",

    BREAK: "기억력 게임 준비",
    MEMORY: "10초 미리보기",
  }[g.value];
});
const path = () => "/api/rooms/" + s.value.id;
async function api(url, data = {}, method = "POST") {
  const form = data instanceof FormData;
  const r = await fetch(url, {
    method,
    headers: form ? {} : { "Content-Type": "application/json" },
    body: form ? data : JSON.stringify(data),
  });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error || "요청을 처리하지 못했습니다",
    );
  return r.json();
}
async function run(fn) {
  error.value = "";
  try {
    await fn();
  } catch (e) {
    error.value = e.message;
  }
}
window.addEventListener("hashchange", () => {
  if (location.hash) location.reload();
});
const key = location.hash.slice(1).trim();
const loginIssue = ref(""),
  requested = ref(false);
const retryConnection = () => location.reload();
async function requestAddress() {
  await run(async () => {
    const result = await api("/api/login/request");
    if (result.connected) return retryConnection();
    requested.value = true;
  });
}
history.replaceState(null, "", phone ? "/play" : location.pathname);
run(async () => {
  if (role === "join")
    await api("/api/join", { token: key }).catch(() => {
      throw Error(
        "만료되었거나 이미 사용한 QR입니다. 연결된 휴대폰은 새로고침하고, 새 기기는 QR을 재발급받으세요.",
      );
    });
  try {
    if (mc) await api("/api/login", { token: key });
    if (tv) {
      const tvKey = key || sessionStorage.tv;
      await api("/api/tv", { key: tvKey });
      sessionStorage.tv = tvKey;
    }
  } catch (e) {
    loginIssue.value = e.message;
    return;
  }
  socket = io({ auth: { role, key: tv ? sessionStorage.tv : null } });
  socket.on("snapshot", (v) => {
    if (mc && !s.value.id && (!v.id || v.cleaned)) {
      connected.value = true;
      newRoom();
      return;
    }
    if (
      v.id !== s.value.id ||
      v.phase !== s.value.phase ||
      v.n !== s.value.n ||
      v.stage !== g.value ||
      v.mode !== s.value.mode
    ) {
      pick.value = [];
      draft.value = null;
      error.value = "";
    }
    if (v.stage === "AVATAR" && g.value === "AVATAR" && connected.value) {
      popping.value = popping.value.filter((i) => v.seats.includes(i));
      for (const id of v.seats)
        if (id !== null && !s.value.seats.includes(id)) popping.value.push(id);
    } else popping.value = [];
    if (g.value !== v.stage && v.stage === "AVATAR")
      nextTick(() => window.scrollTo(0, 0));
    if (import.meta.env.MODE === "rehearsal" && mc)
      parent.postMessage({ stage: v.stage }, location.origin);
    if (
      v.stage === "MEMORY" &&
      g.value === "MEMORY" &&
      v.id === s.value.id &&
      v.roundId === s.value.roundId &&
      v.shuffles > (s.value.shuffles ?? 0)
    )
      void animateShuffle(v);
    sound.update(v);
    if (phone && (g.value !== v.stage || v.phase === "PREVIEW")) {
      nextTick(() => document.querySelector("article")?.scrollTo(0, 0));
    }
    delta = v.now - Date.now();
    now.value = v.now;
    if (
      editor.value?.open &&
      (v.id !== s.value.id ||
        v.stage === "RESULT" ||
        v.stage === "CLOSED" ||
        (v.stage === "PREDICT" && v.phase === "DONE"))
    )
      editor.value.close();
    s.value = v;
    connected.value = true;
    ip.value ||= v.lan;
    if (tv && v.stage === "SETUP") showTitle(v.id);
    if (tv && v.phase === "LOADING" && !v.paused) nextTick(shown);
  });
  socket.on("disconnect", (reason) => {
    acknowledged = "";
    editor.value?.close();
    sound.disconnect();
    connected.value = false;
    busy.value = false;
    if (reason === "io server disconnect") {
      if (mc || tv)
        loginIssue.value = mc
          ? "진행석 연결이 만료됐어요."
          : "진행석에서 TV 열기를 다시 눌러 주세요.";
      else error.value = "연결이 해제됐어요. 새 QR을 요청하세요.";
    }
  });
});
async function shown() {
  let el = document.querySelector("#portrait"),
    id = s.value.roundId;
  if (!el) return;
  try {
    await el.decode();
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
    if (
      s.value.roundId === id &&
      p.value === "LOADING" &&
      !s.value.paused &&
      !busy.value
    )
      await cmd("shown");
  } catch {
    error.value = "사진 표시 실패 · MC에게 교체를 요청하세요";
  }
}
async function cmd(action, payload = null) {
  if (!connected.value || busy.value) return;
  busy.value = true;
  error.value = "";
  let v = s.value;
  try {
    let a = await socket.timeout(5000).emitWithAck("command", {
      cmdId: Date.now() + "-" + Math.random(),
      roomId: v.id,
      revision: v.revision,
      roundId: v.roundId,
      windowId: v.windowId,
      action,
      payload,
    });
    if (!a.ok)
      error.value =
        {
          LOCKED: "아직 준비되지 않았어요",
          STALE: "화면이 바뀌었어요. 다시 확인하세요",
          PAUSED: "잠시 멈췄어요",
        }[a.code] || "차례와 입력을 확인하세요";
    else {
      draft.value = null;
      pick.value = [];
      if (action === "lock") answers.value = [];
    }
    return a.ok;
  } catch {
    error.value = "응답 지연 · 연결을 확인하세요";
  } finally {
    busy.value = false;
  }
}
const invite = (i) => api(path() + "/invites", { slot: i, ip: ip.value });
const advance = () => cmd("next");
async function startGame() {
  if ((await cmd("start")) && !rehearsal)
    await run(async () => {
      await invite(0);
      await invite(1);
    });
}
function select(i) {
  pick.value = pick.value.includes(i)
    ? pick.value.filter((k) => k !== i)
    : [...pick.value, i].slice(-2);
}
async function upload(e, index = null) {
  let type = kind.value,
    files = Array.from(e.target.files);
  e.target.value = "";
  uploading.value = true;
  photoErrors.value = [];
  let slots =
    index === null
      ? Array.from({ length: type === "q" ? 12 : 8 }, (_, i) => i).filter(
          (i) => !s.value.files[type + i],
        )
      : [index];
  for (let file of files) {
    let i = slots.shift();
    if (i === undefined) {
      photoErrors.value.push("빈 칸이 부족합니다");
      break;
    }
    let f = new FormData();
    for (let [k, v] of Object.entries({
      file,
      kind: type,
      slot: i,
      crop: crop.value,
      answer: type === "q" ? file.name.replace(/\.[^.]+$/, "") : "",
    }))
      f.append(k, v);
    try {
      await api(path() + "/photos", f);
    } catch (e) {
      photoErrors.value.push(
        file.name + " · " + e.message + " (JPG/PNG/WebP, 10MB·40MP 이하)",
      );
    }
  }
  uploading.value = false;
}
function changeAnswer(k, a) {
  if (a.trim() && a !== s.value.files[k].answer)
    run(() => api(path() + "/answer", { k, a }));
}
function finish() {
  if (confirm("종료하고 사진과 비밀 답을 삭제할까요?"))
    run(async () => {
      if (await cmd("finish")) await api(path() + "/media", {}, "DELETE");
    });
}
function openTV() {
  if (import.meta.env.MODE === "rehearsal") {
    parent.postMessage({ zoomTV: true }, location.origin);
    return;
  }
  window.open(
    location.origin.replace("127.0.0.1", "127.0.0.2") + "/tv#" + s.value.tv,
    "_blank",
    "noopener",
  );
}
const total = (a) => a.reduce((x, y) => x + y, 0);
</script>
<template>
  <main
    :class="{ phone, tv, mc, finale }"
    @click.capture="interact"
    @keydown.capture="sound.unlock()"
  >
    <div v-if="finale" class="party" :key="g" aria-hidden="true">
      <span
        v-for="n in 84"
        :key="n"
        :style="{
          left: n % 2 ? '0' : '100%',
          '--x': (n % 2 ? 1 : -1) * (5 + ((n * 37) % 94)) + 'vw',
          '--y': -(32 + ((n * 23) % 67)) + 'vh',
          '--delay': (n % 7) * 0.09 + 's',
          '--spin': (n % 2 ? 1 : -1) * (360 + ((n * 41) % 720)) + 'deg',
          background: [
            '#ffbf29',
            '#e64941',
            '#00b894',
            '#ff819d',
            '#51b8ff',
            '#ffa537',
          ][n % 6],
        }"
      ></span>
    </div>
    <div v-if="error" class="error" @click="error = ''">{{ error }}</div>
    <section v-if="loginIssue" class="hero" role="alert">
      <h1>{{ mc ? "진행석 연결" : "TV 연결" }}</h1>
      <p>{{ loginIssue }}</p>
      <template v-if="mc">
        <p>
          서버를 실행한 터미널의 최신 MC 주소를 # 뒤의 문자까지 모두 복사해
          여세요.
        </p>
        <button v-if="!requested" @click="requestAddress">
          터미널에 MC 주소 다시 표시
        </button>
        <p v-else>
          터미널 맨 아래에 표시된 주소를 여세요. 저장된 게임은 유지됩니다.
        </p>
      </template>
      <button @click="retryConnection">다시 연결</button>
    </section>
    <section v-else-if="!s.id" class="hero">
      {{ mc && connected ? "진행석 준비 중" : "연결 대기 중" }}
      <button v-if="mc && connected && !booting && error" @click="newRoom">
        다시 준비
      </button>
    </section>
    <template v-else>
      <header v-if="phone">
        <img
          v-if="teamResult"
          class="mood-avatar"
          :src="resultImage(me)"
          :alt="animals[s.seats[me]]"
        />
        <i v-else-if="s.seats[me] != null" :class="'a' + s.seats[me]" />
        <div>
          {{ names[me] }} · {{ animals[s.seats[me]] || "선택 전"
          }}<small>내 획득 상금 {{ connected ? "" : "· 갱신 대기" }}</small
          ><strong>{{ money(s.payoutBySeat[me]) }}</strong>
        </div>
      </header>
      <dialog
        v-if="mc"
        class="answer-editor"
        ref="editor"
        @close="clearEditor"
        aria-labelledby="editor-title"
      >
        <h2 id="editor-title">딸의 선택 예측 · 정답 수정</h2>
        <p>MC 화면에서만 보입니다. 공개된 문항은 수정할 수 없습니다.</p>
        <div class="answer-row" v-for="(q, j) in questions" :key="j">
          <span>{{ j + 1 }}{{ j < revealed ? " · 공개" : "" }}</span>
          <button
            v-for="(item, i) in q"
            :key="i"
            :disabled="busy || j < revealed"
            :aria-pressed="revised[j] === 'AB'[i]"
            @click="revised[j] = 'AB'[i]"
          >
            {{ "AB"[i] }} · {{ item }}
          </button>
        </div>
        <p v-if="editError" role="alert">{{ editError }}</p>
        <footer>
          <button @click="editor?.close()" :disabled="busy">취소</button>
          <button
            class="red"
            :disabled="busy || !connected || revised.join('') === previous"
            @click="saveChoices"
          >
            변경 저장
          </button>
        </footer>
      </dialog>
      <nav v-if="mc">
        <b>MC · {{ s.mode === "daughter" ? "딸 모드" : "진행석" }}</b>
        <button v-if="g !== 'SETUP'" @click="openTV">
          TV 열기 {{ s.online[2] ? "✓" : "" }}
        </button>
        <button
          v-if="canEdit"
          @click="editChoices"
          :disabled="busy || !connected"
        >
          딸의 정답 수정
        </button>
        <select v-model="ip">
          <option v-for="addr in s.ips">{{ addr }}</option>
        </select>
        <template v-if="active || ['PAIR', 'AVATAR'].includes(g)"
          ><button
            v-for="(name, i) in names"
            @click="
              confirm(name + ' 연결 해제 후 QR 재발급?') && run(() => invite(i))
            "
          >
            {{ name }} {{ s.online[i] ? "●" : "○" }} 재발급
          </button></template
        >
        <button
          class="red"
          v-if="active"
          @click="cmd(s.paused ? 'resume' : 'pause')"
        >
          {{ s.paused ? "재개" : "일시정지" }}
        </button>
      </nav>
      <div class="mixer" v-if="mc" role="group" aria-label="게임 소리">
        <button :aria-pressed="muted" @click="muted = !muted">
          {{ muted ? "소리 켜기" : "전체 음소거" }}
        </button>
        <label
          >♫ 배경음악
          <input
            type="range"
            min="0"
            max="100"
            v-model.number="bg"
            aria-label="배경음악"
          />{{ bg }}%</label
        >
        <label
          >♬ 효과음
          <input
            type="range"
            min="0"
            max="100"
            v-model.number="fx"
            aria-label="효과음"
            @change="sound.play('ready')"
          />{{ fx }}%</label
        >
        <button @click="audition">
          {{
            status === "재생 중"
              ? "종소리 듣기"
              : status === "준비 중"
                ? "소리 준비 중"
                : status === "다시 시도"
                  ? "소리 다시 시도"
                  : "소리 시작"
          }}
        </button>
      </div>
      <article
        :class="{
          word: g === 'WORD',
          memory: g === 'MEMORY',
          entrance: g === 'AVATAR',
        }"
      >
        <div ref="titleBoard" v-if="tv && g === 'SETUP'" class="title-board">
          <h1>
            <img class="game-logo" src="/intro/logo.png" :alt="titleText" />
          </h1>
          <div class="title-cast">
            <img
              class="guardian"
              src="/intro/raccoon.png"
              alt="금고를 지키는 산타 너구리"
            />
            <img class="vault" src="/intro/vault.png" alt="금고" />
            <img
              v-for="(animal, i) in ['bear', 'rabbit', 'cat', 'penguin']"
              :key="animal"
              :class="['guest', animal]"
              :style="{ '--delay': i * -0.19 + 's' }"
              :src="'/intro/' + animal + '.png'"
              :alt="animals[i]"
            />
          </div>
          <div class="title-wait">
            <span aria-hidden="true">✦</span> MC의 시작을 기다리고 있어요
            <span aria-hidden="true">✦</span>
          </div>
        </div>
        <template v-if="g !== 'SETUP' && !(tv && g === 'RESULT')">
          <div class="eyebrow" v-if="!phone">✦　CHRISTMAS　 /　2026　 ✦</div>
          <h1 class="holiday">
            <img src="/tree.svg" alt="" /><span>{{ titles[g] }}</span
            ><img src="/tree.svg" alt="" />
          </h1>
          <p v-if="!teamResult && (!phone || g !== 'MEMORY' || p === 'WAIT')">
            {{ rules[g] }}
          </p>
        </template>
        <div v-if="!connected || s.paused" class="alert">
          {{
            connected
              ? "일시정지 · 모두 연결 후 MC가 재개하세요"
              : "연결 복구 중"
          }}
        </div>
        <div v-if="!phone && active && !teamResult" class="wallet">
          <span v-for="(name, i) in names"
            ><i :class="'a' + s.seats[i]" />{{ name }}
            {{ money(s.individualWon[i]) }}</span
          ><strong>공동 금고 {{ money(s.sharedWon) }}</strong>
        </div>
        <div
          class="row"
          v-if="
            !phone &&
            (s.paused ||
              g === 'PAIR' ||
              (g === 'AVATAR' && s.links.some(Boolean)))
          "
        >
          <section v-for="(name, i) in names">
            <i v-if="s.seats[i] != null" :class="'a' + s.seats[i]" />
            <h2>{{ name }} {{ animals[s.seats[i]] }}</h2>
            <img
              v-if="s.links[i]"
              class="qr"
              :src="s.links[i].qr"
              :alt="name + ' QR'"
            />
            <p>
              {{
                s.ready[i]
                  ? "✓ 준비 완료"
                  : s.online[i]
                    ? "확인 중"
                    : s.links[i]
                      ? "5분 안에 스캔"
                      : "재발급 대기"
              }}
            </p>
          </section>
        </div>
        <p v-if="phone && g === 'PAIR'">
          {{
            s.ready[me]
              ? "준비 완료! 아빠부터 캐릭터를 선택할 예정이에요."
              : names[me] + " 휴대폰이 맞나요?"
          }}
        </p>
        <button
          v-if="
            phone &&
            !s.ready[me] &&
            (s.paused || ['PAIR', 'AVATAR'].includes(g))
          "
          @click="cmd('ready')"
        >
          맞아요 · 준비 완료
        </button>
        <fieldset :disabled="!connected || busy || s.paused">
          <template v-if="g === 'SETUP' && mc">
            <div class="setup-line">
              <div>
                <h1>게임 준비</h1>
                <p>
                  사진 {{ Object.keys(s.files).length }}장 ·
                  {{ s.locked ? "정답 7개 저장 완료" : "7답 입력 대기" }}
                </p>
              </div>
              <div class="setup-actions">
                <button :disabled="!prepared" @click="openTV">TV 열기</button>
                <button
                  class="launch"
                  :disabled="!prepared || !s.titleReady"
                  @click="startGame"
                >
                  시작
                </button>
              </div>
            </div>
            <p class="setup-guide">
              {{
                !prepared
                  ? "인물 사진 12장과 기억력 사진 8장을 등록하고 딸의 답변을 저장해 주세요."
                  : s.titleReady
                    ? "TV 타이틀 표시 완료 · 확장 화면을 확인하고 시작을 누르세요."
                    : "TV 열기를 눌러 공개 창을 TV로 옮겨 주세요."
              }}
            </p>
            <details v-if="!s.locked">
              <summary>딸 전용 · 결승 답변 준비</summary>
              <template v-if="!s.locked"
                ><div v-for="(q, j) in questions">
                  <button
                    v-for="(item, i) in q"
                    :class="{ red: answers[j] === 'AB'[i] }"
                    @click="answers[j] = 'AB'[i]"
                  >
                    {{ "AB"[i] }} · {{ item }}
                  </button>
                </div>
                <button
                  class="red"
                  :disabled="!questions.every((_, i) => answers[i])"
                  @click="cmd('lock', answers)"
                >
                  정답 7개 저장
                </button></template
              >
            </details>
            <section>
              <button
                v-for="k in ['q', 'm']"
                :class="{ red: kind === k }"
                @click="kind = k"
              >
                {{ k === "q" ? "인물 10 + 예비 2" : "기억력 8" }}
              </button>
              <p>
                {{
                  kind === "q"
                    ? "파일명이 정답으로 입력됩니다. 아래에서 수정하세요."
                    : "정사각 구도를 확인하고 필요하면 방향을 바꿔 교체하세요."
                }}
              </p>
              <select v-if="kind === 'm'" v-model="crop">
                <option
                  v-for="(v, k) in {
                    centre: '중앙',
                    north: '위',
                    south: '아래',
                    east: '오른쪽',
                    west: '왼쪽',
                  }"
                  :value="k"
                >
                  {{ v }}
                </option>
              </select>
              <input
                type="file"
                multiple
                :disabled="uploading"
                @change="upload($event)"
              />
              <p>
                JPG · PNG · WebP / 장당 10MB, 40MP 이하 · HEIC는 JPG로
                변환하세요
              </p>
              <p v-for="e in photoErrors" class="alert">{{ e }}</p>
              <div class="gallery">
                <div v-for="j in kind === 'q' ? 12 : 8" :key="kind + j">
                  <b>{{ j > 10 ? "예비 " : "" }}{{ j }}</b>
                  <template v-if="s.files[kind + (j - 1)]"
                    ><img :src="'/api/media/' + s.files[kind + (j - 1)].id" />
                    <input
                      v-if="kind === 'q'"
                      :value="s.files['q' + (j - 1)].answer"
                      @change="changeAnswer('q' + (j - 1), $event.target.value)"
                    />
                    <button
                      @click="
                        run(() =>
                          api(
                            path() + '/photos/' + s.files[kind + (j - 1)].id,
                            {},
                            'DELETE',
                          ),
                        )
                      "
                    >
                      삭제
                    </button>
                    <button
                      v-if="j > 1 && s.files[kind + (j - 2)]"
                      @click="
                        run(() =>
                          api(path() + '/swap', {
                            a: kind + (j - 1),
                            b: kind + (j - 2),
                          }),
                        )
                      "
                    >
                      ← 이동
                    </button></template
                  >
                  <label class="file"
                    >사진 선택<input
                      type="file"
                      hidden
                      :disabled="uploading"
                      @change="upload($event, j - 1)"
                  /></label>
                </div>
              </div>
            </section>
            <p v-if="s.lastPayout">
              지난 지급액 · 아빠 {{ money(s.lastPayout[0]) }} / 엄마
              {{ money(s.lastPayout[1]) }}
            </p>
            <b
              >등록한 사진 {{ Object.keys(s.files).length }} / 20장
              {{ uploading ? "저장 중…" : "" }}</b
            >
          </template>
          <h2 v-if="g === 'AVATAR'" role="status" class="choose-turn">
            {{
              !s.seats.includes(null)
                ? "두 분 모두 골랐어요!"
                : phone && me === s.seats.indexOf(null)
                  ? names[me] + " 차례예요! 동물을 눌러 주세요"
                  : names[s.seats.indexOf(null)] +
                    " 선택 중" +
                    (phone ? " · 잠시 기다려 주세요" : "")
            }}
          </h2>
          <div v-if="g === 'AVATAR'" class="row animal-grid">
            <button
              v-for="(animal, i) in animals"
              :disabled="
                !phone ||
                !s.ready[me] ||
                me !== s.seats.indexOf(null) ||
                s.seats.includes(i)
              "
              :key="animal"
              :class="{ chosen: s.seats.includes(i), pop: popping.includes(i) }"
              @click="cmd('assign', i)"
            >
              <i
                :class="'a' + i"
                @animationend="popping = popping.filter((id) => id !== i)"
              />{{ animal }} {{ names[s.seats.indexOf(i)] }}
            </button>
          </div>
          <button
            v-if="mc && g === 'AVATAR' && s.seats[0] != null"
            @click="cmd('reset')"
          >
            다시 고르기
          </button>
          <div
            class="status"
            v-if="active && !['BREAK', 'WORD'].includes(g) && !teamResult"
          >
            <span v-if="['QUIZ', 'MIND', 'PREDICT'].includes(g)"
              >{{ s.n + 1 }} /
              {{ g === "QUIZ" ? 10 : g === "MIND" ? 5 : 7 }}</span
            >
            <span
              v-if="
                g !== 'SHOT' &&
                s.turn !== null &&
                !['DONE', 'RESULT'].includes(p)
              "
              ><i :class="'a' + s.seats[s.turn]" />{{
                mine ? "내 차례" : names[s.turn]
              }}</span
            >
            {{
              phone && g === "MEMORY" && p === "FLIP" ? "카드 선택" : label[p]
            }}
            <strong v-if="s.deadline || (s.paused && s.left)"
              >{{ seconds }}초</strong
            >
          </div>
          <div v-if="g === 'WORD'" class="word-game">
            <div class="word-stats">
              <b>{{ s.n + 1 }} / {{ s.wordCount }}</b>
              <span
                v-for="(name, i) in names"
                :class="{
                  choosing:
                    (s.turn === i && p === 'CLUE') ||
                    (p === 'RETRY' && s.wordPriority === i),
                }"
                >{{ name }} {{ s.wordScores[i] }}점 · 남은 단서
                {{ 3 - s.clueCounts[i] }}</span
              >
            </div>
            <div class="word-guide" role="status">
              <template v-if="p === 'CLUE'">{{
                s.turn === null
                  ? "단서 선택 완료 · 두 분 모두 정답을 외쳐 주세요!"
                  : mine
                    ? "내 차례! 번호를 눌러 주세요"
                    : names[s.turn] + "의 단서 선택 차례"
              }}</template>
              <template v-else-if="p === 'RETRY'">
                {{ names[s.wordPriority] }}만 버저를 눌러 주세요 ·
                {{ seconds }}초
              </template>
              <template v-else-if="p !== 'RESULT'"
                >{{ names[s.speaker] }} · {{ label[p] }}
                {{ s.deadline ? seconds + "초" : "" }}</template
              >
              <template v-else>정답 공개</template>
            </div>
            <button
              v-if="phone && p !== 'RESULT'"
              class="red word-buzz"
              :disabled="
                p !== 'CLUE' && !(p === 'RETRY' && me === s.wordPriority)
              "
              @click="cmd('buzz')"
            >
              {{
                p === "CLUE" || (p === "RETRY" && me === s.wordPriority)
                  ? "정답!"
                  : p === "RETRY"
                    ? names[s.wordPriority] + " 우선권"
                    : me === s.speaker
                      ? "내가 먼저 눌렀어요!"
                      : "판정 대기"
              }}
            </button>
            <div class="clue-grid">
              <button
                v-for="(clue, i) in s.clues"
                :key="i"
                :class="{ uncovered: clue }"
                :disabled="!!clue || !mine || p !== 'CLUE'"
                @click="cmd('clue', i)"
              >
                <span>{{ i + 1 }}</span
                >{{ clue }}
              </button>
            </div>
            <div v-if="mc && p !== 'RESULT'">
              <strong>MC 전용 정답 · {{ s.answer }}</strong>
              <template v-if="['SPEAK', 'JUDGE'].includes(p)">
                <button
                  v-for="a in ['정답', '오답', '무응답']"
                  :class="{ red: draft === a }"
                  @click="draft = a"
                >
                  {{ a }}
                </button>
              </template>
              <button
                v-else-if="p === 'CLUE'"
                @click="
                  confirm('두 분 모두 포기하고 정답을 공개할까요?') &&
                  cmd('giveup')
                "
              >
                두 분 포기 · 정답 공개
              </button>
            </div>
          </div>
          <template v-if="g === 'PRACTICE' || g === 'QUIZ'">
            <img v-if="s.image" id="portrait" :src="'/api/media/' + s.image" />
            <h2 v-if="mc && s.answer">MC 전용 · {{ s.answer }}</h2>
            <div v-if="g === 'PRACTICE'">
              {{
                names
                  .map((v, i) => v + (s.practice[i] ? " ✓" : " 대기"))
                  .join("　")
              }}
            </div>
            <div v-else>아빠 {{ s.scores[0] }}점　엄마 {{ s.scores[1] }}점</div>
            <button
              v-if="phone"
              class="buzz red"
              :disabled="!canBuzz"
              @pointerdown.prevent="cmd('buzz')"
              @keydown.enter.prevent="cmd('buzz')"
            >
              {{
                busy
                  ? "접수 중"
                  : canBuzz
                    ? "정답!"
                    : mine && p === "SPEAK"
                      ? "말하세요!"
                      : "대기 중"
              }}
            </button>
            <template v-if="mc && g === 'QUIZ'">
              <button
                v-if="['OPEN', 'RETRY', 'SPEAK', 'JUDGE'].includes(p)"
                @click="
                  confirm(
                    '두 분 모두 포기하셨나요? 이번 문제를 0점으로 마치고 넘어갑니다.',
                  ) && cmd('giveup')
                "
              >
                두 분 포기 · 다음으로
              </button>
              <button v-if="p === 'WAIT'" @click="cmd('show')">
                문제 열기
              </button>
              <button
                v-else-if="p !== 'RESULT' && s.reserve < 12"
                @click="cmd('replace')"
              >
                예비 사진 교체
              </button>
              <template v-if="['SPEAK', 'JUDGE'].includes(p)"
                ><button
                  v-for="a in ['정답', '오답', '무응답']"
                  :class="{ red: draft === a }"
                  @click="draft = a"
                >
                  {{ a }}
                </button></template
              ></template
            >
          </template>
          <div
            class="first-choice"
            v-if="mc && ['BOX', 'SHOT'].includes(g) && p === 'WAIT'"
          >
            선공 선택
            <button
              v-for="(team, i) in g === 'BOX' ? names : ['부모님', '딸']"
              @click="cmd('draw', i)"
            >
              {{ team }} 먼저
            </button>
          </div>
          <template v-if="g === 'BOX'">
            <p>
              {{ s.n }} / 6회
              {{
                p === "DONE"
                  ? " · 흐린 칸은 미선택"
                  : mc
                    ? " · MC 전용 금액 미리보기"
                    : ""
              }}
            </p>
            <div class="boxes">
              <button
                v-for="(v, i) in s.boxes"
                :key="i"
                :disabled="!mine || p !== 'PICK' || v !== null"
                :class="[
                  {
                    red: draft === i,
                    opened: v !== null,
                    last: s.lastBox === i,
                    unclaimed: p === 'DONE' && owner(i) == null,
                  },
                  owner(i) != null ? 'animal-' + s.seats[owner(i)] : null,
                ]"
                @click="draft = i"
              >
                <span v-if="owner(i) != null" class="box-owner"
                  ><i :class="'a' + s.seats[owner(i)]" />{{
                    names[owner(i)]
                  }}</span
                >
                <span v-else-if="v === null">🎁 {{ i + 1 }}</span>
                <span v-else class="unused-label">미선택</span>
                <span
                  v-if="prize(i) != null"
                  :class="v === null ? 'secret' : 'box-value'"
                >
                  <img
                    v-if="prize(i) === 0"
                    class="empty-prize"
                    src="/results/empty.png"
                    alt="꽝"
                  />
                  <template v-else>{{ money(prize(i)) }}</template>
                </span>
              </button>
            </div>
          </template>
          <template v-if="g === 'SHOT' && !teamResult">
            <h2 v-if="g === 'SHOT' && p !== 'WAIT' && p !== 'DONE'">
              {{ s.n >= 12 ? "연장 · " : ""
              }}{{ s.team ? "딸 라코니" : "부모님 팀 · " + names[s.turn] }} 투구
            </h2>
            <div class="record" v-for="(a, i) in s.throws">
              {{ ["부모님", "딸"][i] }}
              <b v-for="j in Math.max(6, a.length)">{{ a[j - 1] ?? "–" }}</b>
              {{ total(a) }}점
            </div>
            <p v-if="p === 'WAIT'">
              일반 컵 4개 · 별 컵 2개 · 선 넘음과 빗나감 0점 · 최고점만
              기록합니다. 아빠와 엄마는 번갈아 던져요.
            </p>
            <template v-if="mc && p === 'RECORD'"
              ><button
                v-for="j in 3"
                :class="{ red: draft === j - 1 }"
                @click="draft = j - 1"
              >
                {{ j - 1 }}점
              </button></template
            >
            <h2 v-if="p === 'REVIEW'">입력 {{ s.pending }}점</h2>
            <template v-if="mc && ['REVIEW', 'REQUEST'].includes(p)">
              <button @click="cmd('review', 'yes')">다음 투구</button>
              <button class="red" @click="cmd('review', 'retry')">
                재투구
              </button>
            </template>
          </template>
          <template v-if="g === 'MEMORY'"
            ><div>
              찾은 쌍 {{ s.found.length / 2 }} / 8　남은 시도
              {{ Math.max(0, MEMORY_ATTEMPTS - s.n) }} / {{ MEMORY_ATTEMPTS }}
            </div>
            <button
              v-if="mc && p !== 'DONE'"
              :disabled="shuffling || s.hintUsed || p !== 'FLIP'"
              @click="cmd('hint')"
            >
              {{ s.hintUsed ? "힌트 사용 완료" : "힌트 보기 · 3초" }}
            </button>
            <button
              v-if="mc && p !== 'DONE'"
              :disabled="shuffling || p === 'MISS' || s.found.length >= 14"
              @click="cmd('shuffleCards')"
            >
              카드 섞기
            </button>
            <p v-if="p === 'DONE' && s.found.length < 16">
              전체 카드 공개 · 찾지 못한 짝은 흐리게 표시됩니다.
            </p>
            <div class="cards" ref="grid" :aria-busy="shuffling">
              <button
                v-for="(card, i) in gathering ?? s.cards"
                :key="i"
                :class="{
                  missed: p === 'DONE' && !s.found.includes(i),
                  moving:
                    shuffling && !s.found.includes(i) && !s.open.includes(i),
                  matched: mc && s.found.includes(i),
                  picked: mc && s.open.includes(i),
                }"
                :disabled="shuffling || !!card || p !== 'FLIP' || !mine"
                @click="cmd('flip', i)"
              >
                <span class="turn-card" :class="{ revealed: !!card }">
                  <span class="card-back">{{ i + 1 }}</span>
                  <span class="card-front">
                    <Transition :duration="{ enter: 0, leave: 240 }"
                      ><img
                        v-if="card"
                        :src="'/api/media/' + card"
                        :alt="i + 1 + '번 사진'"
                    /></Transition>
                    <small v-if="mc" class="card-index"
                      >{{ s.found.includes(i) ? "✓ " : "" }}{{ i + 1 }}</small
                    >
                  </span>
                </span>
              </button>
            </div></template
          >
          <template v-if="g === 'MIND' && !teamResult">
            <button v-if="mc && p === 'WAIT'" @click="cmd('switch')">
              {{ s.mode === "daughter" ? "진행석 복귀" : "딸 모드 전환" }}
            </button>
            <div class="row mind-boxes">
              <button
                v-for="j in 4"
                :aria-pressed="pick.includes(j - 1) || draft === j - 1"
                :disabled="
                  !((mc && s.mode === 'daughter') || (mine && p === 'PICK'))
                "
                :class="{ red: pick.includes(j - 1) || draft === j - 1 }"
                @click="mc ? (draft = j - 1) : select(j - 1)"
              >
                🎁 {{ j }}
              </button>
            </div>
            <p v-if="mine && p === 'PICK'" aria-live="polite">
              {{
                pick.length
                  ? "선택한 상자 · " + pick.map((i) => i + 1 + "번").join(", ")
                  : "상자 두 개를 선택하세요"
              }}
            </p>
            <button
              v-if="mine && p === 'PICK'"
              :disabled="pick.length !== 2"
              @click="cmd('two', pick)"
            >
              두 칸 확정
            </button>
          </template>
          <template v-if="g === 'PREDICT' && !teamResult"
            ><button
              v-for="(q, i) in questions[s.n]"
              :disabled="!mine || !!s.result"
              :class="{ red: draft === 'AB'[i] }"
              @click="draft = 'AB'[i]"
            >
              {{ "AB"[i] }} · {{ q }}
            </button></template
          >
          <section
            v-if="teamResult"
            :key="s.id"
            class="team-result"
            :class="{ lost: !won }"
          >
            <img
              class="verdict"
              :src="won ? '/results/win.png' : '/results/lose.png'"
              :alt="won ? '승리' : '실패'"
            />
            <strong>공동 상금 {{ money(reward) }}</strong>
            <div class="cast">
              <figure v-if="!won">
                <img src="/results/raccoon.png" alt="웃는 산타 너구리" />
                <figcaption>딸</figcaption>
              </figure>
              <figure v-for="slot in phone ? [me] : [0, 1]" :key="slot">
                <img
                  :src="resultImage(slot)"
                  :alt="(won ? '웃는 ' : '우는 ') + animals[s.seats[slot]]"
                />
                <figcaption>{{ names[slot] }}</figcaption>
              </figure>
            </div>
            <p v-if="g === 'MIND'">
              5판 중 {{ s.hits }}번 성공 · {{ s.result }}
            </p>
            <p v-else-if="g === 'PREDICT'">
              7문제 중 {{ s.hits }}개 정답 · {{ s.result }}
            </p>
            <p v-else>
              부모님 {{ total(s.throws[0]) }}점 · 딸 {{ total(s.throws[1]) }}점
            </p>
          </section>
          <p v-if="!teamResult && ['MIND', 'PREDICT'].includes(g)">
            성공 {{ s.hits }}회
          </p>
          <h2 v-if="s.result && !teamResult">{{ s.result }}</h2>
          <div v-if="draft !== null">
            <button @click="draft = null">취소</button
            ><button
              class="red"
              @click="
                cmd(
                  {
                    BOX: 'box',
                    QUIZ: 'judge',
                    SHOT: 'record',
                    WORD: 'judge',
                    MIND: 'hide',
                    PREDICT: 'predict',
                  }[g],
                  draft,
                )
              "
            >
              {{
                g === "BOX"
                  ? "상자 열기"
                  : g === "MIND"
                    ? "숨기기 확정"
                    : "확정"
              }}
            </button>
          </div>
          <button
            class="red"
            v-if="mc && nextLabel"
            :disabled="
              (g === 'AVATAR' &&
                (s.seats.includes(null) || !s.ready.every(Boolean))) ||
              (g === 'PAIR' && !s.ready.every(Boolean)) ||
              (g === 'PRACTICE' && !s.practice.every(Boolean))
            "
            @click="advance"
          >
            {{ nextLabel }}
          </button>
          <div v-if="tv && g === 'RESULT'" class="jackpot">
            <h1><img src="/finale/title.png" alt="금고가 열렸어요!" /></h1>
            <div class="payout-stage">
              <figure v-for="(name, i) in names" :key="name">
                <img
                  :src="'/finale/' + s.seats[i] + '.gif'"
                  :alt="animals[s.seats[i]] + ' · 돈을 들고 춤추는 ' + name"
                />
                <figcaption>
                  {{ name }}<strong>{{ money(s.payoutBySeat[i]) }}</strong>
                </figcaption>
              </figure>
              <div class="vault-dance">
                <img src="/finale/4.gif" alt="눈물을 흘리며 웃는 산타 너구리" />
                <img
                  src="/finale/cash.gif"
                  alt="문이 열리며 현금이 쏟아지는 금고"
                />
              </div>
            </div>
            <div class="jackpot-total">
              총 지급액 {{ money(total(s.payoutBySeat)) }}
            </div>
          </div>
          <template v-else-if="['RESULT', 'CLOSED'].includes(g)">
            <h2>
              결승 {{ s.wins.filter(Boolean).length }}승 ·
              {{ s.wins.filter(Boolean).length >= 2 ? "부모님" : "라코니" }}
              우승
            </h2>
            <div class="row">
              <section class="winner" v-for="i in phone ? [me] : [0, 1]">
                <i :class="'a' + s.seats[i]" />
                <h2>{{ names[i] }} {{ money(s.payoutBySeat[i]) }}</h2>
                개인 {{ money(s.individualWon[i]) }} + 공동
                {{ money(s.sharedWon / 2) }}
              </section>
            </div>
            <div class="finals">
              <span v-for="(won, i) in s.wins"
                >{{
                  [
                    "심리",
                    s.throws && !s.shots ? "사격장" : "결승 2차전",
                    "예측",
                  ][i]
                }}
                · {{ won ? "승" : "패" }}
              </span>
            </div>
            <h2 v-if="!phone">총 지급액 {{ money(total(s.payoutBySeat)) }}</h2>
            <details v-if="!tv">
              <summary>종목별 지급 내역</summary>
              <p
                v-for="a in s.awards.filter(
                  (a) => mc || a.owner === me || a.owner === 2,
                )"
              >
                {{ titles[a.stage] || "이전 결승 종목" }} ·
                {{ names[a.owner] || "공동" }}
                {{ money(a.won) }}
              </p>
            </details>
            <button v-if="mc && g === 'RESULT'" @click="finish">
              종료 및 사진 삭제
            </button>
            <template v-if="mc && g === 'CLOSED'"
              ><button
                v-if="!s.cleaned"
                @click="run(() => api(path() + '/media', {}, 'DELETE'))"
              >
                삭제 재시도</button
              ><button v-else @click="run(() => api('/api/rooms'))">
                삭제 완료 · 새 방
              </button></template
            >
          </template>
        </fieldset>
      </article></template
    >
  </main>
</template>
