// Existing databases receive additive migrations only. No tables are dropped.
require("dotenv").config();
const fs = require("node:fs/promises");
const path = require("node:path");
const db = require("../server/config/database");
async function setup() {
  const exists = (await db.query("SELECT to_regclass('public.users') AS users"))
    .rows[0].users;
  if (!exists) {
    for (const file of ["schema.sql", "indexes.sql", "seed.sql"])
      await db.query(
        await fs.readFile(path.join(__dirname, "../database", file), "utf8"),
      );
  }
  await db.query(
    await fs.readFile(
      path.join(__dirname, "../database/migrations/002_museum.sql"),
      "utf8",
    ),
  );
  const { seedMuseum } = require("../database/seedMuseum");
  await seedMuseum(db);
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
  await db.query(
    await fs.readFile(
      path.join(__dirname, "../database/migrations/009_section_search.sql"),
      "utf8",
    ),
  );
  await db.query(
    await fs.readFile(
      path.join(__dirname, "../database/migrations/010_legacy_questions.sql"),
      "utf8",
    ),
  );
  await require("../database/addHistoricalEvents").addHistoricalEvents(db);
  await require("../database/applyImages").applyImages(db);
  console.log(
    "Museum schema and historical materials are ready. Existing accounts retained.",
  );
}
setup()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
