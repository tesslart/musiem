// UI checks reuse the installed Edge; no browser download is required.
const { chromium } = require("@playwright/test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
require("dotenv").config();
const db = require("../server/config/database");
const crypto = require("node:crypto");
const { Pool } = require("pg");
const schema = `museum_browser_${crypto.randomBytes(8).toString("hex")}`;
const adminDb = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
      },
);
async function run() {
  let browser, server;
  const errors = [];
  try {
    await adminDb.query(`CREATE SCHEMA ${schema}`);
    db.options.options = `-c search_path=${schema}`;
    for (const file of [
      "schema.sql",
      "indexes.sql",
      "seed.sql",
      "migrations/002_museum.sql",
    ])
      await db.query(
        await fs.readFile(path.join(__dirname, "../database", file), "utf8"),
      );
    await require("../database/seedMuseum").seedMuseum(db);
    await require("../database/refineMuseum").refineMuseum(db);
    await require("../database/enrichMuseum").enrichMuseum(db);
    await require("../database/completeSources").completeSources(db);
    await db.query(
      await fs.readFile(
        path.join(__dirname, "../database/migrations/007_articles.sql"),
        "utf8",
      ),
    );
    await require("../database/expandMuseum").expandMuseum(db);
    for (const file of ["009_section_search.sql", "010_legacy_questions.sql"])
      await db.query(
        await fs.readFile(
          path.join(__dirname, "../database/migrations", file),
          "utf8",
        ),
      );
    await require("../database/addHistoricalEvents").addHistoricalEvents(db);
    await require("../database/applyImages").applyImages(db);
    server = require("../server/app").listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    await fs.mkdir(path.join(__dirname, "../output/qa"), { recursive: true });
    for (const width of [1920, 1440, 1024, 768, 375]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(base);
      await page.locator("#featured .card").first().waitFor();
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        `Homepage overflow at ${width}`,
      );
      if (width === 1440 || width === 375)
        await page.screenshot({
          path: path.join(__dirname, `../output/qa/home-${width}.png`),
          fullPage: true,
        });
    }
    await page.locator("#menuToggle").click();
    await page
      .locator("#mainNav")
      .getByRole("link", { name: "Ханы", exact: true })
      .click();
    await page.locator("#catalogGrid .card").first().waitFor();
    assert.equal(await page.locator("#catalogGrid .card").count(), 12);
    await page.getByRole("button", { name: "Далее →", exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector("#pageNumber").textContent === "Страница 2",
    );
    assert.equal(await page.locator("#catalogGrid .card").count(), 5);
    await page.goto(base + "/detail.html?type=persons&slug=kasym");
    await page.getByRole("heading", { name: "Внутренняя политика" }).waitFor();
    await page
      .getByRole("heading", { name: "Источники и литература" })
      .waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      "Detail overflow",
    );
    await page.goto(base + "/quiz.html");
    await page.locator("#quiz input[type=radio]").first().waitFor();
    for (const fieldset of await page.locator("#quiz fieldset").all())
      await fieldset.locator("input[type=radio]").first().check();
    await page.getByRole("button", { name: "Проверить ответы" }).click();
    await page.locator("#quizResult .review").first().waitFor();
    assert.equal(await page.locator("#quizResult .review").count(), 13);
    await page.goto(base + "/timeline.html");
    await page.locator(".timeline-item").first().waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      "Timeline overflow",
    );
    await page.goto(base + "/map.html");
    await page.locator("#mapPlaces .panel").first().waitFor();
    if (await page.evaluate(() => Boolean(window.L)))
      assert.equal(
        await page.locator(".leaflet-marker-icon").count(),
        2,
        "Leaflet markers",
      );
    assert.equal(await page.locator("#mapPlaces .panel").count(), 24);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      "Map overflow",
    );
    await page.goto(base + "/routes.html?slug=silk-road");
    await page.locator(".route-points li").first().waitFor();
    assert.equal(await page.locator(".route-points li").count(), 4);
    // The expansion must be visible through the retained pages and filters.
    for (const type of ["eras", "persons", "events", "exhibits", "locations"]) {
      await page.goto(`${base}/catalog.html?type=${type}`);
      await page.locator("#catalogGrid .card").first().waitFor();
      assert.equal(
        await page.locator("#catalogGrid .card").count(),
        12,
        `${type} page size`,
      );
    }
    for (const [type, slug, heading] of [
      ["eras", "botai", "Государственное устройство"],
      ["persons", "kasym", "Происхождение"],
      ["events", "famine-event", "Предпосылки и причины"],
      ["exhibits", "berel-earrings", "Происхождение и материал"],
      ["locations", "sauran", "Историческое значение"],
    ]) {
      await page.goto(`${base}/detail.html?type=${type}&slug=${slug}`);
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
      assert.ok((await page.locator(".sources li").count()) > 0);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        `${slug} overflow`,
      );
    }
    await page.goto(base + "/catalog.html?type=exhibits");
    await page.locator("[name=q]").fill("Берель");
    await page.waitForFunction(() =>
      document
        .querySelector("#catalogGrid")
        .textContent.includes("Конское убранство"),
    );
    assert.ok((await page.locator("#catalogGrid .card").count()) >= 5);
    await page.goto(base + "/");
    await page
      .getByRole("button", { name: "Поиск по музею", exact: true })
      .click();
    await page.locator("#globalSearch").fill("расшифровки");
    await page
      .locator("#searchResults a")
      .filter({ hasText: "Серебряная чаша" })
      .waitFor();
    console.log("Checking person category filter.");
    await page.goto(base + "/catalog.html?type=persons");
    await page
      .locator("[name=personCategory]")
      .selectOption({ label: "Батыры и герои" });
    await page.locator("[name=q]").fill("Хиуаз");
    await page.waitForFunction(() =>
      document
        .querySelector("#catalogGrid")
        .textContent.includes("Хиуаз Доспанова"),
    );
    assert.equal(await page.locator("#catalogGrid .card").count(), 1);
    console.log("Checking timeline era and century filters.");
    await page.goto(base + "/timeline.html");
    await page
      .locator("[name=era]")
      .selectOption({ label: "Казахское ханство" });
    await page.locator("[name=century]").selectOption("17");
    await page.waitForFunction(() =>
      document.querySelector("#timeline").textContent.includes("Орбулак"),
    );
    assert.ok((await page.locator(".timeline-item").count()) > 0);
    console.log("Checking map regions.");
    await page.goto(base + "/map.html");
    await page
      .locator("[name=region]")
      .selectOption({ label: "Восточно-Казахстанская область" });
    await page.waitForFunction(
      () =>
        document
          .querySelector("#mapPlaces")
          .textContent.includes("Берельские") &&
        document.querySelectorAll("#mapPlaces .panel").length === 2,
    );
    assert.equal(await page.locator("#mapPlaces .panel").count(), 2);
    assert.equal(
      await page.locator("#mapPlaces [data-place]:disabled").count(),
      2,
    );
    await page.goto(base + "/login.html");
    await page.locator("#registerForm [name=name]").fill("Browser Tester");
    await page
      .locator("#registerForm [name=email]")
      .fill("browser@example.test");
    await page
      .locator("#registerForm [name=password]")
      .fill("BrowserPassword123!");
    await page.locator("#registerForm button").click();
    await page.waitForURL("**/index.html");
    await page.goto(base + "/detail.html?type=persons&slug=kasym");
    await page.locator("#favBtn").click();
    await page
      .getByRole("button", { name: "★ Удалить из избранного" })
      .waitFor();
    await page.goto(base + "/profile.html");
    await page
      .locator("#profile")
      .getByRole("heading", { name: "Browser Tester" })
      .waitFor();
    await page
      .getByRole("button", { name: "Убрать", exact: true })
      .first()
      .waitFor();
    await page.getByRole("button", { name: "Выйти", exact: true }).click();
    await page.waitForURL("**/index.html");
    await db.query(
      "UPDATE users SET role='ADMIN' WHERE email='browser@example.test'",
    );
    await page.goto(base + "/login.html");
    await page.locator("#loginForm [name=email]").fill("browser@example.test");
    await page
      .locator("#loginForm [name=password]")
      .fill("BrowserPassword123!");
    await page.locator("#loginForm button").click();
    await page.waitForURL("**/admin.html");
    await page.locator("#adminForm [name=title]").waitFor();
    await page.locator("[data-admin-type=events]").click();
    await page.locator("#adminForm [name=title]").fill("Browser event");
    await page.locator("#adminForm [name=slug]").fill("browser-event");
    await page.locator("#adminForm [name=event_date]").fill("2000-01-01");
    await page.locator("#adminForm [name=summary]").fill("A summary");
    await page.locator("#adminForm [name=description]").fill("An article");
    await page
      .locator("#adminForm")
      .getByRole("button", { name: "Сохранить", exact: true })
      .click();
    await page
      .locator("#adminList")
      .getByText("Browser event", { exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      "Admin overflow",
    );
    await page.screenshot({
      path: path.join(__dirname, "../output/qa/admin-375.png"),
      fullPage: true,
    });
    await page
      .locator("#adminList tbody tr")
      .first()
      .getByRole("button", { name: "Изменить", exact: true })
      .click();
    await page.waitForFunction(() =>
      document
        .querySelector("#adminForm h2")
        .textContent.includes("Редактировать"),
    );
    await page.locator("#adminForm [name=title]").fill("Browser event updated");
    await page
      .locator("#adminForm")
      .getByRole("button", { name: "Сохранить", exact: true })
      .click();
    await page
      .locator("#adminList")
      .getByText("Browser event updated", { exact: true })
      .waitFor();
    await page
      .locator("#adminList tbody tr")
      .first()
      .getByRole("button", { name: "Удалить", exact: true })
      .click();
    await page.locator("#confirmDelete").click();
    await page.waitForFunction(
      () =>
        !document
          .querySelector("#adminList")
          .textContent.includes("Browser event updated"),
    );
    await page.locator("[data-admin-type=quizzes]").click();
    await page.locator("#adminForm [name=title]").fill("Browser quiz");
    await page.locator("#adminForm [name=slug]").fill("browser-quiz");
    await page
      .locator("#adminForm [name=description]")
      .fill("Quiz description");
    await page.locator("[data-question]").fill("What is the topic?");
    await page.locator("[data-explanation]").fill("Explanation");
    const answers = page.locator("[data-answer]");
    await answers.nth(0).fill("History");
    await answers.nth(1).fill("Biology");
    await answers.nth(2).fill("Physics");
    await page
      .locator("#adminForm")
      .getByRole("button", { name: "Сохранить", exact: true })
      .click();
    await page
      .locator("#adminList")
      .getByText("Browser quiz", { exact: true })
      .waitFor();
    await page.locator("[data-admin-type=users]").click();
    await page.locator("#adminForm [name=name]").fill("Created User");
    await page.locator("#adminForm [name=email]").fill("created@example.test");
    await page.locator("#adminForm [name=password]").fill("UserPassword123!");
    await page
      .locator("#adminForm")
      .getByRole("button", { name: "Сохранить", exact: true })
      .click();
    await page
      .locator("#adminList")
      .getByText(/Created User/)
      .waitFor();
    await page.locator("[data-admin-type=eras]").click();
    console.log("Checking article sections editor.");
    await page
      .locator("#adminList tbody tr")
      .first()
      .getByRole("button", { name: "Изменить", exact: true })
      .click();
    await page.locator("[data-article-section]").first().waitFor();
    assert.equal(await page.locator("[data-article-section]").count(), 6);
    await page
      .locator("[data-section-body]")
      .first()
      .fill(
        "Administrator article section updated in isolated browser schema.",
      );
    await page
      .locator("#adminForm")
      .getByRole("button", { name: "Сохранить", exact: true })
      .click();
    await page.waitForFunction(() =>
      document
        .querySelector("#adminForm h2")
        .textContent.startsWith("Добавить"),
    );
    assert.deepEqual(errors, [], "Browser JavaScript errors");
    console.log(
      "Browser UI checks passed at 1920, 1440, 1024, 768 and 375 px. Screenshots: output/qa.",
    );
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.end();
    if (!/^museum_browser_[a-f0-9]{16}$/.test(schema))
      throw new Error("Unsafe schema");
    await adminDb.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await adminDb.end();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
