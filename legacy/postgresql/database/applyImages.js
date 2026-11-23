const fs = require("node:fs/promises");
const path = require("node:path");
async function applyImages(pool) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query(
      await fs.readFile(
        path.join(__dirname, "migrations/012_image_metadata.sql"),
        "utf8",
      ),
    );
    if (
      (await db.query("SELECT version FROM schema_migrations WHERE version=12"))
        .rowCount
    ) {
      await db.query("COMMIT");
      return;
    }
    const manifest = JSON.parse(
      await fs.readFile(path.join(__dirname, "content/images.json"), "utf8"),
    );
    for (const type of [
      "eras",
      "persons",
      "events",
      "exhibits",
      "locations",
      "routes",
    ])
      if (!Object.keys(manifest.records[type] || {}).length)
        throw Error("Image collection is not complete: " + type);
    const columns = [
      "image_url",
      "image_alt",
      "image_source",
      "image_caption",
      "image_note",
      "image_author",
      "image_license",
      "image_license_url",
    ];
    for (const [type, records] of Object.entries(manifest.records)) {
      if (
        ![
          "eras",
          "persons",
          "events",
          "exhibits",
          "locations",
          "routes",
        ].includes(type)
      )
        throw Error("Invalid image table");
      for (const [slug, selection] of Object.entries(records)) {
        const asset = manifest.assets[selection.asset];
        if (!asset) throw Error("Unknown image asset: " + selection.asset);
        await fs.access(path.join(__dirname, "../client", asset.image_url));
        const data = { ...asset, ...selection };
        await db.query(
          `UPDATE ${type} SET ${columns.map((col, i) => `${col}=$${i + 1}`).join(",")} WHERE slug=$9 AND (image_url IS NULL OR image_url LIKE '/assets/images/%')`,
          [...columns.map((col) => data[col] || null), slug],
        );
      }
    }
    await db.query("INSERT INTO schema_migrations(version) VALUES(12)");
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
module.exports = { applyImages };
