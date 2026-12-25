import { wordView } from "../shared/words.ts";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { DatabaseSync } from "node:sqlite";
import { networkInterfaces } from "node:os";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import multer from "multer";
import sharp from "sharp";
import QR from "qrcode";
import { fresh, play, wallet, check, stages } from "../shared/game.ts";
import { pathToFileURL } from "node:url";

export function start(
  port = 4173,
  dir = "data",
  clock = Date.now,
  rand = undefined,
  showLogin: (address: string) => void = (address) => {
    if (dir === "data") console.log("MC", address);
  },
) {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(resolve(dir, "room.db"));
  db.exec(`PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS room(id INTEGER PRIMARY KEY,json TEXT);
CREATE TABLE IF NOT EXISTS event(room TEXT,cmd TEXT,actor TEXT,action TEXT,ack TEXT,PRIMARY KEY(room,cmd));
CREATE TABLE IF NOT EXISTS award(room TEXT,stage TEXT,unit INTEGER,owner INTEGER,won INTEGER,PRIMARY KEY(room,stage,unit,owner));`);
  let s = JSON.parse(db.prepare("SELECT json FROM room").get()?.json || "null");
  const app = express(),
    http = createServer(app),
    local = (r) =>
      ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(r.socket.remoteAddress);
  const valid = (r) =>
    !r.headers.origin || r.headers.origin === "http://" + r.headers.host;
  const io = new Server(http, { allowRequest: (r, cb) => cb(null, valid(r)) });
  const token = () => randomBytes(32).toString("hex"),
    hash = (v) =>
      createHash("sha256")
        .update(v || "")
        .digest("hex");
  const ips = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i.family === "IPv4" && !i.internal)
    .map((i) => i.address);
  const tv = token();
  let login = token();
  const loginURL = () => "http://127.0.0.1:" + port + "/mc#" + login;
  let mc = "",
    lastRequest = -Infinity,
    links = [null, null],
    lan = ips[0],
    online = new Map();
  const cookie = (r) =>
    hash(r.headers.cookie?.match(/(?:^|; *)seat=([a-f0-9]+)/)?.[1]);
  const isMC = (r) => local(r) && mc && cookie(r) === mc;
  const seat = (r) => s?.sessions?.indexOf(cookie(r)) ?? -1;
  const active = () =>
    s &&
    stages.indexOf(s.stage) >= 3 &&
    !["RESULT", "CLOSED"].includes(s.stage);
  const connected = (a) => [...online.values()].includes(a);
  const all = () => ["tv", 0, 1].every(connected);
  function save(next, cmd?, who?, ack?) {
    db.exec("BEGIN");
    try {
      db.prepare("INSERT OR REPLACE INTO room VALUES(1,?)").run(
        JSON.stringify(next),
      );
      for (const a of next.awards)
        db.prepare("INSERT OR IGNORE INTO award VALUES(?,?,?,?,?)").run(
          next.id,
          a.stage,
          a.unit,
          a.owner,
          a.won,
        );
      if (cmd)
        db.prepare("INSERT INTO event VALUES(?,?,?,?,?)").run(
          next.id,
          cmd.cmdId,
          String(who),
          cmd.action,
          JSON.stringify(ack),
        );
      db.exec("COMMIT");
      s = next;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  const titleScreens = new Set();
  function view(a) {
    const base = {
      actor: a,
      online: [0, 1, "tv"].map(connected),
      now: clock(),
    };
    if (!s) return base;
    const {
      answers,
      hidden,
      deck,
      prizes,
      lastPayout,
      photos,
      sessions,
      invites,
      photo,
      mode,
      ...pub
    } = s;
    const v: any = { ...base, ...pub, ...wallet(s) };
    if (a === "mc")
      Object.assign(v, {
        ips,
        lan,
        mode,
        locked: !!answers.length,
        lastPayout,
        titleReady: s.stage === "SETUP" && titleScreens.size > 0,
        ...(s.stage === "BOX" ? { prizes } : {}),
        files: s.stage === "SETUP" ? photos : {},
        tv,
      });
    if (typeof a === "number")
      v.awards = s.awards.filter((x) => x.owner === a || x.owner === 2);
    if (a === "mc" || a === "tv")
      v.links = links.map((l, i) =>
        !sessions[i] && l?.expiresAt > clock() ? l : null,
      );
    if (s.stage === "QUIZ" && s.phase !== "WAIT" && typeof a !== "number") {
      v.image = photos["q" + photo].id;
      if (a === "mc") v.answer = photos["q" + photo].answer;
    }
    if (s.stage === "WORD") Object.assign(v, wordView(s, a));
    if (s.stage === "BOX" && s.phase === "DONE") v.boxes = prizes.slice();
    if (s.stage === "MEMORY")
      v.cards = deck.map((k, i) =>
        a === "mc" ||
        ["PREVIEW", "HINT", "DONE"].includes(s.phase) ||
        s.open.includes(i) ||
        s.found.includes(i)
          ? photos["m" + k].id
          : null,
      );
    return v;
  }
  function send() {
    for (let [c, a] of online) c.emit("snapshot", view(a));
  }
  function update(fn) {
    let next = structuredClone(s);
    fn(next);
    next.revision++;
    next.savedAt = clock();
    save(next);
    send();
  }
  function pause() {
    if (active() && !s.paused)
      update((d) => play(d, "mc", "pause", null, clock()));
  }
  // A save from the retired round resumes at prediction, preserving all prior awards.
  if (s?.stage === "SHOT") {
    update((d) => {
      d.stage = "MIND";
      d.phase = "DONE";
      d.paused = false;
      delete d.pending;
      delete d.throws;
      play(d, "mc", "next", null, clock());
    });
  }
  if (active() && !s.paused) {
    s.deadline =
      s.deadline === null
        ? null
        : Math.max(clock(), s.deadline - (s.savedAt || clock()) + clock());
    pause();
  }
  function tick() {
    if (s?.deadline && clock() >= s.deadline)
      update((d) => play(d, "clock", "tick", null, clock()));
  }
  const checkpoint = setInterval(() => {
    if (active() && s.deadline) {
      s.savedAt = clock();
      save(s);
    }
  }, 1000);
  let timer = setInterval(() => {
    tick();
    if (links.some((l) => l && l.expiresAt <= clock())) {
      links = links.map((l) => (l?.expiresAt > clock() ? l : null));
      send();
    }
  }, 80);
  io.on("connection", (c) => {
    let r = c.request,
      b = c.handshake.auth;
    let a =
      b.role === "tv" && local(r) && b.key === tv
        ? "tv"
        : b.role === "mc" && isMC(r)
          ? "mc"
          : seat(r);
    if (a === -1) return c.disconnect(true);
    online.set(c, a);
    c.on("title.shown", (id) => {
      if (
        a !== "tv" ||
        !online.has(c) ||
        s?.stage !== "SETUP" ||
        id !== s.id ||
        titleScreens.has(c)
      )
        return;
      titleScreens.add(c);
      send();
    });
    send();
    c.on("disconnect", () => {
      titleScreens.delete(c);
      online.delete(c);
      if (!all()) pause();
      send();
    });
    c.on("command", (cmd, reply) => {
      if (typeof reply !== "function") return;
      try {
        check(
          online.has(c) &&
            s &&
            cmd.roomId === s.id &&
            typeof cmd.cmdId === "string" &&
            cmd.cmdId.length < 100,
          "STALE",
        );
        const prev = db
          .prepare("SELECT * FROM event WHERE room=? AND cmd=?")
          .get(s.id, cmd.cmdId);
        if (prev) {
          check(prev.actor === String(a), "FORBIDDEN");
          return reply(JSON.parse(prev.ack));
        }
        const now = clock();
        if (
          cmd.action === "buzz" &&
          cmd.windowId === s.windowId &&
          s.deadline &&
          now >= s.deadline
        ) {
          tick();
          check(false, "TIMEOUT");
        }
        tick();
        check(
          cmd.action === "buzz"
            ? cmd.windowId === s.windowId
            : cmd.revision === s.revision,
          "STALE",
        );
        check(cmd.roundId === s.roundId, "STALE");
        if (cmd.action === "start")
          check(a === "mc" && titleScreens.size > 0, "LOCKED");
        if (
          cmd.action === "resume" ||
          (cmd.action === "next" && ["PAIR", "AVATAR"].includes(s.stage))
        )
          check(all() && s.ready.every(Boolean), "LOCKED");
        let d = structuredClone(s);
        if (cmd.action === "reset") {
          check(a === "mc" && !s.sessions.some(Boolean));
          d.invites = [null, null];
          links = [null, null];
        }
        play(d, a, cmd.action, cmd.payload, now, rand);
        d.revision++;
        d.savedAt = now;
        let ack = { cmdId: cmd.cmdId, ok: true, revision: d.revision };
        save(d, cmd, a, ack);
        send();
        reply(ack);
      } catch (e) {
        reply({
          ok: false,
          code: e.message,
          revision: s?.revision,
          cmdId: cmd?.cmdId,
        });
        if (online.has(c)) c.emit("snapshot", view(a));
      }
    });
  });
  app.use(express.json(), (r, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !valid(r) ||
      !["127.0.0.1", "127.0.0.2", "localhost", ...ips].includes(r.hostname)
    )
      return res.sendStatus(403);
    next();
  });
  function grant(res, k) {
    res.cookie("seat", k, { httpOnly: true, sameSite: "strict", path: "/" });
  }
  app.post("/api/login", (r, res) => {
    // Reopening a consumed URL is safe only with the current MC cookie.
    if (isMC(r)) return res.json({});
    if (!local(r) || r.hostname !== "127.0.0.1")
      return res.status(403).json({
        error: "진행석은 서버 노트북의 터미널 주소에서만 열 수 있어요.",
      });
    if (!login || r.body?.token !== login)
      return res
        .status(401)
        .json({ error: "MC 주소가 만료됐거나 로그인이 필요합니다." });
    login = "";
    for (const [client, role] of online)
      if (role === "mc") client.disconnect(true);
    let k = token();
    mc = hash(k);
    grant(res, k);
    res.json({});
  });
  // Never send a replacement login secret over HTTP. The host must see the console.
  app.post("/api/login/request", (r, res) => {
    if (
      !local(r) ||
      r.hostname !== "127.0.0.1" ||
      r.headers.origin !== "http://" + r.headers.host
    )
      return res
        .status(403)
        .json({ error: "노트북에서 터미널에 표시된 MC 주소를 여세요." });
    if (isMC(r)) return res.json({ connected: true });
    if (clock() - lastRequest >= 5000) {
      lastRequest = clock();
      if (!login) login = token();
      showLogin(loginURL());
    }
    res.json({ connected: false });
  });
  app.post("/api/join", (r, res) => {
    check(s && typeof r.body.token === "string");
    let i = s.invites.findIndex(
      (l) => l?.hash === hash(r.body.token) && clock() < l.expiresAt,
    );
    check(i >= 0 && seat(r) === -1);
    let k = token();
    links[i] = null;
    update((d) => {
      d.invites[i] = null;
      d.sessions[i] = hash(k);
    });
    grant(res, k);
    res.json({ slot: i });
  });
  app.post("/api/tv", (r, res) => {
    if (!local(r) || r.body?.key !== tv)
      return res.status(401).json({
        error:
          "TV 연결이 만료됐어요. MC 진행석에서 TV 열기를 다시 눌러 주세요.",
      });
    res.cookie("screen", tv, {
      httpOnly: true,
      sameSite: "strict",
      path: "/api/media",
    });
    res.json({});
  });
  app.get("/api/media/:id", (r, res) => {
    let a =
      local(r) && r.headers.cookie?.split("; ").includes("screen=" + tv)
        ? "tv"
        : isMC(r)
          ? "mc"
          : seat(r);
    if (a === -1 || !s) return res.sendStatus(403);
    let v = view(a),
      id = r.params.id;
    if (
      !(
        v.image === id ||
        v.cards?.includes(id) ||
        Object.values(v.files || {}).some((f) => f.id === id)
      )
    )
      return res.sendStatus(403);
    res.sendFile(resolve(dir, s.id, id + ".webp"));
  });
  app.use("/api/rooms", (r, res, next) =>
    isMC(r) ? next() : res.sendStatus(403),
  );
  app.post("/api/rooms", (r, res) => {
    if (s && !s.cleaned) return res.json({ roomId: s.id });
    for (let [c, a] of online) if (typeof a === "number") c.disconnect(true);
    links = [null, null];
    titleScreens.clear();
    const lastPayout = s?.cleaned ? wallet(s).payoutBySeat : null;
    save({
      ...fresh(),
      lastPayout,
      sessions: [null, null],
      invites: [null, null],
    });
    send();
    res.json({ roomId: s.id });
  });
  app.use("/api/rooms/:id", (r, res, next) =>
    s?.id === r.params.id ? next() : res.sendStatus(409),
  );
  // This route sits behind the loopback MC session and room guards.
  app.get("/api/rooms/:id/choices", (r, res) => {
    if (
      s.answers.length !== 7 ||
      ["RESULT", "CLOSED"].includes(s.stage) ||
      (s.stage === "PREDICT" && s.phase === "DONE")
    )
      return res.sendStatus(409);
    res.json({ answers: s.answers });
  });
  app.post("/api/rooms/:id/invites", async (r, res) => {
    const { slot: i, ip } = r.body;
    check(
      [0, 1].includes(i) &&
        ips.includes(ip) &&
        (["PAIR", "AVATAR"].includes(s.stage) || active()),
    );
    const k = token(),
      url = "http://" + ip + ":" + port + "/join#" + k,
      expiresAt = clock() + 300000;
    const qr = await QR.toDataURL(url, { width: 360 });
    check(
      s.id === r.params.id &&
        (["PAIR", "AVATAR"].includes(s.stage) || active()),
    );
    lan = ip;
    for (let [c, a] of online) if (a === i) c.disconnect(true);
    links[i] = { url, qr, expiresAt };
    update((d) => {
      d.sessions[i] = null;
      d.ready[i] = false;
      d.invites[i] = { hash: hash(k), expiresAt };
    });
    res.json({ url, expiresAt });
  });
  const setup = (r) => check(s.stage === "SETUP" && s.id === r.params.id);
  const upload = multer({ limits: { fileSize: 10485760, files: 1 } });
  app.post("/api/rooms/:id/photos", upload.single("file"), async (r, res) => {
    setup(r);
    let { kind, slot, answer = "", crop = "centre" } = r.body,
      key = kind + slot;
    check(
      /^(q([0-9]|1[01])|m[0-7])$/.test(key) &&
        ["q", "m"].includes(kind) &&
        ["centre", "north", "south", "east", "west"].includes(crop),
    );
    check(kind === "m" || answer.trim().length > 0);
    let img = sharp(r.file.buffer, {
      limitInputPixels: 40000000,
      failOn: "warning",
    });
    let meta = await img.metadata();
    check(["jpeg", "png", "webp"].includes(meta.format) && !(meta.pages > 1));
    let normal = await img.rotate().png().toBuffer(),
      digest = hash(normal);
    let buf = await sharp(normal)
      .resize(
        kind === "q"
          ? {
              width: 1400,
              height: 1100,
              fit: "inside",
              withoutEnlargement: true,
            }
          : { width: 640, height: 640, position: crop },
      )
      .webp({ quality: 90 })
      .toBuffer();
    setup(r);
    const visibleDigest = hash(buf);
    check(
      !Object.entries(s.photos).some(
        ([k, f]) =>
          k !== key &&
          k[0] === kind &&
          (f.digest === digest || f.visibleDigest === visibleDigest),
      ),
      "DUPLICATE",
    );
    const id = randomUUID(),
      old = s.photos[key];
    mkdirSync(resolve(dir, s.id), { recursive: true });
    writeFileSync(resolve(dir, s.id, id + ".webp"), buf);
    update((d) => {
      d.photos[key] = { id, digest, visibleDigest, answer: answer.trim() };
    });
    if (old) rmSync(resolve(dir, s.id, old.id + ".webp"), { force: true });
    res.json({ id });
  });
  app.delete("/api/rooms/:id/photos/:photo", (r, res) => {
    setup(r);
    let key = Object.keys(s.photos).find(
      (k) => s.photos[k].id === r.params.photo,
    );
    check(key);
    rmSync(resolve(dir, s.id, s.photos[key].id + ".webp"), { force: true });
    update((d) => delete d.photos[key]);
    res.json({});
  });
  app.post("/api/rooms/:id/swap", (r, res) => {
    setup(r);
    let { a, b } = r.body;
    check(s.photos[a]?.id && s.photos[b]?.id && a[0] === b[0]);
    update((d) => {
      [d.photos[a], d.photos[b]] = [d.photos[b], d.photos[a]];
    });
    res.json({});
  });
  app.delete("/api/rooms/:id/media", (r, res) => {
    check(s.stage === "CLOSED");
    rmSync(resolve(dir, s.id), { recursive: true, force: true });
    update((d) => (d.cleaned = true));
    res.json({});
  });
  app.post("/api/rooms/:id/answer", (r, res) => {
    setup(r);
    const { k, a } = r.body;
    check(/^q\d+$/.test(k) && s.photos[k] && a.trim());
    update((d) => (d.photos[k].answer = a.trim()));
    res.json({});
  });
  app.use(express.static("client/dist"));
  app.get(["/mc", "/play", "/tv", "/join"], (r, res) =>
    res.sendFile(resolve("client/dist/index.html")),
  );
  app.use((err, r, res, next) =>
    res.status(400).json({
      error:
        err.message === "DUPLICATE"
          ? "중복 사진입니다"
          : "입력 또는 권한을 확인하세요",
    }),
  );
  const url = loginURL();
  http.listen(port, "0.0.0.0", () => showLogin(url));
  return {
    url,
    tick,
    close() {
      clearInterval(timer);
      clearInterval(checkpoint);
      pause();
      io.close();
      db.close();
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const game = start(Number(process.env.PORT) || 4173);
  process.once("SIGINT", () => {
    game.close();
    process.exit();
  });
}
