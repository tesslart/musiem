// Read-only summary, with no credentials or personal information in output.
require("dotenv").config();
const db = require("../server/config/database");
async function inspect() {
  const stats = await require("../server/models/contentModel").stats();
  for (const type of ["quizzes", "routes", "sources", "quiz_questions"])
    stats[type] = Number(
      (await db.query(`SELECT COUNT(*) count FROM ${type}`)).rows[0].count,
    );
  const migrations = (
    await db.query("SELECT version FROM schema_migrations ORDER BY version")
  ).rows.map((r) => r.version);
  const quizzes = (
    await db.query(
      "SELECT q.slug,q.title,COUNT(qq.id)::integer questions FROM quizzes q LEFT JOIN quiz_questions qq ON qq.quiz_id=q.id GROUP BY q.id ORDER BY q.id",
    )
  ).rows;
  const sections = (
    await db.query(
      "SELECT content_type,COUNT(*)::integer sections,COUNT(DISTINCT content_id)::integer articles FROM content_sections GROUP BY content_type ORDER BY content_type",
    )
  ).rows;
  const distinctSources = Number(
    (await db.query("SELECT COUNT(DISTINCT url) count FROM sources")).rows[0]
      .count,
  );
  const missing = {};
  for (const type of ["eras", "persons", "events", "exhibits", "locations"])
    missing[type] = Number(
      (
        await db.query(
          `SELECT COUNT(*) count FROM ${type} c WHERE NOT EXISTS(SELECT 1 FROM content_sources cs WHERE cs.content_type=$1 AND cs.content_id=c.id)`,
          [type],
        )
      ).rows[0].count,
    );
  const testSchemas = (
    await db.query(
      "SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'museum_browser_%' OR schema_name LIKE 'museum_test_%' ORDER BY schema_name",
    )
  ).rows.map((r) => r.schema_name);
  const imageCoverage = {};
  for (const type of [
    "eras",
    "persons",
    "events",
    "exhibits",
    "locations",
    "routes",
  ])
    imageCoverage[type] = (
      await db.query(
        `SELECT COUNT(*)::integer total, COUNT(*) FILTER(WHERE image_url LIKE '%.webp' AND image_alt IS NOT NULL AND image_source IS NOT NULL AND image_license IS NOT NULL)::integer with_attribution FROM ${type}`,
      )
    ).rows[0];
  console.log(
    JSON.stringify(
      {
        stats,
        otherPersons: stats.persons - stats.khans,
        distinctSources,
        quizzes,
        sections,
        migrations,
        articlesWithoutSources: missing,
        imageCoverage,
        testSchemas,
      },
      null,
      2,
    ),
  );
}
inspect()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
