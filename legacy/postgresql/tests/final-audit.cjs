// Read-only publication audit against a running server. No public data writes.
const { chromium } = require("@playwright/test");
const assert = require("node:assert/strict");
const base = process.env.AUDIT_BASE || "http://localhost:3000";

async function main() {
  let details = 0;
  for (const type of ["eras", "persons", "events", "exhibits", "locations"]) {
    for (let offset = 0; ; offset += 100) {
      const response = await fetch(
        `${base}/api/content/${type}?limit=100&offset=${offset}`,
      );
      assert.equal(response.status, 200);
      const rows = await response.json();
      for (const row of rows) {
        const detail = await fetch(`${base}/api/content/${type}/${row.slug}`);
        assert.equal(detail.status, 200, `${type}/${row.slug}`);
        const data = await detail.json();
        assert.equal(data.slug, row.slug);
        details++;
      }
      if (rows.length < 100) break;
    }
  }
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage();
    const errors = [],
      links = new Set();
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error")
        errors.push(`${message.text()} ${message.location().url}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 400)
        errors.push(`${response.status()} ${response.url()}`);
    });
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of [
        "/",
        "/khans.html",
        "/catalog.html?type=eras",
        "/catalog.html?type=persons",
        "/catalog.html?type=events",
        "/catalog.html?type=exhibits",
        "/catalog.html?type=locations",
        "/detail.html?type=persons&slug=kerei-khan",
        "/timeline.html",
        "/map.html",
        "/quiz.html",
        "/routes.html",
        "/routes.html?slug=silk-road",
        "/images.html",
        "/login.html",
      ]) {
        await page.goto(base + path);
        await page.waitForLoadState("networkidle");
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          `Overflow ${width} ${path}`,
        );
        for (const href of await page
          .locator("a[href]")
          .evaluateAll((nodes) => nodes.map((node) => node.href))) {
          if (href.startsWith(base)) links.add(href.split("#")[0]);
        }
      }
    }
    for (const href of links) {
      const response = await fetch(href);
      assert.equal(response.status, 200, href);
    }
    assert.deepEqual(
      [...new Set(errors)],
      [],
      "Browser console, script or HTTP errors",
    );
    console.log(
      `Final audit: ${details} detail APIs, ${links.size} internal links, desktop/mobile pages and browser console passed.`,
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
