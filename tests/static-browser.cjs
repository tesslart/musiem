const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
let server, browser;
async function main() {
  server = require("../server/app").listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext(),
    page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text() + " " + m.location().url);
  });
  page.on("request", (r) => {
    if (r.url().startsWith(base + "/api/"))
      errors.push("Unexpected backend call: " + r.url());
  });
  const call = (path, body, method) =>
    page.evaluate(
      async ({ path, body, method }) => {
        const { request } = await import("/js/api.js");
        try {
          return {
            ok: true,
            data: await request(path, {
              ...(method ? { method } : {}),
              ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
            }),
          };
        } catch (e) {
          return { ok: false, status: e.status, message: e.message };
        }
      },
      { path, body, method },
    );
  await fs.mkdir("output/qa", { recursive: true });
  for (const width of [1920, 1440, 1024, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base);
    await expect(page.locator(".card").first()).toBeVisible();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Overflow ${width}`,
    );
    if (width <= 1200) {
      await page.locator("#menuToggle").click();
      await expect(page.locator("#mainNav")).toBeVisible();
      await page.getByRole("button", { name: "Закрыть меню" }).click();
      await expect(page.locator("#mainNav")).toBeHidden();
    }
    await page.screenshot({ path: `output/qa/static-home-${width}.png` });
  }
  let result = await call("/stats");
  assert.equal(result.data.events, 69);
  const migrated = await page.evaluate(async () => {
    const { request } = await import("/js/api.js");
    let count = 0;
    for (const type of ["eras", "persons", "events", "exhibits", "locations"]) {
      const rows = await request(`/content/${type}?limit=100`);
      for (const row of rows) {
        const detail = await request(`/content/${type}/${row.slug}`);
        if (!detail.sources.length || !detail.sections.length)
          throw Error(row.slug);
        count++;
      }
    }
    return count;
  });
  assert.equal(migrated, 222);
  result = await call("/search?q=" + encodeURIComponent("Касым"));
  assert.ok(result.data.some((r) => r.slug === "kasym"));
  result = await call("/content/persons?khans=true&limit=100");
  assert.equal(result.data.length, 17);
  assert.equal((await call("/content/persons?limit=0")).status, 400);
  assert.equal((await call("/content/persons/not-found")).status, 404);
  assert.equal((await call("/admin/stats")).status, 401);
  await page.goto(base + "/login.html");
  await page.locator('[data-demo-role="USER"]').click();
  await page.waitForURL("**/profile.html");
  await expect(page.locator("#logoutBtn")).toBeVisible();
  assert.equal((await call("/admin/stats")).status, 403);
  const person = (await call("/content/persons/kasym")).data;
  assert.ok(
    (
      await call(
        "/favorites",
        { itemType: "persons", itemId: person.id },
        "POST",
      )
    ).ok,
  );
  assert.ok(
    (await call("/views", { itemType: "persons", itemId: person.id }, "POST"))
      .ok,
  );
  await page.reload();
  result = await call("/profile");
  assert.equal(result.data.favorites.length, 1);
  assert.equal(result.data.stats.persons, 1);
  assert.equal(result.data.achievements.length, 1);
  await call("/routes/1/save", {}, "POST");
  assert.equal((await call("/profile")).data.routes.length, 1);
  await call("/routes/1/save", undefined, "DELETE");
  const quizzes = (await call("/quizzes")).data;
  assert.equal(quizzes.length, 8);
  const questions = (await call("/quiz?id=" + quizzes[0].id)).data;
  const answers = Object.fromEntries(
    questions.map((q) => [q.id, q.answers[0].id]),
  );
  result = await call(
    "/quiz/submit",
    { quizId: quizzes[0].id, answers },
    "POST",
  );
  assert.ok(result.ok, result.message);
  assert.equal(result.data.total, questions.length);
  assert.ok(result.data.saved);
  assert.equal((await call("/profile")).data.results.length, 1);
  assert.equal(
    (await call("/quiz/submit", { quizId: quizzes[0].id, answers: {} }, "POST"))
      .status,
    400,
  );
  await page.goto(base + "/login.html");
  await page.locator("#registerForm [name=name]").fill("Local Student");
  await page.locator("#registerForm [name=email]").fill("student@example.test");
  await page.locator("#registerForm [name=password]").fill("OnlyForSchool123!");
  await page.locator("#registerForm button").click();
  await page.waitForURL("**/index.html");
  await page.evaluate(() => localStorage.removeItem("qh_token"));
  await page.goto(base + "/login.html");
  await page.locator("#loginForm [name=email]").fill("student@example.test");
  await page.locator("#loginForm [name=password]").fill("OnlyForSchool123!");
  await page.locator("#loginForm button").click();
  await page.waitForURL("**/index.html");
  assert.equal((await call("/auth/me")).data.name, "Local Student");
  await page.goto(base + "/login.html");
  await page.locator('[data-demo-role="ADMIN"]').click();
  await page.waitForURL("**/admin.html");
  await expect(page.locator("#adminForm [name=title]")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Скачать JSON материалов" }),
  ).toBeVisible();
  const meta = (await call("/admin/meta")).data;
  for (const type of Object.keys(meta.required)) {
    const body = Object.fromEntries(
      meta.required[type].map((key) => [
        key,
        key === "slug" ? `school-${type}` : `School ${type}`,
      ]),
    );
    if (type === "quizzes")
      body.questions = [
        {
          question: "Question",
          explanation: "Explanation",
          answers: [
            { text: "Yes", isCorrect: true },
            { text: "No", isCorrect: false },
          ],
        },
      ];
    const created = await call(`/admin/${type}`, body, "POST");
    assert.ok(created.ok, JSON.stringify(created));
    const url = `/admin/${type}/${created.data.id}`,
      key = type === "persons" ? "name" : "title";
    assert.ok((await call(url, { [key]: "Updated in browser" }, "PUT")).ok);
    assert.equal((await call(url)).data[key], "Updated in browser");
    await page.reload();
    assert.equal((await call(url)).data[key], "Updated in browser");
    assert.ok((await call(url, undefined, "DELETE")).ok);
    assert.equal((await call(url)).status, 404);
    const recreated = await call(`/admin/${type}`, body, "POST");
    assert.ok(recreated.ok, JSON.stringify(recreated));
    assert.notEqual(recreated.data.id, created.data.id);
    assert.ok((await call(`/admin/${type}/${recreated.data.id}`)).ok);
    await call(`/admin/${type}/${recreated.data.id}`, undefined, "DELETE");
  }
  for (const type of ["constructor", "toString", "__proto__"])
    assert.equal((await call("/admin/" + type)).status, 400);
  const user = await call(
    "/admin/users",
    {
      name: "Demo User",
      email: "demo.user@example.test",
      password: "DemoPassword123",
      role: "USER",
    },
    "POST",
  );
  assert.ok(user.ok, user.message);
  assert.ok(
    (
      await call(
        "/admin/users/" + user.data.id,
        { name: "Updated User" },
        "PUT",
      )
    ).ok,
  );
  assert.ok(
    (await call("/admin/users")).data.some((u) => u.name === "Updated User"),
  );
  assert.ok(
    (await call("/admin/users/" + user.data.id, undefined, "DELETE")).ok,
  );
  const eventBody = {
    title: "Linked event",
    slug: "linked-school-event",
    summary: "Summary",
    description: "Description",
    personIds: [person.id],
  };
  const linked = await call("/admin/events", eventBody, "POST");
  assert.ok(linked.ok, linked.message);
  assert.ok(
    (await call("/content/persons/kasym")).data.related.events.some(
      (row) => row.id === linked.data.id,
    ),
  );
  await call(`/admin/events/${linked.data.id}`, { personIds: [] }, "PUT");
  assert.ok(
    !(await call("/content/persons/kasym")).data.related.events.some(
      (row) => row.id === linked.data.id,
    ),
  );
  await call(`/admin/events/${linked.data.id}`, undefined, "DELETE");
  const uploaded = await page.evaluate(async () => {
    const { request } = await import("/js/api.js");
    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 8;
    canvas.getContext("2d").fillRect(0, 0, 8, 8);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    const form = new FormData();
    form.append("image", new File([blob], "demo.png", { type: "image/png" }));
    return request("/admin/upload", { method: "POST", body: form });
  });
  assert.match(uploaded.url, /^data:image\/webp;base64,/);
  await call(
    `/admin/persons/${person.id}`,
    { summary: "Exported school edit", image_url: uploaded.url },
    "PUT",
  );
  const exported = await page.evaluate(async () => {
    const { exportMaterials } = await import("/js/local-store.js");
    return exportMaterials();
  });
  assert.equal(exported.users, undefined);
  assert.equal(exported.persons.length, 56);
  assert.equal(
    exported.persons.find((row) => row.id === person.id).summary,
    "Exported school edit",
  );
  for (const path of [
    "/khans.html",
    "/catalog.html?type=eras",
    "/catalog.html?type=events",
    "/catalog.html?type=exhibits",
    "/catalog.html?type=locations",
    "/timeline.html",
    "/map.html",
    "/quiz.html",
    "/routes.html",
    "/routes.html?slug=silk-road",
    "/detail.html?type=persons&slug=kasym",
    "/images.html",
  ]) {
    await page.goto(base + path);
    await page.waitForLoadState("networkidle");
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path,
    );
    assert.equal(await page.locator("main .empty").count(), 0, path);
  }
  const isolated = await browser.newContext();
  const other = await isolated.newPage();
  await other.goto(base);
  assert.equal(
    await other.evaluate(() => localStorage.getItem("qh_school_v1")),
    null,
  );
  await isolated.close();
  assert.deepEqual(errors, []);
  await page.evaluate(async () => {
    const { resetLocalData } = await import("/js/local-store.js");
    resetLocalData();
  });
  assert.equal(
    await page.evaluate(() => localStorage.getItem("qh_token")),
    null,
  );
  await page.reload();
  assert.equal((await call("/stats")).data.persons, 56);
  assert.notEqual(
    (await call("/content/persons/kasym")).data.summary,
    "Exported school edit",
  );
  await page.route("**/data/museum.json", (route) =>
    route.fulfill({ json: exported }),
  );
  await page.reload();
  assert.equal(
    (await call("/content/persons/kasym")).data.summary,
    "Exported school edit",
  );
  const imageOkay = await page.evaluate(async () => {
    const { request } = await import("/js/api.js");
    const row = await request("/content/persons/kasym");
    const img = new Image();
    img.src = row.image_url;
    await img.decode();
    return img.naturalWidth > 0;
  });
  assert.ok(imageOkay);
  console.log(
    "Static browser checks passed: 222 articles, five widths, local profiles, CRUD, quizzes, favorites, persistence, isolation, export and reset; no backend requests or console errors.",
  );
  await context.close();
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
