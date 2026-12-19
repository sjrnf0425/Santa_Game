<script setup lang="ts">
import { ref, computed, watch, nextTick } from "vue";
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
const titles = {
  SETUP: "산타의 금고를 열어라!",
  AVATAR: "오늘의 주인공은 누구인가요?",
  PAIR: "내 캐릭터로 입장하세요",
  PRACTICE: "버저 연습",
  BOX: "랜덤박스",
  QUIZ: "인물 스피드전",
  SHOT: "산타의 사격장",
  BREAK: "잠깐 쉬어 가요",
  MEMORY: "산타 기억력 테스트",
  MIND: "딸의 심리를 읽어라",
  BOUNCE: "탁구공 바운스",
  PREDICT: "딸의 선택을 예측하라",
  RESULT: "금고가 열렸어요!",
  CLOSED: "메리 크리스마스!",
};
const rules = {
  SETUP: "TV 공개 화면 확인 · 이 문구만 보이면 준비 완료",
  AVATAR: "아빠 먼저, 그다음 엄마가 동물을 골라 주세요.",
  PAIR: "같은 Wi-Fi에서 내 이름 아래 QR을 스캔하세요.",
  PRACTICE: "각자 한 번씩 눌러 보세요. 서버에 먼저 도착한 순서로 결정돼요.",
  BOX: "번갈아 세 번씩, 마음에 드는 상자를 열어 보세요.",
  QUIZ: "먼저 누른 분이 5초 안에 이름을 말하세요. 정답은 1만 원!",
  SHOT: "1.5m 거리에서 양말 공을 던져요. 일반 컵 1점, 별 컵 2점, 최고점만 인정!",
  BREAK: "5분 동안 식탁을 정리하고 물 한 잔 드세요.",
  MEMORY: "한 장씩 번갈아 뒤집어요. 한 쌍을 찾으면 공동 금고에 1만 원!",
  MIND: "20초 동안 질문하고 두 상자를 고르세요. 5판 중 3번 찾으면 승리!",
  BOUNCE: "한 번 튕겨 컵 안에 남으면 앞부터 1·2·3점. 각 팀 6회, 동점이면 연장!",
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
  LOADING: "TV 사진 준비 중",
  OPEN: "버저를 누르세요!",
  RETRY: "재도전",
  SPEAK: "말해 주세요!",
  JUDGE: "MC 판정 대기",
  PREVIEW: "사진 위치를 기억하세요",
  HINT: "마지막 힌트",
  MISS: "아쉬워요!",
  ASK: "숨기기 완료 · 질문 시간",
  PICK: "선택하세요",
  REVIEW: "대표 승인 대기",
  REQUEST: "재투구 요청",
  DONE: "종목 종료",
  DISCUSS: "상의 시간",
  OVERTIME: "선택을 기다려요",
  FLIP: "카드를 고르세요",
  RECORD: "투구 기록",
  WAIT: "준비 중",
};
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
  testOK = ref(false);
let delta = 0,
  socket,
  audio;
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
    SETUP: "캐릭터 선택 시작",
    AVATAR: "확정하고 QR 보기",
    PAIR: "연습 시작",
    PRACTICE: "본게임 시작",
    SHOT: "연습 완료 · 기록 시작",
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
const key = location.hash.slice(1);
history.replaceState(null, "", phone ? "/play" : location.pathname);
run(async () => {
  if (role === "join")
    await api("/api/join", { token: key }).catch(() => {
      throw Error(
        "만료되었거나 이미 사용한 QR입니다. 연결된 휴대폰은 새로고침하고, 새 기기는 QR을 재발급받으세요.",
      );
    });
  if (mc && key) await api("/api/login", { token: key });
  if (tv && key) sessionStorage.tv = key;
  if (tv) await api("/api/tv", { key: sessionStorage.tv });
  socket = io({ auth: { role, key: tv ? sessionStorage.tv : null } });
  socket.on("snapshot", (v) => {
    if (
      v.phase !== s.value.phase ||
      v.n !== s.value.n ||
      v.stage !== g.value ||
      v.mode !== s.value.mode
    ) {
      pick.value = [];
      draft.value = null;
      error.value = "";
    }
    if (v.phase === "OVERTIME" && p.value === "DISCUSS" && audio) {
      let o = audio.createOscillator();
      o.connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + 0.3);
    }
    delta = v.now - Date.now();
    now.value = v.now;
    s.value = v;
    connected.value = true;
    ip.value ||= v.lan;
    if (tv && v.phase === "LOADING" && !v.paused) nextTick(shown);
  });
  socket.on("disconnect", (reason) => {
    connected.value = false;
    busy.value = false;
    if (reason === "io server disconnect")
      error.value = mc
        ? "터미널의 새 MC 주소로 접속하세요"
        : "연결이 해제됐어요. 새 QR을 요청하세요.";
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
    let a = await socket
      .timeout(5000)
      .emitWithAck("command", {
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
async function advance() {
  let stage = g.value;
  if (!audio && window.AudioContext) audio = new AudioContext();
  audio?.resume();
  if ((await cmd("next")) && stage === "AVATAR")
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
  window.open(
    location.origin.replace("127.0.0.1", "127.0.0.2") + "/tv#" + s.value.tv,
    "_blank",
    "noopener",
  );
}
const total = (a) => a.reduce((x, y) => x + y, 0);
</script>
<template>
  <main :class="{ phone, tv, mc }">
    <div v-if="error" class="error" @click="error = ''">{{ error }}</div>
    <section v-if="!s.id" class="hero">
      <b>CHRISTMAS / 2026</b>
      <h1>산타의 금고를 열어라!</h1>
      <div class="row"><i v-for="a in 4" :class="'a' + (a - 1)" /></div>
      <button v-if="mc && connected" @click="run(() => api('/api/rooms'))">
        새 방 만들기
      </button>
      <p v-else>연결 대기 중</p>
    </section>
    <template v-else>
      <header v-if="phone">
        <i :class="'a' + s.seats[me]" />
        <div>
          {{ names[me] }} · {{ animals[s.seats[me]]
          }}<small>내 획득 상금 {{ connected ? "" : "· 갱신 대기" }}</small
          ><strong>{{ money(s.payoutBySeat[me]) }}</strong>
        </div>
      </header>
      <nav v-if="mc">
        <b>MC · {{ s.mode === "daughter" ? "딸 모드" : "진행석" }}</b>
        <button @click="openTV">TV 열기 {{ s.online[2] ? "✓" : "" }}</button>
        <select v-model="ip">
          <option v-for="addr in s.ips">{{ addr }}</option>
        </select>
        <template v-if="active || g === 'PAIR'"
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
      <article>
        <div class="eyebrow" v-if="!phone">✦　CHRISTMAS　 /　2026　 ✦</div>
        <h1>{{ titles[g] }}</h1>
        <p>{{ rules[g] }}</p>
        <div class="row" v-if="tv && g === 'SETUP'">
          <i v-for="a in 4" :class="'a' + (a - 1)" />
        </div>
        <div v-if="!connected || s.paused" class="alert">
          {{
            connected
              ? "일시정지 · 모두 연결 후 MC가 재개하세요"
              : "연결 복구 중"
          }}
        </div>
        <div v-if="!phone && active" class="wallet">
          <span v-for="(name, i) in names"
            ><i :class="'a' + s.seats[i]" />{{ name }}
            {{ money(s.individualWon[i]) }}</span
          ><strong>공동 금고 {{ money(s.sharedWon) }}</strong>
        </div>
        <div class="row" v-if="(s.paused || g === 'PAIR') && !phone">
          <section v-for="(name, i) in names">
            <i :class="'a' + s.seats[i]" />
            <h2>{{ name }} · {{ animals[s.seats[i]] }}</h2>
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
        <button v-if="phone && !s.ready[me]" @click="cmd('ready')">
          맞아요 · 준비 완료
        </button>
        <fieldset :disabled="!connected || busy || s.paused">
          <template v-if="g === 'SETUP' && mc">
            <label
              ><input type="checkbox" v-model="testOK" /> 확장 모드에서 TV
              테스트 문구를 확인했습니다</label
            >
            <details>
              <summary>
                {{
                  s.locked ? "✓ 딸의 7답 잠금 완료" : "딸 전용 · 결승 답변 준비"
                }}
              </summary>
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
                  7답 잠금 · 수정 불가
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
            <b
              >{{ Object.keys(s.files).length }} / 20장
              {{ uploading ? "저장 중…" : "" }}</b
            >
          </template>
          <h2 v-if="g === 'AVATAR'">
            {{
              s.seats.includes(null)
                ? names[s.seats.indexOf(null)] + "의 친구를 골라 주세요"
                : "두 분 모두 골랐어요!"
            }}
          </h2>
          <div v-if="g === 'AVATAR'" class="row">
            <button
              v-for="(animal, i) in animals"
              :disabled="!mc || s.seats.includes(i)"
              :class="{ chosen: s.seats.includes(i) }"
              @click="cmd('assign', i)"
            >
              <i :class="'a' + i" />{{ animal }} {{ names[s.seats.indexOf(i)] }}
            </button>
          </div>
          <button
            v-if="mc && ['PAIR', 'AVATAR'].includes(g)"
            @click="cmd('reset')"
          >
            다시 고르기
          </button>
          <div class="status" v-if="active && g !== 'BREAK'">
            <span v-if="['QUIZ', 'MIND', 'PREDICT'].includes(g)"
              >{{ s.n + 1 }} /
              {{ g === "QUIZ" ? 10 : g === "MIND" ? 5 : 7 }}</span
            >
            <span v-if="s.turn !== null && !['DONE', 'RESULT'].includes(p)"
              ><i :class="'a' + s.seats[s.turn]" />{{
                mine ? "내 차례" : names[s.turn]
              }}
              {{ g === "BOUNCE" ? "대표" : "" }}</span
            >
            {{ label[p] }}
            <strong v-if="s.deadline || (s.paused && s.left)"
              >{{ seconds }}초</strong
            >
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
          <button
            v-if="mc && ['BOX', 'BOUNCE'].includes(g) && p === 'WAIT'"
            @click="cmd('draw')"
          >
            선공 추첨
          </button>
          <template v-if="g === 'BOX'"
            ><p>{{ s.n }} / 6</p>
            <div class="boxes">
              <button
                v-for="(v, i) in s.boxes"
                :disabled="!mine || !!v"
                :class="{ red: draft === i, opened: v, last: s.lastBox === i }"
                @click="draft = i"
              >
                {{ v ? money(v) : "🎁 " + (i + 1) }}
              </button>
            </div></template
          >
          <template v-if="['SHOT', 'BOUNCE'].includes(g)">
            <h2 v-if="g === 'BOUNCE' && p !== 'WAIT' && p !== 'DONE'">
              {{ s.n >= 12 ? "연장 · " : ""
              }}{{ s.team ? "딸 라코니" : names[s.turn] }} 투구
            </h2>
            <div
              class="record"
              v-for="(a, i) in g === 'SHOT' ? s.shots : s.throws"
            >
              {{ g === "SHOT" ? names[i] : ["부모님", "딸"][i] }}
              <b v-for="j in Math.max(g === 'SHOT' ? 5 : 6, a.length)">{{
                a[j - 1] ?? "–"
              }}</b>
              {{ total(a) }}점
            </div>
            <p v-if="p === 'WAIT'">
              각자 한 번씩 연습하세요.
              {{
                g === "SHOT"
                  ? "일반 컵 4개와 별 컵 2개 · 선을 넘으면 0점"
                  : "컵은 앞에서부터 3개, 2개, 1개 순서로 놓으세요."
              }}
            </p>
            <template v-if="mc && g === 'SHOT' && p === 'WAIT'"
              ><button v-for="(name, i) in names" @click="cmd('switch', i)">
                {{ name }} 먼저
              </button></template
            >
            <template v-if="mc && p === 'RECORD'"
              ><button
                v-for="j in g === 'SHOT' ? 3 : 4"
                :class="{ red: draft === j - 1 }"
                @click="draft = j - 1"
              >
                {{ j - 1 }}점
              </button></template
            >
            <h2 v-if="p === 'REVIEW'">입력 {{ s.pending }}점</h2>
            <template v-if="p === 'REVIEW' && mine"
              ><button @click="cmd('review', 'yes')">승인</button
              ><button @click="cmd('review', 'retry')">
                재투구 요청
              </button></template
            >
            <template v-if="p === 'REQUEST' && mc"
              ><button @click="cmd('retry', true)">동의 · 다시 던지기</button
              ><button @click="cmd('retry', false)">재검토</button></template
            >
          </template>
          <template v-if="g === 'MEMORY'"
            ><div>
              찾은 쌍 {{ s.found.length / 2 }} / 8　남은 시도 {{ 16 - s.n }} /
              16
            </div>
            <div class="cards">
              <button
                v-for="(card, i) in s.cards"
                :disabled="!!card || p !== 'FLIP' || !mine"
                @click="cmd('flip', i)"
              >
                <img v-if="card" :src="'/api/media/' + card" /><template
                  v-else
                  >{{ i + 1 }}</template
                >
              </button>
            </div></template
          >
          <template v-if="g === 'MIND'">
            <button v-if="mc && p === 'WAIT'" @click="cmd('switch')">
              {{ s.mode === "daughter" ? "진행석 복귀" : "딸 모드 전환" }}
            </button>
            <div class="row">
              <button
                v-for="j in 4"
                :disabled="
                  !((mc && s.mode === 'daughter') || (mine && p === 'PICK'))
                "
                :class="{ red: pick.includes(j - 1) || draft === j - 1 }"
                @click="mc ? (draft = j - 1) : select(j - 1)"
              >
                🎁 {{ j }}
              </button>
            </div>
            <button
              v-if="mine && p === 'PICK'"
              :disabled="pick.length !== 2"
              @click="cmd('two', pick)"
            >
              두 칸 확정
            </button>
          </template>
          <template v-if="g === 'PREDICT'"
            ><button
              v-for="(q, i) in questions[s.n]"
              :disabled="!mine || !!s.result"
              :class="{ red: draft === 'AB'[i] }"
              @click="draft = 'AB'[i]"
            >
              {{ "AB"[i] }} · {{ q }}
            </button></template
          >
          <p v-if="['MIND', 'PREDICT'].includes(g)">성공 {{ s.hits }}회</p>
          <h2 v-if="s.result">{{ s.result }}</h2>
          <h2 v-if="p === 'DONE' && s.wins.length">
            {{
              s.wins.at(-1)
                ? "부모님 승리 · 공동 6만 원"
                : "딸 승리 · 공동 2만 원"
            }}
          </h2>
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
                    BOUNCE: 'record',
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
              (g === 'SETUP' &&
                (!testOK ||
                  !s.locked ||
                  Object.keys(s.files).length !== 20 ||
                  uploading)) ||
              (g === 'AVATAR' && s.seats.includes(null)) ||
              (g === 'PAIR' && !s.ready.every(Boolean)) ||
              (g === 'PRACTICE' && !s.practice.every(Boolean))
            "
            @click="advance"
          >
            {{ nextLabel }}
          </button>
          <template v-if="['RESULT', 'CLOSED'].includes(g)">
            <h2>
              결승 {{ s.wins.filter(Boolean).length }}승 ·
              {{
                s.wins.filter(Boolean).length >= 2 ? "부모님" : "라코니"
              }}
              우승
            </h2>
            <div class="row">
              <section v-for="i in phone ? [me] : [0, 1]">
                <i :class="'a' + s.seats[i]" />
                <h2>{{ names[i] }} {{ money(s.payoutBySeat[i]) }}</h2>
                개인 {{ money(s.individualWon[i]) }} + 공동
                {{ money(s.sharedWon / 2) }}
              </section>
            </div>
            <div class="finals">
              <span v-for="(won, i) in s.wins"
                >{{ ["심리", "바운스", "예측"][i] }} · {{ won ? "승" : "패" }}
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
                {{ titles[a.stage] }} · {{ names[a.owner] || "공동" }}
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
