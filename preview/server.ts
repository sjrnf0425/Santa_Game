import { wordView } from "../shared/words.ts";
import express from "express";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { Server } from "socket.io";
import { play, wallet } from "../shared/game.ts";
import { scenes } from "./scenes.ts";
const app = express(),
  http = createServer(app),
  io = new Server(http);
const port = Number(process.env.SANTA_PREVIEW_PORT) || 4180;
const host = "127.0.0.1:" + port;
const url = "http://" + host;
let dadId = 0,
  momId = 1,
  list = scenes(),
  s,
  index = 0;
function jump(i) {
  index = i;
  s = structuredClone(list[i].state);
  s.id = randomUUID();
  if (s.deadline !== null) s.deadline += Date.now();
  send();
}
function view(actor) {
  const { photos, deck, hidden, answers, prizes, ...rest } = s;
  const v: any = {
    ...rest,
    ...wallet(s),
    actor,
    online: [true, true, true],
    links: [null, null],
    now: Date.now(),
    cleaned: s.stage === "CLOSED",
  };
  if (actor === "mc")
    Object.assign(v, {
      files: photos,
      locked: !!answers.length,
      ips: ["127.0.0.1"],
      lan: "127.0.0.1",
      tv: "preview",
      titleReady: true,
      prizes,
    });
  if (typeof actor === "number")
    v.awards = s.awards.filter((a) => a.owner === actor || a.owner === 2);
  if (s.stage === "QUIZ" && s.phase !== "WAIT" && typeof actor === "string") {
    const f = photos["q" + s.photo];
    v.image = f.id;
    if (actor === "mc") v.answer = f.answer;
  }
  if (s.stage === "WORD") Object.assign(v, wordView(s, actor));
  if (s.stage === "BOX" && s.phase === "DONE") v.boxes = prizes;
  if (s.stage === "MEMORY")
    v.cards = deck.map((k, i) =>
      actor === "mc" ||
      ["PREVIEW", "HINT", "DONE"].includes(s.phase) ||
      s.open.includes(i) ||
      s.found.includes(i)
        ? photos["m" + k].id
        : null,
    );
  return v;
}
function send() {
  for (const c of io.sockets.sockets.values())
    c.emit("snapshot", view(c.data.actor));
}
jump(0);
app.use((req, res, next) => {
  if (
    req.headers.host !== host ||
    (req.headers.origin && req.headers.origin !== url)
  )
    return res.sendStatus(403);
  res.set("Cache-Control", "no-store");
  next();
});
app.get("/", (_, r) => r.sendFile(resolve("preview/index.html")));
app.get(["/mc", "/tv", "/dad", "/mom"], (_, r) =>
  r.sendFile(resolve("preview/dist/index.html")),
);
app.use(express.static("preview/dist"));
app.post(["/api/login", "/api/tv"], (_, r) => r.json({}));
app.get("/api/rooms/:id/choices", (_, r) => r.json({ answers: s.answers }));
app.delete("/api/rooms/:id/media", (_, r) => r.json({}));
app.post("/api/rooms", (_, r) => {
  jump(0);
  r.json({});
});
app.get("/api/media/:id", (req, r) => {
  const i = Number(req.params.id);
  r.type("svg").send(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="hsl(' +
      i * 47 +
      ' 78% 86%)"/><text x="100" y="137" text-anchor="middle" font-size="110">' +
      Array.from("🎅🦌🎄🎁⛄🔔⭐🍪🐻🐰🐱🐧🍎🍇🍋🍓🥝🍒🍉🍊")[i] +
      "</text></svg>",
  );
});
app.use("/api", (_, r) =>
  r
    .status(400)
    .json({ error: "테스트에서는 샘플 사진과 가상 기기를 사용합니다." }),
);
app.get("/state", (_, r) =>
  r.json({
    index,
    dadId,
    momId,
    stage: s.stage,
    items: list.map(({ stage, name }) => ({ stage, name })),
  }),
);
app.post("/jump", express.json(), (req, r) => {
  const { i, dad, mom } = req.body;
  if (
    !Number.isInteger(i) ||
    !list[i] ||
    dad === mom ||
    ![dad, mom].every((n) => [0, 1, 2, 3].includes(n))
  )
    return r.sendStatus(400);
  dadId = dad;
  momId = mom;
  list = scenes(dad, mom);
  jump(i);
  r.json({});
});
function tick() {
  if (s.deadline && Date.now() >= s.deadline) {
    play(s, "clock", "tick", null);
    send();
  }
}
setInterval(tick, 100);
io.on("connection", (c) => {
  const actor = new Map<string, any>([
    ["mc", "mc"],
    ["tv", "tv"],
    ["dad", 0],
    ["mom", 1],
  ]).get(c.handshake.auth.role);
  if (actor === undefined) return c.disconnect();
  c.data.actor = actor;
  c.emit("snapshot", view(actor));
  c.on("command", (cmd, ack) => {
    if (typeof ack !== "function") return;
    try {
      tick();
      if (cmd.roomId !== s.id || cmd.roundId !== s.roundId)
        return ack({ ok: false, code: "STALE" });
      play(s, actor, cmd.action, cmd.payload);
      s.revision++;
      send();
      ack({ ok: true });
    } catch (e) {
      ack({ ok: false, code: e.message });
    }
  });
});
http.listen(port, "127.0.0.1", () => {
  console.log("Santa TEST " + url);
  if (process.argv.includes("--open"))
    execFile("rundll32.exe", ["url.dll,FileProtocolHandler", url]);
});
