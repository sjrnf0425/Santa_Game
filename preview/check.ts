import { chromium } from "playwright";
import assert from "node:assert/strict";
process.env.SANTA_PREVIEW_PORT = "49174";
await import("./server.ts");
let b;
try {
  b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({ viewport: { width: 1536, height: 900 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.starts = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      if (this.context.state === "running") window.starts.push(args[1]);
    };
  });
  await p.goto("http://127.0.0.1:49174/");
  await p.waitForTimeout(1200);
  const frames = p.frames().slice(1);
  assert.equal(frames.length, 4);
  const mc = frames.find((f) => f.url().endsWith("/mc"));
  const {
    finale: [offset],
  } = await (await p.request.get("http://127.0.0.1:49174/cues.json")).json();
  await p.locator("#stage").focus();
  await p.keyboard.press("End");
  await p.keyboard.press("ArrowUp");
  await p.selectOption("#stage", "RESULT");
  await mc.waitForFunction((x) => window.starts.includes(x), offset, {
    timeout: 5000,
  });
  const count = await mc.evaluate(
    (x) => window.starts.filter((v) => v === x).length,
    offset,
  );
  await p.locator("#reset").click();
  await mc.waitForFunction(
    ([x, n]) => window.starts.filter((v) => v === x).length === n + 1,
    [offset, count],
    { timeout: 3000 },
  );
  console.log("Finale and replay audio OK");
  const wait = (ms) => p.waitForTimeout(ms);
  for (const g of await p
    .locator("#stage option")
    .evaluateAll((els) => els.map((el) => el.value))) {
    await p.selectOption("#stage", g);
    await p.waitForFunction(
      (g) => document.querySelector("#stage").value === g,
      g,
    );
    await wait(220);
    for (const name of await p.locator("nav button").allTextContents()) {
      await p.locator("nav button").getByText(name, { exact: true }).click();
      await wait(130);
      if (
        process.env.SANTA_PREVIEW &&
        ["엄마 차례", "6칸 공개", "점수 확인"].includes(name)
      ) {
        await wait(700);
        await p.screenshot({
          path: process.env.SANTA_PREVIEW + "/" + g + ".png",
        });
      }
      if (g === "WORD" && name === "엄마 우선권") {
        assert(
          await p
            .frameLocator('[title="아빠 휴대폰"]')
            .locator(".word-buzz")
            .isDisabled(),
        );
        assert(
          await p
            .frameLocator('[title="엄마 휴대폰"]')
            .locator(".word-buzz")
            .isEnabled(),
        );
        if (process.env.SANTA_PREVIEW)
          await p.screenshot({
            path: process.env.SANTA_PREVIEW + "/Word-Priority.png",
          });
      }
      if (["SHOT", "PREDICT"].includes(g) && ["승리", "실패"].includes(name)) {
        console.log(g, name, "checking");
        for (const f of frames) {
          await f
            .locator('.team-result .verdict[alt="' + name + '"]')
            .waitFor({ timeout: 3000 });
          assert.equal(
            await f.locator(".cast figure").count(),
            (f.url().endsWith("/play") ? 1 : 2) + Number(name === "실패"),
          );
          assert.match(
            await f.locator(".team-result strong").innerText(),
            name === "승리" ? /60,000/ : /20,000/,
          );
        }
      }
      if (g === "MIND" && name === "실패" && process.env.SANTA_PREVIEW)
        await p.screenshot({ path: process.env.SANTA_PREVIEW + "/test.png" });
    }
    console.log(
      g,
      ...(await Promise.all(
        frames.map(async (f) =>
          (await f.locator("body").innerText())
            .slice(-18)
            .replaceAll("\n", " "),
        ),
      )),
    );
  }
  assert.deepEqual([...new Set(errors)], []);
  await p.selectOption("#stage", "BOX");
  await p
    .frameLocator('[title="MC 진행석"]')
    .getByText("아빠 먼저")
    .click({ timeout: 3000 });
  await p
    .frameLocator('[title="아빠 휴대폰"]')
    .locator(".boxes button:enabled")
    .first()
    .click({ timeout: 3000 });
  await p
    .frameLocator('[title="아빠 휴대폰"]')
    .getByText("상자 열기", { exact: true })
    .click({ timeout: 3000 });
  await p
    .frameLocator('[title="TV 공개 화면"]')
    .getByText("1 / 6회")
    .waitFor({ timeout: 3000 });
  console.log(
    await p.frameLocator('[title="TV 공개 화면"]').locator("body").innerText(),
  );
  await b.close();
  process.exit(0);
} catch (e) {
  console.error(e);
  await b?.close();
  process.exit(1);
}
