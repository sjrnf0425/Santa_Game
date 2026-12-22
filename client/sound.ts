import { ref, watch } from "vue";

// Trigger shared cues only after the server accepts a move.
export function cue(a: any, b: any): string | undefined {
  if (!a.id || a.id !== b.id || a.revision === b.revision) return;
  if (a.paused !== b.paused) return b.paused ? "pause" : "resume";
  if (b.paused) return;
  const p = b.phase,
    changed = a.phase !== p;
  if (a.stage !== b.stage) {
    if (a.stage === "SETUP" && b.stage === "PAIR") return "intro";
    if (b.stage === "RESULT") return "finale";
    if (b.stage === "CLOSED") return;
    return b.stage === "BREAK" ? "finish" : "start";
  }
  if (b.ready.some((v, i) => v && !a.ready[i])) return "ready";
  if (b.stage === "SETUP") {
    if (b.locked && !a.locked) return "lock";
    if (Object.keys(b.files || {}).length !== Object.keys(a.files || {}).length)
      return "tap";
  }
  if (b.stage === "AVATAR") return b.seats.includes(null) ? "ready" : "lock";
  if (b.stage === "PRACTICE") return "buzz";
  if (b.stage === "BOX") {
    if (b.n > a.n) {
      const v = b.boxes[b.lastBox];
      return v === 0 ? "empty" : v === 30000 ? "jackpot" : "gift";
    }
    if (changed) return "draw";
  }
  if (b.stage === "QUIZ" && changed) {
    if (p === "OPEN") return a.phase === "LOADING" ? "open" : "retry";
    if (p === "SPEAK") return "buzz";
    if (p === "JUDGE") return "time";
    if (p === "RETRY") return "wrong";
    if (p === "RESULT") return "right";
    if (p === "WAIT") return "turn";
    if (p === "LOADING") return "flip";
  }
  if (b.stage === "WORD") {
    if (p === "RETRY" && changed) return "wrong";
    if (p === "CLUE" && a.phase === "RETRY") return "retry";
    if (p === "SPEAK" && changed) return "buzz";
    if (p === "JUDGE" && changed) return "time";
    if (p === "RESULT" && changed)
      return b.wordScores.some((score, i) => score > a.wordScores[i])
        ? "right"
        : "finish";
    if (p === "CLUE" && changed) return a.phase === "RESULT" ? "turn" : "wrong";
    if (b.revealed.length > a.revealed.length) return "flip";
  }
  if (b.stage === "MEMORY") {
    if (b.shuffles > (a.shuffles ?? 0)) return "flip";
    if (b.found.length > a.found.length) return "match";
    if (p === "MISS" && changed) return "wrong";
    if (["PREVIEW", "HINT"].includes(p) && changed) return "hint";
    if (
      b.open.length > a.open.length ||
      (changed && ["PREVIEW", "HINT", "MISS"].includes(a.phase))
    )
      return "flip";
  }
  if (b.stage === "MIND" || b.stage === "PREDICT") {
    if (p === "ASK" && changed) return "lock";
    if (p === "PICK" && changed) return "open";
    if (p === "OVERTIME" && changed) return "time";
    if (changed && (p === "RESULT" || p === "DONE"))
      return b.hits > a.hits ? "right" : "wrong";
    if (changed) return "turn";
  }
  if (b.stage === "SHOT" && changed) {
    if (p === "RECORD" && a.phase === "REVIEW" && a.n === b.n) return "retry";
    if (p === "REVIEW") return "review";
    if (b.n > a.n) return "points" + b.throws[a.team].at(-1);
    if (a.phase === "WAIT") return "draw";
    return "turn";
  }
}
export function useSound(mc: boolean, rehearsal = false) {
  const load = (key, def) => {
    const v = localStorage.getItem("santa-" + key);
    return ref(v === null ? def : Math.min(100, Math.max(0, Number(v) || 0)));
  };
  const bg = load("music", 32),
    fx = load("bells", 67),
    muted = ref(localStorage.getItem("santa-mute") === "yes");
  const status = ref("대기");
  let ctx: AudioContext,
    music: GainNode,
    effects: GainNode,
    bank: AudioBuffer,
    ranges,
    loading,
    last,
    online = false;
  let delayed: number | undefined;
  let pendingFinale = false;
  let finaleSource: AudioBufferSourceNode | undefined;
  function levels() {
    if (!ctx) return;
    const quiet = ["SPEAK", "JUDGE", "ASK", "DISCUSS", "OVERTIME"].includes(
      last?.phase,
    );
    const silent =
      !online || last?.paused || ["RESULT", "CLOSED"].includes(last?.stage);
    const now = ctx.currentTime;
    music.gain.setTargetAtTime(
      muted.value || silent ? 0 : bg.value * 0.009 * (quiet ? 0.12 : 1),
      now,
      quiet || silent ? 0.07 : 0.26,
    );
    effects.gain.setTargetAtTime(
      muted.value || !online ? 0 : fx.value * 0.009,
      now,
      0.018,
    );
  }
  watch([bg, fx, muted], () => {
    localStorage.setItem("santa-music", String(bg.value));
    localStorage.setItem("santa-bells", String(fx.value));
    localStorage.setItem("santa-mute", muted.value ? "yes" : "no");
    levels();
  });
  async function prepare() {
    const get = async (path: string) => {
      const res = await fetch("/" + path);
      if (!res.ok) throw Error();
      return res;
    };
    const decode = async (name: string) =>
      ctx.decodeAudioData(await (await get(name + ".wav")).arrayBuffer());
    const [manifest, sounds, track] = await Promise.all([
      get("cues.json").then((r) => r.json()),
      decode("bells"),
      decode("winter"),
    ]);
    bank = sounds;
    ranges = manifest;
    const loop = ctx.createBufferSource();
    loop.loop = true;
    loop.buffer = track;
    loop.connect(music);
    loop.start();
    levels();
  }
  async function unlock() {
    if (
      !mc ||
      status.value === "준비 중" ||
      (status.value === "재생 중" && ctx?.state === "running")
    )
      return;
    try {
      status.value = "준비 중";
      if (!ctx) {
        ctx = new AudioContext();
        music = ctx.createGain();
        effects = ctx.createGain();
        music.gain.value = effects.gain.value = 0;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -8;
        limiter.ratio.value = 6;
        music.connect(limiter);
        effects.connect(limiter);
        limiter.connect(ctx.destination);
      }
      await ctx.resume();
      loading ??= prepare();
      await loading;
      status.value = "재생 중";
      if (pendingFinale && last?.stage === "RESULT") {
        pendingFinale = false;
        play("finale");
      }
    } catch {
      loading = undefined;
      status.value = "다시 시도";
    }
  }
  function play(name?: string) {
    if (
      !name ||
      !ranges?.[name] ||
      !online ||
      muted.value ||
      !fx.value ||
      ctx.state !== "running"
    )
      return;
    const [offset, length] = ranges[name];
    const src = ctx.createBufferSource();
    src.buffer = bank;
    src.connect(effects);
    if (name === "finale") {
      finaleSource?.stop();
      finaleSource = src;
      src.onended = () => {
        if (finaleSource === src) finaleSource = undefined;
      };
    }
    src.start(0, offset, length);
  }
  function update(v) {
    if (!mc) return;
    const old = last,
      jump = rehearsal && old && old.id !== v.id,
      sound =
        jump && v.stage === "RESULT"
          ? "finale"
          : online && old
            ? cue(old, v)
            : undefined;
    last = v;
    online = true;
    levels();
    if (!old || (old.revision === v.revision && old.id === v.id)) return;
    clearTimeout(delayed);
    if (jump) finaleSource?.stop();
    pendingFinale = sound === "finale" && (!bank || ctx?.state !== "running");
    if (!pendingFinale) play(sound);
    if (!sound || v.paused) return;
    if (v.phase === "DONE") {
      const victory = ["MIND", "SHOT", "PREDICT"].includes(v.stage)
        ? v.wins.at(-1)
        : v.stage === "MEMORY" && v.found.length === 16;
      delayed = window.setTimeout(() => play(victory ? "win" : "finish"), 680);
    }
  }
  return {
    bg,
    fx,
    muted,
    status,
    play,
    update,
    unlock,
    disconnect() {
      online = false;
      pendingFinale = false;
      clearTimeout(delayed);
      levels();
    },
  };
}
