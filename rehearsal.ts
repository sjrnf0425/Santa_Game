import { io } from "socket.io-client";
import { chromium } from "playwright";
import { start } from "./server/index.ts";
import sharp from "sharp";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
let now = Date.now(),
  dir = mkdtempSync(join(tmpdir(), "santa-"));
let latestAddress = "";
let app = start(
  49173,
  dir,
  () => now,
  (n) => n - 1,
  (address) => {
    latestAddress = address;
  },
);
let browser, mc, tv, dad, mom;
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
  tv = await page(1280, 720);
  dad = await page(320, 640);
  mom = await page(390, 800);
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
  let ip = await mc.locator("nav select").inputValue();
  let invite = () =>
    mc.request.post(api + "/invites", { data: { ip, slot: 0 } });
  assert.equal((await invite()).status(), 400);
  let tvUrl;
  await mc.evaluate(() => {
    window.open = (url) => (window.tvUrl = url);
  });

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
  await host("TV 열기");
  tvUrl = await mc.evaluate(() => window.tvUrl);
  await tv.goto(tvUrl);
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
  let urls = [];
  mc.on("response", async (r) => {
    if (r.url().endsWith("/invites") && r.ok()) urls.push((await r.json()).url);
  });
  await host("시작");
  await tv.locator(".qr").nth(1).waitFor();
  await fit(tv);
  let original = urls[0];
  const redeem = (url) =>
    dad.request.post(url.split("/join")[0] + "/api/join", {
      data: { token: url.split("#")[1] },
    });
  let expiring = (await (await invite()).json()).url;
  assert.equal((await redeem(original)).status(), 400);
  await tick(301);
  assert.equal((await redeem(expiring)).status(), 400);
  let fresh = [
    (await (await invite()).json()).url,
    (
      await (
        await mc.request.post(api + "/invites", { data: { ip, slot: 1 } })
      ).json()
    ).url,
  ];
  urls = fresh;
  for (let [i, page] of [dad, mom].entries()) {
    await page.goto(urls[i]);
    await click(page, "맞아요 · 준비 완료");
    await fit(page);
    assert.equal(
      (
        await page.request.post(urls[i].split("/join")[0] + "/api/join", {
          data: { token: urls[i].split("#")[1] },
        })
      ).status(),
      400,
    );
  }
  for (const page of [mc, tv, dad, mom]) {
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
      assert.equal((await page.request.get(api + "/choices")).status(), 403);
  }
  console.log("pair, restricted answers and Korean font OK");
  const peers = await Promise.all(
    [dad, mom].map(async (page, i) => {
      const { value } = (await page.context().cookies()).find(
        (c) => c.name === "seat",
      );
      const c = io(new URL(urls[i]).origin, {
        forceNew: true,
        transports: ["websocket"],
        extraHeaders: { Cookie: "seat=" + value },
        reconnection: false,
      });
      const peer = { c, state: null };
      c.on("snapshot", (v) => (peer.state = v));
      await new Promise((r) => c.once("snapshot", r));
      assert.equal(peer.state.actor, i);
      return peer;
    }),
  );
  await dad.setViewportSize({ width: 640, height: 320 });
  await fit(dad);
  await dad.setViewportSize({ width: 320, height: 640 });
  await host("캐릭터 선택 시작");
  await see(tv, "오늘의 주인공");
  assert.equal(await heard("intro"), 1);
  await fit(tv);
  assert(
    await mom.getByRole("button", { name: "곰", exact: true }).isDisabled(),
  );
  assert(
    await mc.getByRole("button", { name: "곰", exact: true }).isDisabled(),
  );
  await see(dad, "아빠 차례예요");
  await click(dad, "곰");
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
  await wait(780);
  await see(mom, "엄마 차례예요");
  await click(mom, "토끼");
  assert.equal(await mc.locator(".animal-grid .pop").count(), 1);
  assert.equal(await mc.locator(".animal-grid .chosen").count(), 2);
  assert.equal(await heard("intro"), 1);
  console.log("title, transition and character selection OK");
  await host("연습 시작");
  await click(dad, "정답!");
  await click(mom, "정답!");
  await host("본게임 시작");
  await host("엄마 먼저");
  await fit(tv);
  await fit(dad);
  const misses = process.argv.includes("--miss");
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
  assert.equal(await dad.locator(".boxes button").count(), 9);
  assert(!("prizes" in peers[0].state));
  await see(mc, "30,000원");
  for (let i = 0; i < 6; i++) {
    let a = i % 2 ? dad : mom;
    await a
      .locator(".boxes button")
      .nth(misses && i === 0 ? 0 : i + 3)
      .click();
    await click(a, "상자 열기");
  }
  await wait(650);
  assert.equal(await tv.locator(".unclaimed").count(), 3);
  assert.equal(await tv.locator(".box-owner").count(), 6);
  assert.equal(await tv.locator(".empty-prize").count(), 2);
  assert.equal(await heard("empty"), misses ? 1 : 0);
  await fit(tv);
  await fit(dad);
  await capture(tv, "box-result");
  await capture(dad, "box-phone");
  await next();
  for (let i = 0; i < 10; i++) {
    await host("문제 열기");
    await see(tv, "버저를 누르세요");
    if (!i) {
      await host("예비 사진 교체");
      await see(tv, "버저를 누르세요");
      assert(!(await dad.locator("body").innerText()).includes("answer"));
      await click(mom, "정답!");
      await tick(5);
      await host("오답");
      await host("확정");
      await click(dad, "정답!");
      await host("오답");
      await host("확정");
      await see(tv, "버저를 누르세요");
      assert(!("answer" in peers[1].state));
      assert(await mom.getByRole("button", { name: "정답!" }).isEnabled());
    }
    if (i === 2 && misses) {
      mc.once("dialog", (d) => d.accept());
      await host("두 분 포기 · 다음으로");
      await see(mc, "4 / 10");
      continue;
    }
    if (i === 1) {
      await wait(80);
      const { id, windowId, roundId, revision } = peers[0].state;
      assert(
        !(
          "answer" in peers[0].state ||
          "photos" in peers[0].state ||
          "answers" in peers[0].state ||
          "image" in peers[0].state
        ),
      );
      const buzz = (n) => ({
        roomId: id,
        windowId,
        roundId,
        revision,
        action: "buzz",
        cmdId: "simultaneous-" + n,
      });
      const emit = (n) =>
        peers[n % 2].c.timeout(3000).emitWithAck("command", buzz(n));
      const acks = await Promise.all(
        Array.from({ length: 22 }, (_, n) => emit(n)),
      );
      assert.equal(acks.filter((a) => a.ok).length, 1);
      const win = acks.findIndex((a) => a.ok);
      assert.deepEqual(await emit(win), acks[win]);
      console.log("simultaneous buzz and replay OK");
    } else await click(dad, "정답!");
    await host("정답");
    await host("확정");
    await next();
  }
  peers.forEach(({ c }) => c.disconnect());
  assert.equal(await heard("music"), 1);
  for (const name of ["buzz", "gift", "jackpot", "wrong", "retry", "right"])
    assert((await heard(name)) > 0, name);
  console.log("quiz and audio OK");
  for (let q = 0; q < 5; q++) {
    await see(tv, "산타의 단어 맞추기");
    await see(tv, q + 1 + " / 5");
    const answer = ["크리스마스 트리", "눈사람", "루돌프", "케이크", "캐롤"][q];
    await see(mc, "MC 전용 정답 · " + answer);
    for (const page of [dad, mom, tv]) {
      assert.equal(await page.locator(".clue-grid button").count(), 10);
      assert(!(await page.locator("body").innerText()).includes(answer));
    }
    const chooser = q % 2 ? mom : dad;
    await chooser.locator(".clue-grid button").nth(4).click();
    await tv.locator(".uncovered").waitFor();
    assert.equal(await tv.locator(".uncovered").count(), 1);
    if (!q) {
      await click(dad, "정답!");
      await host("오답");
      await host("확정");
      await see(tv, "엄마만 버저를 눌러 주세요");
      assert(await dad.locator(".word-buzz").isDisabled());
      assert(await mom.locator(".word-buzz").isEnabled());
      assert.equal(await mom.locator(".clue-grid button:enabled").count(), 0);
      await click(mom, "정답!");
      await host("오답");
      await host("확정");
      for (let k = 1; k < 6; k++)
        await (k % 2 ? mom : dad)
          .locator(".clue-grid button")
          .nth((4 + k) % 10)
          .click();
      assert.equal(await tv.locator(".uncovered").count(), 6);
      await fit(tv);
    }
    await click(chooser, "정답!");
    await host("정답");
    await host("확정");
    await see(tv, answer + " ·");
    await next();
  }
  console.log("word clues and open buzzer OK");
  await host("기억력 게임 준비");
  await host("10초 미리보기");
  await fit(tv);
  const media = await tv.locator(".cards img").first().getAttribute("src");
  for (const page of [tv, dad, mom]) {
    assert.equal(await page.getByText("카드 섞기").count(), 0);
  }
  const shuffleCards = async () => {
    const screens = [mc, tv, dad, mom];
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
  for (const page of [mc, dad, mom])
    assert.deepEqual(await order(page), shuffled);
  await tv.setViewportSize({ width: 1920, height: 1080 });
  await fit(tv);
  await tick(10);
  await wait(300);
  await see(tv, "16 / 16");
  assert.deepEqual(await order(mc), shuffled);
  await shuffleCards();
  assert.notDeepEqual(await order(mc), shuffled);
  assert.equal((await order(mc)).length, 16);
  for (const page of [tv, dad, mom]) assert.deepEqual(await order(page), []);
  for (let attempt = 0; attempt < (misses ? 16 : 8); attempt++) {
    const i = misses && attempt > 0 ? Math.max(1, attempt - 8) : attempt;
    let [a, b] = attempt % 2 ? [mom, dad] : [dad, mom];
    if (i === 5) {
      await host("힌트 보기 · 3초");
      await see(tv, "전체 힌트");
      assert.equal(await tv.locator(".cards .revealed").count(), 16);
      await tick(3);
      await wait(300);
    }
    await a.locator(".cards button").nth(i).click();
    await wait(100);
    if (i === 0) {
      let card = await dad.locator(".cards img").first().getAttribute("src");
      await dad.reload();
      await see(mc, "재개");
      await see(dad, "일시정지");
      app.close();
      await wait(250);
      app = start(
        49173,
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
      await mc.evaluate(() => {
        window.open = (url) => (window.tvUrl = url);
      });
      await mc.locator("nav button").first().click();
      await tv.goto(await mc.evaluate(() => window.tvUrl));
      await tv.waitForFunction(
        () => !location.hash && document.body.innerText.includes("일시정지"),
      );
      await dad.reload();
      await mom.reload();
      await see(dad, "일시정지");
      await see(mom, "일시정지");
      await see(tv, "일시정지");
      assert.equal(
        await dad.locator(".cards img").first().getAttribute("src"),
        card,
      );
      await see(mc, "아빠 ●");
      await see(mc, "엄마 ●");
      await see(mc, "TV 열기 ✓");
      await host("재개");
      await see(mc, "카드를 고르세요");
      await mc.locator(".alert").waitFor({ state: "hidden" });
    }
    await b.locator(".cards button").nth(i).locator(".revealed").waitFor();
    await b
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
      await capture(dad, "phone");
      assert(
        await dad
          .locator(".cards")
          .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
      );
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
    for (const page of [tv, mc, mom, dad]) {
      const count = (page === mom || page === dad ? 1 : 2) + (misses ? 1 : 0);
      assert.equal(await page.locator(".team-result .cast img").count(), count);
      assert.equal(
        await page.locator(".verdict").getAttribute("alt"),
        misses ? "실패" : "승리",
      );
      assert.equal(await page.locator(".mind-boxes,.record").count(), 0);
      await see(page, misses ? "공동 상금 20,000원" : "공동 상금 60,000원");
    }
    await fit(tv);
    await fit(dad);
    await capture(tv, sport + "-tv");
    await capture(dad, sport + "-phone");
  }
  for (let i = 0; i < 5; i++) {
    await host("딸 모드 전환");
    await host(misses ? "🎁 4" : "🎁 1");
    await host("숨기기 확정");
    await tick(20);
    let a = i % 2 ? mom : dad;
    await click(a, "🎁 1");
    await click(a, "🎁 2");
    assert.equal(await a.locator(".mind-boxes [aria-pressed=true]").count(), 2);
    if (!i) await capture(a, "mind-pick");
    await click(a, "두 칸 확정");
    if (i === 4) await verifyResult("mind");
    await next();
  }
  await host(misses ? "부모님 먼저" : "딸 먼저");
  for (let i = 0; i < 14; i++) {
    await host(i === 13 ? "2점" : "1점");
    await host("확정");
    if (!i) {
      for (const page of [mom, dad, tv])
        assert.equal(
          await page.getByRole("button", { name: /다음 투구|재투구/ }).count(),
          0,
        );
      await host("재투구");
      await host("1점");
      await host("확정");
    }
    await host("다음 투구");
  }
  await verifyResult("shot");
  await next();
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
    let a = i % 2 ? mom : dad;
    await a.getByRole("button", { name: i < 2 ? /^B ·/ : /^A ·/ }).click();
    await click(a, "확정");
    if (i < 2) await see(tv, "딸 B · 부모님 B · 일치");
    if (i === 6) {
      await see(tv, "7문제 중");
      await tv.locator(".team-result .verdict").waitFor();
    }
    await next();
  }
  await see(tv, misses ? "390,000원" : "495,000원");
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
  assert.equal(await dad.locator(".winner i").count(), 1);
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
  console.log(misses ? "390000 OK" : "495000 OK");
} catch (e) {
  for (let a of [mc, tv, dad, mom])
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
