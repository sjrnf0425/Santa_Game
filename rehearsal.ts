import { io } from "socket.io-client";
import { chromium } from "playwright";
import { start } from "./server/index.ts";
import sharp from "sharp";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const misses = process.argv.includes("--miss");
const port = misses ? 49175 : 49173;
let now = Date.now(),
  dir = mkdtempSync(join(tmpdir(), "santa-"));
let latestAddress = "";
let app = start(
  port,
  dir,
  () => now,
  (n) => n - 1,
  (address) => {
    latestAddress = address;
  },
);
let browser, mc, tv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tick = async (n) => {
  now += n * 1000;
  app.tick();
  await wait(120);
};
const click = async (page, name) => {
  await page.getByRole("button", { name, exact: true }).first().click();
  await wait(65);
};
const host = (name) => click(mc, name);
const see = (page, name) =>
  page.getByText(name, { exact: false }).first().waitFor();
const next = () => host("다음으로");
const fit = async (page) =>
  assert(
    await page.evaluate(
      () =>
        document.body.scrollWidth <= innerWidth &&
        document.body.scrollHeight <= innerHeight &&
        (!document.querySelector("article") ||
          document.querySelector("article").scrollWidth <=
            document.querySelector("article").clientWidth),
    ),
  );
try {
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--no-proxy-server"],
  });
  async function page(w, h) {
    let p = await browser.newPage({ viewport: { width: w, height: h } });
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => console.log(e.message));
    return p;
  }
  mc = await page(1400, 900);
  async function openScreen(width = 1280, height = 720) {
    const popup = mc.context().waitForEvent("page", { timeout: 8000 });
    await mc.getByRole("button", { name: /^TV 열기/ }).click();
    tv = await popup;
    tv.setDefaultTimeout(8000);
    await tv.setViewportSize({ width, height });
    await tv.waitForFunction(() => !!sessionStorage.tv);
    assert.notEqual(new URL(tv.url()).origin, new URL(mc.url()).origin);
  }
  // Observe actual Web Audio buffer starts, including across an MC reload.
  await mc.addInitScript(() => {
    window.started = [];
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      original.apply(this, args);
      window.started.push(this.loop ? "music" : args[1]);
    };
  });
  let created = mc.waitForResponse((r) => r.url().endsWith("/api/rooms"));
  await mc.goto(app.url);
  await see(mc, "게임 준비");
  const roomId = (await (await created).json()).roomId;
  // A browser with a live MC session may revisit the terminal link.
  await mc.goto("about:blank");
  await mc.goto(app.url);
  await see(mc, "게임 준비");
  // No cookie means no access with a consumed link.
  await mc.context().clearCookies();
  await mc.goto("about:blank");
  await mc.goto(app.url);
  await see(mc, "MC 주소가 만료");
  assert.equal(await mc.locator(".gallery").count(), 0);
  await host("터미널에 MC 주소 다시 표시");
  await see(mc, "터미널 맨 아래");
  assert(latestAddress && latestAddress !== app.url);
  await mc.goto(latestAddress);
  await see(mc, "게임 준비");
  assert(!new URL(mc.url()).hash);
  console.log("MC repeat login and session recovery OK");
  assert(await mc.getByRole("button", { name: "TV 열기" }).isDisabled());
  await host("소리 시작");
  await see(mc, "종소리 듣기");
  const ranges = await (
    await mc.request.get(new URL("/cues.json", app.url).href)
  ).json();
  const heard = async (name) =>
    mc.evaluate(
      (offset) => window.started.filter((x) => x === offset).length,
      name === "music" ? "music" : ranges[name][0],
    );
  assert.equal(await heard("music"), 1);
  await host("전체 음소거");
  await host("소리 켜기");
  await host("종소리 듣기");
  assert.equal(await heard("gift"), 1);
  let path = "/api/rooms/" + roomId;
  let api = new URL(path, app.url).href;
  for (const route of ["/join", "/play"])
    assert.equal(
      (await mc.request.get(new URL(route, app.url).href)).status(),
      404,
    );
  for (const endpoint of [new URL("/api/join", app.url).href, api + "/invites"])
    assert.equal((await mc.request.post(endpoint)).status(), 404);

  await mc.locator("summary").click();
  for (let q of await mc
    .locator("details button")
    .all()
    .then((a) => a.filter((_, i) => i % 2 === 0).slice(0, 7)))
    await q.click();
  await host("정답 7개 저장");
  const editButton = () => host("딸의 정답 수정");
  const choice = (row, column) =>
    mc.locator(".answer-row").nth(row).locator("button").nth(column);
  await editButton();
  await choice(0, 1).click();
  await host("취소");
  await editButton();
  assert.equal(await choice(0, 0).getAttribute("aria-pressed"), "true");
  await choice(0, 1).click();
  await host("변경 저장");
  await editButton();
  assert.equal(await choice(0, 1).getAttribute("aria-pressed"), "true");
  await host("취소");
  console.log("private answer save and cancel OK");
  let files = [];
  for (let i = 0; i < 20; i++)
    files.push({
      name: "answer" + i + ".png",
      mimeType: "image/png",
      buffer: await sharp(
        Buffer.from(
          '<svg width="160" height="160"><rect width="160" height="160" fill="rgb(' +
            i * 10 +
            ',80,40)"/><text x="35" y="90" font-size="54" fill="white">' +
            i +
            "</text></svg>",
        ),
      )
        .png()
        .toBuffer(),
    });
  await mc.locator("[multiple]").setInputFiles(files.slice(0, 12));
  await see(mc, "12 / 20장");
  await host("기억력 8");
  await mc.locator("[multiple]").setInputFiles(files.slice(12, 19));
  await see(mc, "19 / 20장");
  assert(
    await mc.getByRole("button", { name: "시작", exact: true }).isDisabled(),
  );
  const upload = (slot, file) =>
    mc.request.post(api + "/photos", {
      multipart: { kind: "m", slot: String(slot), file },
    });
  assert.equal((await upload(7, files[12])).status(), 400);
  assert.equal(
    (
      await upload(7, { ...files[12], buffer: Buffer.from("invalid") })
    ).status(),
    400,
  );
  assert.equal((await upload(8, files[19])).status(), 400);
  assert.equal(
    (
      await upload(7, { ...files[12], buffer: Buffer.alloc(10485761) })
    ).status(),
    400,
  );
  await mc.locator("[multiple]").setInputFiles(files.slice(19));
  await see(mc, "20 / 20장");
  const startButton = mc.getByRole("button", { name: "시작", exact: true });
  assert(await startButton.isDisabled());
  if (process.env.SANTA_PREVIEW)
    await mc.screenshot({ path: join(process.env.SANTA_PREVIEW, "setup.png") });
  await openScreen();
  await see(mc, "TV 타이틀 표시 완료");
  assert.equal(await tv.locator("article .title-board img").count(), 7);
  assert.equal(
    await tv.locator(".game-logo").getAttribute("alt"),
    "서경산타의 금고를 열어라!",
  );
  await fit(tv);
  if (process.env.SANTA_PREVIEW)
    await tv.screenshot({
      path: join(process.env.SANTA_PREVIEW, "new-title.png"),
    });
  await tv.reload();
  await tv.setViewportSize({ width: 1920, height: 1080 });
  await see(tv, "MC의 시작을 기다리고 있어요");
  await see(mc, "TV 타이틀 표시 완료");
  await tick(90);
  await fit(tv);
  await tv.setViewportSize({ width: 1280, height: 720 });
  assert.equal(await tv.locator(".animal-grid").count(), 0);
  assert.equal(await heard("intro"), 0);
  await host("시작");
  await see(tv, "아빠 차례");
  for (const page of [mc, tv]) {
    const font = await page.evaluate(async () => {
      const loaded = await document.fonts.load(
        '400 20px "Noto Sans KR"',
        "가족 게임",
      );
      await document.fonts.ready;
      const el = document.querySelector("h1");
      return [
        loaded.length,
        getComputedStyle(el).fontFamily,
        getComputedStyle(el).fontWeight,
      ];
    });
    assert(
      font[0] > 0 && font[1].includes("Noto Sans KR") && font[2] === "400",
    );
    if (page !== mc)
      assert.equal(
        (
          await page.request.get(new URL(path + "/choices", tv.url()).href)
        ).status(),
        403,
      );
  }
  console.log("MC only, restricted answers and Korean font OK");
  const peer = io(new URL(tv.url()).origin, {
    auth: { role: "tv", key: await tv.evaluate(() => sessionStorage.tv) },
    transports: ["websocket"],
    reconnection: false,
  });
  let publicState;
  peer.on("snapshot", (v) => (publicState = v));
  await new Promise((r) => peer.once("snapshot", r));
  assert.equal(publicState.actor, "tv");
  await see(tv, "오늘의 주인공");
  assert.equal(await heard("intro"), 1);
  await fit(tv);
  assert.equal(await tv.locator(".animal-grid button:enabled").count(), 0);
  assert(await mc.getByRole("button", { name: "본게임 시작" }).isDisabled());
  await host("곰");
  for (const page of [mc, tv])
    assert.equal(
      await page
        .locator(".animal-grid .a0")
        .evaluate((el) => getComputedStyle(el).animationName),
      "pick-pop",
    );
  if (process.env.SANTA_PREVIEW)
    await mc.screenshot({
      path: join(process.env.SANTA_PREVIEW, "selection.png"),
    });
  await mc.bringToFront();
  await mc.locator(".animal-grid .pop").waitFor({ state: "detached" });
  await see(tv, "엄마 차례");
  await host("토끼");
  assert.equal(await mc.locator(".animal-grid .pop").count(), 1);
  assert.equal(await mc.locator(".animal-grid .chosen").count(), 2);
  assert.equal(await heard("intro"), 1);
  console.log("title, transition and character selection OK");
  await host("본게임 시작");
  await host("엄마 먼저");
  await fit(tv);
  const capture = async (page, name) => {
    if (process.env.SANTA_PREVIEW)
      await page.screenshot({
        path: join(process.env.SANTA_PREVIEW, name + ".png"),
      });
  };
  await capture(tv, "tv-box");
  await capture(mc, "mc-box");
  assert.equal(await mc.locator(".boxes .secret").count(), 9);
  assert.equal(await tv.locator(".boxes .secret").count(), 0);
  assert.equal(await tv.locator(".boxes button:enabled").count(), 0);
  assert(!("prizes" in publicState));
  await see(mc, "30,000원");
  for (let i = 0; i < 6; i++) {
    await mc
      .locator(".boxes button")
      .nth(misses && i === 0 ? 0 : i + 3)
      .click();
    await host("상자 열기");
  }
  await wait(650);
  assert.equal(await tv.locator(".unclaimed").count(), 3);
  assert.equal(await tv.locator(".box-owner").count(), 6);
  assert.equal(await tv.locator(".empty-prize").count(), 2);
  assert.equal(await heard("empty"), misses ? 1 : 0);
  await fit(tv);
  await capture(tv, "box-result");
  await next();
  for (let i = 0; i < 10; i++) {
    await host("문제 열기");
    await see(tv, "먼저 정답을 외쳐 주세요!");
    if (!i) {
      await host("예비 사진 교체");
      await see(tv, "먼저 정답을 외쳐 주세요!");
      assert(!(await tv.locator("body").innerText()).includes("answer"));
      await host("엄마 지목");
      await tick(5);
      await host("오답");
      await host("확정");
      await host("아빠 지목");
      await host("오답");
      await host("확정");
      await see(tv, "먼저 정답을 외쳐 주세요!");
      assert(!("answer" in publicState));
      assert.equal(
        await mc.locator(".call-controls button:enabled").count(),
        2,
      );
    }
    if (i === 2 && misses) {
      mc.once("dialog", (d) => d.accept());
      await host("두 분 포기 · 다음으로");
      await see(mc, "4 / 10");
      continue;
    }
    if (i === 1) {
      assert(
        !(
          "answer" in publicState ||
          "answers" in publicState ||
          "photos" in publicState
        ),
      );
      const { id, roundId, revision } = publicState;
      const ack = await peer.timeout(3000).emitWithAck("command", {
        roomId: id,
        roundId,
        revision,
        action: "call",
        payload: 0,
        cmdId: "blocked-tv-call",
      });
      assert.equal(ack.ok, false);
    }
    await host("아빠 지목");
    await host("정답");
    await host("확정");
    await next();
  }
  peer.disconnect();
  assert.equal(await heard("music"), 1);
  for (const name of ["buzz", "gift", "jackpot", "wrong", "retry", "right"])
    assert((await heard(name)) > 0, name);
  console.log("quiz and audio OK");
  for (let q = 0; q < 5; q++) {
    await see(tv, "산타의 단어 맞추기");
    await see(tv, q + 1 + " / 5");
    const answer = ["크리스마스 트리", "눈사람", "루돌프", "케이크", "캐롤"][q];
    await see(mc, "MC 전용 정답 · " + answer);
    assert.equal(await tv.locator(".clue-grid button:disabled").count(), 10);
    assert(!(await tv.locator("body").innerText()).includes(answer));
    await mc.locator(".clue-grid button").nth(4).click();
    await tv.locator(".uncovered").waitFor();
    assert.equal(await tv.locator(".uncovered").count(), 1);
    if (!q) {
      await host("아빠 지목");
      await host("오답");
      await host("확정");
      await see(tv, "엄마 우선 답변 기회");
      assert(await mc.getByRole("button", { name: "아빠 지목" }).isDisabled());
      assert(await mc.getByRole("button", { name: "엄마 지목" }).isEnabled());
      assert.equal(await mc.locator(".clue-grid button:enabled").count(), 0);
      await host("엄마 지목");
      await host("오답");
      await host("확정");
      for (let k = 1; k < 6; k++)
        await mc
          .locator(".clue-grid button")
          .nth((4 + k) % 10)
          .click();
      assert.equal(await tv.locator(".uncovered").count(), 6);
      await fit(tv);
    }
    await host(q % 2 ? "엄마 지목" : "아빠 지목");
    await host("정답");
    await host("확정");
    await see(tv, answer + " ·");
    await next();
  }
  console.log("word clues and speaker priority OK");
  await host("기억력 게임 준비");
  await host("10초 미리보기");
  await fit(tv);
  const media = await tv.locator(".cards img").first().getAttribute("src");
  assert.equal(await tv.getByText("카드 섞기").count(), 0);
  const shuffleCards = async () => {
    const screens = [mc, tv];
    await host("카드 섞기");
    await Promise.all(
      screens.map((page) =>
        page.waitForFunction(() => {
          const cards = [...document.querySelectorAll(".cards button.moving")];
          if (cards.length !== 16) return false;
          const boxes = cards.map((el) => el.getBoundingClientRect());
          return boxes.every(
            (b) =>
              Math.abs(b.left - boxes[0].left) < 2 &&
              Math.abs(b.top - boxes[0].top) < 2,
          );
        }),
      ),
    );
    await Promise.all(
      screens.map((page) =>
        page.locator('.cards[aria-busy="false"]').waitFor(),
      ),
    );
  };
  await shuffleCards();
  const order = (page) =>
    page
      .locator(".cards img")
      .evaluateAll((imgs) => imgs.map((img) => img.getAttribute("src")));
  const shuffled = await order(tv);
  assert.equal(shuffled.length, 16);
  assert(!shuffled[0].endsWith(media));
  assert.deepEqual(await order(mc), shuffled);
  await tv.setViewportSize({ width: 1920, height: 1080 });
  await fit(tv);
  await tick(10);
  await wait(300);
  await see(tv, "16 / 16");
  assert.deepEqual(await order(mc), shuffled);
  await shuffleCards();
  assert.notDeepEqual(await order(mc), shuffled);
  assert.equal((await order(mc)).length, 16);
  assert.deepEqual(await order(tv), []);
  assert.equal(await tv.locator(".cards button:enabled").count(), 0);
  for (let attempt = 0; attempt < (misses ? 16 : 8); attempt++) {
    const i = misses && attempt > 0 ? Math.max(1, attempt - 8) : attempt;
    if (i === 5) {
      await host("힌트 보기 · 3초");
      await see(tv, "전체 힌트");
      assert.equal(await tv.locator(".cards .revealed").count(), 16);
      await tick(3);
      await wait(300);
    }
    await mc.locator(".cards button").nth(i).click();
    await wait(100);
    if (i === 0) {
      let card = await tv.locator(".cards img").first().getAttribute("src");
      await tv.reload();
      await see(mc, "재개");
      await see(tv, "일시정지");
      app.close();
      // Close stale reconnect loops before opening the saved room on the same port.
      await tv.close();
      await mc.goto("about:blank");
      app = start(
        port,
        dir,
        () => now,
        (n) => n - 1,
      );
      await mc.goto(app.url);
      await mc.waitForFunction(
        () =>
          !location.hash &&
          document.body.innerText.includes("재개") &&
          !document.body.innerText.includes("연결 복구 중"),
      );
      await openScreen(1920, 1080);
      await tv.waitForFunction(
        () => !location.hash && document.body.innerText.includes("일시정지"),
      );
      await see(tv, "일시정지");
      assert.equal(
        await tv.locator(".cards img").first().getAttribute("src"),
        card,
      );
      await see(mc, "TV 열기 ✓");
      await host("재개");
      await see(mc, "카드 번호를 말해 주세요");
      await mc.locator(".alert").waitFor({ state: "hidden" });
    }
    await tv.locator(".cards button").nth(i).locator(".revealed").waitFor();
    await mc
      .locator(".cards button")
      .nth(misses && i === 1 ? 10 : i + 8)
      .click();
    await wait(100);
    if (misses && i === 1) {
      await see(tv, "아쉬워요");
      let card = tv.locator(".turn-card").nth(1);
      const speed = () =>
        card.evaluate((el) => getComputedStyle(el).transitionDuration);
      assert.equal(await speed(), "0.52s");
      await tick(3);
      assert.equal(await speed(), "0.22s");
      await wait(300);
      assert.equal(await card.locator("img").count(), 0);
    }
    if (i === 3) {
      await wait(550);
      await capture(tv, "tv-cards");
      await capture(mc, "mc-cards");
    }
  }
  assert.equal(await tv.locator(".cards .revealed").count(), 16);
  await see(tv, misses ? "0 / 16" : "8 / 16");
  assert.equal(await tv.locator(".cards .missed").count(), misses ? 2 : 0);
  await fit(tv);
  await next();
  console.log("memory OK");
  async function verifyResult(sport) {
    await wait(600);
    for (const page of [tv, mc]) {
      const count = 2 + (misses ? 1 : 0);
      assert.equal(await page.locator(".team-result .cast img").count(), count);
      assert.equal(
        await page.locator(".verdict").getAttribute("alt"),
        misses ? "실패" : "승리",
      );
      assert.equal(await page.locator(".mind-boxes").count(), 0);
      await see(page, misses ? "공동 상금 30,000원" : "공동 상금 90,000원");
    }
    await fit(tv);
    await capture(tv, sport + "-tv");
    await capture(mc, sport + "-mc");
  }
  for (let i = 0; i < 5; i++) {
    await host("보물 숨기기");
    await host(misses ? "🎁 4" : "🎁 1");
    await host("숨기기 확정");
    await tick(20);
    assert.equal(await tv.locator(".mind-boxes button:enabled").count(), 0);
    await host("🎁 1");
    await host("🎁 2");
    assert.equal(
      await mc.locator(".mind-boxes [aria-pressed=true]").count(),
      2,
    );
    if (!i) await capture(mc, "mind-pick");
    await host("두 칸 확정");
    if (i === 4) await verifyResult("mind");
    await next();
  }
  await see(tv, "딸의 선택을 예측하라");
  for (let i = 0; i < 7; i++) {
    if (!i) {
      await tick(30);
      await editButton();
      assert.equal(await choice(0, 1).getAttribute("aria-pressed"), "true");
      await host("취소");
    }
    if (i === 1) {
      await editButton();
      assert(await choice(0, 0).isDisabled());
      await choice(1, 1).click();
      await host("변경 저장");
    }
    await mc.getByRole("button", { name: i < 2 ? /^B ·/ : /^A ·/ }).click();
    await host("확정");
    if (i < 2) await see(tv, "딸 B · 부모님 B · 일치");
    if (i === 6) {
      await see(tv, "7문제 중");
      await tv.locator(".team-result .verdict").waitFor();
    }
    await next();
  }
  await see(tv, misses ? "410,000원" : "495,000원");
  await see(
    mc,
    misses ? "결승 1승 1패 · 무승부" : "결승 2승 0패 · 부모님 우승",
  );
  await wait(630);
  await capture(tv, "tv-finale");
  const dancers = tv.locator(".payout-stage img");
  assert.equal(await dancers.count(), 4);
  assert(
    await dancers.evaluateAll((images) =>
      images.every((img) => img.naturalWidth > 0 && img.src.endsWith(".gif")),
    ),
  );
  assert.equal(await tv.locator(".party span").count(), 84);
  assert.equal(await mc.locator(".winner i").count(), 2);
  await fit(tv);
  mc.once("dialog", (d) => d.accept());
  assert.equal(await heard("finale"), 1);
  assert.equal(await heard("music"), 1);
  await host("종료 및 사진 삭제");
  assert.equal(await heard("finale"), 1);
  await see(mc, "삭제 완료");
  assert.equal(
    (await mc.request.get(new URL(media, app.url).href)).status(),
    403,
  );
  await mc.reload();
  await see(mc, "게임 준비");
  await see(mc, "지난 지급액");
  console.log(misses ? "410000 OK" : "495000 OK");
} catch (e) {
  for (let a of [mc, tv])
    if (a)
      console.log(
        (
          await a
            .locator("body")
            .innerText()
            .catch(() => "")
        ).slice(0, 280),
      );
  throw e;
} finally {
  await browser?.close();
  app.close();
  rmSync(dir, { recursive: true, force: true });
}
