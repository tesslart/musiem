// Integration test uses a random, isolated PostgreSQL schema, never public data.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
require("dotenv").config();
const { Pool } = require("pg");
const schema = `museum_test_${crypto.randomBytes(8).toString("hex")}`;
const config = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 5432),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    };
const adminDb = new Pool(config);
let db, server, base, userToken, adminToken, userId, adminId;
async function call(url, { method = "GET", token, body } = {}) {
  const response = await fetch(base + "/api" + url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return {
    status: response.status,
    data: await response.json().catch(() => null),
  };
}
before(async () => {
  await adminDb.query(`CREATE SCHEMA ${schema}`);
  process.env.PGOPTIONS = `-c search_path=${schema}`;
  // pg uses PGOPTIONS for all connections; set explicit pool option as well.
  db = require("../server/config/database");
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
  const app = require("../server/app");
  await require("../database/addHistoricalEvents").addHistoricalEvents(db);
  await require("../database/applyImages").applyImages(db);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  const user = await call("/auth/register", {
    method: "POST",
    body: {
      name: "Museum Tester",
      email: "tester@example.test",
      password: "TestPassword123!",
    },
  });
  assert.equal(user.status, 201);
  userToken = user.data.token;
  userId = user.data.user.id;
  const administrator = await call("/auth/register", {
    method: "POST",
    body: {
      name: "Admin Tester",
      email: "admin@example.test",
      password: "TestPassword123!",
    },
  });
  adminId = administrator.data.user.id;
  adminToken = administrator.data.token;
  await db.query("UPDATE users SET role='ADMIN' WHERE id=$1", [adminId]);
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (db) await db.end();
  if (!/^museum_test_[a-f0-9]{16}$/.test(schema))
    throw new Error("Unsafe test schema");
  await adminDb.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await adminDb.end();
});

test("Unknown admin sections return 400 for every CRUD operation", async () => {
  for (const type of ["constructor", "toString", "__proto__", "unknown"]) {
    for (const [method, suffix] of [
      ["GET", ""],
      ["GET", "/1"],
      ["POST", ""],
      ["PUT", "/1"],
      ["DELETE", "/1"],
    ]) {
      const response = await call(`/admin/${type}${suffix}`, {
        method,
        token: adminToken,
        ...(["POST", "PUT"].includes(method) ? { body: {} } : {}),
      });
      assert.equal(response.status, 400, `${method} ${type}${suffix}`);
    }
  }
});

test("Every content section supports ADMIN CRUD and rejects USER writes", async () => {
  const required = require("../server/models/adminModel").required;
  for (const type of Object.keys(required)) {
    const body = Object.fromEntries(
      required[type].map((key) => [
        key,
        key === "slug" ? `audit-${type}` : `Audit ${type}`,
      ]),
    );
    if (type === "quizzes")
      body.questions = [
        {
          question: "Audit question",
          explanation: "Audit explanation",
          answers: [
            { text: "Correct", isCorrect: true },
            { text: "Other", isCorrect: false },
          ],
        },
      ];
    assert.equal(
      (await call(`/admin/${type}`, { method: "POST", token: userToken, body }))
        .status,
      403,
    );
    const created = await call(`/admin/${type}`, {
      method: "POST",
      token: adminToken,
      body,
    });
    assert.equal(
      created.status,
      201,
      `${type}: ${JSON.stringify(created.data)}`,
    );
    const url = `/admin/${type}/${created.data.id}`;
    assert.equal((await call(url, { token: adminToken })).status, 200);
    const key = type === "persons" ? "name" : "title";
    const updated = await call(url, {
      method: "PUT",
      token: adminToken,
      body: { [key]: "Audit updated" },
    });
    assert.equal(updated.status, 200, type);
    assert.equal(
      (await call(url, { token: adminToken })).data[key],
      "Audit updated",
    );
    assert.equal(
      (await call(url, { method: "DELETE", token: adminToken })).status,
      204,
    );
    assert.equal((await call(url, { token: adminToken })).status, 404);
  }
});

test("All museum materials have attributed local images; reruns retain edited captions", async () => {
  for (const type of [
    "eras",
    "persons",
    "events",
    "exhibits",
    "locations",
    "routes",
  ]) {
    const rows = (
      await db.query(
        `SELECT slug,image_url,image_alt,image_source,image_license FROM ${type}`,
      )
    ).rows;
    assert.ok(rows.length > 0);
    assert.ok(
      rows.every(
        (row) =>
          row.image_url?.endsWith(".webp") &&
          row.image_alt?.trim() &&
          row.image_source?.startsWith(
            "https://commons.wikimedia.org/wiki/File:",
          ) &&
          row.image_license,
      ),
      type + " image metadata",
    );
  }
  const unique = (
    await db.query(
      "SELECT COUNT(DISTINCT image_url)::integer count FROM persons WHERE category_id IN(SELECT id FROM person_categories WHERE slug='khans')",
    )
  ).rows[0].count;
  assert.equal(unique, 17, "Each khan has a distinct visual");
  await db.query("UPDATE eras SET image_caption=$1 WHERE slug='botai'", [
    "Custom museum caption",
  ]);
  await require("../database/applyImages").applyImages(db);
  assert.equal(
    (await call("/content/eras/botai")).data.image_caption,
    "Custom museum caption",
  );
});
test("PostgreSQL health and populated catalog", async () => {
  assert.equal((await call("/health")).status, 200);
  const stats = (await call("/stats")).data;
  assert.ok(stats.eras >= 38);
  assert.equal(stats.khans, 17);
  assert.ok(stats.persons >= 48);
  assert.ok(stats.events >= 31);
  assert.ok(stats.locations >= 13);
  assert.equal(
    (await call("/content/persons?khans=true&limit=100")).data.length,
    17,
  );
  assert.equal((await call("/content/eras?limit=-1")).status, 400);
  assert.equal((await call("/content/unknown")).status, 400);
});
test("Registration validation and normalized login", async () => {
  assert.equal(
    (
      await call("/auth/register", {
        method: "POST",
        body: { name: " ", email: "bad", password: 123 },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call("/auth/register", {
        method: "POST",
        body: {
          name: "Tester",
          email: " TESTER@example.test ",
          password: "Password123",
        },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call("/auth/login", {
        method: "POST",
        body: { email: " TESTER@example.test ", password: "TestPassword123!" },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call("/auth/login", {
        method: "POST",
        body: { email: "tester@example.test", password: "incorrect" },
      })
    ).status,
    401,
  );
});
test("Search, filters, timeline relations, article sources", async () => {
  const found = (await call("/search?q=" + encodeURIComponent("Касым"))).data;
  assert.ok(found.some((i) => i.slug === "kasym"));
  assert.ok(
    (await call("/search?q=" + encodeURIComponent("Танбалы"))).data.some(
      (i) => i.type === "locations",
    ),
  );
  const options = (await call("/options")).data;
  const era = options.eras.find((e) => e.title === "Казахское ханство");
  assert.ok(
    (await call(`/content/events?era=${era.id}&century=17`)).data.length > 0,
  );
  const timeline = (await call("/timeline?from=1465&to=1466")).data;
  assert.ok(
    timeline.some((e) => e.persons.some((p) => p.slug === "kerei-khan")),
  );
  const article = (await call("/content/persons/kasym")).data;
  assert.ok(article.sources.length > 0);
  assert.ok(article.related.events.length > 0);
  assert.ok(article.related.locations.length > 0);
  assert.ok(article.internal_policy);
});
test("Favorites, views, achievements and saved routes", async () => {
  const article = (await call("/content/persons/kasym")).data;
  assert.equal(
    (
      await call("/favorites", {
        method: "POST",
        token: userToken,
        body: { itemType: "persons", itemId: article.id },
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await call("/favorites", {
        method: "POST",
        token: userToken,
        body: { itemType: "persons", itemId: 999999 },
      })
    ).status,
    404,
  );
  await call("/views", {
    method: "POST",
    token: userToken,
    body: { itemType: "persons", itemId: article.id },
  });
  await call("/views", {
    method: "POST",
    token: userToken,
    body: { itemType: "persons", itemId: article.id },
  });
  const route = (await call("/routes")).data[0];
  await call(`/routes/${route.id}/save`, { method: "POST", token: userToken });
  const profile = (await call("/profile", { token: userToken })).data;
  assert.equal(profile.stats.persons, 1);
  assert.equal(profile.history.length, 1);
  assert.equal(profile.favorites[0].title, article.name);
  assert.equal(profile.achievements.length, 1);
  assert.equal(profile.routes.length, 1);
  assert.equal((await call("/profile")).status, 401);
  assert.equal(
    (
      await call(`/favorites/persons/${article.id}`, {
        method: "DELETE",
        token: userToken,
      })
    ).status,
    204,
  );
});
test("Quiz completeness, answer ownership, explanations and persistence", async () => {
  const quiz = (await call("/quizzes")).data[0];
  const questions = (await call(`/quiz?id=${quiz.id}`)).data;
  assert.ok(questions.length >= 3);
  assert.ok(!Object.hasOwn(questions[0].answers[0], "is_correct"));
  assert.equal(
    (
      await call("/quiz/submit", {
        method: "POST",
        body: { quizId: quiz.id, answers: {} },
      })
    ).status,
    400,
  );
  const answers = Object.fromEntries(
    questions.map((q) => [q.id, q.answers[0].id]),
  );
  const broken = { ...answers, [questions[0].id]: questions[1].answers[0].id };
  assert.equal(
    (
      await call("/quiz/submit", {
        method: "POST",
        body: { quizId: quiz.id, answers: broken },
      })
    ).status,
    400,
  );
  const result = await call("/quiz/submit", {
    method: "POST",
    token: userToken,
    body: { quizId: quiz.id, answers },
  });
  assert.equal(result.status, 200);
  assert.equal(result.data.total, questions.length);
  assert.equal(result.data.saved, true);
  assert.ok(result.data.review[0].correctAnswer);
  assert.equal(
    (await call("/profile", { token: userToken })).data.results.length,
    1,
  );
});
test("Admin authorization, CRUD, validation, clearing fields and source relations", async () => {
  assert.equal((await call("/admin/stats")).status, 401);
  assert.equal((await call("/admin/stats", { token: userToken })).status, 403);
  const source = (await call("/admin/sources", { token: adminToken })).data[0];
  const created = await call("/admin/events", {
    method: "POST",
    token: adminToken,
    body: {
      title: "Test Event",
      slug: "test-event",
      summary: "Test summary",
      description: "Test description",
      start_year: 1800,
      sourceIds: [source.id],
    },
  });
  assert.equal(created.status, 201);
  assert.equal(
    (await call("/content/events/test-event")).data.sources.length,
    1,
  );
  const id = created.data.id;
  assert.equal(
    (
      await call(`/admin/events/${id}`, {
        method: "PUT",
        token: adminToken,
        body: { start_year: null, description: "Updated" },
      })
    ).status,
    200,
  );
  assert.equal(
    (await call("/content/events/test-event")).data.start_year,
    null,
  );
  assert.equal(
    (
      await call(`/admin/events/${id}`, {
        method: "PUT",
        token: adminToken,
        body: { image_url: "javascript:alert(1)" },
      })
    ).status,
    400,
  );
  assert.equal(
    (await call(`/admin/events/${id}`, { method: "DELETE", token: adminToken }))
      .status,
    204,
  );
  assert.equal((await call("/content/events/test-event")).status, 404);
  await db.query("UPDATE users SET role='USER' WHERE id=$1", [adminId]);
  assert.equal((await call("/admin/stats", { token: adminToken })).status, 403);
  await db.query("UPDATE users SET role='ADMIN' WHERE id=$1", [adminId]);
});
test("Admin quiz editor replaces questions transactionally", async () => {
  const data = {
    title: "Test Quiz",
    slug: "test-quiz",
    description: "Test",
    questions: [
      {
        question: "Test question?",
        explanation: "Explanation",
        answers: [
          { text: "Yes", isCorrect: true },
          { text: "No", isCorrect: false },
        ],
      },
    ],
  };
  const created = await call("/admin/quizzes", {
    method: "POST",
    token: adminToken,
    body: data,
  });
  assert.equal(created.status, 201);
  assert.equal((await call(`/quiz?id=${created.data.id}`)).data.length, 1);
  const edited = await call(`/admin/quizzes/${created.data.id}`, {
    method: "PUT",
    token: adminToken,
    body: {
      title: "Edited",
      questions: [
        {
          question: "Bad",
          explanation: "",
          answers: [{ text: "A" }, { text: "B" }],
        },
      ],
    },
  });
  assert.equal(edited.status, 400);
  assert.equal(
    (await call(`/admin/quizzes/${created.data.id}`, { token: adminToken }))
      .data.title,
    "Test Quiz",
  );
  await call(`/admin/quizzes/${created.data.id}`, {
    method: "DELETE",
    token: adminToken,
  });
});
test("Main pages and real 404 response", async () => {
  for (const page of [
    "/",
    "/khans.html",
    "/catalog.html",
    "/detail.html",
    "/timeline.html",
    "/map.html",
    "/routes.html",
    "/quiz.html",
    "/profile.html",
    "/admin.html",
    "/login.html",
  ])
    assert.equal((await fetch(base + page)).status, 200, page);
  assert.equal((await fetch(base + "/missing-page")).status, 404);
});
test("Migration and seed reruns preserve records", async () => {
  await db.query(
    await fs.readFile(
      path.join(__dirname, "../database/migrations/002_museum.sql"),
      "utf8",
    ),
  );
  await require("../database/seedMuseum").seedMuseum(db);
  assert.equal((await call("/stats")).data.khans, 17);
  assert.equal(
    (await db.query("SELECT COUNT(*)::integer count FROM users")).rows[0].count,
    2,
  );
});
test("Admin user CRUD and safeguards", async () => {
  const created = await call("/admin/users", {
    method: "POST",
    token: adminToken,
    body: {
      name: "Created Tester",
      email: "created@example.test",
      password: "Password123!",
      role: "USER",
    },
  });
  assert.equal(created.status, 201);
  const id = created.data.id;
  assert.equal(
    (
      await call(`/admin/users/${id}`, {
        method: "PUT",
        token: adminToken,
        body: { name: "Updated Tester", email: "updated@example.test" },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call(`/admin/users/${adminId}`, {
        method: "DELETE",
        token: adminToken,
      })
    ).status,
    400,
  );
  assert.equal(
    (await call(`/admin/users/${id}`, { method: "DELETE", token: adminToken }))
      .status,
    204,
  );
});
test("Upload rejects disguised content and accepts a PNG signature", async () => {
  const invalid = new FormData();
  invalid.append(
    "image",
    new Blob(['<svg onload="alert(1)"></svg>'], { type: "image/png" }),
    "fake.png",
  );
  const rejected = await fetch(base + "/api/admin/upload", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: invalid,
  });
  assert.equal(rejected.status, 400);
  const valid = new FormData();
  valid.append(
    "image",
    new Blob(
      [
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlS8AAAAASUVORK5CYII=",
          "base64",
        ),
      ],
      { type: "image/png" },
    ),
    "pixel.png",
  );
  const accepted = await fetch(base + "/api/admin/upload", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: valid,
  });
  assert.equal(accepted.status, 201);
  const { url } = await accepted.json();
  assert.match(url, /^\/uploads\/[a-f0-9-]+\.png$/);
  await fs.unlink(path.join(__dirname, "..", url));
});
test("Every article has sources and the daily API stays bounded", async () => {
  for (const type of ["eras", "persons", "events", "exhibits", "locations"])
    assert.equal(
      (
        await db.query(
          `SELECT COUNT(*)::integer count FROM ${type} c WHERE NOT EXISTS(SELECT 1 FROM content_sources cs WHERE cs.content_type=$1 AND cs.content_id=c.id)`,
          [type],
        )
      ).rows[0].count,
      0,
    );
  const daily = (await call("/daily")).data;
  assert.equal(Object.keys(daily).length, 3);
  assert.ok(daily.persons.slug);
  assert.ok(daily.events.slug);
  assert.ok(daily.exhibits.slug);
});
test("Admin rejects blank required fields and invalid partial periods", async () => {
  assert.equal(
    (
      await call("/admin/persons", {
        method: "POST",
        token: adminToken,
        body: {
          name: "   ",
          slug: "blank-test",
          summary: "summary",
          biography: "biography",
        },
      })
    ).status,
    400,
  );
  const person = (
    await call("/admin/persons", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Period Tester",
        slug: "period-test",
        summary: "summary",
        biography: "biography",
        birth_year: 1900,
        death_year: 1980,
      },
    })
  ).data;
  assert.equal(
    (
      await call(`/admin/persons/${person.id}`, {
        method: "PUT",
        token: adminToken,
        body: { death_year: 1800 },
      })
    ).status,
    400,
  );
  assert.equal(
    (await call("/content/persons/period-test")).data.death_year,
    1980,
  );
  await call(`/admin/persons/${person.id}`, {
    method: "DELETE",
    token: adminToken,
  });
});
test("Expanded content reaches the requested volume and quiz sizes", async () => {
  const stats = (await call("/stats")).data;
  for (const [key, minimum] of [
    ["eras", 20],
    ["persons", 50],
    ["events", 50],
    ["exhibits", 25],
    ["locations", 25],
  ])
    assert.ok(stats[key] >= minimum, `${key}: ${stats[key]}`);
  assert.equal(stats.khans, 17);
  assert.ok(
    Number(
      (await db.query("SELECT COUNT(DISTINCT url) count FROM sources")).rows[0]
        .count,
    ) >= 40,
  );
  const quizzes = (await call("/quizzes")).data;
  for (const [slug, minimum] of [
    ["ancient-quiz", 10],
    ["turkic-quiz", 10],
    ["khanate-quiz", 20],
    ["nineteenth-quiz", 10],
    ["twentieth-quiz", 15],
    ["independence-quiz", 10],
    ["general-quiz", 20],
  ])
    assert.ok(
      quizzes.find((q) => q.slug === slug).question_count >= minimum,
      slug,
    );
  assert.equal(
    (
      await db.query(
        "SELECT COUNT(*)::integer count FROM quiz_questions WHERE quiz_id IS NULL",
      )
    ).rows[0].count,
    0,
  );
  for (const type of ["eras", "persons", "events", "exhibits", "locations"])
    assert.equal(
      (
        await db.query(
          `SELECT COUNT(*)::integer count FROM ${type} c WHERE (SELECT COUNT(*) FROM content_sections s WHERE s.content_type=$1 AND s.content_id=c.id)<2`,
          [type],
        )
      ).rows[0].count,
      0,
    );
});
test("Long article sections display through API, are searchable and survive seed reruns", async () => {
  const botai = (await call("/content/eras/botai")).data;
  assert.equal(botai.sections.length, 6);
  assert.ok(botai.sections.some((s) => s.body.includes("Генетические")));
  assert.ok(
    (await call("/search?q=" + encodeURIComponent("расшифровки"))).data.some(
      (r) => r.slug === "issyk-bowl",
    ),
  );
  const custom = [
    { heading: "Edited section", body: "Article edited by administrator." },
  ];
  assert.equal(
    (
      await call(`/admin/eras/${botai.id}`, {
        method: "PUT",
        token: adminToken,
        body: { title: botai.title, sections: custom },
      })
    ).status,
    200,
  );
  await require("../database/expandMuseum").expandMuseum(db);
  assert.equal(
    (await call("/content/eras/botai")).data.sections[0].body,
    custom[0].body,
  );
  assert.equal(
    (await call("/content/locations/orbulak-site")).data.latitude,
    null,
  );
  const mapped = (await call("/content/locations/turkestan")).data;
  assert.ok(
    mapped.latitude !== null && mapped.coordinates_note.includes("UNESCO"),
  );
});
