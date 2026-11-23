const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
let server, browser;
async function main() {
  server = require("../server/app").listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.url().startsWith(base) && r.status() >= 400)
      errors.push(`${r.status()} ${r.url()}`);
  });
  await fs.mkdir("output/qa", { recursive: true });
  for (const width of [1920, 1440, 1024, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await page.locator(".card").first().waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Overflow ${width}`,
    );
    await expect(page.locator(".hero-art img")).toBeVisible();
    if (width <= 1200) {
      await page.locator("#menuToggle").click();
      await expect(page.locator("#mainNav")).toBeVisible();
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.body).overflow),
        "hidden",
      );
      await page.getByRole("button", { name: "Закрыть меню" }).click();
      await expect(page.locator("#mainNav")).toBeHidden();
      assert.notEqual(
        await page.evaluate(() => getComputedStyle(document.body).overflow),
        "hidden",
      );
    }
    await page.keyboard.press("Control+k");
    await expect(page.locator("#searchDialog")).toBeVisible();
    await page.locator("#globalSearch").fill("Касым");
    await expect(page.locator(".search-item").first()).toBeVisible();
    await page.locator("#globalSearch").press("ArrowDown");
    assert.equal(
      await page.evaluate(() =>
        document.activeElement.classList.contains("search-item"),
      ),
      true,
    );
    await page.keyboard.press("Escape");
    await expect(page.locator("#searchDialog")).not.toBeVisible();
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: `output/qa/premium-home-${width}.png` });
  }
  await page.route("**/data/museum.json", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });
  await page.goto(base + "/catalog.html?type=eras");
  await expect(page.locator(".skeleton").first()).toBeVisible();
  await expect(page.locator(".card").first()).toBeVisible();
  await page.unrouteAll();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base);
  await page.locator(".card").first().waitFor();
  assert.equal(
    await page
      .locator(".hero-art img")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  assert.equal(
    await page
      .locator(".card")
      .first()
      .evaluate((el) => getComputedStyle(el).opacity),
    "1",
  );
  await page.evaluate(async () => {
    const { toast } = await import("/js/ui.js");
    toast("Test notification");
  });
  await expect(page.locator("#toast")).toBeVisible();
  await page.getByRole("button", { name: "Закрыть уведомление" }).click();
  assert.equal(
    await page
      .locator("#toast")
      .evaluate((el) => el.classList.contains("show")),
    false,
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const path of [
    "/timeline.html",
    "/map.html",
    "/detail.html?type=persons&slug=kasym",
    "/routes.html",
    "/login.html",
  ]) {
    await page.goto(base + path);
    await page.waitForTimeout(800);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Overflow " + path,
    );
    await page.screenshot({
      path:
        "output/qa/premium-" +
        path.split("?")[0].replaceAll("/", "").replace(".html", "") +
        "-375.png",
    });
  }
  assert.deepEqual(errors, []);
  console.log(
    "Premium UX: five widths, menu, scroll lock, keyboard search, skeletons, reduced motion, toast and page assets passed.",
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    if (server) await new Promise((resolve) => server.close(resolve));
  });
