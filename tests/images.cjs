// Read-only browser audit of the real catalog; no users or records are modified.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { chromium } = require("@playwright/test");
let server, browser;
async function imagesReady(page) {
  const images = page.locator('img:not([class*="leaflet-"])');
  for (let i = 0; i < (await images.count()); i++)
    await images
      .nth(i)
      .evaluate((el) =>
        el.scrollIntoView({ behavior: "instant", block: "center" }),
      );
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('img:not([class*="leaflet-"])')).every(
      (img) => img.complete && img.naturalWidth > 0,
    ),
  );
  assert.equal(
    await images.evaluateAll(
      (rows) => rows.filter((img) => !img.alt.trim()).length,
    ),
    0,
    "Every image has alt text",
  );
}
async function main() {
  server = require("../server/app").listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await fs.mkdir("output/qa", { recursive: true });
  for (const type of ["eras", "persons", "events", "exhibits", "locations"]) {
    const museum = await (await fetch(`${base}/data/museum.json`)).json();
    const rows = museum[type];
    assert.ok(
      rows.every(
        (row) =>
          row.image_url &&
          row.image_alt &&
          row.image_source &&
          row.image_license,
      ),
      type + " metadata",
    );
    for (let offset = 0; offset < rows.length; offset += 12) {
      await page.goto(`${base}/catalog.html?type=${type}`);
      await page.waitForSelector(".card");
      for (let step = 0; step < offset / 12; step++) {
        await page.locator("#next").click();
        await page.waitForSelector(".card");
      }
      await imagesReady(page);
    }
    await page.goto(`${base}/detail.html?type=${type}&slug=${rows[0].slug}`);
    await page.waitForSelector(".detail-cover");
    await imagesReady(page);
    console.log("Images loaded:", type, rows.length);
  }
  for (const url of [
    "/",
    "/timeline.html",
    "/routes.html",
    "/routes.html?slug=silk-road",
    "/map.html",
    "/images.html",
  ]) {
    console.log("Checking images:", url);
    await page.goto(base + url);
    await page.waitForSelector(
      ".card, .timeline-item, .route-card, .route-points, #mapPlaces .panel",
    );
    await imagesReady(page);
    if (url === "/") {
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: "output/qa/home-images-1440.png" });
    }
  }
  await page.goto(base + "/khans.html");
  await page.waitForSelector(".card");
  await imagesReady(page);
  await page.screenshot({
    path: "output/qa/khans-images-1440.png",
    fullPage: true,
  });
  await page.route("**/assets/images/khans/**", (route) => route.abort());
  await page.route("**/assets/images/persons/**", (route) => route.abort());
  await page.reload();
  await page.waitForSelector(".card");
  await imagesReady(page);
  assert.ok(
    (await page.locator("img[data-fallback-applied]").count()) > 0,
    "Broken images use local fallback",
  );
  await page.unrouteAll();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(base + "/");
  await page.waitForSelector(".card");
  await imagesReady(page);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "No mobile overflow",
  );
  await page.screenshot({
    path: "output/qa/home-images-375.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    "Catalog, detail, timeline, routes, map, mobile and forced fallback checks passed.",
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
