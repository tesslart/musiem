const { chromium } = require("@playwright/test");
const assert = require("node:assert/strict");
async function run() {
  const server = require("../server/app").listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  let browser;
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    for (const width of [1920, 1440, 1024, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const button = page.locator("#menuToggle");
      assert.equal(
        await button.isVisible(),
        width <= 1200,
        `Toggle visibility at ${width}`,
      );
      if (width <= 1200) {
        await page.locator("#mainNav").waitFor({ state: "hidden" });
        assert.equal(await page.locator("#mainNav").isVisible(), false);
        await button.click();
        await page.locator("#mainNav").waitFor({ state: "visible" });
        assert.equal(await page.locator("#mainNav").isVisible(), true);
        assert.equal(await button.getAttribute("aria-expanded"), "true");
        await page.keyboard.press("Escape");
        await page.locator("#mainNav").waitFor({ state: "hidden" });
        assert.equal(await page.locator("#mainNav").isVisible(), false);
        await button.click();
        await page
          .locator(".menu-overlay")
          .click({ position: { x: 10, y: 200 } });
        await page.locator("#mainNav").waitFor({ state: "hidden" });
        assert.equal(await page.locator("#mainNav").isVisible(), false);
      }
    }
    await page.locator("#menuToggle").click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("#mainNav").waitFor({ state: "visible" });
    assert.equal(await page.locator("#menuToggle").isVisible(), false);
    assert.equal(await page.locator("#mainNav").isVisible(), true);
    assert.equal(
      await page.locator("#menuToggle").getAttribute("aria-expanded"),
      "false",
    );
    console.log("Menu verified at 1920, 1440, 1024, 768 and 375 px.");
  } finally {
    if (browser) await browser.close();
    await new Promise((r) => server.close(r));
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
