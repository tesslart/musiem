const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const data = require("../client/data/museum.json");
let server, base;
before(async () => {
  server = require("../server/app").listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
});
test("Static preview starts without PostgreSQL, secrets or runtime packages", async () => {
  assert.equal(require("../package.json").dependencies, undefined);
  assert.deepEqual(await (await fetch(base + "/api/health")).json(), {
    status: "ok",
    mode: "static",
  });
  const source = fs.readFileSync(
    path.join(__dirname, "../server/app.js"),
    "utf8",
  );
  assert.doesNotMatch(
    source,
    /require\(["'](?:pg|dotenv|express|.*database)["']\)/,
  );
});
test("All pages, JSON and scripts are served with valid content types", async () => {
  for (const file of fs
    .readdirSync(path.join(__dirname, "../client"))
    .filter((f) => f.endsWith(".html"))) {
    const r = await fetch(base + "/" + file);
    assert.equal(r.status, 200, file);
    assert.match(await r.text(), /Садвакасов Ермек/);
  }
  assert.match(
    (await fetch(base + "/js/local-store.js")).headers.get("content-type"),
    /javascript/,
  );
  assert.deepEqual(
    await (await fetch(base + "/data/museum.json")).json(),
    data,
  );
});
test("404, unsupported writes and traversal never expose project secrets", async () => {
  assert.equal((await fetch(base + "/missing.html")).status, 404);
  assert.equal((await fetch(base + "/", { method: "POST" })).status, 405);
  assert.equal((await fetch(base + "/..%2f..%2f.env")).status, 403);
  assert.equal((await fetch(base + "/.env")).status, 404);
  assert.equal(
    (await fetch(base + "/legacy/postgresql/server/app.js")).status,
    404,
  );
});
test("Every public article, section and source survived the migration", () => {
  assert.deepEqual(
    ["eras", "persons", "events", "exhibits", "locations"].map(
      (t) => data[t].length,
    ),
    [41, 56, 69, 27, 29],
  );
  assert.equal(data.content_sections.length, 765);
  for (const type of ["eras", "persons", "events", "exhibits", "locations"]) {
    assert.equal(
      new Set(data[type].map((r) => r.slug)).size,
      data[type].length,
    );
    for (const row of data[type])
      assert.ok(
        data.content_sources.some(
          (s) => s.content_type === type && s.content_id === row.id,
        ),
        `${type}/${row.slug} source`,
      );
  }
  for (const section of data.content_sections)
    assert.ok(
      data[section.content_type].some((r) => r.id === section.content_id),
    );
  for (const source of data.content_sources)
    assert.ok(data.sources.some((r) => r.id === source.source_id));
});
test("Every image and its attribution is present", () => {
  for (const type of [
    "eras",
    "persons",
    "events",
    "exhibits",
    "locations",
    "routes",
  ])
    for (const row of data[type]) {
      for (const field of [
        "image_url",
        "image_alt",
        "image_source",
        "image_license",
      ])
        assert.ok(row[field], `${type}/${row.slug}/${field}`);
      assert.ok(
        fs.existsSync(path.join(__dirname, "../client", row.image_url)),
      );
    }
});
test("All quizzes and historical relations survived", () => {
  assert.equal(data.quizzes.length, 8);
  assert.equal(data.quiz_questions.length, 139);
  for (const q of data.quiz_questions) {
    const answers = data.quiz_answers.filter((a) => a.question_id === q.id);
    assert.ok(answers.length >= 2);
    assert.equal(answers.filter((a) => a.is_correct).length, 1);
  }
  for (const route of data.routes)
    assert.ok(data.route_points.some((p) => p.route_id === route.id));
});
test("The published JSON contains no PostgreSQL accounts or private user state", () => {
  for (const key of [
    "users",
    "favorites",
    "views",
    "quiz_results",
    "user_achievements",
    "user_routes",
  ])
    assert.equal(data[key], undefined);
  assert.doesNotMatch(
    JSON.stringify(data),
    /"(?:password_hash|passwordHash|JWT_SECRET|DB_PASSWORD)"\s*:/,
  );
});
