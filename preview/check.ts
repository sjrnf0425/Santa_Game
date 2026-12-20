import { chromium } from "playwright";
import assert from "node:assert/strict";
import "./server.ts";
let b;
try {
  b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({ viewport: { width: 1536, height: 900 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:4180/");
  await p.waitForTimeout(1200);
  const frames = p.frames().slice(1);
  assert.equal(frames.length, 4);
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
